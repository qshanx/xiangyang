import type { ReviewedWholePaperManualRevision } from './reviewed-whole-paper-manual-revision'
import type { ReviewedWholePaperTeacherRef } from './reviewed-whole-paper-state'

/** Private durable stream for OCR-text review only; it never owns graded items or publication. */
export interface ReviewedWholePaperManualRevisionStore {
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
