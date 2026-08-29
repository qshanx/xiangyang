import { createHash } from 'node:crypto'
import type { LearningAccessContext } from '../public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { LearningAccessAudit } from './learning-access-audit'

export const LEARNING_ACCESS_TEACHING_REVIEW_ROSTER_SOURCE = Symbol('LEARNING_ACCESS_TEACHING_REVIEW_ROSTER_SOURCE')

export type TeachingReviewRosterCaptureQuery = {
  actor: { actorId: string; role: 'teacher' }
  classRef: string
  context: LearningAccessContext
}

export type TeachingReviewRosterCapture = {
  classRef: string
  learnerRefs: Array<`student:${number}`>
  rosterRevision: string
  accessAuditRef: string
}

export type TeachingReviewRosterRelationState = {
  actorActive: boolean
  actorRoles: Array<'student' | 'parent' | 'teacher' | 'admin'>
  classActive: boolean
  assignmentRole: 'head_teacher' | null
  learnerRefs: string[]
}

/**
 * Internal Access capability for #24 only.  It captures authorization and the
 * active roster together, so callers cannot join a separately read class list
 * with a later learner list.
 */
export interface TeachingReviewRosterRelations {
  captureAuthorizedClassRoster(actorRef: string, classRef: string): Promise<TeachingReviewRosterRelationState>
}

export interface TeachingReviewRosterSource {
  captureAuthorizedClassRoster(query: TeachingReviewRosterCaptureQuery): Promise<TeachingReviewRosterCapture>
}

export class TeachingReviewRosterCaptureHandler implements TeachingReviewRosterSource {
  constructor(
    private readonly relations: TeachingReviewRosterRelations,
    private readonly audit: LearningAccessAudit,
  ) {}

  async captureAuthorizedClassRoster(query: TeachingReviewRosterCaptureQuery): Promise<TeachingReviewRosterCapture> {
    if (!this.validQuery(query)) {
      throw new LearningCoreError('invalid_command', '班级复盘名单请求无效')
    }
    let state: TeachingReviewRosterRelationState
    try {
      state = await this.relations.captureAuthorizedClassRoster(query.actor.actorId, query.classRef)
    } catch {
      await this.record(query, 'deny', 'dependency_failure', 'dependency_failure', [])
      throw new LearningCoreError('dependency_unavailable', '班级复盘名单暂时不可用')
    }
    const actorAuthorized = state.actorActive
      && state.actorRoles.includes('teacher')
      && state.classActive
      && state.assignmentRole === 'head_teacher'
    if (!actorAuthorized) {
      await this.record(query, 'deny', 'forbidden', 'not_head_teacher', [])
      throw new LearningCoreError('forbidden', '班主任未获授权读取班级复盘名单')
    }
    const learnerRefs = [...new Set(state.learnerRefs)].sort()
    if (
      learnerRefs.length !== state.learnerRefs.length
      || learnerRefs.some(ref => !isCanonicalNumericLearningRef(ref, 'student'))
    ) {
      await this.record(query, 'deny', 'invalid_state', 'invalid_relation', [])
      throw new LearningCoreError('invalid_state', '班级复盘名单关系无效')
    }
    const rosterRevision = createHash('sha256')
      .update(`${query.actor.actorId}\n${query.classRef}\n${learnerRefs.join('\n')}`)
      .digest('hex')
    const accessAuditRef = await this.record(query, 'allow', 'allowed', 'authorized', learnerRefs, rosterRevision)
    return {
      classRef: query.classRef,
      learnerRefs: learnerRefs as Array<`student:${number}`>,
      rosterRevision,
      accessAuditRef,
    }
  }

  private validQuery(query: TeachingReviewRosterCaptureQuery): boolean {
    return query?.actor?.role === 'teacher'
      && isCanonicalNumericLearningRef(query.actor.actorId, 'teacher')
      && isCanonicalNumericLearningRef(query.classRef, 'class')
      && typeof query.context?.requestId === 'string'
      && query.context.requestId.trim().length > 0
      && typeof query.context.correlationId === 'string'
      && query.context.correlationId.trim().length > 0
      && typeof query.context.occurredAt === 'string'
      && Number.isFinite(Date.parse(query.context.occurredAt))
      && new Date(Date.parse(query.context.occurredAt)).toISOString() === query.context.occurredAt
  }

  private async record(
    query: TeachingReviewRosterCaptureQuery,
    decision: 'allow' | 'deny',
    outcome: 'allowed' | 'forbidden' | 'invalid_state' | 'dependency_failure',
    reasonCode: 'authorized' | 'not_head_teacher' | 'invalid_relation' | 'dependency_failure',
    learnerRefs: string[],
    rosterRevision?: string,
  ): Promise<string> {
    try {
      return await this.audit.record({
        actorRef: query.actor.actorId,
        actorRole: 'teacher',
        operation: 'capture_authorized_class_roster',
        capability: 'teacher_class_context.read',
        context: query.context,
        decision,
        outcome,
        reasonCode,
        classRef: query.classRef,
        learnerRefs,
        ...(rosterRevision ? { rosterRevision } : {}),
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', '班级复盘名单审计暂时不可用')
    }
  }
}
