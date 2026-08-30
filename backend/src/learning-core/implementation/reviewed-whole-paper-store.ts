import type {
  ReviewedWholePaperAttemptCreation,
  ReviewedWholePaperItemState,
  ReviewedWholePaperPageBlockState,
  ReviewedWholePaperRevisionState,
  ReviewedWholePaperState,
  ReviewedWholePaperTeacherRef,
  TrustedReviewedWholePaperOcrPage,
} from './reviewed-whole-paper-state'

/**
 * Module-private persistence seam for #110. A later Prisma adapter must decode
 * every JSON snapshot through the sibling decoder before returning it to the
 * owner; no external caller receives rows, Prisma models, or private snapshots.
 */
export interface ReviewedWholePaperStore extends ReviewedWholePaperAttemptScopeStore {
  createAttempt(input: ReviewedWholePaperAttemptCreation): Promise<ReviewedWholePaperCreateAttemptResult>
  findAttempt(input: { attemptRef: string, privacyOwnerRef: ReviewedWholePaperTeacherRef }): Promise<ReviewedWholePaperAggregate | undefined>
  appendRevision(input: {
    attemptRef: string
    expectedAttemptVersion: number
    revision: ReviewedWholePaperRevisionState
    items: ReviewedWholePaperItemState[]
  }): Promise<ReviewedWholePaperAggregate>
  /** Ends an unconfirmed draft without creating learning evidence. */
  abandon(input: {
    attemptRef: string
    expectedAttemptVersion: number
    privacyOwnerRef: ReviewedWholePaperTeacherRef
  }): Promise<ReviewedWholePaperAggregate>
  reservePublication(input: {
    attemptRef: string
    revision: number
    expectedAttemptVersion: number
    idempotencyKey: string
    commandFingerprint: string
    privacyOwnerRef: ReviewedWholePaperTeacherRef
  }): Promise<ReviewedWholePaperPublicationReservation>
  /** Private preview of the immutable revision facts used by publication. */
  preparePublicationCompletion(input: {
    attemptRef: string
    receiptRef: string
    privacyOwnerRef: ReviewedWholePaperTeacherRef
  }): Promise<ReviewedWholePaperPublicationWorkItem>
  finalizePublication(input: {
    attemptRef: string
    receiptRef: string
    expectedAttemptVersion: number
    privacyOwnerRef: ReviewedWholePaperTeacherRef
    finalizedByRef: string
    occurredAt: string
    requestId: string
    correlationId: string
    causationId?: string
  }): Promise<ReviewedWholePaperPublicationFinalization>
  listPendingPublicationRecoveries(input: {
    limit: number
  }): Promise<ReviewedWholePaperPendingPublicationRecovery[]>
  beginRecognition(input: {
    attemptRef: string
    expectedAttemptVersion: number
    privacyOwnerRef: ReviewedWholePaperTeacherRef
  }): Promise<ReviewedWholePaperAggregate>
  completeRecognition(input: {
    attemptRef: string
    expectedAttemptVersion: number
    ocrGeneration: number
    pages: TrustedReviewedWholePaperOcrPage[]
    privacyOwnerRef: ReviewedWholePaperTeacherRef
  }): Promise<ReviewedWholePaperRecognitionResult>
  failRecognition(input: {
    attemptRef: string
    expectedAttemptVersion: number
    ocrGeneration: number
    privacyOwnerRef: ReviewedWholePaperTeacherRef
  }): Promise<ReviewedWholePaperAggregate>
}

/**
 * Minimal owner-scoped authorization input. It deliberately excludes OCR,
 * items, revisions, scores, and the original asset locator.
 */
export interface ReviewedWholePaperAttemptScopeStore {
  readAttemptScope(input: {
    attemptRef: string
    privacyOwnerRef: ReviewedWholePaperTeacherRef
  }): Promise<ReviewedWholePaperAttemptScope>
}

export type ReviewedWholePaperAttemptScope = {
  attemptRef: string
  privacyOwnerRef: ReviewedWholePaperTeacherRef
  learnerRef: `student:${number}`
  classRef: `class:${number}`
  courseRef: `course:${number}`
  bindingRef: `course-content-binding:${string}`
  attemptVersion: number
}

export type ReviewedWholePaperAggregate = {
  attemptRef: string
  privacyOwnerRef: ReviewedWholePaperTeacherRef
  state: ReviewedWholePaperState
  attemptVersion: number
  activeRevision: number
  ocrGeneration: number
  items: ReviewedWholePaperItemState[]
  revisions: ReviewedWholePaperRevisionState[]
  pageBlocks: ReviewedWholePaperPageBlockState[]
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

/** Deliberately contains only the stable facts a future evidence writer needs. */
export type ReviewedWholePaperPublicationWorkItem = {
  kind: 'paper_assessment_submitted'
  receiptRef: string
  attemptRef: string
  publicationKey: string
  learnerRef: `student:${number}`
  revision: number
  itemCount: number
  totalMaxPointsCenti: number
  totalEarnedPointsCenti: number
  followUpItemCount: number
  knowledgePointRefs: string[]
  evidenceIdempotencyKey: string
}

export type ReviewedWholePaperPublicationFinalization = {
  receiptRef: string
  evidenceRef: string
  state: 'published'
  replayed: boolean
}

/** Private, stable recovery fence; never contains OCR, items, or learner data. */
export type ReviewedWholePaperPendingPublicationRecovery = {
  attemptRef: string
  privacyOwnerRef: ReviewedWholePaperTeacherRef
  expectedAttemptVersion: number
  receiptRef: string
}

export type ReviewedWholePaperRecognitionResult = {
  attempt: ReviewedWholePaperAggregate
  blocks: ReviewedWholePaperPageBlockState[]
  replayed: boolean
}
