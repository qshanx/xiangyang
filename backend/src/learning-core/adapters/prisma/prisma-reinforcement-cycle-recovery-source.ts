import { createHash } from 'node:crypto'
import type { LearningEvidence, LearningEvidenceRecord } from '../../evidence/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import { decodePlanItemAction } from '../../plan/public/v1/plan-item-action'
import type { QuestionSelectionSnapshotReader } from '../../content/implementation/question-selection-snapshot-reader'
import type { ReinforcementCycleRecoverySource, RecoveredReinforcementCycle } from '../../implementation/reinforcement-cycle-recovery-source'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

type TaskRow = { id: number; userId: number; sourceType: string | null; sourceId: number | null; status: string }
type SelectionRow = { id: number; learnerId: number; businessKey: string; selectionRef: string }
type PlanRow = { id: number; materializedTaskId: number | null; action: unknown; planVersion: { learnerId: number; version: number } | null }
type Store = {
  studyTasksDaily: { findFirst(args: unknown): Promise<TaskRow | null>; findMany(args: unknown): Promise<TaskRow[]> }
  questionSelectionDecision: { findFirst(args: unknown): Promise<SelectionRow | null> }
  learningPlanItem: { findUnique(args: unknown): Promise<PlanRow | null> }
}

/**
 * Reconstructs the one persisted 5+3 cycle. It deliberately reads task/plan/evidence
 * ownership before handing safe snapshot text to LearningUnit.
 */
export class PrismaReinforcementCycleRecoverySource implements ReinforcementCycleRecoverySource {
  constructor(
    private readonly store: Store,
    private readonly evidence: LearningEvidence,
    private readonly snapshots: QuestionSelectionSnapshotReader,
  ) {}

  async recover(input: { learnerRef: string; taskRef: string; occurredAt: string }): Promise<RecoveredReinforcementCycle> {
    const learnerId = requireRef(input.learnerRef, 'student')
    const taskId = requireRef(input.taskRef, 'daily-task')
    if (!Number.isFinite(Date.parse(input.occurredAt))) throw new LearningCoreError('invalid_command', '强化任务恢复时间无效')
    const task = await this.store.studyTasksDaily.findFirst({
      where: { id: taskId, userId: learnerId, sourceType: { in: ['reinforcement_practice', 'reinforcement_retest'] } },
      select: { id: true, userId: true, sourceType: true, sourceId: true, status: true },
    })
    if (!task) throw new LearningCoreError('not_found', '强化任务不存在或不可读取')
    if (!task.sourceId || (task.sourceType !== 'reinforcement_practice' && task.sourceType !== 'reinforcement_retest')) invalid()
    const selection = await this.store.questionSelectionDecision.findFirst({
      where: { id: task.sourceId, learnerId }, select: { id: true, learnerId: true, businessKey: true, selectionRef: true },
    })
    if (!selection || selection.id !== task.sourceId || selection.learnerId !== learnerId) invalid()
    const itemId = planItemId(selection.businessKey)
    if (itemId === null) invalid()
    const plan = await this.store.learningPlanItem.findUnique({
      where: { id: itemId }, select: { id: true, materializedTaskId: true, action: true, planVersion: { select: { learnerId: true, version: true } } },
    })
    if (!plan || !plan.planVersion || plan.planVersion.learnerId !== learnerId) invalid()
    const action = decodePlanItemAction(plan.action)
    const target = action?.target
    if (!target || target.kind !== 'reinforcement_practice') invalid()
    const siblings = await this.store.studyTasksDaily.findMany({
      where: { userId: learnerId, sourceId: selection.id, sourceType: { in: ['reinforcement_practice', 'reinforcement_retest'] } },
      select: { id: true, userId: true, sourceType: true, sourceId: true, status: true },
    })
    const practices = siblings.filter(row => row.sourceType === 'reinforcement_practice')
    const retests = siblings.filter(row => row.sourceType === 'reinforcement_retest')
    if (practices.length !== 1 || retests.length > 1) invalid()
    const practice = practices[0]
    if (plan.materializedTaskId !== practice.id || (task.sourceType === 'reinforcement_practice' && task.id !== practice.id)) invalid()
    const retest = retests[0]
    if (task.sourceType === 'reinforcement_retest' && (!retest || task.id !== retest.id)) invalid()
    if (![practice.status, ...(retest ? [retest.status] : [])].every(status => status === 'pending' || status === 'completed')) invalid()
    const snapshot = await this.snapshots.read({ learnerRef: input.learnerRef, selectionRef: selection.selectionRef })
    if (snapshot.items.length !== 8 || new Set(snapshot.items.map(item => item.questionRef)).size !== 8
      || snapshot.items.some(item => item.chapterRef !== target.chapterRef || item.primaryKnowledgePointRef !== target.knowledgePointRef)) invalid()
    const practiceEvidence = await this.oneEvidence(input.learnerRef, 'reinforcement_practice_submitted', `daily-task:${practice.id}`)
    if (!practiceEvidence) {
      if (retest || practice.status !== 'pending') invalid()
      return this.recovered(task, practice, undefined, selection, target, snapshot, 'first_five')
    }
    this.assertPracticeEvidence(practiceEvidence, selection.selectionRef, practice, target, snapshot.items.slice(0, 5).map(item => item.questionRef))
    if (!retest) return this.recovered(task, practice, undefined, selection, target, snapshot, 'awaiting_recheck', { practiceEvidence })
    const schedule = await this.oneEvidence(input.learnerRef, 'retest_scheduled', `daily-task:${retest.id}`)
    if (!schedule) invalid()
    this.assertSchedule(schedule, practiceEvidence, selection.selectionRef, practice, retest, target)
    const recheck = await this.oneEvidence(input.learnerRef, 'reinforcement_recheck_submitted', `daily-task:${retest.id}`)
    if (recheck) {
      const correct = this.assertRecheck(recheck, schedule, selection.selectionRef, practice, retest, target, snapshot.items.slice(5).map(item => item.questionRef))
      this.assertWindow(recheck.occurredAt, schedule)
      return this.recovered(task, practice, retest, selection, target, snapshot,
        practice.status === 'completed' && retest.status === 'completed' ? 'completed' : 'completion_recovery',
        { practiceEvidence, schedule, recheck, recheckCorrect: correct })
    }
    if (task.sourceType !== 'reinforcement_retest' || retest.status !== 'pending' || practice.status !== 'pending') {
      return this.recovered(task, practice, retest, selection, target, snapshot, 'awaiting_recheck', { practiceEvidence, schedule })
    }
    this.assertWindow(input.occurredAt, schedule)
    return this.recovered(task, practice, retest, selection, target, snapshot, 'last_three', { practiceEvidence, schedule })
  }

