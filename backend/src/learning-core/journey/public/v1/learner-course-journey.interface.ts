export type LearnerCourseSummary = {
  courseRef: string
  /** Present only when the course comes from a student project assignment. */
  projectRef?: string
  name: string
  subject: string
  grade: string
  /** Present on production reads; older compatibility fixtures may omit it. */
  subjectRef?: string
  gradeRef?: string
  totalLessons: number
  completedLessons: number
  progress: number
  lastStudy?: string
  lastCompletedAt?: string
  nextLessonRef?: string
  nextLessonTitle?: string
  /** Opaque Journey-owned catalog fence used only while building a browse version. */
  catalogVersion?: string
  receivedAt?: string
}

export type LearnerCourseBrowseStatus = 'not_started' | 'in_progress' | 'completed'

export type LearnerCourseBrowseItem = {
  courseRef: string
  safeTitle: string
  subjectRef: string
  safeSubjectName: string
  gradeRef: string | null
  safeGradeName: string | null
  completedLessons: number
  totalLessons: number
  progressPercent: number
  lastCompletedAt: string | null
  nextLessonRef: string | null
  nextLessonTitle: string | null
}

export type LearnerCoursePage = {
  schemaVersion: 1
  asOf: string
  browseVersion: string
  items: LearnerCourseBrowseItem[]
  nextCursor: string | null
}

export type LearnerCourseUnit = {
  unitRef: string
  title: string
  type: string
  durationMinutes: number
  isFree: boolean
  lessons: Array<{
    lessonRef: string
    title: string
    type: string
    durationMinutes: number
    isFree: boolean
    completed: boolean
    hasContent: boolean
  }>
}

export type LearnerCourseDetail = {
  courseRef: string
  name: string
  subject: string
  grade: string
  totalLessons: number
  completedLessons: number
  progress: number
  units: LearnerCourseUnit[]
}

export type LearnerLessonNavigation = {
  lessonRef: string
  title: string
  index: number
}

export type LearnerLessonDetail = {
  lessonRef: string
  courseRef: string
  title: string
  content: string
  durationMinutes: number
  lessonSourceVersion: string
  progressVersion: string
  courseName: string
  chapterTitle: string
  completed: boolean
  completedAt?: string
  progress: {
    totalLessons: number
    completedLessons: number
    percent: number
  }
  previousLesson?: LearnerLessonNavigation
  nextLesson?: LearnerLessonNavigation
}

export type LearnerCoursesQuery = {
  view: 'courses'
  actorRef: string
  /** Omitted by legacy readers; canonical callers receive a bounded page. */
  limit?: number
  cursor?: string
  status?: LearnerCourseBrowseStatus
  subjectRef?: string
  keyword?: string
}

export type LearnerCourseQuery = {
  view: 'course'
  actorRef: string
  courseRef: string
}

export type LearnerLessonQuery = {
  view: 'lesson'
  actorRef: string
  lessonRef: string
}

export type LearnerCourseContinuationQuery = {
  view: 'continuation'
  actorRef: string
}

export type LearnerCourseJourneyQuery =
  | LearnerCoursesQuery
  | LearnerCourseQuery
  | LearnerLessonQuery
  | LearnerCourseContinuationQuery

export type LearnerCoursesResult = {
  view: 'courses'
  courses: LearnerCourseSummary[]
  /** Bounded canonical browse data. Legacy callers continue to use `courses`. */
  page?: LearnerCoursePage
}

export type LearnerCourseResult = {
  view: 'course'
  course: LearnerCourseDetail
}

export type LearnerLessonResult = {
  view: 'lesson'
  lesson: LearnerLessonDetail
}

export type LearnerCourseContinuationResult = {
  view: 'continuation'
  continuation: {
    courseRef: string
    lessonRef: string
    progress: {
      totalLessons: number
      completedLessons: number
      percent: number
    }
    lessonSourceVersion: string
    continuationVersion: string
  } | null
}

export type LearnerCourseJourneyResult =
  | LearnerCoursesResult
  | LearnerCourseResult
  | LearnerLessonResult
  | LearnerCourseContinuationResult

export interface LearnerCourseJourney {
  read(query: LearnerCoursesQuery): Promise<LearnerCoursesResult>
  read(query: LearnerCourseQuery): Promise<LearnerCourseResult>
  read(query: LearnerLessonQuery): Promise<LearnerLessonResult>
  read(query: LearnerCourseContinuationQuery): Promise<LearnerCourseContinuationResult>
}
