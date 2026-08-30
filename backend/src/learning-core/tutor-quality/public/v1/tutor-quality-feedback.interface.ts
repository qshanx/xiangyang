import type { ActorContext, CommandContext } from '../../../public/v1/learning-unit.interface'
import type { LearningAccessContext } from '../../../access/public/v1/learning-access.interface'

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
  /** Required when replacing an existing feedback aggregate. */
  expectedStateVersion?: number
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
  revisionRef: string
  stateVersion: number
  updatedAt: string
  /** Numeric bridge for the legacy V2 HTTP adapter only. */
  compatibilityId?: number
}

export type TutorQualityFeedbackHistory = {
  feedbackRef: string
  rating: TutorQualityRating
  category: TutorQualityCategory | null
  detail: string | null
  correction: string | null
  reviewStatus: 'PENDING' | 'NOT_REQUIRED'
  revisionRef: string
  stateVersion: number
  updatedAt: string
  /** Private V2 adapter may project this as its historical numeric `id`. */
  compatibilityId?: number
}

export type TutorQualityReviewActor = {
  actorId: string
  role: 'admin'
}

export type PendingTutorQualityFeedback = {
  feedbackRef: string
  revisionRef: string
  category: TutorQualityCategory
  detail: string | null
  correction: string | null
  questionSnapshot: string
  answerSnapshot: string
  sourcesSnapshot: unknown[]
  hasAttachment: boolean
  questionTruncated: boolean
  answerTruncated: boolean
  sourcesTruncated: boolean
  submittedAt: string
  stateVersion: number
}

export type ListPendingTutorQualityFeedbackQuery = {
  type: 'list_pending_tutor_quality_feedback'
  actor: TutorQualityReviewActor
  context: LearningAccessContext
  limit?: number
}

export type PendingTutorQualityFeedbackQuery = ListPendingTutorQualityFeedbackQuery & {
  feedbackRef: string
}

export type ReviewTutorQualityFeedbackCommand = {
  type: 'review_tutor_quality_feedback'
  actor: TutorQualityReviewActor
  context: CommandContext
  feedbackRef: string
  revisionRef: string
  decision: 'accepted' | 'dismissed'
  expectedStateVersion: number
}

export type TutorQualityFeedbackReviewOutcome = {
  feedbackRef: string
  revisionRef: string
  reviewStatus: 'ACCEPTED' | 'DISMISSED'
  stateVersion: number
  reviewedAt: string
}

export interface TutorQualityFeedback {
  submit(command: SubmitTutorQualityFeedbackCommand): Promise<TutorQualityFeedbackOutcome>
  /** Batch-only history overlay. Missing or unavailable answers map to null. */
  history(input: { learnerRef: string; answerRefs: string[] }): Promise<Map<string, TutorQualityFeedbackHistory | null>>
  listPending(query: ListPendingTutorQualityFeedbackQuery): Promise<PendingTutorQualityFeedback[]>
  getPending(query: PendingTutorQualityFeedbackQuery): Promise<PendingTutorQualityFeedback>
  review(command: ReviewTutorQualityFeedbackCommand): Promise<TutorQualityFeedbackReviewOutcome>
}
