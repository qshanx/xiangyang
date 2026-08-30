import type { LearningEvidence } from '../../../evidence/public/v1'
import { LearningCoreError, type ReinforcementCycleScheduleOutcome, type ScheduleReinforcementPracticeCommand, type ScheduleReinforcementRetestCommand } from '../../../public/v1'
import type { ReinforcementCycleSchedulerProcessor } from '../../../implementation/intervention-ports'
import type { LearningCalendarPolicy } from '../../../plan/public/v1'

type Store = {
  $transaction<T>(work: (tx: Store) => Promise<T>): Promise<T>
  questionSelectionDecision: { findUnique(args: unknown): Promise<{ id: number } | null> }
  chapter: { findUnique(args: unknown): Promise<{ title: string } | null> }
  studyTasksDaily: { findFirst(args: unknown): Promise<{ id: number; status: string } | null>; create(args: unknown): Promise<{ id: number; status: string }>; update(args: unknown): Promise<unknown> }
}

/** One transaction owns each task plus its schedule receipt; no cycle table is needed. */
export class PrismaReinforcementCycleSchedulerProcessor implements ReinforcementCycleSchedulerProcessor {
  constructor(private readonly store: Store, private readonly evidence: LearningEvidence, private readonly bindEvidence: (tx: unknown) => LearningEvidence, private readonly calendar: LearningCalendarPolicy) {}

  async schedulePractice(command: ScheduleReinforcementPracticeCommand): Promise<ReinforcementCycleScheduleOutcome> {
    return this.store.$transaction(async tx => {
      const learnerRef = requireStudentRef(command.learnerRef)
      const selectionId = await this.selectionId(tx, command.selectionRef)
      const existing = await tx.studyTasksDaily.findFirst({ where: { userId: Number(learnerRef.slice(8)), sourceType: 'reinforcement_practice', sourceId: selectionId } })
      if (existing) return { taskRef: `daily-task:${existing.id}`, replayed: true }
      const local = await this.calendar.localDate({ learnerRef, occurredAt: command.context.occurredAt })
      const task = await tx.studyTasksDaily.create({ data: { userId: Number(learnerRef.slice(8)), taskType: 'practice', sourceType: 'reinforcement_practice', sourceId: selectionId, title: '五题强化练习', description: '完成五道强化题后将安排独立复测。', status: 'pending', taskDate: new Date(command.context.occurredAt), learningLocalDate: local.localDate, learningTimezone: local.timezone } })
      return { taskRef: `daily-task:${task.id}`, replayed: false }
    })
  }

  async scheduleRetest(command: ScheduleReinforcementRetestCommand): Promise<ReinforcementCycleScheduleOutcome> {
    return this.store.$transaction(async tx => {
      const learnerRef = requireStudentRef(command.learnerRef)
      const selectionId = await this.selectionId(tx, command.selectionRef)
      const practiceId = Number(command.practiceTaskRef.slice('daily-task:'.length))
      if (!Number.isSafeInteger(practiceId) || practiceId < 1) throw new LearningCoreError('invalid_command', '强化练习任务引用无效')
      const practice = await tx.studyTasksDaily.findFirst({ where: { id: practiceId, userId: Number(learnerRef.slice(8)), sourceType: 'reinforcement_practice', sourceId: selectionId } })
      if (!practice || practice.status !== 'pending') throw new LearningCoreError('invalid_state', '强化练习任务状态无效')
      const accepted = (await this.bindEvidence(tx).query({ learnerRef: command.learnerRef, evidenceRefs: [command.practiceEvidenceRef], behaviorTypes: ['reinforcement_practice_submitted'], limit: 2 })).records[0]
      if (!accepted || accepted.evidenceRef !== command.practiceEvidenceRef || accepted.source.ref !== command.practiceTaskRef
        || accepted.contentRefs.length !== 1 || accepted.contentRefs[0] !== command.lessonRef
        || accepted.knowledgePointRefs.length !== 1 || accepted.knowledgePointRefs[0] !== command.knowledgePointRef
        || !('score' in accepted.result) || accepted.result.score !== 100 || !('correct' in accepted.result) || accepted.result.correct !== true
        || !accepted.evidence?.refs || accepted.evidence.refs.length !== 6 || accepted.evidence.refs[0] !== command.selectionRef) throw new LearningCoreError('invalid_state', '强化练习事实无效')
      const occurrence = new Date(accepted.occurredAt); const earliest = new Date(occurrence); const latest = new Date(occurrence)
      earliest.setUTCDate(earliest.getUTCDate() + 3); latest.setUTCDate(latest.getUTCDate() + 7)
      earliest.setUTCHours(0, 0, 0, 0); latest.setUTCHours(23, 59, 59, 999)
      const existing = await tx.studyTasksDaily.findFirst({ where: { userId: Number(learnerRef.slice(8)), sourceType: 'reinforcement_retest', sourceId: selectionId, status: 'pending' } })
      const local = await this.calendar.localDate({ learnerRef, occurredAt: earliest.toISOString() })
      const task = existing || await tx.studyTasksDaily.create({ data: { userId: Number(learnerRef.slice(8)), taskType: 'review', sourceType: 'reinforcement_retest', sourceId: selectionId, title: '强化复测', description: '等待系统开放独立复测。', status: 'pending', taskDate: earliest, learningLocalDate: local.localDate, learningTimezone: local.timezone } })
      const evidence = this.bindEvidence(tx)
      const receipt = await evidence.record([{ idempotencyKey: command.context.idempotencyKey, learnerRef: command.learnerRef,
        behaviorType: 'retest_scheduled', source: { type: 'task', ref: `daily-task:${task.id}` }, contentRefs: [command.lessonRef], knowledgePointRefs: [command.knowledgePointRef], occurredAt: command.context.occurredAt,
        result: { status: 'completed', stateVersion: 1, earliestAt: earliest.toISOString(), latestAt: latest.toISOString() }, evidence: { refs: [command.practiceEvidenceRef, command.selectionRef, command.practiceTaskRef], summary: '五题强化完成，已安排独立复测' },
      }], { requestId: command.context.requestId, correlationId: command.context.correlationId, causationId: command.practiceEvidenceRef })
      if (receipt.results[0].status === 'conflict') throw new LearningCoreError('idempotency_conflict', '强化复测调度幂等键冲突')
      return { taskRef: `daily-task:${task.id}`, replayed: Boolean(existing), earliestAt: earliest.toISOString(), latestAt: latest.toISOString() }
    })
  }
  private async selectionId(store: Store, selectionRef: string) { const row = await store.questionSelectionDecision.findUnique({ where: { selectionRef }, select: { id: true } }); if (!row) throw new LearningCoreError('invalid_state', '强化题目快照不存在'); return row.id }
}

function requireStudentRef(value: string): `student:${number}` {
  if (!isStudentRef(value)) throw new LearningCoreError('invalid_command', '强化周期学生引用无效')
  return value
}

function isStudentRef(value: string): value is `student:${number}` {
  return /^student:[1-9]\d*$/.test(value)
}
