import type { CommandContext } from '../../public/v1'

export type LearnerLessonCompletionRequest = {
  learnerRef: string
  context: CommandContext
  lessonRef: string
  durationMinutes: number
}

export type LearnerLessonCompletionResult = {
  learnerRef: string
  courseRef: string
  lessonRef: string
  correlationId: string
  stateVersion: number
  completion: 'created' | 'updated'
  completedAt: string
  durationMinutes: number
  completedLessons: number
  totalLessons: number
  nextLessonRef?: string
  evidenceRefs: string[]
}

export interface LearnerCourseProgressProcessor {
  complete(request: LearnerLessonCompletionRequest): Promise<LearnerLessonCompletionResult>
}
