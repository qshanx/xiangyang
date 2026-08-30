import { createHash } from 'node:crypto'
import type { LearningEvidence, LearningEvidenceRecord } from '../../../evidence/public/v1'
import { LearningCoreError, type ScheduleSpacedRetestCommand, type SpacedRetestScheduleOutcome } from '../../../public/v1'
import type { SpacedRetestSchedulerProcessor } from '../../../implementation/intervention-ports'
import { requireCanonicalNumericLearningRef } from '../../../implementation/require-command-learning-ref'
import type { LearningCalendarPolicy } from '../../../plan/public/v1'

type RetestTask = {
  id: number
  taskDate: Date | string
  title: string
  description: string | null
  status: string
  learningLocalDate: string
  learningTimezone: string
}

type Store = {
  $transaction<T>(work: (transaction: Store) => Promise<T>): Promise<T>
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<unknown>
  chapter: { findUnique(args: unknown): Promise<{ id: number; title: string } | null> }
  studyTasksDaily: {
    findMany(args: unknown): Promise<RetestTask[]>
    create(args: unknown): Promise<RetestTask>
  }
}

type BindEvidenceTransaction = (transaction: unknown) => LearningEvidence

/**
 * The existing task table already stores the cycle identity in sourceType/sourceId.
 * This processor locks that identity and records the schedule receipt in the same
 * transaction, so a retry can complete either half without a second task writer.
 */
export class PrismaSpacedRetestSchedulerProcessor implements SpacedRetestSchedulerProcessor {
  constructor(
    private readonly store: Store,
    private readonly evidence: LearningEvidence,
    private readonly bindEvidenceTransaction: BindEvidenceTransaction,
    private readonly calendarPolicy: LearningCalendarPolicy,
  ) {}

