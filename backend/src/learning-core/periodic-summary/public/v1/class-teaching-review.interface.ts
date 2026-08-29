import type { ActorContext } from '../../../public/v1/learning-unit.interface'
import type { LearningAccessContext } from '../../../access/public/v1'

export type ClassTeachingReviewQuery = {
  actor: ActorContext
  classRef: string
  startDate: string
  endDate: string
  context: LearningAccessContext
}

/**
 * A synchronous, teacher-only Demo projection. It is deliberately derived
 * from immutable learner summaries and does not own class or learner state.
 */
export type ClassTeachingReview = {
  reviewRef: string
  classRef: string
  className: string
  localStart: string
  localEnd: string
  timezone: string
  status: 'completed'
  rosterCount: number
  coveredLearnerCount: number
  insufficientDataCount: number
  activityCount: number
  accessAuditRef: string
}

export interface ClassTeachingReviewReader {
  trigger(query: ClassTeachingReviewQuery): Promise<ClassTeachingReview>
  read(query: ClassTeachingReviewQuery): Promise<ClassTeachingReview>
}
