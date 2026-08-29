import { createHash } from 'node:crypto'
import type { LearningEvidence, LearningEvidenceRecord } from '../../../evidence/public/v1'
import { LearningCoreError, type ScheduleSpacedRetestCommand, type SpacedRetestScheduleOutcome } from '../../../public/v1'
import type { SpacedRetestSchedulerProcessor } from '../../../implementation/intervention-ports'

/** Deterministic test adapter; production scheduling is Prisma-backed. */
export class InMemorySpacedRetestSchedulerProcessor implements SpacedRetestSchedulerProcessor {
  private readonly outcomes = new Map<string, SpacedRetestScheduleOutcome>()
  private nextTaskId = 1

  constructor(private readonly evidence: LearningEvidence) {}

  async schedule(command: ScheduleSpacedRetestCommand): Promise<SpacedRetestScheduleOutcome> {
    const existing = this.outcomes.get(command.teachbackRef)
    if (existing) return { ...existing, created: false, recovered: true }
    const teachback = await this.one(command.learnerRef, command.teachbackRef, 'teachback_submitted')
    const micro = await this.one(command.learnerRef, command.microAssessmentRef, 'practice_submitted')
    if (!this.isPerfect(teachback) || !this.isPerfect(micro)
      || teachback.causationId !== command.microAssessmentRef
      || teachback.correlationId !== micro.correlationId
      || command.context.correlationId !== teachback.correlationId
      || command.context.causationId !== command.teachbackRef
      || command.context.idempotencyKey !== this.scheduleKey(teachback.idempotencyKey)) {
      throw new LearningCoreError('invalid_state', '复测调度缺少已接受的微测与费曼因果链')
    }
    const earliest = new Date(teachback.occurredAt)
    const latest = new Date(teachback.occurredAt)
    earliest.setUTCHours(0, 0, 0, 0)
    latest.setUTCHours(23, 59, 59, 999)
    earliest.setUTCDate(earliest.getUTCDate() + 3)
    latest.setUTCDate(latest.getUTCDate() + 7)
    const outcome: SpacedRetestScheduleOutcome = {
      kind: 'spaced_retest_scheduled',
      taskRef: `daily-task:${this.nextTaskId++}`,
      cycleRef: command.teachbackRef,
      earliestAt: earliest.toISOString(),
      latestAt: latest.toISOString(),
      created: true,
      recovered: false,
    }
    this.outcomes.set(command.teachbackRef, outcome)
    return outcome
  }

  private async one(learnerRef: string, evidenceRef: string, behaviorType: 'teachback_submitted' | 'practice_submitted') {
    const result = await this.evidence.query({ learnerRef, evidenceRefs: [evidenceRef], behaviorTypes: [behaviorType], limit: 2 })
    const record = result.records[0]
    if (!record || result.records.length !== 1 || record.evidenceRef !== evidenceRef || record.behaviorType !== behaviorType) {
      throw new LearningCoreError('invalid_state', '复测调度因果事实不可用')
    }
    return record
  }

  private isPerfect(record: LearningEvidenceRecord) {
    return record.result.status === 'completed'
      && 'correct' in record.result && record.result.correct === true
      && 'score' in record.result && record.result.score === 100
  }

  private scheduleKey(teachbackIdempotencyKey: string) {
    return `spaced-retest-scheduled:${createHash('sha256').update(teachbackIdempotencyKey).digest('hex')}`
  }
}