  private recovered(task: TaskRow, practice: TaskRow, retest: TaskRow | undefined, selection: SelectionRow, target: { lessonRef: string; chapterRef: string; knowledgePointRef: string }, snapshot: { policyVersion: 'reviewed-question-selection.v1'; items: RecoveredReinforcementCycle['items'] }, stage: RecoveredReinforcementCycle['stage'], evidence: { practiceEvidence?: LearningEvidenceRecord; schedule?: LearningEvidenceRecord; recheck?: LearningEvidenceRecord; recheckCorrect?: number } = {}): RecoveredReinforcementCycle {
    return { taskRef: `daily-task:${task.id}`, practiceTaskRef: `daily-task:${practice.id}`,
      ...(retest ? { retestTaskRef: `daily-task:${retest.id}` } : {}), selectionRef: selection.selectionRef,
      selectionBusinessKey: selection.businessKey, lessonRef: target.lessonRef, chapterRef: target.chapterRef,
      knowledgePointRef: target.knowledgePointRef, sourceRevision: recoveryRevision({ task, practice, retest, selection, target, snapshot, stage, evidence }), stage, items: snapshot.items,
      ...(evidence.practiceEvidence ? { practiceEvidenceRef: evidence.practiceEvidence.evidenceRef } : {}),
      ...(evidence.schedule ? { scheduleEvidenceRef: evidence.schedule.evidenceRef } : {}),
      ...(evidence.recheck ? { recheckEvidenceRef: evidence.recheck.evidenceRef } : {}),
      ...(evidence.recheckCorrect !== undefined ? { recheckCorrect: evidence.recheckCorrect } : {}) }
  }

  private async oneEvidence(learnerRef: string, behaviorType: 'reinforcement_practice_submitted' | 'retest_scheduled' | 'reinforcement_recheck_submitted', sourceRef: string): Promise<LearningEvidenceRecord | undefined> {
    const records = (await this.evidence.query({ learnerRef, behaviorTypes: [behaviorType], sourceRef, limit: 3 })).records
    if (records.length > 1) invalid()
    return records[0]
  }

