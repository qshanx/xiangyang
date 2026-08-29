import { createHash } from 'node:crypto'
import type { LearningEvidence, LearningEvidenceRecord } from '../evidence/public/v1'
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

type PersistedTeachback = {
  record: LearningEvidenceRecord & { behaviorType: 'teachback_submitted' }
  evaluation: TeachbackEvaluation
  score: number
  passed: boolean
}

export class TeachbackHandler {
  constructor(
    private readonly evaluator: TeachbackEvaluator,
    private readonly evidence: LearningEvidence,
    private readonly taskScheduler?: LearningTaskScheduler,
  ) {}

  async execute(
    command: ExplainReasoningCommand,
    options?: { trustedQuestionSnapshot?: NonNullable<Parameters<TeachbackEvaluator['evaluate']>[0]['trustedQuestionSnapshot']> },
  ): Promise<TeachbackOutcome> {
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
    const trustedQuestionSnapshot = options?.trustedQuestionSnapshot
    if (trustedQuestionSnapshot) {
      this.assertTrustedQuestionSnapshot(trustedQuestionSnapshot, microAssessment.evidence?.refs || [])
    }
    let persisted = await this.findTeachbackReplay(
      command,
      microAssessment,
      knowledgePointRefs,
    )
    if (!persisted) {
      let evaluation: TeachbackEvaluation
      try {
        evaluation = await this.evaluator.evaluate({
          learnerRef: command.actor.actorId,
          unitRef: command.unitRef,
          assessmentRef: command.assessmentRef,
          questionRefs: microAssessment.evidence?.refs || [],
          knowledgePointRefs,
          explanation: command.explanation,
          ...(command.followUpQuestion ? { followUpQuestion: command.followUpQuestion } : {}),
          ...(command.followUpAnswer ? { followUpAnswer: command.followUpAnswer } : {}),
          ...(command.modelRef ? { modelRef: command.modelRef } : {}),
          ...(trustedQuestionSnapshot ? { trustedQuestionSnapshot } : {}),
        })
        this.assertValidEvaluation(evaluation)
      } catch (error) {
        if (error instanceof LearningCoreError) throw error
        throw new LearningCoreError('dependency_unavailable', '费曼评估服务暂不可用')
      }
      persisted = await this.recordEvidence(
        command,
        microAssessment,
        evaluation,
        this.score(evaluation),
        knowledgePointRefs,
      )
    }
    const { evaluation, score, passed, record } = persisted
    const evidenceRefs = [record.evidenceRef]
    const retest = passed ? this.retestWindow(record.occurredAt) : undefined
    const nextTask = retest && this.taskScheduler
      ? await this.taskScheduler.schedule({
          learnerRef: command.actor.actorId,
          unitRef: command.unitRef,
          cycleRef: record.evidenceRef,
          type: 'spaced_retest',
          dueAt: retest.earliestAt,
        })
      : undefined
    if (nextTask && retest) {
      validateDependencyRef(
        nextTask.taskRef,
        'daily-task',
        '复测任务模块返回了无效的任务引用',
      )
      if (new Date(nextTask.dueAt).toISOString() !== retest.earliestAt) {
        throw new LearningCoreError('dependency_unavailable', '复测任务时间与复测窗口不一致')
      }
    }
    const scheduleEvidenceRefs = nextTask && retest
      ? await this.recordScheduledRetest(
          command,
          nextTask.taskRef,
          retest,
          record.evidenceRef,
          record.correlationId,
          record.occurredAt,
        )
      : []

    return {
      unitId: command.unitRef,
      correlationId: record.correlationId,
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
      evidenceRefs: [...evidenceRefs, ...scheduleEvidenceRefs],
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
      && record.contentRefs.includes(command.unitRef)
      && record.result.status === 'completed'
      && record.result.correct === true
      && record.result.score === 100
      && (record.evidence?.refs || []).length === 3
      && new Set(record.evidence?.refs || []).size === 3
      && (record.evidence?.refs || []).every(ref => (
        isCanonicalNumericLearningRef(ref, 'question')
      ))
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

  private assertTrustedQuestionSnapshot(
    snapshot: NonNullable<Parameters<TeachbackEvaluator['evaluate']>[0]['trustedQuestionSnapshot']>,
    evidenceRefs: string[],
  ) {
    if (snapshot.length !== 3 || evidenceRefs.length !== 3
      || new Set(snapshot.map(item => item.questionRef)).size !== 3
      || new Set(evidenceRefs).size !== 3
      || snapshot.some(item => !isCanonicalNumericLearningRef(item.questionRef, 'question')
        || typeof item.stem !== 'string' || !item.stem.trim()
        || typeof item.correctAnswer !== 'string' || !item.correctAnswer.trim()
        || (item.analysis !== undefined && item.analysis !== null && typeof item.analysis !== 'string'))
      || snapshot.some(item => !evidenceRefs.includes(item.questionRef))) {
      throw new LearningCoreError('invalid_state', '学习轮次阐述快照与微测证据不一致')
    }
  }

  private assertValidEvaluation(evaluation: TeachbackEvaluation): void {
    const hasValidFollowUpQuestion = typeof evaluation.followUpQuestion === 'string'
      && Boolean(evaluation.followUpQuestion.trim())
    if ([
      evaluation.conceptCorrect,
      evaluation.evidenceUsed,
      evaluation.logicalSteps,
      evaluation.followUpHandled,
    ].some(value => typeof value !== 'boolean')
      || typeof evaluation.feedback !== 'string'
      || !evaluation.feedback.trim()
      || (evaluation.followUpQuestion !== undefined
        && !hasValidFollowUpQuestion)
      || (!evaluation.followUpHandled && !hasValidFollowUpQuestion)) {
      throw new LearningCoreError('dependency_unavailable', 'AI 未返回有效的费曼评估结果')
    }
  }

  private async recordEvidence(
    command: ExplainReasoningCommand,
    microAssessment: Awaited<ReturnType<TeachbackHandler['assertPerfectMicroAssessment']>>,
    evaluation: TeachbackEvaluation,
    score: number,
    knowledgePointRefs: string[],
  ): Promise<PersistedTeachback> {
    const passed = score === 100
    const fact = {
      idempotencyKey: command.context.idempotencyKey,
      learnerRef: command.actor.actorId,
      behaviorType: 'teachback_submitted' as const,
      source: { type: 'teachback' as const, ref: `teachback:${command.assessmentRef}` },
      contentRefs: command.contentRefs,
      knowledgePointRefs,
      occurredAt: command.context.occurredAt,
      result: { status: 'completed' as const, stateVersion: 2, score, correct: passed },
      evidence: {
        refs: [command.assessmentRef],
        summary: passed ? '费曼阐述通过，形成初步掌握' : evaluation.feedback,
        inputHash: this.inputHash(command),
        teachback: {
          conceptCorrect: evaluation.conceptCorrect,
          evidenceUsed: evaluation.evidenceUsed,
          logicalSteps: evaluation.logicalSteps,
          followUpHandled: evaluation.followUpHandled,
          feedback: evaluation.feedback,
          explanation: command.explanation.trim(),
          ...(command.followUpQuestion?.trim()
            ? { followUpPrompt: command.followUpQuestion.trim() }
            : {}),
          ...(evaluation.followUpQuestion
            ? { followUpQuestion: evaluation.followUpQuestion }
            : {}),
          ...(command.followUpAnswer?.trim()
            ? { followUpAnswer: command.followUpAnswer.trim() }
            : {}),
        },
      },
    }
    let receipt
    try {
      receipt = await this.evidence.record([fact], {
        requestId: command.context.requestId,
        correlationId: microAssessment.correlationId,
        causationId: microAssessment.evidenceRef,
      })
    } catch (error) {
      if (!(error instanceof LearningCoreError) || error.code !== 'idempotency_conflict') {
        throw error
      }
      const replay = await this.findTeachbackReplay(
        command,
        microAssessment,
        knowledgePointRefs,
      )
      if (replay) return replay
      throw error
    }
    if (receipt.results[0].status !== 'recorded') {
      const replay = await this.findTeachbackReplay(
        command,
        microAssessment,
        knowledgePointRefs,
      )
      if (replay) return replay
      throw new LearningCoreError('idempotency_conflict', '学习思路提交幂等键与已有记录冲突')
    }
    const evidenceRefs = receipt.results.map(result => result.evidenceRef)
    validateDependencyRefs(
      evidenceRefs,
      'learning-evidence',
      '学习证据模块返回了无效的证据引用',
    )
    return {
      record: {
        ...fact,
        evidenceRef: evidenceRefs[0],
        correlationId: microAssessment.correlationId,
        causationId: microAssessment.evidenceRef,
      },
      evaluation,
      score,
      passed,
    }
  }

  private async findTeachbackReplay(
    command: ExplainReasoningCommand,
    microAssessment: Awaited<ReturnType<TeachbackHandler['assertPerfectMicroAssessment']>>,
    knowledgePointRefs: string[],
  ): Promise<PersistedTeachback | undefined> {
    const result = await this.evidence.query({
      learnerRef: command.actor.actorId,
      idempotencyKey: command.context.idempotencyKey,
      limit: 1,
    })
    const record = result.records[0]
    if (!record) return undefined
    if (record.behaviorType !== 'teachback_submitted'
      || record.source.ref !== `teachback:${command.assessmentRef}`
      || record.evidence?.inputHash !== this.inputHash(command)) {
      throw new LearningCoreError('idempotency_conflict', '学习思路提交幂等键与已有记录冲突')
    }
    const evaluation = record.evidence.teachback
    if (!evaluation
      || record.result.status !== 'completed'
      || record.correlationId !== microAssessment.correlationId
      || record.causationId !== microAssessment.evidenceRef
      || !record.contentRefs.includes(command.unitRef)
      || !this.sameRefs(record.knowledgePointRefs, knowledgePointRefs)) {
      throw new LearningCoreError('invalid_state', '已提交的费曼阐述周期状态不一致')
    }
    const score = this.score(evaluation)
    if (record.result.score !== score || record.result.correct !== (score === 100)) {
      throw new LearningCoreError('invalid_state', '已提交的费曼阐述结果不一致')
    }
    return {
      record,
      evaluation,
      score,
      passed: score === 100,
    }
  }

  private retestWindow(occurredAt: string) {
    const earliestAt = new Date(occurredAt)
    const latestAt = new Date(occurredAt)
    earliestAt.setUTCHours(0, 0, 0, 0)
    latestAt.setUTCHours(23, 59, 59, 999)
    earliestAt.setUTCDate(earliestAt.getUTCDate() + 3)
    latestAt.setUTCDate(latestAt.getUTCDate() + 7)
    return {
      earliestAt: earliestAt.toISOString(),
      latestAt: latestAt.toISOString(),
    }
  }

  private async recordScheduledRetest(
    command: ExplainReasoningCommand,
    taskRef: string,
    retest: { earliestAt: string; latestAt: string },
    initialMasteryEvidenceRef: string,
    correlationId: string,
    occurredAt: string,
  ): Promise<string[]> {
    const receipt = await this.evidence.record([{
      idempotencyKey: this.scheduleIdempotencyKey(command.context.idempotencyKey),
      learnerRef: command.actor.actorId,
      behaviorType: 'retest_scheduled',
      source: { type: 'task', ref: taskRef },
      contentRefs: [command.unitRef],
      knowledgePointRefs: [],
      occurredAt,
      result: {
        status: 'completed',
        stateVersion: 2,
        earliestAt: retest.earliestAt,
        latestAt: retest.latestAt,
      },
      evidence: {
        refs: [initialMasteryEvidenceRef],
        summary: '初步掌握已绑定间隔复测任务',
      },
    }], {
      requestId: command.context.requestId,
      correlationId,
      causationId: initialMasteryEvidenceRef,
    })
    if (receipt.results.some(result => result.status === 'conflict')) {
      throw new LearningCoreError('idempotency_conflict', '复测任务绑定幂等键与已有记录冲突')
    }
    return receipt.results.map(result => result.evidenceRef)
  }

  private scheduleIdempotencyKey(idempotencyKey: string): string {
    const digest = createHash('sha256').update(idempotencyKey).digest('hex')
    return `spaced-retest-scheduled:${digest}`
  }

  private inputHash(command: ExplainReasoningCommand): string {
    return createHash('sha256').update(JSON.stringify({
      unitRef: command.unitRef,
      assessmentRef: command.assessmentRef,
      explanation: command.explanation.trim(),
      followUpQuestion: command.followUpQuestion?.trim() || null,
      followUpAnswer: command.followUpAnswer?.trim() || null,
      modelRef: command.modelRef || null,
    })).digest('hex')
  }

  private sameRefs(left: string[], right: string[]): boolean {
    return left.length === right.length
      && new Set(left).size === left.length
      && new Set(right).size === right.length
      && left.every(ref => right.includes(ref))
  }
}
