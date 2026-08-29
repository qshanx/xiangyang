export type ClassTeachingReviewInput = {
  classRef: string
  localStart: string
  localEnd: string
  timezone: string
}

export type ClassTeachingReviewInputSnapshot = {
  rosterCount: number
  coveredLearnerCount: number
  activityCount: number
}

/** Private, sanitized input seam. Raw learner snapshots never leave this Module. */
export interface ClassTeachingReviewSource {
  read(input: ClassTeachingReviewInput): Promise<ClassTeachingReviewInputSnapshot>
}
