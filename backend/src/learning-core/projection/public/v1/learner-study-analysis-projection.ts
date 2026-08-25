export type LearnerStudyAnalysisData = {
  stats: {
    totalMinutes: number
    lessonCount: number
    completionRate: number
    accuracy: number
  }
  accuracyTrend: Array<{ date: string; accuracy: number }>
  courseProgress: Array<{
    courseId: number
    courseName: string
    completed: number
    total: number
    percent: number
  }>
  weakKnowledge: Array<{ subject: string; count: number }>
  suggestions: string[]
}
