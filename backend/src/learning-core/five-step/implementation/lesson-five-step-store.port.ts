import type { LearningCoreError } from '../../public/v1'

export type FiveStepStepStatus = 'pending' | 'in_progress' | 'completed' | 'not_applicable'

export type FiveStepStepView = {
  step: number
  title: string
  status: FiveStepStepStatus
}

export type FiveStepProgressView = {
  lessonRef: string
  lessonTitle: string
  attempt: number
  state: 'active' | 'completed'
  currentStep: number
  revision: number
  completedAt: string | null
  steps: FiveStepStepView[]
  /** The knowledge point the pre-class quiz should review; null on first learning. */
  preClassKnowledgePointRef: string | null
  preClassReason: 'previous_learning_review_available' | 'first_learning'
  /** Latest completed learning round of this lesson; anchors post-class quiz and reflection. */
  latestCompletedRoundRef: string | null
}

export type StoredFiveStepLearning = {
  id: number
  learnerId: number
  courseId: number
  lessonId: number
  attempt: number
  state: string
  currentStep: number
  revision: number
  lastTransitionAt: Date
  completedAt: Date | null
}

/** Privacy-safe five-step summary for teachers and guardians (issue #530). */
export type FiveStepSafeProjection = {
  lessonRef: string
  lessonTitle: string
  attempt: number
  state: 'active' | 'completed'
  currentStep: number
  currentStepTitle: string
  nextAction: string
  lastTransitionAt: string
  completedAt: string | null
  preClass: { status: FiveStepStepStatus; objectiveScore: string | null }
  postClass: { status: FiveStepStepStatus; objectiveScore: string | null; pendingRubricReview: boolean; unresolvedCorrectionCount: number }
}

export type StoredFiveStepEvent = {
  id: number
  lessonFiveStepLearningId: number
  revision: number
  step: number
  transition: string
  assessmentRef: string | null
  summary: unknown
  occurredAt: Date
}

export type CompletedAssessmentEvidence = {
  assessmentRef: string
  knowledgePointId: number | null
  learningRoundId: number | null
  outcome: {
    objectiveScore: string
    writtenReviewRequired: boolean
    items: Array<{ questionRef: string; status: string }>
  } | null
}

export type WrongQuestionResolution = { questionId: number; resolved: boolean }

/**
 * Persistence port for the lesson five-step progress spine (ADR-0020).
 * The spine only orchestrates and records stage facts; quizzes, rounds,
 * corrections and reflections keep their own owners.
 */
export interface LessonFiveStepStore {
  transaction<T>(work: (tx: LessonFiveStepTransaction) => Promise<T>): Promise<T>
}

export interface LessonFiveStepTransaction {
  findLesson(input: { lessonId: number }): Promise<{ id: number; title: string; courseId: number } | null>
  listKnowledgePointIds(input: { lessonId: number }): Promise<number[]>
  findLatestLearning(input: { learnerId: number; lessonId: number }): Promise<StoredFiveStepLearning | null>
  countAttempts(input: { learnerId: number; lessonId: number }): Promise<number>
  createLearning(input: { learnerId: number; courseId: number; lessonId: number; attempt: number }): Promise<StoredFiveStepLearning>
  updateLearning(input: { id: number; currentStep: number; state: 'active' | 'completed'; revision: number; completedAt: Date | null }): Promise<void>
  findEvents(input: { learningId: number }): Promise<StoredFiveStepEvent[]>
  insertEvent(input: { lessonFiveStepLearningId: number; revision: number; step: number; transition: 'entered' | 'completed' | 'not_applicable'; assessmentRef?: string | null; summary?: unknown }): Promise<StoredFiveStepEvent>
  findPreviousCompletedSession(input: { learnerId: number; courseId: number }): Promise<{ lessonId: number; knowledgePointId: number | null; updatedAt: Date } | null>
  findCompletedAssessment(input: { learnerId: number; lessonId: number; kind: 'pre_class' | 'post_class' }): Promise<CompletedAssessmentEvidence | null>
  countCompletedLessonRounds(input: { learnerId: number; lessonId: number }): Promise<number>
  findLatestCompletedLessonRound(input: { learnerId: number; lessonId: number }): Promise<number | null>
  findUnresolvedWrongQuestions(input: { learnerId: number; questionIds: number[] }): Promise<WrongQuestionResolution[]>
  hasLessonReflection(input: { learnerId: number; lessonId: number }): Promise<boolean>
  questionTypeDistribution(input: { lessonId: number }): Promise<Record<string, number>>
}

export type { LearningCoreError }
