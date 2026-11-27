import { createHash } from 'node:crypto'
import type { LearningEvidence } from '../../evidence/public/v1'
import { LearningCoreError } from '../../public/v1'
import type { VariantPracticeQuestion } from '../../public/v1'
import type {
  CorrectionAttemptProcessor,
  CorrectionAttemptRequest,
  CorrectionAttemptResult,
} from '../../implementation/ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import { PRIVATE_COACH_CARD_ORIGIN } from '../../correction/public/v1/coach-card-wrong-question-owner.interface'
import type { WrongQuestionLifecycleWriter } from '../../correction/implementation/wrong-question-lifecycle-writer'

type CorrectionTarget = {
  id: number
  userId: number
  questionId: number
  sourceType: string
  sourceId: number | null
  wrongCount: number
  question: {
    id: number
    chapterId: number | null
    correctAnswer: string
    analysis: string | null
    knowledgePointId: number | null
    knowledgePoints: Array<{ knowledgePointId: number }>
  }
}

type CorrectionStore = {
  $transaction<T>(work: (transaction: CorrectionStore) => Promise<T>): Promise<T>
  wrongQuestion: {
    findFirst(args: unknown): Promise<CorrectionTarget | null>
    update(args: unknown): Promise<unknown>
  }
  wrongQuestionReview: {
    create(args: unknown): Promise<{ id: number }>
  }
  question: {
    findFirst(args: unknown): Promise<{
      id: number
      type: string
      title: string
      difficulty: number
      options: Array<{ label: string; content: string }>
    } | null>
  }
}

type BindEvidenceTransaction = (transaction: unknown) => LearningEvidence

class ReplayCorrection extends Error {}

export class PrismaCorrectionAttemptProcessor implements CorrectionAttemptProcessor {
  constructor(
    private readonly store: CorrectionStore,
    private readonly evidence: LearningEvidence,
    private readonly bindEvidenceTransaction: BindEvidenceTransaction,
    private readonly lifecycle?: WrongQuestionLifecycleWriter,
  ) {}

