import type {
  ActorContext,
  CommandContext,
} from '../../../public/v1/learning-unit.interface'

export type CompleteLearnerLessonCommand = {
  actor: ActorContext
  context: CommandContext
  lessonRef: string
  durationMinutes: number
}

export type LearnerCourseProgressOutcome = {
  learnerRef: string
  courseRef: string
  lessonRef: string
  correlationId: string
  stateVersion: number
  status: 'completed'
  completion: 'created' | 'updated'
  completedAt: string
  durationMinutes: number
  progress: {
    completedLessons: number
    totalLessons: number
    percent: number
  }
  nextLessonRef?: string
  evidenceRefs: string[]
}

export interface LearnerCourseProgress {
  complete(command: CompleteLearnerLessonCommand): Promise<LearnerCourseProgressOutcome>
}
