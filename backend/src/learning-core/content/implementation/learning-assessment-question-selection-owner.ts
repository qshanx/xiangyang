import type { ReviewedQuestionPresentation } from '../public/v1/question-supply.interface'
import type { WrittenResponseScoringCriterion } from './written-response-content'

/** LearningAssessment-only selection. It never expands the public objective QuestionSupply contract. */
export const LEARNING_ASSESSMENT_QUESTION_SELECTION_OWNER = Symbol('LEARNING_ASSESSMENT_QUESTION_SELECTION_OWNER')

export type LearningAssessmentSelectionResult = {
  selectionRef: string
  items: ReviewedQuestionPresentation[]
  gradingSnapshot: Array<
    | { questionRef: string; kind: 'objective'; correctAnswer: string }
    | { questionRef: string; kind: 'written_response'; correctAnswer: string; scoringRubric: WrittenResponseScoringCriterion[] }
  >
}

export type LearningAssessmentQuestionSelectionOwner = {
  selectForLearningAssessment(request: {
    learnerRef: string
    lessonRef: string
    knowledgePointRef: string
    kind: 'pre_class' | 'post_class'
    selectionBusinessKey: string
  }): Promise<LearningAssessmentSelectionResult>

  /**
   * Issue #530 step-4 quiz: 3-5 reviewed items composed across every learned
   * knowledge point of the lesson, excluding the question refs this attempt
   * already used in its pre-class quiz.
   */
  selectForLessonPostClass(request: {
    learnerRef: string
    lessonRef: string
    knowledgePointRefs: string[]
    excludeQuestionRefs: string[]
    selectionBusinessKey: string
  }): Promise<LearningAssessmentSelectionResult>
}
