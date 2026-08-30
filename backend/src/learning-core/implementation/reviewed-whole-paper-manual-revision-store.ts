import type { ReviewedWholePaperManualRevision, ReviewedWholePaperManualSourceSnapshot } from './reviewed-whole-paper-manual-revision'
import type { ReviewedWholePaperTeacherRef } from './reviewed-whole-paper-state'

/** Private durable stream for OCR-text review only; it never owns graded items or publication. */
export interface ReviewedWholePaperManualRevisionStore {
  /**
   * Rebuilds the owner-scoped immutable source named by the caller's fence.
   * Keeping the fence here lets an identical retry rebuild its original source
   * even after a newer revision has advanced the attempt version.
   */
  readSource(input: {
    attemptRef: string
    privacyOwnerRef: ReviewedWholePaperTeacherRef
    sourceRevision: number
    sourceAttemptVersion: number
  }): Promise<ReviewedWholePaperManualSourceSnapshot>
  append(input: {
    privacyOwnerRef: ReviewedWholePaperTeacherRef
    revision: ReviewedWholePaperManualRevision
  }): Promise<ReviewedWholePaperManualRevisionAppendResult>
  findLatest(input: {
    attemptRef: string
    privacyOwnerRef: ReviewedWholePaperTeacherRef
  }): Promise<ReviewedWholePaperManualRevision | undefined>
}

export type ReviewedWholePaperManualRevisionAppendResult = {
  revision: ReviewedWholePaperManualRevision
  replayed: boolean
}
