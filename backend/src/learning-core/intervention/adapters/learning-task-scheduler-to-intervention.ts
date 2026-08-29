import { createHash } from 'node:crypto'
import type { LearningEvidence } from '../../evidence/public/v1'
import { LearningCoreError, type Intervention } from '../../public/v1'
import type { LearningTaskScheduler } from '../../implementation/ports'

/**
 * Compatibility bridge for TeachbackHandler.  It deliberately discards the
 * caller-provided dueAt: Intervention derives the only allowed retest window
 * from the accepted evidence chain.
 */
export class InterventionLearningTaskScheduler implements LearningTaskScheduler {
  constructor(
    private readonly intervention: Intervention,
    private readonly evidence: LearningEvidence,
  ) {}

  async schedule(request: Parameters<LearningTaskScheduler['schedule']>[0]) {
    if (request.type !== 'spaced_retest') {
      throw new LearningCoreError('invalid_command', '不支持的学习任务调度类型')
    }
    const teachback = await this.evidence.query({
      learnerRef: request.learnerRef,
      evidenceRefs: [request.cycleRef],
      behaviorTypes: ['teachback_submitted'],
      limit: 2,
    })
    const record = teachback.records[0]
    if (!record || teachback.records.length !== 1 || record.evidenceRef !== request.cycleRef
      || record.behaviorType !== 'teachback_submitted' || !record.causationId) {
      throw new LearningCoreError('invalid_state', '复测调度缺少已接受的费曼因果链')
    }
    const outcome = await this.intervention.dispatch({
      type: 'schedule_spaced_retest',
      actor: { role: 'student', actorId: request.learnerRef },
      context: {
        requestId: `spaced-retest:${this.hash(request.cycleRef)}`,
        idempotencyKey: this.scheduleKey(record.idempotencyKey),
        correlationId: record.correlationId,
        causationId: request.cycleRef,
        occurredAt: record.occurredAt,
      },
      learnerRef: request.learnerRef,
      lessonRef: request.unitRef,
      knowledgePointRefs: record.knowledgePointRefs,
      microAssessmentRef: record.causationId,
      teachbackRef: request.cycleRef,
    })
    return { taskRef: outcome.taskRef, dueAt: outcome.earliestAt }
  }

  private scheduleKey(teachbackIdempotencyKey: string) {
    return `spaced-retest-scheduled:${this.hash(teachbackIdempotencyKey)}`
  }

  private hash(value: string) {
    return createHash('sha256').update(value).digest('hex')
  }
}