  async schedule(command: ScheduleSpacedRetestCommand): Promise<SpacedRetestScheduleOutcome> {
    try {
      return await this.store.$transaction(async transaction => {
        const learnerRef = requireStudentRef(command.learnerRef)
        const learnerId = requireCanonicalNumericLearningRef(learnerRef, 'student')
        const teachbackId = requireCanonicalNumericLearningRef(command.teachbackRef, 'learning-evidence')
        await transaction.$executeRawUnsafe('SELECT pg_advisory_xact_lock($1, $2)', 20260830, teachbackId)
        const evidence = this.bindEvidenceTransaction(transaction)
        const causal = await this.assertAcceptedCycle(evidence, command)
        const window = this.window(causal.teachback.occurredAt)
        const localSchedule = await this.calendarPolicy.localDate({
          learnerRef,
          occurredAt: window.earliestAt,
        })
        const lessonId = requireCanonicalNumericLearningRef(command.lessonRef, 'lesson')
        const lesson = await transaction.chapter.findUnique({ where: { id: lessonId }, select: { id: true, title: true } })
        if (!lesson) throw new LearningCoreError('not_found', '复测课时不存在')

        const title = `复测：${lesson.title}`
        const description = '系统根据本轮初步掌握结果自动安排，请完成复测以确认稳定掌握。'
        const existing = await transaction.studyTasksDaily.findMany({
          where: { userId: learnerId, sourceType: 'spaced_retest', sourceId: teachbackId },
          orderBy: { id: 'asc' },
          take: 2,
        })
        if (existing.length > 1) throw new LearningCoreError('invalid_state', '复测周期存在多个任务')
        const task = existing[0] || await transaction.studyTasksDaily.create({
          data: {
            userId: learnerId,
            taskType: 'review',
            sourceType: 'spaced_retest',
            sourceId: teachbackId,
            title,
            description,
            status: 'pending',
            taskDate: new Date(window.earliestAt),
            learningLocalDate: localSchedule.localDate,
            learningTimezone: localSchedule.timezone,
          },
        })
        if (
          new Date(task.taskDate).toISOString() !== window.earliestAt
          || task.title !== title
          || task.description !== description
          || task.learningLocalDate !== localSchedule.localDate
          || task.learningTimezone !== localSchedule.timezone
        ) {
          throw new LearningCoreError('invalid_state', '复测周期任务与已接受事实不一致')
        }

        const receipt = await evidence.record([{
          idempotencyKey: command.context.idempotencyKey,
          learnerRef: command.learnerRef,
          behaviorType: 'retest_scheduled',
          source: { type: 'task', ref: `daily-task:${task.id}` },
          contentRefs: [command.lessonRef],
          knowledgePointRefs: [],
          occurredAt: causal.teachback.occurredAt,
          result: { status: 'completed', stateVersion: 2, earliestAt: window.earliestAt, latestAt: window.latestAt },
          evidence: { refs: [command.teachbackRef], summary: '初步掌握已绑定间隔复测任务' },
        }], {
          requestId: command.context.requestId,
          correlationId: causal.teachback.correlationId,
          causationId: command.teachbackRef,
        })
        if (receipt.results[0].status === 'conflict') {
          throw new LearningCoreError('idempotency_conflict', '复测任务调度幂等键与已有记录冲突')
        }
        return {
          kind: 'spaced_retest_scheduled',
          taskRef: `daily-task:${task.id}`,
          cycleRef: command.teachbackRef,
          earliestAt: window.earliestAt,
          latestAt: window.latestAt,
          created: !existing[0],
          recovered: Boolean(existing[0]),
        }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if ((error as { code?: string }).code === 'P2002') {
        throw new LearningCoreError('dependency_unavailable', '复测任务并发调度暂时不可用')
      }
      throw new LearningCoreError('dependency_unavailable', '复测任务暂时无法安排')
    }
  }

  private async assertAcceptedCycle(evidence: LearningEvidence, command: ScheduleSpacedRetestCommand) {
    const teachback = await this.one(evidence, command.learnerRef, command.teachbackRef, 'teachback_submitted')
    const micro = await this.one(evidence, command.learnerRef, command.microAssessmentRef, 'practice_submitted')
    const sameKnowledgePoints = this.sameRefs(command.knowledgePointRefs, teachback.knowledgePointRefs)
      && this.sameRefs(command.knowledgePointRefs, micro.knowledgePointRefs)
    const questionRefs = micro.evidence?.refs || []
    if (
      !this.isPerfect(teachback)
      || !this.isPerfect(micro)
      || !teachback.contentRefs.includes(command.lessonRef) || !micro.contentRefs.includes(command.lessonRef)
      || teachback.causationId !== command.microAssessmentRef
      || teachback.correlationId !== micro.correlationId
      || !sameKnowledgePoints
      || questionRefs.length !== 3 || new Set(questionRefs).size !== 3
      || !questionRefs.every(ref => /^question:[1-9]\d*$/.test(ref))
      || command.context.correlationId !== teachback.correlationId
      || command.context.causationId !== command.teachbackRef
      || command.context.idempotencyKey !== this.scheduleKey(teachback.idempotencyKey)
    ) {
      throw new LearningCoreError('invalid_state', '复测调度缺少已接受的微测与费曼因果链')
    }
    return { teachback, micro }
  }

  private async one(
    evidence: LearningEvidence,
    learnerRef: string,
    evidenceRef: string,
    behaviorType: 'teachback_submitted' | 'practice_submitted',
  ): Promise<LearningEvidenceRecord> {
    const result = await evidence.query({ learnerRef, evidenceRefs: [evidenceRef], behaviorTypes: [behaviorType], limit: 2 })
    const record = result.records[0]
    if (!record || result.records.length !== 1 || record.evidenceRef !== evidenceRef || record.behaviorType !== behaviorType) {
      throw new LearningCoreError('invalid_state', '复测调度因果事实不可用')
    }
    return record
  }

  private window(occurredAt: string) {
    const earliest = new Date(occurredAt)
    const latest = new Date(occurredAt)
    earliest.setUTCHours(0, 0, 0, 0)
    latest.setUTCHours(23, 59, 59, 999)
    earliest.setUTCDate(earliest.getUTCDate() + 3)
    latest.setUTCDate(latest.getUTCDate() + 7)
    return { earliestAt: earliest.toISOString(), latestAt: latest.toISOString() }
  }

  private scheduleKey(teachbackIdempotencyKey: string) {
    return `spaced-retest-scheduled:${createHash('sha256').update(teachbackIdempotencyKey).digest('hex')}`
  }

  private sameRefs(left: string[], right: string[]) {
    return left.length === right.length && new Set(left).size === left.length && left.every(ref => right.includes(ref))
  }

  private isPerfect(record: LearningEvidenceRecord) {
    return record.result.status === 'completed'
      && 'correct' in record.result && record.result.correct === true
      && 'score' in record.result && record.result.score === 100
  }
}

function requireStudentRef(value: string): `student:${number}` {
  if (!isStudentRef(value)) throw new LearningCoreError('invalid_command', '复测学生引用无效')
  return value
}

function isStudentRef(value: string): value is `student:${number}` {
  return /^student:[1-9]\d*$/.test(value)
}
