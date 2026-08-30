import { createHash } from 'node:crypto'
import { LearningCoreError } from '../public/v1/errors'
import type { ReviewedWholePaperAggregate, ReviewedWholePaperCreateAttemptResult, ReviewedWholePaperPublicationFinalization, ReviewedWholePaperPublicationReservation, ReviewedWholePaperPublicationWorkItem, ReviewedWholePaperStore } from './reviewed-whole-paper-store'
import type { ReviewedWholePaperAttemptCreation, ReviewedWholePaperItemState, ReviewedWholePaperRevisionState, ReviewedWholePaperTeacherRef, TrustedReviewedWholePaperOcrPage } from './reviewed-whole-paper-state'

export type ReviewedWholePaperTeacherActor = {
  actorId: string
  role: 'teacher'
}

export type ReviewedWholePaperReadDraftInput = {
  actor: ReviewedWholePaperTeacherActor
  attemptRef: string
}

/**
 * The upstream server-owned intake/orchestrator creates attemptRef and reuses it
 * for retries. This is not a role HTTP DTO.
 */
export type ReviewedWholePaperCreateAttemptInput = Omit<ReviewedWholePaperAttemptCreation, 'operatorRef' | 'privacyOwnerRef'> & {
  actor: ReviewedWholePaperTeacherActor
}

/**
 * The owner is derived from the trusted teacher actor. Callers cannot choose
 * an operator or privacy owner for a revision.
 */
export type ReviewedWholePaperSubmitRevisionInput = {
  actor: ReviewedWholePaperTeacherActor
  attemptRef: string
  expectedAttemptVersion: number
  revision: Omit<ReviewedWholePaperRevisionState, 'privacyOwnerRef'>
  items: ReviewedWholePaperItemState[]
}

export type ReviewedWholePaperReservePublicationInput = {
  actor: ReviewedWholePaperTeacherActor
  attemptRef: string
  revision: number
  expectedAttemptVersion: number
  idempotencyKey: string
  commandFingerprint: string
}

export type ReviewedWholePaperPreparePublicationCompletionInput = {
  actor: ReviewedWholePaperTeacherActor
  attemptRef: string
  receiptRef: string
}

/** Trusted completion context; it is not a role HTTP DTO. */
export type ReviewedWholePaperFinalizePublicationInput = {
  actor: ReviewedWholePaperTeacherActor
  attemptRef: string
  receiptRef: string
  expectedAttemptVersion: number
  occurredAt: string
  requestId: string
  correlationId: string
  causationId?: string
}

/** Trusted command context only; no caller-supplied fingerprint, owner, score, or evidence. */
export type ReviewedWholePaperConfirmPublicationInput = {
  actor: ReviewedWholePaperTeacherActor
  attemptRef: string
  expectedAttemptVersion: number
  expectedRevision: number
  context: {
    idempotencyKey: string
    requestId: string
    correlationId: string
    occurredAt: string
    causationId?: string
  }
}

export type ReviewedWholePaperRecognitionInput = {
  actor: ReviewedWholePaperTeacherActor
  attemptRef: string
  expectedAttemptVersion: number
}

/** Trusted OCR output only; no role HTTP DTO can supply pages or generation. */
export type ReviewedWholePaperCompleteRecognitionInput = ReviewedWholePaperRecognitionInput & {
  ocrGeneration: number
  pages: TrustedReviewedWholePaperOcrPage[]
}

/** Private #110 use-case owner. It is deliberately not a root public/v1 API. */
export class ReviewedWholePaperHandler {
  constructor(private readonly store: ReviewedWholePaperStore) {}

