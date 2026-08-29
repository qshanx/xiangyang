export type TeacherClassCourseProgressSnapshot = {
  courses: Array<{
    courseRef: string
    courseTitle: string
    learnerCount: number
    totalLessons: number
    totalLessonSlots: number
    completedLessonSlots: number
    completionRate: number
    lessons?: Array<{
      lessonRef: string
      lessonTitle: string
      totalLessonSlots: number
      completedLessonSlots: number
      completionRate: number
      availableQuestionCount: number
    }>
  }>
}

/** Private aggregate source. It receives only a class already authorized by the projection owner. */
export interface TeacherClassCourseProgressSource {
  read(query: { classRef: string; includePreparation?: boolean }): Promise<TeacherClassCourseProgressSnapshot>
}

export class TeacherClassCourseProgressInvalidStateError extends Error {}