  private assertPracticeEvidence(record: LearningEvidenceRecord, selectionRef: string, practice: TaskRow, target: { lessonRef: string; knowledgePointRef: string }, questionRefs: string[]) {
    if (record.behaviorType !== 'reinforcement_practice_submitted' || record.source.type !== 'reinforcement_cycle' || record.source.ref !== `daily-task:${practice.id}`
      || !completedPerfect(record) || !sameDistinctRefs(record.contentRefs, [target.lessonRef]) || !sameDistinctRefs(record.knowledgePointRefs, [target.knowledgePointRef])
      || !sameDistinctRefs(record.evidence?.refs || [], [selectionRef, ...questionRefs])) invalid()
  }
  private assertSchedule(record: LearningEvidenceRecord, practice: LearningEvidenceRecord, selectionRef: string, practiceTask: TaskRow, retest: TaskRow, target: { lessonRef: string; knowledgePointRef: string }) {
    if (record.behaviorType !== 'retest_scheduled' || record.source.type !== 'task' || record.source.ref !== `daily-task:${retest.id}`
      || record.causationId !== practice.evidenceRef || record.correlationId !== practice.correlationId || !sameDistinctRefs(record.contentRefs, [target.lessonRef])
      || !sameDistinctRefs(record.knowledgePointRefs, [target.knowledgePointRef])
      || !sameDistinctRefs(record.evidence?.refs || [], [practice.evidenceRef, selectionRef, `daily-task:${practiceTask.id}`])
      || !validWindow(record)) invalid()
  }
  private assertRecheck(record: LearningEvidenceRecord, schedule: LearningEvidenceRecord, selectionRef: string, practice: TaskRow, retest: TaskRow, target: { lessonRef: string; knowledgePointRef: string }, questionRefs: string[]): number {
    const correct = recheckCorrectCount(record)
    if (record.behaviorType !== 'reinforcement_recheck_submitted' || record.source.type !== 'reinforcement_cycle' || record.source.ref !== `daily-task:${retest.id}`
      || record.causationId !== schedule.evidenceRef || record.correlationId !== schedule.correlationId
      || !sameDistinctRefs(record.contentRefs, [target.lessonRef]) || !sameDistinctRefs(record.knowledgePointRefs, [target.knowledgePointRef])
      || !sameDistinctRefs(record.evidence?.refs || [], [selectionRef, `daily-task:${practice.id}`, ...questionRefs])) invalid()
    return correct
  }
  private assertWindow(occurredAt: string, schedule: LearningEvidenceRecord) {
    if (!validWindow(schedule) || Date.parse(occurredAt) < Date.parse(schedule.result.earliestAt)
      || Date.parse(occurredAt) > Date.parse(schedule.result.latestAt)) {
      throw new LearningCoreError('invalid_state', '强化复测只能在第 3 至第 7 天读取或提交')
    }
  }
}

function requireRef(value: string, prefix: string): number { const id = readCanonicalNumericLearningRef(value, prefix); if (id === null) throw new LearningCoreError('invalid_command', '强化任务引用无效'); return id }
function planItemId(value: string): number | null { const matched = /^plan-item:([1-9]\d*)$/.exec(value); const id = Number(matched?.[1]); return Number.isSafeInteger(id) ? id : null }
function sameDistinctRefs(left: string[], right: string[]) { return left.length === right.length && new Set(left).size === left.length && left.every(item => right.includes(item)) }
function completedPerfect(record: LearningEvidenceRecord) { return record.result.status === 'completed' && 'score' in record.result && record.result.score === 100 && 'correct' in record.result && record.result.correct === true }
function recheckCorrectCount(record: LearningEvidenceRecord): number {
  if (record.result.status !== 'completed' || !('score' in record.result) || !('correct' in record.result) || typeof record.result.score !== 'number' || typeof record.result.correct !== 'boolean') invalid()
  const correct = new Map([[0, 0], [33, 1], [67, 2], [100, 3]]).get(record.result.score)
  if (correct === undefined || record.result.correct !== (correct === 3)) invalid()
  return correct
}
function validWindow(record: LearningEvidenceRecord): record is LearningEvidenceRecord & { result: { status: 'completed'; earliestAt: string; latestAt: string } } { return record.result.status === 'completed' && 'earliestAt' in record.result && 'latestAt' in record.result && typeof record.result.earliestAt === 'string' && typeof record.result.latestAt === 'string' && Number.isFinite(Date.parse(record.result.earliestAt)) && Number.isFinite(Date.parse(record.result.latestAt)) && Date.parse(record.result.earliestAt) <= Date.parse(record.result.latestAt) }
function recoveryRevision(input: { task: TaskRow; practice: TaskRow; retest?: TaskRow; selection: SelectionRow; target: { lessonRef: string; chapterRef: string; knowledgePointRef: string }; snapshot: { policyVersion: string }; stage: RecoveredReinforcementCycle['stage']; evidence: { practiceEvidence?: LearningEvidenceRecord; schedule?: LearningEvidenceRecord; recheck?: LearningEvidenceRecord } }): string {
  const evidenceFingerprint = (record?: LearningEvidenceRecord) => record && ({
    evidenceRef: record.evidenceRef, occurredAt: record.occurredAt, correlationId: record.correlationId, causationId: record.causationId,
    source: record.source, result: record.result, refs: record.evidence?.refs || [],
  })
  const stable = { task: { ref: `daily-task:${input.task.id}`, sourceType: input.task.sourceType, status: input.task.status }, practice: { ref: `daily-task:${input.practice.id}`, status: input.practice.status }, retest: input.retest && { ref: `daily-task:${input.retest.id}`, status: input.retest.status }, selectionRef: input.selection.selectionRef, businessKey: input.selection.businessKey, target: input.target, policyVersion: input.snapshot.policyVersion, stage: input.stage, evidence: { practice: evidenceFingerprint(input.evidence.practiceEvidence), schedule: evidenceFingerprint(input.evidence.schedule), recheck: evidenceFingerprint(input.evidence.recheck) } }
  return `targeted-practice.v1:${createHash('sha256').update(JSON.stringify(stable)).digest('hex')}`
}
function invalid(): never { throw new LearningCoreError('invalid_state', '强化任务恢复链不完整') }
