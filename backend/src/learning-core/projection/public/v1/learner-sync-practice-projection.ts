export type LearnerSyncPracticeUnit = {
  unitRef: string
  title: string
}

export type LearnerSyncPracticeLesson = {
  lessonRef: string
  title: string
  unitRef: string
  unitTitle: string
  hasQuestions: boolean
  questionCount: number
  completedCount: number
  totalAnswered: number
  accuracy: number
  lastPractice: Date | null
}

export type LearnerSyncPracticeCourse = {
  courseRef: string
  courseName: string
  subjectName: string
  gradeName: string
  projectRef: string
  projectName: string
  units: LearnerSyncPracticeUnit[]
  lessons: LearnerSyncPracticeLesson[]
}
