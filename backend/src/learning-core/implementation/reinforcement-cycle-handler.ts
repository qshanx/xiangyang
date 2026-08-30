import { createHash } from 'node:crypto'
import type { QuestionSupply, ReviewedQuestionSelection } from '../content/public/v1'
import type { QuestionSelectionGrader } from '../content/implementation/question-selection-grader'
import type { LearningEvidence } from '../evidence/public/v1'
import type { Intervention } from '../public/v1'
import { LearningCoreError, type ReinforcementCycleOutcome, type ReinforcementCycleProjection, type ReinforcementRecheckOutcome, type StartReinforcementCycleCommand, type SubmitReinforcementCycleCommand } from '../public/v1'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'

type ReinforcementRecheckCommand = Omit<SubmitReinforcementCycleCommand, 'type'> & {
  type: 'submit_reinforcement_recheck'
  retestTaskRef: string
}

/**
 * #31-A owns only the five-question boundary.  The immutable question decision,
 * evidence receipt and daily-task state remain respectively in Content,
 * LearningEvidence and Intervention; this handler verifies their causal join.
 */
export class ReinforcementCycleHandler {
  constructor(
    private readonly questions: QuestionSupply,
    private readonly grader: QuestionSelectionGrader,
    private readonly evidence: LearningEvidence,
    private readonly intervention: Intervention,
  ) {}

  async start(command: StartReinforcementCycleCommand): Promise<ReinforcementCycleProjection> {
    this.validateBase(command)
    const selection = await this.selection(command)
    const task = await this.intervention.dispatch({
      type: 'schedule_reinforcement_practice', actor: command.actor, context: command.context,
      learnerRef: command.actor.actorId, lessonRef: command.lessonRef, knowledgePointRef: command.knowledgePointRef,
      selectionRef: selection.selectionRef,
    })
    return { taskRef: task.taskRef, replayed: task.replayed, selectionRef: selection.selectionRef, questions: selection.items.slice(0, 5).map(({ questionRef, type, stem, options }) => ({ questionRef, type, stem, options })) }
  }

