/**
 * The reviewed-question boundary.  Callers can select immutable, safe question
 * presentations, but grading material stays inside the content Module.
 */
export type ReviewedQuestionSelectionRequest = {
  requesterRef: string
  learnerRef: string
  chapterRef: string
  knowledgePointRef: string
  targetDifficulty: 1 | 2 | 3
  count: number
  purpose: 'targeted_practice' | 'paper_assessment'
  selectionBusinessKey: string
  excludeQuestionRefs?: string[]
}

export type ReviewedQuestionPresentation = {
  questionRef: string
  snapshotRef: string
  snapshotHash: string
  chapterRef: string
  primaryKnowledgePointRef: string
  sourceLabel: string
  type: string
  difficulty: 1 | 2 | 3
  stem: string
  options: Array<{ label: string; content: string }>
}

export type ReviewedQuestionSelection = {
  status: 'ready'
  selectionRef: string
  policyVersion: 'reviewed-question-selection.v1'
  items: ReviewedQuestionPresentation[]
}

export type ReviewedQuestionSupplyResult = ReviewedQuestionSelection | {
  status: 'insufficient'
  required: number
  available: number
}

export type ReviewedQuestionLessonAvailability = {
  lessonRef: string
  availableQuestionCount: number
}

/**
 * A read-only, lesson-scoped suggestion for an OCR candidate.  It deliberately
 * contains no database question id, grading material, or submit-ready token.
 * PaperAssessment owns candidate provenance; QuestionSupply owns whether a
 * reviewed question is safe to show as a possible match.
 */
export type PaperQuestionSuggestion = {
  suggestionRef: string
  sourceLabel: string
  type: string
  stem: string
  options: Array<{ label: string; content: string }>
}

export type PaperQuestionSuggestionRequest = {
  requesterRef: string
  learnerRef: string
  lessonRef: string
  candidateRef: string
  recognizedText: string
  limit: number
}

export interface QuestionSupply {
  select(request: ReviewedQuestionSelectionRequest): Promise<ReviewedQuestionSupplyResult>
  suggestForPaperCandidate(request: PaperQuestionSuggestionRequest): Promise<PaperQuestionSuggestion[]>
  countAvailableForLessons(request: { lessonRefs: string[] }): Promise<ReviewedQuestionLessonAvailability[]>
}
