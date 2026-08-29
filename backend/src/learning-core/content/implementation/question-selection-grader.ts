/** Internal-only grading capability. It is intentionally absent from public/v1. */
export const QUESTION_SELECTION_GRADER = Symbol('QUESTION_SELECTION_GRADER')

export type QuestionSelectionGrade = { questionRef: string; correct: boolean; correctAnswer: string }

export interface QuestionSelectionGrader {
  grade(request: { selectionRef: string; responses: Array<{ questionRef: string; answer: string }> }): Promise<QuestionSelectionGrade[]>
}
