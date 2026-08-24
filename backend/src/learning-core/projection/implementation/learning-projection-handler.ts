import type { AuthorizationDecision, LearningAccess } from '../../access/public/v1'
import type { LearnerInsightReader, LearnerInsightSnapshot } from '../../insight/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  LearningProjection,
  LearningProjectionQuery,
  LearningProjectionResult,
} from '../public/v1'
import type { LearningProjectionFreshness } from './learning-projection-freshness'

export class LearningProjectionHandler implements LearningProjection {
  constructor(
    private readonly access: LearningAccess,
    private readonly insights: LearnerInsightReader,
    private readonly freshness: LearningProjectionFreshness,
  ) {}

  async read(query: LearningProjectionQuery): Promise<LearningProjectionResult> {
    this.assertValidQuery(query)
    const decision = await this.authorize(query)
    this.assertValidDecision(query, decision)
    if (decision.decision === 'deny') {
      throw new LearningCoreError('forbidden', 'Learner insight projection is not authorized')
    }
    try {
      const snapshot = await this.insights.snapshot({ learnerRef: query.learnerRef })
      const latestVersion = await this.freshness.latestVersion(query.learnerRef)
      this.assertValidSources(query.learnerRef, snapshot, latestVersion)
      const base = {
        view: 'learner_insight',
        learnerRef: snapshot.learnerRef,
        status: snapshot.status,
        sourceVersion: snapshot.sourceVersion,
        asOf: snapshot.asOf ?? null,
        correlationId: snapshot.correlationId ?? null,
        freshness: snapshot.sourceVersion === latestVersion ? 'current' : 'updating',
        accessAuditRef: decision.auditRef,
        activity: { ...snapshot.activity },
      } as const
      if (decision.projectionScope === 'guardian_summary') {
        return {
          ...base,
          scope: 'guardian_summary',
          knowledgePoints: snapshot.knowledgePoints.map(item => ({
            knowledgePointRef: item.knowledgePointRef,
            stage: item.stage,
            lastObservedAt: item.lastObservedAt,
          })),
        }
      }
      if (decision.projectionScope === 'instructor_summary') {
        return {
          ...base,
          scope: 'instructor_summary',
          knowledgePoints: snapshot.knowledgePoints.map(item => ({ ...item })),
          evidenceRefs: [...snapshot.recentEvidenceRefs],
          teachingScope: decision.teachingScope,
        }
      }
      return {
        ...base,
        scope: 'learner_full',
        knowledgePoints: snapshot.knowledgePoints.map(item => ({ ...item })),
        evidenceRefs: [...snapshot.recentEvidenceRefs],
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError(
        'dependency_unavailable',
        'Learner insight projection is unavailable',
      )
    }
  }

  private async authorize(query: LearningProjectionQuery) {
    try {
      return await this.access.authorize({
        actor: query.actor,
        capability: 'learner_insight.read',
        learnerRef: query.learnerRef,
        context: query.context,
      })
    } catch {
      throw new LearningCoreError(
        'dependency_unavailable',
        'Learner insight authorization is unavailable',
      )
    }
  }

  private assertValidQuery(query: LearningProjectionQuery): void {
    if (
      query.view !== 'learner_insight'
      || !this.isCanonicalRef(query.actor.actorId, query.actor.role)
      || !this.isCanonicalRef(query.learnerRef, 'student')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningCoreError('invalid_command', 'Learning projection query is invalid')
    }
  }

  private assertValidDecision(
    query: LearningProjectionQuery,
    decision: AuthorizationDecision,
  ): void {
    const unsupportedSubjectOnlyProjection = decision.decision === 'allow'
      && decision.projectionScope === 'instructor_summary'
      && !decision.teachingScope.assignments.some(
        assignment => assignment.coverage === 'class_summary',
      )
    if (
      decision.capability !== 'learner_insight.read'
      || decision.learnerRef !== query.learnerRef
      || !decision.auditRef.trim()
      || unsupportedSubjectOnlyProjection
    ) {
      throw new LearningCoreError(
        'dependency_unavailable',
        'Learner insight authorization result is inconsistent',
      )
    }
  }

  private assertValidSources(
    learnerRef: string,
    snapshot: LearnerInsightSnapshot,
    latestVersion: number,
  ): void {
    if (
      snapshot.learnerRef !== learnerRef
      || !Number.isInteger(snapshot.sourceVersion)
      || snapshot.sourceVersion < 0
      || !Number.isInteger(latestVersion)
      || latestVersion < snapshot.sourceVersion
    ) {
      throw new LearningCoreError(
        'dependency_unavailable',
        'Learner insight projection source is inconsistent',
      )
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
