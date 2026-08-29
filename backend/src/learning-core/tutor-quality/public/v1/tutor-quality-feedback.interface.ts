import type { ActorContext, CommandContext } from '../../../public/v1/learning-unit.interface'

export const TUTOR_QUALITY_RATINGS = ['HELPFUL', 'NOT_HELPFUL'] as const
export const TUTOR_QUALITY_CATEGORIES = [
  'ANSWER_INCORRECT',
  'CHAPTER_PAGE_WRONG',
  'SOURCE_WRONG',
  'INCOMPLETE',
  'IRRELEVANT',
  'OTHER',
] as const

export type TutorQualityRating = typeof TUTOR_QUALITY_RATINGS[number]
export type TutorQualityCategory = typeof TUTOR_QUALITY_CATEGORIES[number]

export type SubmitTutorQualityFeedbackCommand = {
  type: 'submit_tutor_quality_feedback'
  actor: ActorContext
  context: CommandContext
  /** A stable LearningUnit answer reference; the owner resolves its private snapshot. */
  answerRef: string
  rating: TutorQualityRating
  category?: TutorQualityCategory
  detail?: string
  correction?: string
}

/**
 * Feedback is a product-quality signal, not LearningEvidence. Its private
 * question, answer and source snapshots never leave this owner.
 */
export type TutorQualityFeedbackOutcome = {
  feedbackRef: string
  answerRef: string
  rating: TutorQualityRating
  category: TutorQualityCategory | null
  detail: string | null
  correction: string | null
  reviewStatus: 'PENDING' | 'NOT_REQUIRED'
  updatedAt: string
}

export interface TutorQualityFeedback {
  submit(command: SubmitTutorQualityFeedbackCommand): Promise<TutorQualityFeedbackOutcome>
}
