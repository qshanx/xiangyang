export type LearnerPracticeKind = 'smart' | 'special'

export type LearnerPracticeItem = {
  lessonId: number
  lessonTitle: string
  unitTitle: string
  courseId?: number
  courseName: string
  subjectName: string
  gradeName?: string
  totalQuestions: number
  wrongCount: number
  correctCount: number
  accuracy: number
  availableQuestions: number
  lastPractice: Date | null
  reason?: string
}
