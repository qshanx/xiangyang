import type { ReviewedQuestionPresentation } from '../public/v1/question-supply.interface'

/** Private capability: task recovery may receive only safe snapshot presentations. */
export const QUESTION_SELECTION_SNAPSHOT_READER = Symbol('QUESTION_SELECTION_SNAPSHOT_READER')

export interface QuestionSelectionSnapshotReader {
  read(input: { learnerRef: string; selectionRef: string }): Promise<{
    policyVersion: 'reviewed-question-selection.v1'
    items: ReviewedQuestionPresentation[]
  }>
}
