import { createHash } from 'node:crypto'
import type { LearningEvidence } from '../../evidence/public/v1'
import { LearningCoreError } from '../../public/v1'
import type { VariantPracticeQuestion } from '../../public/v1'
import type {
  CorrectionAttemptProcessor,
  CorrectionAttemptRequest,
  CorrectionAttemptResult,
} from '../../implementation/ports'

type InMemoryCorrectionTarget = {
  wrongQuestionRef: string
  learnerRef: string
  questionRef: string
  correctAnswer: string
  analysis: string | null
  wrongCount: number
  contentRefs: string[]
  knowledgePointRefs: string[]
  variantPractice?: VariantPracticeQuestion
}

export class InMemoryCorrectionAttemptProcessor implements CorrectionAttemptProcessor {
  private readonly targets = new Map<string, InMemoryCorrectionTarget>()
  private readonly outcomes = new Map<string, CorrectionAttemptResult>()

  constructor(
    private readonly evidence: LearningEvidence,
    targets: InMemoryCorrectionTarget[],
  ) {
    for (const target of targets) this.targets.set(target.wrongQuestionRef, { ...target })
  }

  async submit(request: CorrectionAttemptRequest): Promise<CorrectionAttemptResult> {
    if (request.testCenter) {
      throw new LearningCoreError('dependency_unavailable', '测试订正暂不可用')
    }
    if (request.reflection) {
      throw new LearningCoreError('dependency_unavailable', '错题复盘暂时不可用')
    }
    if (request.review) {
      throw new LearningCoreError('dependency_unavailable', '错题回顾暂时无法保存')
    }
    const inputHash = this.inputHash(request)
    const replay = await this.evidence.query({
      learnerRef: request.learnerRef,
      idempotencyKey: request.context.idempotencyKey,
      limit: 1,
    })
    if (replay.records.length) {
      const existing = replay.records[0]
      if (existing.evidence?.inputHash !== inputHash) {
        throw new LearningCoreError('idempotency_conflict', '订正幂等键与已有记录冲突')
      }
      const outcome = this.outcomes.get(request.context.idempotencyKey)
      if (!outcome) {
        throw new LearningCoreError('dependency_unavailable', '订正重放结果暂不可用')
      }
      return outcome
    }

    const target = this.targets.get(request.wrongQuestionRef)
    if (!target || target.learnerRef !== request.learnerRef) {
      throw new LearningCoreError('not_found', '错题不存在')
    }
    const correct = request.answer === target.correctAnswer.trim().toUpperCase()
    const wrongCount = correct
      ? Math.max(0, target.wrongCount - 1)
      : target.wrongCount + 1
    const resolved = correct && wrongCount === 0
    const stateVersion = this.outcomes.size + 1
    const reviewRef = `wrong-question-review:${stateVersion}`
    const receipt = await this.evidence.record([{
      idempotencyKey: request.context.idempotencyKey,
      learnerRef: request.learnerRef,
      behaviorType: 'correction_completed',
      source: { type: 'wrong_question', ref: request.wrongQuestionRef },
      contentRefs: target.contentRefs,
      knowledgePointRefs: target.knowledgePointRefs,
      occurredAt: request.context.occurredAt,
      result: { status: 'completed', stateVersion, correct, wrongCount, resolved },
      evidence: {
        refs: [target.questionRef, reviewRef],
        inputHash,
      },
    }], {
      requestId: request.context.requestId,
      correlationId: request.context.correlationId,
      ...(request.context.causationId
        ? { causationId: request.context.causationId }
        : {}),
    })
    if (receipt.results.some(result => result.status === 'conflict')) {
      throw new LearningCoreError('idempotency_conflict', '订正幂等键与已有记录冲突')
    }

    target.wrongCount = wrongCount
    const outcome = {
      stateVersion,
      questionRef: target.questionRef,
      correct,
      correctAnswer: target.correctAnswer,
      analysis: target.analysis,
      wrongCount,
      resolved,
      effectRef: receipt.results[0].evidenceRef,
      ...(resolved && target.variantPractice
        ? { variantPractice: target.variantPractice }
        : {}),
      evidenceRefs: receipt.results.map(result => result.evidenceRef),
    }
    this.outcomes.set(request.context.idempotencyKey, outcome)
    return outcome
  }

  private inputHash(request: CorrectionAttemptRequest): string {
    return createHash('sha256').update(JSON.stringify({
      wrongQuestionRef: request.wrongQuestionRef,
      answer: request.answer,
      ...(request.durationSeconds === undefined
        ? {}
        : { durationSeconds: request.durationSeconds }),
    })).digest('hex')
  }
}
