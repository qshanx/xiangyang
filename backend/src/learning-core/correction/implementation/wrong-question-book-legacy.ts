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
  createdAt: string
}

/**
 * Count-only projection of the book for lightweight surfaces (student dashboard).
 * It carries no question content, so it may cross module boundaries freely.
 */
export type WrongQuestionBookSummary = {
  pendingCount: number
  resolvedCount: number
  nextWrongRef: string | null
  nextWrongCoachingStarted: boolean
}

export interface WrongQuestionBookLegacyReader {
  list(actorRef: string): Promise<WrongQuestionBookLegacyItem[]>
  summary(actorRef: string): Promise<WrongQuestionBookSummary>
}
