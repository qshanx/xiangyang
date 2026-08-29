import type { ReviewedQuestionPresentation } from '../public/v1/question-supply.interface'

/** LearningRound-only question selection capability. It is never root public/v1. */
export const LEARNING_ROUND_QUESTION_SELECTION_OWNER = Symbol('LEARNING_ROUND_QUESTION_SELECTION_OWNER')

export type LearningRoundQuestionSelectionOwner = {
  selectForLearningRound(request: {
    learnerRef: string
    lessonRef: string
    knowledgePointRef: string
    selectionBusinessKey: string
    excludeQuestionRefs?: string[]
  }): Promise<{
    selectionRef: string
    items: ReviewedQuestionPresentation[]
    gradingSnapshot: Array<{ questionRef: string; correctAnswer: string }>
  }>
}
