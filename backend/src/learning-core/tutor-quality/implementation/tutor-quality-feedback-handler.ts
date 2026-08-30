import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { TutorAnswerIdentityOwner } from '../../implementation/tutor-answer-identity-owner'
import type {
  SubmitTutorQualityFeedbackCommand,
  TutorQualityCategory,
  TutorQualityFeedback,
  TutorQualityFeedbackOutcome,
  TutorQualityRating,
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
  }): Promise<Omit<TutorQualityFeedbackOutcome, 'answerRef'>>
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
    })
    return { ...outcome, answerRef: command.answerRef }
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

  private hasOptionalText(value: unknown, maxLength: number): boolean {
    return value === undefined || (typeof value === 'string' && value.length <= maxLength)
  }
}

function isCanonicalTutorAnswerRef(value: unknown): value is string {
  return typeof value === 'string'
    && /^tutor-answer:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}
