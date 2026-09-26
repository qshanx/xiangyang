import { createHash } from 'node:crypto'
import type { LearningEvidence } from '../../evidence/public/v1'
import { LearningCoreError } from '../../public/v1'
import type {
  VariantPracticeAttemptProcessor,
  VariantPracticeAttemptRequest,
  VariantPracticeAttemptResult,
} from '../../implementation/ports'
import { normalizeAnswer } from '../../implementation/answer-normalization'

type InMemoryVariantPracticeTarget = {
  wrongQuestionRef: string
  learnerRef: string
  unitRef: string
  questionRef: string
  correctAnswer: string
  analysis: string | null
  contentRefs: string[]
  knowledgePointRefs: string[]
}

export class InMemoryVariantPracticeAttemptProcessor implements VariantPracticeAttemptProcessor {
  private readonly targets = new Map<string, InMemoryVariantPracticeTarget>()
  private readonly outcomes = new Map<string, VariantPracticeAttemptResult>()

  constructor(
    private readonly evidence: LearningEvidence,
    targets: InMemoryVariantPracticeTarget[],
  ) {
    for (const target of targets) {
      this.targets.set(this.targetKey(target.wrongQuestionRef, target.questionRef), target)
    }
  }

  async submit(request: VariantPracticeAttemptRequest): Promise<VariantPracticeAttemptResult> {
    const inputHash = this.inputHash(request)
    const existing = await this.evidence.query({
      learnerRef: request.learnerRef,
      idempotencyKey: request.context.idempotencyKey,
      limit: 1,
    })
    if (existing.records.length) {
      const record = existing.records[0]
      if (record.evidence?.inputHash !== inputHash) {
        throw new LearningCoreError('idempotency_conflict', '变式题幂等键与已有记录冲突')
      }
      const outcome = this.outcomes.get(request.context.idempotencyKey)
      if (!outcome) throw new LearningCoreError('dependency_unavailable', '变式题重放结果暂不可用')
      return outcome
    }

    const target = this.targets.get(this.targetKey(request.wrongQuestionRef, request.questionRef))
    if (!target || target.learnerRef !== request.learnerRef || target.unitRef !== request.unitRef) {
      throw new LearningCoreError('not_found', '变式题不存在')
    }
    const correct = normalizeAnswer(request.answer) === normalizeAnswer(target.correctAnswer)
    const stateVersion = this.outcomes.size + 1
    const receipt = await this.evidence.record([{
      idempotencyKey: request.context.idempotencyKey,
      learnerRef: request.learnerRef,
      behaviorType: 'practice_submitted',
      source: {
        type: 'practice',
        ref: `variant-practice:${request.wrongQuestionRef}:${request.questionRef}`,
      },
      contentRefs: target.contentRefs,
      knowledgePointRefs: target.knowledgePointRefs,
      occurredAt: request.context.occurredAt,
      result: {
        status: 'completed',
        stateVersion,
        score: correct ? 100 : 0,
        correct,
      },
      evidence: { refs: [request.questionRef], inputHash },
    }], {
      requestId: request.context.requestId,
      correlationId: request.context.correlationId,
      ...(request.context.causationId
        ? { causationId: request.context.causationId }
        : {}),
    })
    if (receipt.results.some(result => result.status === 'conflict')) {
      throw new LearningCoreError('idempotency_conflict', '变式题幂等键与已有记录冲突')
    }
    const outcome = {
      stateVersion,
      correct,
      correctAnswer: target.correctAnswer,
      analysis: target.analysis,
      evidenceRefs: receipt.results.map(result => result.evidenceRef),
    }
    this.outcomes.set(request.context.idempotencyKey, outcome)
    return outcome
  }

  private targetKey(wrongQuestionRef: string, questionRef: string): string {
    return `${wrongQuestionRef}:${questionRef}`
  }

  private inputHash(request: VariantPracticeAttemptRequest): string {
    return createHash('sha256').update(JSON.stringify({
      unitRef: request.unitRef,
      wrongQuestionRef: request.wrongQuestionRef,
      questionRef: request.questionRef,
      answer: request.answer,
    })).digest('hex')
  }
}
