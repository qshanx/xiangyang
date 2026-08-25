import type { LearningEvidence } from '../evidence/public/v1'
import {
  LearningCoreError,
  type ExplainReasoningCommand,
  type TeachbackEvaluation,
  type TeachbackOutcome,
} from '../public/v1'
import type { LearningTaskScheduler, TeachbackEvaluator } from './ports'
import {
  isCanonicalNumericLearningRef,
  isCanonicalNumericLearningRefValue,
} from './canonical-learning-ref'
import { validateDependencyRef, validateDependencyRefs } from './validate-learning-ref-result'

export class TeachbackHandler {
  constructor(
    private readonly evaluator: TeachbackEvaluator,
    private readonly evidence: LearningEvidence,
    private readonly taskScheduler?: LearningTaskScheduler,
  ) {}

  async execute(command: ExplainReasoningCommand): Promise<TeachbackOutcome> {
    this.validate(command)
    const microAssessment = await this.assertPerfectMicroAssessment(command)
    validateDependencyRefs(
      microAssessment.knowledgePointRefs,
      'knowledge-point',
      '学习证据返回了无效的知识点引用',
    )
    validateDependencyRefs(
      microAssessment.evidence?.refs || [],
      'question',
      '学习证据返回了无效的题目引用',
    )
    const knowledgePointRefs = microAssessment.knowledgePointRefs.length
      ? microAssessment.knowledgePointRefs
      : command.knowledgePointRefs
    const evaluation = await this.evaluator.evaluate({
      learnerRef: command.actor.actorId,
      unitRef: command.unitRef,
      assessmentRef: command.assessmentRef,
      questionRefs: microAssessment.evidence?.refs || [],
      knowledgePointRefs,
      explanation: command.explanation,
      ...(command.followUpQuestion ? { followUpQuestion: command.followUpQuestion } : {}),
      ...(command.followUpAnswer ? { followUpAnswer: command.followUpAnswer } : {}),
      ...(command.modelRef ? { modelRef: command.modelRef } : {}),
    })
    const score = this.score(evaluation)
    const passed = score === 100
    const evidenceRefs = await this.recordEvidence(
      command,
      evaluation,
      score,
      passed,
      knowledgePointRefs,
    )
    const retest = passed ? this.retestWindow(command.context.occurredAt) : undefined
    const nextTask = retest && this.taskScheduler
      ? await this.taskScheduler.schedule({
          learnerRef: command.actor.actorId,
          unitRef: command.unitRef,
          type: 'spaced_retest',
          dueAt: retest.earliestAt,
        })
      : undefined
    if (nextTask) {
      validateDependencyRef(
        nextTask.taskRef,
        'daily-task',
        '复测任务模块返回了无效的任务引用',
      )
    }

    return {
      unitId: command.unitRef,
      correlationId: command.context.correlationId,
      stateVersion: 2,
      state: passed ? 'completed' : 'checking',
      teachback: {
        passed,
        score,
        dimensions: {
          conceptCorrect: evaluation.conceptCorrect,
          evidenceUsed: evaluation.evidenceUsed,
          logicalSteps: evaluation.logicalSteps,
          followUpHandled: evaluation.followUpHandled,
        },
        feedback: evaluation.feedback,
        ...(evaluation.followUpQuestion ? { followUpQuestion: evaluation.followUpQuestion } : {}),
      },
      mastery: passed ? 'initial_mastery' : 'awaiting_teachback',
      ...(retest ? { retest } : {}),
      ...(nextTask ? { nextTask } : {}),
      evidenceRefs,
      nextAction: passed ? 'spaced_retest' : 'explain_reasoning',
    }
  }

  private validate(command: ExplainReasoningCommand): void {
    if (command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以提交学习思路')
    }
    if (!isCanonicalNumericLearningRef(command.unitRef, 'lesson')
      || !command.contentRefs.every(isCanonicalNumericLearningRefValue)
      || !command.knowledgePointRefs.every(ref => (
        isCanonicalNumericLearningRef(ref, 'knowledge-point')
      ))
      || (command.modelRef !== undefined
        && !isCanonicalNumericLearningRef(command.modelRef, 'model'))) {
      throw new LearningCoreError('invalid_command', '学习思路引用格式错误')
    }
    if (!command.explanation.trim()) {
      throw new LearningCoreError('invalid_command', '请先用自己的话阐述解题思路')
    }
  }

  private async assertPerfectMicroAssessment(command: ExplainReasoningCommand) {
    const facts = await this.evidence.query({
      learnerRef: command.actor.actorId,
      behaviorTypes: ['practice_submitted'],
      sourceRef: command.assessmentRef,
    })
    const eligible = facts.records.find(record => (
      record.behaviorType === 'practice_submitted'
      && record.result.status === 'completed'
      && record.result.correct === true
      && record.result.score === 100
    ))
    if (!eligible) {
      throw new LearningCoreError('invalid_state', '完成本轮 3/3 微测后才能进入费曼阐述')
    }
    return eligible
  }

  private score(evaluation: TeachbackEvaluation): number {
    return [
      evaluation.conceptCorrect,
      evaluation.evidenceUsed,
      evaluation.logicalSteps,
      evaluation.followUpHandled,
    ].filter(Boolean).length * 25
  }

  private async recordEvidence(
    command: ExplainReasoningCommand,
    evaluation: TeachbackEvaluation,
    score: number,
    passed: boolean,
    knowledgePointRefs: string[],
  ): Promise<string[]> {
    const receipt = await this.evidence.record([{
      idempotencyKey: command.context.idempotencyKey,
      learnerRef: command.actor.actorId,
      behaviorType: 'teachback_submitted',
      source: { type: 'teachback', ref: `teachback:${command.assessmentRef}` },
      contentRefs: command.contentRefs,
      knowledgePointRefs,
      occurredAt: command.context.occurredAt,
      result: { status: 'completed', stateVersion: 2, score, correct: passed },
      evidence: {
        refs: [command.assessmentRef],
        summary: passed ? '费曼阐述通过，形成初步掌握' : evaluation.feedback,
      },
    }], {
      requestId: command.context.requestId,
      correlationId: command.context.correlationId,
      ...(command.context.causationId ? { causationId: command.context.causationId } : {}),
    })
    if (receipt.results.some(result => result.status === 'conflict')) {
      throw new LearningCoreError('idempotency_conflict', '学习思路提交幂等键与已有记录冲突')
    }
    const evidenceRefs = receipt.results.map(result => result.evidenceRef)
    validateDependencyRefs(
      evidenceRefs,
      'learning-evidence',
      '学习证据模块返回了无效的证据引用',
    )
    return evidenceRefs
  }

  private retestWindow(occurredAt: string) {
    const earliestAt = new Date(occurredAt)
    const latestAt = new Date(occurredAt)
    earliestAt.setUTCDate(earliestAt.getUTCDate() + 3)
    latestAt.setUTCDate(latestAt.getUTCDate() + 7)
    return {
      earliestAt: earliestAt.toISOString(),
      latestAt: latestAt.toISOString(),
    }
  }
}
