import type { LearningAccessContext } from '../public/v1'

export const LEARNING_ACCESS_SYSTEM_TEACHING_REVIEW_ROSTER_ELIGIBILITY = Symbol('LEARNING_ACCESS_SYSTEM_TEACHING_REVIEW_ROSTER_ELIGIBILITY')

export type SystemTeachingReviewRosterEligibilityQuery = {
  classRef: string
  context: LearningAccessContext
}

export type SystemTeachingReviewEligibleRoster = {
  classRef: string
  learnerRefs: Array<`student:${number}`>
  authorizedHeadTeacherRefs: Array<`teacher:${number}`>
  rosterRevision: string
  auditRef: string
}

/** Private system-only revalidation; it is neither a role authorization nor a public Interface. */
export interface SystemTeachingReviewRosterEligibility {
  revalidateSystemEligibleClassRoster(query: SystemTeachingReviewRosterEligibilityQuery): Promise<SystemTeachingReviewEligibleRoster>
}
