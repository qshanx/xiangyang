export type LearnerCourseSummary = {
  courseRef: string
  projectRef: string
  name: string
  subject: string
  grade: string
  totalLessons: number
  completedLessons: number
  progress: number
  lastStudy?: string
  receivedAt?: string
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

export type LearnerCourseJourneyQuery =
  | LearnerCoursesQuery
  | LearnerCourseQuery
  | LearnerLessonQuery

export type LearnerCoursesResult = {
  view: 'courses'
  courses: LearnerCourseSummary[]
}

export type LearnerCourseResult = {
  view: 'course'
  course: LearnerCourseDetail
}

export type LearnerLessonResult = {
  view: 'lesson'
  lesson: LearnerLessonDetail
}

export type LearnerCourseJourneyResult =
  | LearnerCoursesResult
  | LearnerCourseResult
  | LearnerLessonResult

export interface LearnerCourseJourney {
  read(query: LearnerCoursesQuery): Promise<LearnerCoursesResult>
  read(query: LearnerCourseQuery): Promise<LearnerCourseResult>
  read(query: LearnerLessonQuery): Promise<LearnerLessonResult>
}