  async submit(request: CorrectionAttemptRequest): Promise<CorrectionAttemptResult> {
    const inputHash = this.inputHash(request)
    const existing = await this.findExisting(request)
    if (existing) {
      const lifecycleFence = await this.readLifecycleFence(request)
      const replay = await this.replay(request, inputHash, existing)
      const lifecycle = await this.recordLifecycle(request, replay, lifecycleFence, true)
      return { ...replay, effectRef: replay.evidenceRefs[0], ...(lifecycle ? lifecycle : {}) }
    }
    const lifecycleFence = await this.readLifecycleFence(request)

    try {
      const outcome = await this.store.$transaction(async transaction => {
        const target = await this.loadTarget(transaction, request)
        if (target.sourceType === 'student_upload') {
          throw new LearningCoreError('invalid_command', '学生上传错题必须完成当前五道变式训练')
        }
        const privateCoachCard = target.sourceType === PRIVATE_COACH_CARD_ORIGIN
        if (privateCoachCard && !lifecycleFence) throw new LearningCoreError('invalid_state', '私有题卡缺少错题本来源')
        const evidenceContext = this.evidenceContext(target, lifecycleFence)
        const correct = request.answer === target.question.correctAnswer.trim().toUpperCase()
        // The legacy list uses outstanding errors. The lifecycle retains the
        // separate cumulative occurrence count after this private card is corrected.
        const wrongCount = correct
          ? privateCoachCard ? 0 : Math.max(0, target.wrongCount - 1)
          : target.wrongCount + 1
        const resolved = correct && wrongCount === 0
        const occurredAt = new Date(request.context.occurredAt)
        const variantPractice = resolved
          ? await this.findVariantPractice(transaction, target)
          : undefined

        await transaction.wrongQuestion.update({
          where: { id: target.id },
          data: {
            wrongCount,
            isMastered: !privateCoachCard && resolved ? 1 : 0,
            masteredAt: !privateCoachCard && resolved ? occurredAt : null,
            ...(correct ? {} : { lastWrongAt: occurredAt }),
          },
        })
        const review = await transaction.wrongQuestionReview.create({
          data: {
            wrongQuestionId: target.id,
            userId: target.userId,
            reviewResult: correct ? 1 : 0,
            ...(request.durationSeconds === undefined
              ? {}
              : { durationSeconds: request.durationSeconds }),
            createdAt: occurredAt,
          },
        })
        const receipt = await this.bindEvidenceTransaction(transaction).record([{
          idempotencyKey: request.context.idempotencyKey,
          learnerRef: request.learnerRef,
          behaviorType: 'correction_completed',
          source: { type: 'wrong_question', ref: request.wrongQuestionRef },
          contentRefs: evidenceContext.contentRefs,
          knowledgePointRefs: evidenceContext.knowledgePointRefs,
          occurredAt: request.context.occurredAt,
          result: {
            status: 'completed',
            stateVersion: review.id,
            correct,
            wrongCount,
            resolved,
          },
          evidence: {
            refs: [`question:${target.questionId}`, `wrong-question-review:${review.id}`],
            inputHash,
          },
        }], {
          requestId: request.context.requestId,
          correlationId: request.context.correlationId,
          ...(request.context.causationId
            ? { causationId: request.context.causationId }
            : {}),
        })
        if (receipt.results[0].status === 'conflict') {
          throw new LearningCoreError('idempotency_conflict', '订正幂等键与已有记录冲突')
        }
        if (receipt.results[0].status === 'duplicate') throw new ReplayCorrection()

        const result: CorrectionAttemptResult = {
          stateVersion: review.id,
          questionRef: `question:${target.questionId}`,
          correct,
          correctAnswer: target.question.correctAnswer,
          analysis: target.question.analysis,
          wrongCount,
          resolved,
          ...(privateCoachCard ? { mastered: false } : {}),
          ...(variantPractice ? { variantPractice } : {}),
          effectRef: receipt.results[0].evidenceRef,
          evidenceRefs: [receipt.results[0].evidenceRef],
        }
        if (!privateCoachCard) return result
        const lifecycle = await this.recordLifecycle(request, result, lifecycleFence, false, transaction)
        return { ...result, ...lifecycle }
      })
      if (outcome.mastered === false) return outcome
      const lifecycle = await this.recordLifecycle(request, outcome, lifecycleFence)
      return { ...outcome, effectRef: outcome.evidenceRefs[0], ...(lifecycle ? lifecycle : {}) }
    } catch (error) {
      if (error instanceof ReplayCorrection || (error as { code?: string }).code === 'P2002') {
        const replay = await this.findExisting(request)
        if (replay) {
          const lifecycleFence = await this.readLifecycleFence(request)
          const outcome = await this.replay(request, inputHash, replay)
          const lifecycle = await this.recordLifecycle(request, outcome, lifecycleFence, true)
          return { ...outcome, effectRef: outcome.evidenceRefs[0], ...(lifecycle ? lifecycle : {}) }
        }
      }
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '订正结果暂时无法保存')
    }
  }

  private async recordLifecycle(
    request: CorrectionAttemptRequest,
    outcome: CorrectionAttemptResult,
    fence?: Awaited<ReturnType<WrongQuestionLifecycleWriter['read']>>,
    replayReceipt = false,
    transaction?: CorrectionStore,
  ): Promise<{ beforeSourceRevision: string; afterSourceRevision: string } | undefined> {
    if (!this.lifecycle || !fence) return undefined
    if (outcome.mastered === false && replayReceipt) return undefined
    const current = fence
    const result = {
      learnerRef: request.learnerRef,
      wrongQuestionRef: request.wrongQuestionRef,
      expectedSourceVersion: current.sourceVersion,
      expectedStateVersion: current.stateVersion,
      correct: outcome.correct,
      reviewRef: createHash('sha256').update(JSON.stringify({
        wrongQuestionRef: request.wrongQuestionRef,
        reviewStateVersion: outcome.stateVersion,
        evidenceRefs: outcome.evidenceRefs,
      })).digest('hex'),
      idempotencyKey: createHash('sha256').update(JSON.stringify({
        owner: 'correction.lifecycle.v1', wrongQuestionRef: request.wrongQuestionRef,
        correctionIdempotencyKey: request.context.idempotencyKey,
      })).digest('hex'),
      occurredAt: request.context.occurredAt,
    }
    if (transaction) {
      if (!this.lifecycle.recordCorrectionInTransaction) throw new LearningCoreError('dependency_unavailable', '私有题卡订正暂不可用')
      const after = await this.lifecycle.recordCorrectionInTransaction(result, transaction)
      return { beforeSourceRevision: fence.sourceVersion, afterSourceRevision: after.sourceVersion }
    }
    if (replayReceipt) {
      const after = await this.lifecycle.recordCorrection(result, { replayReceipt: true })
      return { beforeSourceRevision: fence.sourceVersion, afterSourceRevision: after.sourceVersion }
    }
    const after = await this.lifecycle.recordCorrection(result)
    return { beforeSourceRevision: fence.sourceVersion, afterSourceRevision: after.sourceVersion }
  }

  private async readLifecycleFence(request: CorrectionAttemptRequest) {
    if (!this.lifecycle) return undefined
    try {
      return await this.lifecycle.read({ actorRef: request.learnerRef, wrongQuestionRef: request.wrongQuestionRef })
    } catch (error) {
      if (error instanceof LearningCoreError && error.code === 'dependency_unavailable' && error.details?.reason === 'lifecycle_uninitialized') {
        return undefined
      }
      throw error
    }
  }

  /**
   * The legacy correction transaction remains the only Review/Evidence writer.
   * A migrated lifecycle is frozen before this transaction begins, so its
   * reviewed content and knowledge-point refs—not a stale target projection—
   * are what reaches the shared Insight reducer.
   */
  private evidenceContext(
    target: CorrectionTarget,
    expected?: Awaited<ReturnType<WrongQuestionLifecycleWriter['read']>>,
  ) {
    if (!expected || !this.lifecycle) {
      return { contentRefs: this.contentRefs(target), knowledgePointRefs: this.knowledgePointRefs(target) }
    }
    if (target.question.id !== target.questionId || expected.questionRef !== `question:${target.questionId}`) {
      throw new LearningCoreError('invalid_state', '错题来源或状态已更新，请刷新后重试')
    }
    return { contentRefs: expected.contentRefs, knowledgePointRefs: expected.knowledgePointRefs }
  }

  private async findExisting(request: CorrectionAttemptRequest) {
    const result = await this.evidence.query({
      learnerRef: request.learnerRef,
      idempotencyKey: request.context.idempotencyKey,
      limit: 1,
    })
    return result.records[0]
  }

  private async replay(
    request: CorrectionAttemptRequest,
    inputHash: string,
    existing: Awaited<ReturnType<PrismaCorrectionAttemptProcessor['findExisting']>>,
  ): Promise<CorrectionAttemptResult> {
    if (!existing
      || existing.behaviorType !== 'correction_completed'
      || existing.source.ref !== request.wrongQuestionRef
      || existing.evidence?.inputHash !== inputHash
      || existing.result.status === 'failed') {
      throw new LearningCoreError('idempotency_conflict', '订正幂等键与已有记录冲突')
    }
    const target = await this.loadTarget(this.store, request)
    const variantPractice = existing.result.resolved
      ? await this.findVariantPractice(this.store, target)
      : undefined
    return {
      stateVersion: existing.result.stateVersion || 1,
      questionRef: `question:${target.questionId}`,
      correct: existing.result.correct,
      correctAnswer: target.question.correctAnswer,
      analysis: target.question.analysis,
      wrongCount: existing.result.wrongCount,
      resolved: existing.result.resolved,
      ...(target.sourceType === PRIVATE_COACH_CARD_ORIGIN ? { mastered: false } : {}),
      ...(variantPractice ? { variantPractice } : {}),
      effectRef: existing.evidenceRef,
      evidenceRefs: [existing.evidenceRef],
    }
  }

  private async loadTarget(store: CorrectionStore, request: CorrectionAttemptRequest) {
    const id = requireCanonicalNumericLearningRef(
      request.wrongQuestionRef,
      'wrong-question',
    )
    const userId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    const target = await store.wrongQuestion.findFirst({
      where: { id, userId },
      include: {
        question: {
          include: { knowledgePoints: { select: { knowledgePointId: true } } },
        },
      },
    })
    if (!target) throw new LearningCoreError('not_found', '错题不存在')
    return target
  }

  private contentRefs(target: CorrectionTarget): string[] {
    return [
      ...(target.sourceType === 'practice' && target.sourceId
        ? [`lesson:${target.sourceId}`]
        : []),
      `question:${target.questionId}`,
    ]
  }

  private knowledgePointRefs(target: CorrectionTarget): string[] {
    const ids = [
      target.question.knowledgePointId,
      ...target.question.knowledgePoints.map(item => item.knowledgePointId),
    ].filter((id): id is number => id !== null)
    return [...new Set(ids)].map(id => `knowledge-point:${id}`)
  }

  private async findVariantPractice(
    store: CorrectionStore,
    target: CorrectionTarget,
  ): Promise<VariantPracticeQuestion | undefined> {
    const knowledgePointIds = [
      target.question.knowledgePointId,
      ...target.question.knowledgePoints.map(item => item.knowledgePointId),
    ].filter((id): id is number => id !== null)
    if (!target.question.chapterId || knowledgePointIds.length === 0) return undefined

    const question = await store.question.findFirst({
      where: {
        id: { not: target.questionId },
        chapterId: target.question.chapterId,
        status: 1,
        OR: [
          { knowledgePointId: { in: knowledgePointIds } },
          { knowledgePoints: { some: { knowledgePointId: { in: knowledgePointIds } } } },
        ],
      },
      orderBy: [{ difficulty: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        type: true,
        title: true,
        difficulty: true,
        options: {
          orderBy: { sortOrder: 'asc' },
          select: { label: true, content: true },
        },
      },
    })
    if (!question) return undefined
    return {
      questionRef: `question:${question.id}`,
      type: question.type,
      title: question.title,
      difficulty: question.difficulty,
      options: question.options,
    }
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
