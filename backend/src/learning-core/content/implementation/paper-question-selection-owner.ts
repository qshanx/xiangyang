import type { ReviewedQuestionPresentation } from '../public/v1/question-supply.interface'

/** PaperAssessment-only composition capability; never exported by content public/v1. */
export const PAPER_QUESTION_SELECTION_OWNER = Symbol('PAPER_QUESTION_SELECTION_OWNER')

export type FixPaperQuestionSelectionRequest = {
  requesterRef: string
  learnerRef: string
  lessonRef: string
  attemptRef: string
  selectionBusinessKey: string
  choices: Array<{ candidateRef: string; suggestionRef: string; recognizedText: string }>
}

export type FixedPaperQuestionSelection = {
  selectionRef: string
  items: ReviewedQuestionPresentation[]
}

export interface PaperQuestionSelectionOwner {
  fixPaperSelection(request: FixPaperQuestionSelectionRequest): Promise<FixedPaperQuestionSelection>
}
