import type { TeacherAssignableScope } from '../public/v1'

export type TeacherAssignableContentCursor = {
  courseRef: string
  lessonRef: string
  bindingRef: string
}

export interface TeacherAssignableContentSource {
  list(query: {
    classRef: string
    normalizedQuery: string
    after?: TeacherAssignableContentCursor
    limit: number
  }): Promise<TeacherAssignableScope[]>
}

export class TeacherAssignableContentInvalidStateError extends Error {
  constructor() {
    super('Teacher assignable content is invalid')
    this.name = 'TeacherAssignableContentInvalidStateError'
  }
}
