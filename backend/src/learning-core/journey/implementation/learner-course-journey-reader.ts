import type {
  LearnerCourseJourneyQuery,
  LearnerCourseJourneyResult,
} from '../public/v1'

export type LearnerCourseGoalSourceSnapshot = {
  lessonRef: string
  courseRef: string
  lessonTitle: string
  contentRefs: string[]
  lessonEligibilityRevision: string
}

export interface LearnerCourseJourneyReader {
  read(query: LearnerCourseJourneyQuery): Promise<LearnerCourseJourneyResult>
  /** Internal-only capability: LearningUnit owns the resulting goal version. */
  readGoalSource?(request: {
    actorRef: string
    lessonRef: string
  }): Promise<LearnerCourseGoalSourceSnapshot>
  checkBoundSource?(request: {
    actorRef: string
    binding: { lessonRef: string; courseRef: string }
  }): Promise<'authorized' | 'revoked' | 'missing'>
}

export class LearnerCourseJourneyNotFound extends Error {
  constructor(readonly resource: 'course' | 'lesson') {
    super(`${resource} not found`)
    this.name = 'LearnerCourseJourneyNotFound'
  }
}
