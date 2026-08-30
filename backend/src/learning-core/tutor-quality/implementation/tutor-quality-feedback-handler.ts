import { LearningCoreError } from '../../public/v1/errors'
import { createHash } from 'node:crypto'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { TutorAnswerIdentityOwner } from '../../implementation/tutor-answer-identity-owner'
import type { LearningAccessContext } from '../../access/public/v1/learning-access.interface'
import type {
  SubmitTutorQualityFeedbackCommand,
  TutorQualityCategory,
  TutorQualityFeedback,
  TutorQualityFeedbackOutcome,
  TutorQualityRating,
  ListPendingTutorQualityFeedbackQuery,
  PendingTutorQualityFeedbackQuery,
  PendingTutorQualityFeedback,
  ReviewTutorQualityFeedbackCommand,
  TutorQualityFeedbackReviewOutcome,
  TutorQualityFeedbackHistory,
} from '../public/v1/tutor-quality-feedback.interface'
import { TUTOR_QUALITY_CATEGORIES, TUTOR_QUALITY_RATINGS } from '../public/v1/tutor-quality-feedback.interface'

export type TutorQualityFeedbackStore = {
  submit(input: {
    learnerId: number
    answerIdentityId?: number
    origin: 'v1' | 'v2'
    answerId: number
    rating: TutorQualityRating
    category: TutorQualityCategory | null
  detail: string | null
  correction: string | null
    expectedStateVersion?: number
    idempotencyKey: string
    fingerprint: string
  }): Promise<Omit<TutorQualityFeedbackOutcome, 'answerRef'>>
  history(input: { learnerId: number; answerPublicIds: string[] }): Promise<Map<string, TutorQualityFeedbackHistory | null>>
  listPending(input: { reviewerId: number; requestId: string; limit: number }): Promise<PendingTutorQualityFeedback[]>
  getPending(input: { reviewerId: number; requestId: string; feedbackRef: string }): Promise<PendingTutorQualityFeedback>
  review(input: { reviewerId: number; requestId: string; idempotencyKey: string; fingerprint: string; feedbackRef: string; revisionRef: string; decision: 'accepted' | 'dismissed'; expectedStateVersion: number }): Promise<TutorQualityFeedbackReviewOutcome>
}

export class TutorQualityFeedbackHandler implements TutorQualityFeedback {
  constructor(
    private readonly store: TutorQualityFeedbackStore,
    private readonly answerIdentity: TutorAnswerIdentityOwner,
  ) {}

  async submit(command: SubmitTutorQualityFeedbackCommand): Promise<TutorQualityFeedbackOutcome> {
    this.requireCommand(command)
    const learnerId = Number(command.actor.actorId.slice('student:'.length))
    const answer = await this.answerIdentity.resolve({
      learnerRef: command.actor.actorId,
      answerRef: command.answerRef,
    })
    const isNegative = command.rating === 'NOT_HELPFUL'
    const category = isNegative ? command.category! : null
    const detail = isNegative ? command.detail?.trim() || null : null
    const correction = isNegative ? command.correction?.trim() || null : null
    const outcome = await this.store.submit({
      learnerId,
      answerIdentityId: answer.identityId,
      origin: answer.origin,
      answerId: answer.messageId,
      rating: command.rating,
      category,
      detail,
      correction,
      expectedStateVersion: command.expectedStateVersion,
      idempotencyKey: command.context.idempotencyKey,
      fingerprint: this.submitFingerprint(command),
    })
    return { ...outcome, answerRef: command.answerRef }
  }

  async history(input: { learnerRef: string; answerRefs: string[] }): Promise<Map<string, TutorQualityFeedbackHistory | null>> {
    const learnerId = Number(input.learnerRef?.slice('student:'.length))
    if (!isCanonicalNumericLearningRef(input.learnerRef, 'student') || !Array.isArray(input.answerRefs)
      || input.answerRefs.some(answerRef => !isCanonicalTutorAnswerRef(answerRef))) {
      throw new LearningCoreError('invalid_command', 'AI 回答反馈历史读取无效')
    }
    const answerPublicIds = [...new Set(input.answerRefs.map(answerRef => answerRef.slice('tutor-answer:'.length)))]
    const rows = await this.store.history({ learnerId, answerPublicIds })
    return new Map(input.answerRefs.map(answerRef => [answerRef, rows.get(answerRef.slice('tutor-answer:'.length)) || null]))
  }

  async listPending(query: ListPendingTutorQualityFeedbackQuery): Promise<PendingTutorQualityFeedback[]> {
    const reviewerId = this.requireReviewActor(query)
    const limit = query.limit === undefined ? 20 : query.limit
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new LearningCoreError('invalid_command', '质量复核读取参数无效')
    return this.store.listPending({ reviewerId, requestId: query.context.requestId, limit })
  }

