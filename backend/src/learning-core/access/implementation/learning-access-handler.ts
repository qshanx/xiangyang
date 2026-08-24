import type {
  AuthorizationDecision,
  AuthorizationQuery,
  InstructorTeachingScope,
  LearningAccess,
} from '../public/v1'
import {
  LearningAccessInvalidRequestError,
  LearningAccessUnavailableError,
} from '../public/v1'
import type {
  LearningAccessAudit,
  UnauditedAuthorizationDecision,
} from './learning-access-audit'
import type { LearningAccessRelations } from './learning-access-relations'

export class LearningAccessHandler implements LearningAccess {
  constructor(
    private readonly relations: LearningAccessRelations,
    private readonly audit: LearningAccessAudit,
  ) {}

  async authorize(query: AuthorizationQuery): Promise<AuthorizationDecision> {
    this.assertValidQuery(query)
    try {
      const relation = await this.relations.inspect(query.actor.actorId, query.learnerRef)
      const decision = this.decide(query, relation)
      const auditRef = await this.audit.record({ query, decision })
      return { ...decision, auditRef } as AuthorizationDecision
    } catch {
      throw new LearningAccessUnavailableError()
    }
  }

  private assertValidQuery(query: AuthorizationQuery): void {
    if (
      query.capability !== 'learner_insight.read'
      || !this.isCanonicalRef(query.actor.actorId, query.actor.role)
      || !this.isCanonicalRef(query.learnerRef, 'student')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningAccessInvalidRequestError()
    }
  }

  private decide(
    query: AuthorizationQuery,
    relation: Awaited<ReturnType<LearningAccessRelations['inspect']>>,
  ): UnauditedAuthorizationDecision {
    const validActor = relation.actorActive
      && relation.actorRoles.includes(query.actor.role)
    if (
      validActor
      && relation.learnerActive
      && query.actor.role === 'student'
      && query.actor.actorId === query.learnerRef
    ) {
      return {
        decision: 'allow',
        reason: 'self',
        capability: query.capability,
        learnerRef: query.learnerRef,
        projectionScope: 'learner_full',
      }
    }
    if (
      validActor
      && relation.learnerActive
      && query.actor.role === 'parent'
      && relation.guardianLinked
    ) {
      return {
        decision: 'allow',
        reason: 'guardian_binding',
        capability: query.capability,
        learnerRef: query.learnerRef,
        projectionScope: 'guardian_summary',
      }
    }
    const teachingAssignments: InstructorTeachingScope['assignments'] = []
    for (const assignment of relation.instructorAssignments) {
      if (!this.isCanonicalRef(assignment.classRef, 'class')) continue
      if (assignment.assignmentRole === 'head_teacher') {
        teachingAssignments.push({
          classRef: assignment.classRef,
          coverage: 'class_summary',
        })
        continue
      }
      const subjectRefs = [...new Set(assignment.subjectRefs)]
        .filter(subjectRef => this.isCanonicalRef(subjectRef, 'subject'))
        .sort()
      if (subjectRefs.length === 0) continue
      teachingAssignments.push({
        classRef: assignment.classRef,
        coverage: 'subject_summary',
        subjectRefs,
      })
    }
    if (
      validActor
      && relation.learnerActive
      && query.actor.role === 'teacher'
      && teachingAssignments.length > 0
    ) {
      return {
        decision: 'allow',
        reason: 'teaching_assignment',
        capability: query.capability,
        learnerRef: query.learnerRef,
        projectionScope: 'instructor_summary',
        teachingScope: {
          assignments: teachingAssignments,
          fieldPolicy: 'learning_summary_without_private_content',
        },
      }
    }
    return {
      decision: 'deny',
      reason: 'not_authorized',
      capability: query.capability,
      learnerRef: query.learnerRef,
    }
  }

  private isCanonicalRef(ref: string, prefix: string): boolean {
    return new RegExp(`^${prefix}:[1-9]\\d*$`).test(ref)
  }

  private isCanonicalUtcInstant(value: string): boolean {
    const timestamp = Date.parse(value)
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
  }
}
