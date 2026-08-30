/**
 * Private QuestionSupply use case for a reviewed whole-paper item.  It is
 * deliberately separate from the fixed-three PaperQuestionSelectionOwner:
 * the caller supplies a single, already reviewed item and gets either one
 * immutable grading snapshot or an explicit no-match result.
 */
export type ReviewedWholePaperQuestionMatchRequest = {
  teacherRef: `teacher:${number}`
  learnerRef: `student:${number}`
  classRef: `class:${number}`
  courseRef: `course:${number}`
  bindingRef: `course-content-binding:${string}`
  lessonRef: `lesson:${number}`
  questionText: string
  studentAnswer: string
}

export type ReviewedWholePaperQuestionSnapshot = {
  kind: 'matched'
  questionRef: `question:${number}`
  snapshotRef: `question-snapshot:${number}:${number}`
  snapshotVersion: number
  snapshotHash: string
  answerRuleHash: string
  lessonRef: `lesson:${number}`
  knowledgePointRef: `knowledge-point:${number}`
  answerIsCorrect: boolean
}

export type ReviewedWholePaperQuestionMatch = ReviewedWholePaperQuestionSnapshot | { kind: 'unmatched' }

export interface ReviewedWholePaperQuestionSnapshotOwner {
  matchReviewedWholePaperQuestion(request: ReviewedWholePaperQuestionMatchRequest): Promise<ReviewedWholePaperQuestionMatch>
}

export const REVIEWED_WHOLE_PAPER_QUESTION_SNAPSHOT_OWNER = Symbol('REVIEWED_WHOLE_PAPER_QUESTION_SNAPSHOT_OWNER')
