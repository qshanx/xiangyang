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
import {
  projectReviewSchedule,
  reviewLocalDate,
  type StoredWrongQuestionReviewSchedule,
} from '../../correction/implementation/wrong-question-review-schedule'

type CorrectionTarget = StoredWrongQuestionReviewSchedule & {
  id: number
  userId: number
  questionId: number
  sourceType: string
  sourceId: number | null
  wrongCount: number
  correctionStatus?: string | null
  photoSupersededAt?: Date | null
  question: {
    id: number
    chapterId: number | null
    correctAnswer: string
    type?: string
    options?: Array<{ label: string; content: string }>
    reviewStatus?: string
    analysis: string | null
    knowledgePointId: number | null
    knowledgePoints: Array<{ knowledgePointId: number }>
  }
}

type CorrectionStore = {
  $transaction<T>(work: (transaction: CorrectionStore) => Promise<T>): Promise<T>
  $queryRaw?<T>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T>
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
    const writesLifecycleInTransaction = Boolean(
      this.lifecycle?.readInTransaction && this.lifecycle.recordCorrectionInTransaction,
    )
    const lifecycleFence = writesLifecycleInTransaction ? undefined : await this.readLifecycleFence(request)

    try {
      const outcome = await this.store.$transaction(async transaction => {
        const target = await this.loadTarget(transaction, request, true)
        if (target.sourceType === 'student_upload') {
          throw new LearningCoreError('invalid_command', '学生上传错题必须完成当前五道变式训练')
        }
        const occurredAt = new Date(request.context.occurredAt)
        const expectedAnswer = target.question.correctAnswer.trim().toUpperCase()
        let correct = request.answer === expectedAnswer
        const evidence = this.bindEvidenceTransaction(transaction)
        const reviewIntent = request.review
        let scheduledThrough: 3 | 7 | undefined
        if (reviewIntent) {
          // A matching request may have committed while this request waited for the row lock.
          if (await this.findExisting(request, evidence)) throw new ReplayCorrection()
          const today = reviewLocalDate(occurredAt)
          const schedule = projectReviewSchedule(target, today)
          if (!schedule?.next || target.wrongCount !== 0
            || (target.correctionStatus != null && target.correctionStatus !== 'resolved')
            || target.photoSupersededAt || target.question.reviewStatus === 'retired'
            || schedule.cycleId !== reviewIntent.cycleId
            || schedule.completedThrough !== reviewIntent.completedThrough) {
            throw new LearningCoreError('invalid_state', '回顾安排已更新，请刷新后重试')
          }
          const reference = this.scheduledAnswer(target.question, expectedAnswer, true)
          if (reference === undefined) {
            throw new LearningCoreError('invalid_state', '这道题暂时无法判定，回顾安排已保留')
          }
          const submitted = this.scheduledAnswer(target.question, request.answer)
          if (submitted === undefined) {
            throw new LearningCoreError('invalid_command', '请提交有效的原题答案')
          }
          correct = submitted === reference
          scheduledThrough = today >= schedule.finalDate ? 7 : schedule.next.round
        }
        const fence = writesLifecycleInTransaction
          ? await this.readLifecycleFence(request, transaction)
          : lifecycleFence
        const privateCoachCard = target.sourceType === PRIVATE_COACH_CARD_ORIGIN
        if (privateCoachCard && !fence) throw new LearningCoreError('invalid_state', '私有题卡缺少错题本来源')
        const correctionContext = this.evidenceContext(target, fence)
        // Scheduled practice belongs to the wrong question alone. It does not
        // reapply the course or knowledge-point effect of the initial correction.
        const evidenceContext = reviewIntent
          ? { contentRefs: [`question:${target.questionId}`], knowledgePointRefs: [] }
          : correctionContext
        // The legacy list uses outstanding errors. The lifecycle retains the
        // separate cumulative occurrence count after this private card is corrected.
        const wrongCount = correct
          ? privateCoachCard ? 0 : Math.max(0, target.wrongCount - 1)
          : target.wrongCount + 1
        const resolved = correct && wrongCount === 0
        const variantPractice = resolved && !reviewIntent
          ? await this.findVariantPractice(transaction, target)
          : undefined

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
        const startsSchedule = resolved && target.wrongCount > 0
          && !target.photoSupersededAt && target.question.reviewStatus !== 'retired'
          && this.scheduledAnswer(target.question, expectedAnswer, true) !== undefined
        await transaction.wrongQuestion.update({
          where: { id: target.id },
          data: {
            wrongCount,
            ...(scheduledThrough && correct ? {} : {
              isMastered: !privateCoachCard && resolved ? 1 : 0,
              masteredAt: !privateCoachCard && resolved ? occurredAt : null,
            }),
            ...(correct ? {} : {
              lastWrongAt: occurredAt,
              reviewAnchorDate: null,
              reviewCycleId: null,
              reviewCompletedThrough: null,
            }),
            ...(startsSchedule ? {
              reviewAnchorDate: new Date(reviewLocalDate(occurredAt)),
              reviewCycleId: review.id,
              reviewCompletedThrough: 0,
            } : {}),
            ...(correct && scheduledThrough ? { reviewCompletedThrough: scheduledThrough } : {}),
          },
        })
        const receipt = await evidence.record([{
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
        if (!privateCoachCard && !writesLifecycleInTransaction) return result
        const lifecycle = await this.recordLifecycle(request, result, fence, false, transaction)
        return { ...result, ...lifecycle }
      })
      if (writesLifecycleInTransaction || outcome.mastered === false) return outcome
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
    if (!this.lifecycle || !fence || (request.review && outcome.correct)) return undefined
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

  private async readLifecycleFence(request: CorrectionAttemptRequest, transaction?: CorrectionStore) {
    if (!this.lifecycle) return undefined
    try {
      const input = { actorRef: request.learnerRef, wrongQuestionRef: request.wrongQuestionRef }
      return transaction && this.lifecycle.readInTransaction
        ? await this.lifecycle.readInTransaction(input, transaction)
        : await this.lifecycle.read(input)
    } catch (error) {
      if (error instanceof LearningCoreError && error.code === 'dependency_unavailable' && error.details?.reason === 'lifecycle_uninitialized') {
        return undefined
      }
      throw error
    }
  }

  /**
   * The legacy correction transaction remains the only Review/Evidence writer.
   * A migrated lifecycle is frozen before the correction writes, so its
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

  private async findExisting(request: CorrectionAttemptRequest, evidence = this.evidence) {
    const result = await evidence.query({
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
    const variantPractice = existing.result.resolved && !request.review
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

  private async loadTarget(store: CorrectionStore, request: CorrectionAttemptRequest, lock = false) {
    const id = requireCanonicalNumericLearningRef(
      request.wrongQuestionRef,
      'wrong-question',
    )
    const userId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    if (lock && store.$queryRaw) {
      await store.$queryRaw`SELECT "id" FROM "public"."wrong_questions" WHERE "id" = ${id} AND "user_id" = ${userId} FOR UPDATE`
    } else if (lock && request.review) {
      throw new LearningCoreError('dependency_unavailable', '错题回顾暂时无法保存')
    }
    const target = await store.wrongQuestion.findFirst({
      where: { id, userId },
      include: {
        question: {
          include: {
            knowledgePoints: { select: { knowledgePointId: true } },
            options: { select: { label: true, content: true } },
          },
        },
      },
    })
    if (!target) throw new LearningCoreError('not_found', '错题不存在')
    return target
  }

  private scheduledAnswer(question: CorrectionTarget['question'], value: string, reference = false): string | undefined {
    if (!value) return undefined
    if (question.type === 'fill_blank') return value
    if (question.type !== 'choice' && question.type !== 'single_choice'
      && question.type !== 'multiple_choice' && question.type !== 'true_false') return undefined

    const options = question.options ?? []
    const labels = options.map(option => option.label.trim().toUpperCase())
    if (labels.length < 2 || labels.some(label => !label) || new Set(labels).size !== labels.length) return undefined
    if (question.type !== 'multiple_choice') {
      if (labels.includes(value)) return value
      if (!reference) return undefined
      const matchingLabels = options.flatMap((option, index) => (
        option.content.trim().toUpperCase() === value ? [labels[index]] : []
      ))
      return matchingLabels.length === 1 ? matchingLabels[0] : undefined
    }

    const compact = /^[A-Z]+$/.test(value) && labels.every(label => /^[A-Z]$/.test(label))
    const selected = compact ? [...value] : value.split(/[,，、;；\s]+/).filter(Boolean)
    if (!selected.length || new Set(selected).size !== selected.length
      || selected.some(label => !labels.includes(label))) return undefined
    return selected.sort().join(',')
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
      ...(request.review ? { review: {
        cycleId: request.review.cycleId,
        completedThrough: request.review.completedThrough,
      } } : {}),
    })).digest('hex')
  }
}