  async submit(command: SubmitReinforcementCycleCommand): Promise<ReinforcementCycleOutcome> {
    this.validateBase(command)
    if (!isCanonicalNumericLearningRef(command.taskRef, 'daily-task') || command.responses.length !== 5
      || new Set(command.responses.map(item => item.questionRef)).size !== 5) throw new LearningCoreError('invalid_command', '强化练习必须提交固定五题')
    const selection = await this.selection(command)
    const refs = selection.items.slice(0, 5).map(item => item.questionRef)
    if (!this.same(refs, command.responses.map(item => item.questionRef))) throw new LearningCoreError('invalid_state', '强化练习题目与冻结快照不一致')
    const grades = await this.grader.grade({ selectionRef: selection.selectionRef, responses: command.responses })
    if (!this.same(refs, grades.map(item => item.questionRef)) || grades.some(item => !item.correct)) {
      throw new LearningCoreError('invalid_state', '五题强化尚未全部正确')
    }
    const receipt = await this.evidence.record([{
      idempotencyKey: command.context.idempotencyKey, learnerRef: command.actor.actorId,
      behaviorType: 'reinforcement_practice_submitted', source: { type: 'reinforcement_cycle', ref: command.taskRef },
      contentRefs: [command.lessonRef], knowledgePointRefs: [command.knowledgePointRef], occurredAt: command.context.occurredAt,
      result: { status: 'completed', score: 100, correct: true, stateVersion: 1 },
      evidence: { refs: [selection.selectionRef, ...refs], summary: '五题强化 5/5', inputHash: this.inputHash(command) },
    }], command.context)
    if (receipt.results[0].status === 'conflict') throw new LearningCoreError('idempotency_conflict', '强化练习幂等键与已有提交不一致')
    const scheduled = await this.intervention.dispatch({
      type: 'schedule_reinforcement_retest', actor: command.actor,
      context: { ...command.context, idempotencyKey: `reinforcement-retest:${command.context.idempotencyKey}`, causationId: receipt.results[0].evidenceRef },
      learnerRef: command.actor.actorId, lessonRef: command.lessonRef, knowledgePointRef: command.knowledgePointRef,
      practiceTaskRef: command.taskRef, selectionRef: selection.selectionRef, practiceEvidenceRef: receipt.results[0].evidenceRef,
    })
    if (!scheduled.earliestAt || !scheduled.latestAt) throw new LearningCoreError('dependency_unavailable', '强化复测调度结果不完整')
    return { taskRef: command.taskRef, selectionRef: selection.selectionRef, correct: 5, total: 5, retestTaskRef: scheduled.taskRef, earliestAt: scheduled.earliestAt, latestAt: scheduled.latestAt, evidenceRefs: [receipt.results[0].evidenceRef] }
  }
  async recheck(command: ReinforcementRecheckCommand): Promise<ReinforcementRecheckOutcome> {
    this.validateBase(command)
    if (!isCanonicalNumericLearningRef(command.retestTaskRef, 'daily-task') || command.responses.length !== 3 || new Set(command.responses.map(item => item.questionRef)).size !== 3) throw new LearningCoreError('invalid_command', '强化复测必须提交冻结后三题')
    const selection = await this.selection(command); const refs = selection.items.slice(5).map(item => item.questionRef)
    if (!this.same(refs, command.responses.map(item => item.questionRef))) throw new LearningCoreError('invalid_state', '强化复测题目与冻结快照不一致')
    const grades = await this.grader.grade({ selectionRef: selection.selectionRef, responses: command.responses }); if (!this.same(refs, grades.map(item => item.questionRef))) throw new LearningCoreError('dependency_unavailable', '强化复测判分结果与冻结题目不一致'); const correct = grades.filter(item => item.correct).length
    const receipt = await this.evidence.record([{ idempotencyKey: command.context.idempotencyKey, learnerRef: command.actor.actorId, behaviorType: 'reinforcement_recheck_submitted', source: { type: 'reinforcement_cycle', ref: command.retestTaskRef }, contentRefs: [command.lessonRef], knowledgePointRefs: [command.knowledgePointRef], occurredAt: command.context.occurredAt, result: { status: 'completed', score: Math.round(correct / 3 * 100), correct: correct === 3 }, evidence: { refs: [selection.selectionRef, command.taskRef, ...refs], summary: `强化复测 ${correct}/3` } }], command.context)
    if (receipt.results[0].status === 'conflict') throw new LearningCoreError('idempotency_conflict', '强化复测幂等键与已有提交不一致')
    await this.intervention.dispatch({ type: 'complete_task', actor: command.actor, taskRef: command.retestTaskRef, context: { ...command.context, idempotencyKey: `recheck-retest-complete:${command.context.idempotencyKey}`, causationId: receipt.results[0].evidenceRef } }); await this.intervention.dispatch({ type: 'complete_task', actor: command.actor, taskRef: command.taskRef, context: { ...command.context, idempotencyKey: `recheck-practice-complete:${command.context.idempotencyKey}`, causationId: receipt.results[0].evidenceRef } })
    return { taskRef: command.taskRef, retestTaskRef: command.retestTaskRef, selectionRef: selection.selectionRef, correct, state: correct === 3 ? 'awaiting_teachback' : 'needs_reinforcement', evidenceRefs: [receipt.results[0].evidenceRef] }
  }

  private async selection(command: StartReinforcementCycleCommand | SubmitReinforcementCycleCommand | ReinforcementRecheckCommand): Promise<ReviewedQuestionSelection> {
    const selected = await this.questions.select({ requesterRef: command.actor.actorId, learnerRef: command.actor.actorId,
      chapterRef: command.chapterRef, knowledgePointRef: command.knowledgePointRef, targetDifficulty: 2, count: 8,
      purpose: 'targeted_practice', selectionBusinessKey: command.selectionBusinessKey })
    if (selected.status !== 'ready' || selected.items.length !== 8 || new Set(selected.items.map(item => item.questionRef)).size !== 8) throw new LearningCoreError('dependency_unavailable', '强化题目不足')
    return selected
  }
  private validateBase(command: StartReinforcementCycleCommand | SubmitReinforcementCycleCommand | ReinforcementRecheckCommand) {
    if (command.actor.role !== 'student' || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')
      || !isCanonicalNumericLearningRef(command.lessonRef, 'lesson') || !isCanonicalNumericLearningRef(command.chapterRef, 'chapter')
      || !isCanonicalNumericLearningRef(command.knowledgePointRef, 'knowledge-point') || !command.selectionBusinessKey.trim()
      || !command.context.idempotencyKey.trim() || !Number.isFinite(Date.parse(command.context.occurredAt))) throw new LearningCoreError('invalid_command', '强化周期命令无效')
  }
  private same(left: string[], right: string[]) { return left.length === right.length && new Set(left).size === left.length && left.every(item => right.includes(item)) }
  private inputHash(command: SubmitReinforcementCycleCommand) { return createHash('sha256').update(JSON.stringify({ taskRef: command.taskRef, selectionBusinessKey: command.selectionBusinessKey, responses: command.responses })).digest('hex') }
}
