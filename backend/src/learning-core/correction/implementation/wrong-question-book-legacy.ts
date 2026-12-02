import type { WrongQuestionReflection, WrongQuestionReflectionRange } from './wrong-question-reflection'
import type { WrongQuestionReviewSchedule } from './wrong-question-review-schedule'

/**
 * Private compatibility shape for the old student wrong-question route.
 * It must not cross learning-core/public/v1 because it contains answer data.
 */
export type WrongQuestionBookLegacyItem = {
  wrongQuestionRef: string
  canCorrectOriginal?: true
  notebookId?: number | null
  questionRef: string
  subject?: string
  title: string
  questionType?: string
  sourceCourseName?: string
  sourceLessonTitle?: string
  knowledgePoints: string[]
  knowledgePointStatus?: 'matched' | 'pending' | 'missing'
  catalogKnowledgePoints?: Array<{ ref: string; name: string; chapterTitle?: string }>
  coachingStarted?: boolean
  coachingCompletedAt?: string
  hasSourceImage?: boolean
  options: Array<{ label: string; content: string }>
  learnerAnswer: string
  correctAnswer: string
  analysis?: string
  errorReason: string
  wrongCount: number
  errorOccurrenceCount?: number
  resolved: boolean
  reviewSchedule?: WrongQuestionReviewSchedule
  createdAt: string
}

/**
 * Lightweight projection for student dashboard surfaces. The next review
 * includes its original title and calendar dates without answer data.
 */
export type WrongQuestionBookSummary = {
  pendingCount: number
  resolvedCount: number
  nextWrongRef: string | null
  nextWrongCoachingStarted: boolean
  reviewDueCount?: number
  nextReviewWrongRef?: string | null
  nextReview?: {
    title: string
    correctionDate: string
    dueDate: string
    round: 3 | 7
    isDueToday: boolean
  }
}

export interface WrongQuestionBookLegacyReader {
  list(actorRef: string): Promise<WrongQuestionBookLegacyItem[]>
  summary(actorRef: string): Promise<WrongQuestionBookSummary>
  reflection?(actorRef: string, range: WrongQuestionReflectionRange): Promise<WrongQuestionReflection>
}
