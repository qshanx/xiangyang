import type {
  ActorContext,
  CommandContext,
} from '../../../public/v1/learning-unit.interface'

export type CompleteLearnerLessonCommand = {
  actor: ActorContext
  context: CommandContext
  lessonRef: string
  /** Legacy adapters only; canonical callers never provide client elapsed time. */
  durationMinutes?: number
  expectedLessonSourceVersion?: string
  expectedProgressVersion?: string
}

export type LearnerCourseProgressOutcome = {
  learnerRef: string
  courseRef: string
  lessonRef: string
  correlationId: string
  stateVersion: number
  status: 'completed'
  completion: 'created' | 'updated' | 'already_completed'
  completedAt: string
  durationMinutes: number
  lessonSourceVersion: string
  progressVersion: string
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
