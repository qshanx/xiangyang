export type LearnerDashboardData = {
  profile: {
    greeting: string
    name: string
    gradeName: string | null
    learningGoal: string | null
    userId: number
    avatar: string
  }
  summary: {
    learningIndex: number
    learningIndexText: string
    weekStudyMinutes: number
    totalPracticeQuestions: number
    accuracy: number
    streakDays: number
  }
  today: {
    studyMinutes: number
    completedLessons: number
    practiceQuestions: number
    correctQuestions: number
    wrongQuestions: number
    aiChats: number
  }
  quickEntries: Record<string, { label: string; badge: string; count?: number; completionRate?: number }>
  todayPlan: {
    items: Array<{ type: 'review' | 'course'; title: string; desc: string; route: string }>
    emptyText: string
  }
  recentCourses: Array<{
    id: number
    name: string
    subject: string
    progress: number
    lastStudy: string | null
    completedLessons: number
    totalLessons: number
  }>
  weakPoints: Array<{ subject: string; knowledgePoint: string; wrongCount: number; badgeText: string; route: string }>
  trends: { last7Days: unknown[] }
}