  async createAttempt(input: ReviewedWholePaperCreateAttemptInput): Promise<ReviewedWholePaperCreateAttemptResult> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    return this.store.createAttempt({
      attemptRef: this.attemptRefOf(input.attemptRef),
      operatorRef: privacyOwnerRef,
      privacyOwnerRef,
      learnerRef: input.learnerRef,
      classRef: input.classRef,
      bindingRef: input.bindingRef,
      courseRef: input.courseRef,
      assetRef: input.assetRef,
      assetContentHash: input.assetContentHash,
    })
  }

  async readDraft(input: ReviewedWholePaperReadDraftInput): Promise<ReviewedWholePaperAggregate> {
    return this.ownedDraft(input.attemptRef, this.ownerOf(input.actor))
  }

  async submitRevision(input: ReviewedWholePaperSubmitRevisionInput): Promise<ReviewedWholePaperAggregate> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    await this.ownedDraft(input.attemptRef, privacyOwnerRef)
    const saved = await this.store.appendRevision({
      attemptRef: input.attemptRef,
      expectedAttemptVersion: input.expectedAttemptVersion,
      revision: { ...input.revision, privacyOwnerRef },
      items: input.items,
    })
    if (saved.privacyOwnerRef !== privacyOwnerRef) throw this.notFound()
    return saved
  }

  async reservePublication(input: ReviewedWholePaperReservePublicationInput): Promise<ReviewedWholePaperPublicationReservation> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    await this.ownedDraft(input.attemptRef, privacyOwnerRef)
    return this.store.reservePublication({
      attemptRef: input.attemptRef,
      revision: input.revision,
      expectedAttemptVersion: input.expectedAttemptVersion,
      idempotencyKey: input.idempotencyKey,
      commandFingerprint: input.commandFingerprint,
      privacyOwnerRef,
    })
  }

  /** Private only: preview the immutable revision facts before publication completion. */
  async preparePublicationCompletion(input: ReviewedWholePaperPreparePublicationCompletionInput): Promise<ReviewedWholePaperPublicationWorkItem> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    return this.store.preparePublicationCompletion({ attemptRef: input.attemptRef, receiptRef: input.receiptRef, privacyOwnerRef })
  }

  async finalizePublication(input: ReviewedWholePaperFinalizePublicationInput): Promise<ReviewedWholePaperPublicationFinalization> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    return this.store.finalizePublication({
      attemptRef: input.attemptRef, receiptRef: input.receiptRef,
      expectedAttemptVersion: input.expectedAttemptVersion, privacyOwnerRef,
      finalizedByRef: 'system:reviewed_whole_paper_publication',
      occurredAt: input.occurredAt, requestId: input.requestId, correlationId: input.correlationId,
      ...(input.causationId ? { causationId: input.causationId } : {}),
    })
  }

  /** Private deep command: reserve the immutable revision and immediately finalize it. */
  async confirmPublication(input: ReviewedWholePaperConfirmPublicationInput): Promise<ReviewedWholePaperPublicationFinalization> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    const reservation = await this.store.reservePublication({
      attemptRef: input.attemptRef,
      revision: input.expectedRevision,
      expectedAttemptVersion: input.expectedAttemptVersion,
      idempotencyKey: input.context.idempotencyKey,
      commandFingerprint: this.publicationFingerprint({
        attemptRef: input.attemptRef, expectedRevision: input.expectedRevision,
        expectedAttemptVersion: input.expectedAttemptVersion, privacyOwnerRef,
      }),
      privacyOwnerRef,
    })
    return this.store.finalizePublication({
      attemptRef: input.attemptRef, receiptRef: reservation.receiptRef,
      expectedAttemptVersion: input.expectedAttemptVersion, privacyOwnerRef,
      finalizedByRef: 'system:reviewed_whole_paper_publication',
      occurredAt: input.context.occurredAt, requestId: input.context.requestId,
      correlationId: input.context.correlationId,
      ...(input.context.causationId ? { causationId: input.context.causationId } : {}),
    })
  }

  async beginRecognition(input: ReviewedWholePaperRecognitionInput): Promise<ReviewedWholePaperAggregate> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    await this.ownedDraft(input.attemptRef, privacyOwnerRef)
    return this.store.beginRecognition({ attemptRef: input.attemptRef, expectedAttemptVersion: input.expectedAttemptVersion, privacyOwnerRef })
  }

  async completeRecognition(input: ReviewedWholePaperCompleteRecognitionInput) {
    const privacyOwnerRef = this.ownerOf(input.actor)
    await this.ownedDraft(input.attemptRef, privacyOwnerRef)
    return this.store.completeRecognition({
      attemptRef: input.attemptRef,
      expectedAttemptVersion: input.expectedAttemptVersion,
      ocrGeneration: input.ocrGeneration,
      pages: input.pages,
      privacyOwnerRef,
    })
  }

  async failRecognition(input: ReviewedWholePaperRecognitionInput & { ocrGeneration: number }): Promise<ReviewedWholePaperAggregate> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    await this.ownedDraft(input.attemptRef, privacyOwnerRef)
    return this.store.failRecognition({
      attemptRef: input.attemptRef,
      expectedAttemptVersion: input.expectedAttemptVersion,
      ocrGeneration: input.ocrGeneration,
      privacyOwnerRef,
    })
  }

  private async ownedDraft(attemptRef: string, privacyOwnerRef: ReviewedWholePaperTeacherRef): Promise<ReviewedWholePaperAggregate> {
    const draft = await this.store.findAttempt({ attemptRef, privacyOwnerRef })
    if (!draft || draft.privacyOwnerRef !== privacyOwnerRef) throw this.notFound()
    return draft
  }

  private ownerOf(actor: unknown): ReviewedWholePaperTeacherRef {
    if (!actor || typeof actor !== 'object' || (actor as { role?: unknown }).role !== 'teacher'
      || typeof (actor as { actorId?: unknown }).actorId !== 'string'
      || !/^teacher:[1-9]\d*$/.test((actor as { actorId: string }).actorId)) {
      throw this.notFound()
    }
    return (actor as { actorId: ReviewedWholePaperTeacherRef }).actorId
  }

  private attemptRefOf(value: unknown): string {
    if (typeof value !== 'string' || !/^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) {
      throw new LearningCoreError('invalid_command', '整卷批改引用无效')
    }
    return value
  }

  private publicationFingerprint(value: {
    attemptRef: string
    expectedRevision: number
    expectedAttemptVersion: number
    privacyOwnerRef: ReviewedWholePaperTeacherRef
  }): string {
    return createHash('sha256').update(JSON.stringify({
      type: 'confirm_reviewed_whole_paper_publication',
      attemptRef: value.attemptRef,
      expectedRevision: value.expectedRevision,
      expectedAttemptVersion: value.expectedAttemptVersion,
      privacyOwnerRef: value.privacyOwnerRef,
    })).digest('hex')
  }

  private notFound() {
    return new LearningCoreError('not_found', '整卷批改不存在')
  }
}
