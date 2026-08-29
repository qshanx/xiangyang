/** Internal admin-only write capability; never exported from content/public/v1. */
export const QUESTION_REVIEW_OWNER = Symbol('QUESTION_REVIEW_OWNER')

export type ReviewQuestionCommand = {
  actorRef: string
  questionRef: string
  decision: 'approve' | 'reject' | 'retire'
  expectedReviewVersion: number
  idempotencyKey: string
  reason?: string
}

export type QuestionReviewOutcome = {
  questionRef: string
  reviewStatus: 'approved' | 'rejected' | 'retired'
  reviewVersion: number
  contentHash: string
}

export interface QuestionReviewOwner {
  review(command: ReviewQuestionCommand): Promise<QuestionReviewOutcome>
}
