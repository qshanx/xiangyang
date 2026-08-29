import type {
  ReviewedWholePaperAttemptCreation,
  ReviewedWholePaperItemState,
  ReviewedWholePaperRevisionState,
  ReviewedWholePaperState,
  ReviewedWholePaperTeacherRef,
} from './reviewed-whole-paper-state'

/**
 * Module-private persistence seam for #110. A later Prisma adapter must decode
 * every JSON snapshot through the sibling decoder before returning it to the
 * owner; no external caller receives rows, Prisma models, or private snapshots.
 */
export interface ReviewedWholePaperStore {
  createAttempt(input: ReviewedWholePaperAttemptCreation): Promise<ReviewedWholePaperCreateAttemptResult>
  findAttempt(input: { attemptRef: string, privacyOwnerRef: ReviewedWholePaperTeacherRef }): Promise<ReviewedWholePaperAggregate | undefined>
  appendRevision(input: {
    attemptRef: string
    expectedAttemptVersion: number
    revision: ReviewedWholePaperRevisionState
    items: ReviewedWholePaperItemState[]
  }): Promise<ReviewedWholePaperAggregate>
  reservePublication(input: {
    attemptRef: string
    revision: number
    expectedAttemptVersion: number
    idempotencyKey: string
    commandFingerprint: string
    privacyOwnerRef: ReviewedWholePaperTeacherRef
  }): Promise<ReviewedWholePaperPublicationReservation>
}

export type ReviewedWholePaperAggregate = {
  attemptRef: string
  privacyOwnerRef: ReviewedWholePaperTeacherRef
  state: ReviewedWholePaperState
  attemptVersion: number
  activeRevision: number
  items: ReviewedWholePaperItemState[]
  revisions: ReviewedWholePaperRevisionState[]
}

export type ReviewedWholePaperCreateAttemptResult = {
  attempt: ReviewedWholePaperAggregate
  replayed: boolean
}

export type ReviewedWholePaperPublicationReservation = {
  receiptRef: string
  publicationKey: string
  state: 'pending' | 'published' | 'failed'
  replayed: boolean
}
