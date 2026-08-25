import type { AuthorizationDecision, LearningAccess } from '../../access/public/v1'
import type { LearnerInsightReader, LearnerInsightSnapshot } from '../../insight/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  IndividualProjectionQuery,
  LearningProjection,
  LearningProjectionQuery,
  LearningProjectionResult,
  TeacherWorklistLearnerProjection,
  TeacherWorklistProjection,
  TeacherWorklistProjectionQuery,
} from '../public/v1'
import type { LearningProjectionFreshness } from './learning-projection-freshness'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export class LearningProjectionHandler implements LearningProjection {
  constructor(
    private readonly access: LearningAccess,
    private readonly insights: LearnerInsightReader,
    private readonly freshness: LearningProjectionFreshness,
  ) {}

  async read(query: LearningProjectionQuery): Promise<LearningProjectionResult> {
    if (query.view === 'teacher_worklist') return this.readTeacherWorklist(query)
    return this.readLearnerInsight(query)
  }

  private async readLearnerInsight(
    query: IndividualProjectionQuery,
  ): Promise<LearningProjectionResult> {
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

  private async readTeacherWorklist(
    query: TeacherWorklistProjectionQuery,
  ): Promise<TeacherWorklistProjection> {
    this.assertValidTeacherWorklistQuery(query)
    const roster = await this.readAuthorizedLearners(query)
    const classLearners = roster.learners.filter(learner => learner.assignments.some(
      assignment => assignment.classRef === query.classRef,
    ))
    if (classLearners.length === 0) {
      throw new LearningCoreError('forbidden', 'Teacher worklist is not authorized for this class')
    }
    const classNames = new Set<string>()
    for (const learner of classLearners) {
      if (
        !isCanonicalNumericLearningRef(learner.learnerRef, 'student')
        || !learner.displayName.trim()
      ) {
        throw new LearningCoreError('dependency_unavailable', 'Teacher worklist roster is inconsistent')
      }
      const assignment = learner.assignments.find(item => item.classRef === query.classRef)
      if (!assignment || !assignment.className.trim()) {
        throw new LearningCoreError('dependency_unavailable', 'Teacher worklist roster is inconsistent')
      }
      classNames.add(assignment.className.trim())
    }
    if (classNames.size !== 1) {
      throw new LearningCoreError('dependency_unavailable', 'Teacher worklist class is inconsistent')
    }
    try {
      const learners = await Promise.all(classLearners.map(async learner => {
        const [snapshot, latestVersion] = await Promise.all([
          this.insights.snapshot({ learnerRef: learner.learnerRef }),
          this.freshness.latestVersion(learner.learnerRef),
        ])
        return this.toTeacherWorklistLearner(learner, snapshot, latestVersion)
      }))
      return {
        view: 'teacher_worklist',
        scope: 'instructor_summary',
        classRef: query.classRef,
        className: [...classNames][0],
        accessAuditRef: roster.auditRef,
        learners: learners.sort((left, right) => (
          this.worklistPriority(left.attention) - this.worklistPriority(right.attention)
          || left.displayName.localeCompare(right.displayName, 'zh-Hans-CN')
          || left.learnerRef.localeCompare(right.learnerRef)
        )),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError(
        'dependency_unavailable',
        'Teacher worklist projection is unavailable',
      )
    }
  }

  private async readAuthorizedLearners(query: TeacherWorklistProjectionQuery) {
    try {
      const roster = await this.access.listAuthorizedLearners({
        actor: query.actor,
        capability: 'learner_insight.read',
        context: query.context,
      })
      if (!roster.auditRef.trim()) {
        throw new LearningCoreError('dependency_unavailable', 'Teacher worklist authorization is inconsistent')
      }
      return roster
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError(
        'dependency_unavailable',
        'Teacher worklist authorization is unavailable',
      )
    }
  }

  private async authorize(query: IndividualProjectionQuery) {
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

  private assertValidQuery(query: IndividualProjectionQuery): void {
    if (
      query.view !== 'learner_insight'
      || !isCanonicalNumericLearningRef(query.actor.actorId, query.actor.role)
      || !isCanonicalNumericLearningRef(query.learnerRef, 'student')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningCoreError('invalid_command', 'Learning projection query is invalid')
    }
  }

  private assertValidTeacherWorklistQuery(query: TeacherWorklistProjectionQuery): void {
    if (
      query.actor.role !== 'teacher'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'teacher')
      || !isCanonicalNumericLearningRef(query.classRef, 'class')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningCoreError('invalid_command', 'Teacher worklist projection query is invalid')
    }
  }

  private assertValidDecision(
    query: IndividualProjectionQuery,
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

  private toTeacherWorklistLearner(
    learner: { learnerRef: string; displayName: string },
    snapshot: LearnerInsightSnapshot,
    latestVersion: number,
  ): TeacherWorklistLearnerProjection {
    this.assertValidSources(learner.learnerRef, snapshot, latestVersion)
    if (
      (snapshot.status !== 'insufficient_data' && snapshot.status !== 'observed')
      || (snapshot.asOf !== undefined && !this.isCanonicalUtcInstant(snapshot.asOf))
    ) {
      throw new LearningCoreError('dependency_unavailable', 'Teacher worklist insight is inconsistent')
    }
    const stages = {
      needsReinforcement: 0,
      awaitingTeachback: 0,
      initialMastery: 0,
      stableMastery: 0,
    }
    for (const point of snapshot.knowledgePoints) {
      if (!isCanonicalNumericLearningRef(point.knowledgePointRef, 'knowledge-point')) {
        throw new LearningCoreError('dependency_unavailable', 'Teacher worklist insight is inconsistent')
      }
      if (point.stage === 'needs_reinforcement') stages.needsReinforcement += 1
      else if (point.stage === 'awaiting_teachback') stages.awaitingTeachback += 1
      else if (point.stage === 'initial_mastery') stages.initialMastery += 1
      else if (point.stage === 'stable_mastery') stages.stableMastery += 1
      else if (point.stage !== 'insufficient_data') {
        throw new LearningCoreError('dependency_unavailable', 'Teacher worklist insight is inconsistent')
      }
    }
    const attention = stages.needsReinforcement > 0
      ? 'needs_reinforcement' as const
      : stages.awaitingTeachback > 0
        ? 'awaiting_teachback' as const
        : snapshot.status === 'insufficient_data'
          ? 'insufficient_data' as const
          : 'none' as const
    return {
      learnerRef: learner.learnerRef,
      displayName: learner.displayName.trim(),
      attention,
      freshness: snapshot.sourceVersion === latestVersion ? 'current' : 'updating',
      asOf: snapshot.asOf ?? null,
      stages,
    }
  }

  private worklistPriority(attention: TeacherWorklistLearnerProjection['attention']): number {
    return ['needs_reinforcement', 'awaiting_teachback', 'insufficient_data', 'none']
      .indexOf(attention)
  }

  private isCanonicalUtcInstant(value: string): boolean {
    const timestamp = Date.parse(value)
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
  }
}