  async getPending(query: PendingTutorQualityFeedbackQuery): Promise<PendingTutorQualityFeedback> {
    const reviewerId = this.requireReviewActor(query)
    if (!isCanonicalFeedbackRef(query.feedbackRef)) throw new LearningCoreError('invalid_command', '质量复核读取参数无效')
    return this.store.getPending({ reviewerId, requestId: query.context.requestId, feedbackRef: query.feedbackRef })
  }

  async review(command: ReviewTutorQualityFeedbackCommand): Promise<TutorQualityFeedbackReviewOutcome> {
    const reviewerId = this.requireReviewActor(command)
    if (!isCanonicalFeedbackRef(command.feedbackRef) || !isCanonicalRevisionRef(command.revisionRef)
      || !['accepted', 'dismissed'].includes(command.decision)
      || !Number.isSafeInteger(command.expectedStateVersion) || command.expectedStateVersion < 1) {
      throw new LearningCoreError('invalid_command', '质量复核决定无效')
    }
    if (!this.hasValidContext(command.context)) throw new LearningCoreError('invalid_command', '质量复核幂等键无效')
    return this.store.review({ reviewerId, requestId: command.context.requestId, idempotencyKey: command.context.idempotencyKey, fingerprint: this.reviewFingerprint(command), feedbackRef: command.feedbackRef, revisionRef: command.revisionRef, decision: command.decision, expectedStateVersion: command.expectedStateVersion })
  }

  private requireReviewActor(command: ListPendingTutorQualityFeedbackQuery | ReviewTutorQualityFeedbackCommand): number {
    if ((command.type !== 'list_pending_tutor_quality_feedback' && command.type !== 'review_tutor_quality_feedback')
      || command.actor?.role !== 'admin' || !isCanonicalNumericLearningRef(command.actor.actorId, 'user') || !this.hasValidAccessContext(command.context)) {
      throw new LearningCoreError('invalid_command', '质量复核命令无效')
    }
    return Number(command.actor.actorId.slice('user:'.length))
  }

  private requireCommand(command: SubmitTutorQualityFeedbackCommand): void {
    if (command.type !== 'submit_tutor_quality_feedback'
      || command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')
      || !isCanonicalTutorAnswerRef(command.answerRef)
      || !TUTOR_QUALITY_RATINGS.includes(command.rating)
      || !this.hasValidContext(command.context)) {
      throw new LearningCoreError('invalid_command', 'AI 回答反馈命令无效')
    }
    if (command.rating === 'NOT_HELPFUL' && !TUTOR_QUALITY_CATEGORIES.includes(command.category as TutorQualityCategory)) {
      throw new LearningCoreError('invalid_command', '请选择不满意的原因')
    }
    if (!this.hasOptionalText(command.detail, 1000) || !this.hasOptionalText(command.correction, 2000)) {
      throw new LearningCoreError('invalid_command', 'AI 回答反馈内容无效')
    }
  }

  private hasValidContext(context: SubmitTutorQualityFeedbackCommand['context']): boolean {
    return typeof context?.requestId === 'string' && context.requestId.trim().length > 0
      && typeof context.idempotencyKey === 'string' && context.idempotencyKey.trim().length > 0
      && typeof context.correlationId === 'string' && context.correlationId.trim().length > 0
      && typeof context.occurredAt === 'string' && Number.isFinite(Date.parse(context.occurredAt))
  }

  private hasValidAccessContext(context: LearningAccessContext): boolean {
    return typeof context?.requestId === 'string' && context.requestId.trim().length > 0
      && typeof context.correlationId === 'string' && context.correlationId.trim().length > 0
      && typeof context.occurredAt === 'string' && Number.isFinite(Date.parse(context.occurredAt))
  }

  private reviewFingerprint(command: ReviewTutorQualityFeedbackCommand): string {
    return createHash('sha256').update(JSON.stringify([command.actor.actorId, command.feedbackRef, command.revisionRef, command.decision, command.expectedStateVersion])).digest('hex')
  }

  private submitFingerprint(command: SubmitTutorQualityFeedbackCommand): string {
    return createHash('sha256').update(JSON.stringify([
      command.actor.actorId, command.answerRef, command.rating, command.category || null,
      command.detail?.trim() || null, command.correction?.trim() || null,
      command.expectedStateVersion ?? null,
    ])).digest('hex')
  }

  private hasOptionalText(value: unknown, maxLength: number): boolean {
    return value === undefined || (typeof value === 'string' && value.length <= maxLength)
  }
}

function isCanonicalTutorAnswerRef(value: unknown): value is string {
  return typeof value === 'string'
    && /^tutor-answer:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function isCanonicalFeedbackRef(value: unknown): value is string { return typeof value === 'string' && /^tutor-quality-feedback:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
function isCanonicalRevisionRef(value: unknown): value is string { return typeof value === 'string' && /^tutor-quality-feedback-revision:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
