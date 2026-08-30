import { createHash } from 'node:crypto'
import { LearningCoreError } from '../public/v1/errors'
import type { ReviewedWholePaperAggregate, ReviewedWholePaperCreateAttemptResult, ReviewedWholePaperPublicationFinalization, ReviewedWholePaperPublicationReservation, ReviewedWholePaperPublicationWorkItem, ReviewedWholePaperStore } from './reviewed-whole-paper-store'
import type { ReviewedWholePaperAttemptCreation, ReviewedWholePaperItemState, ReviewedWholePaperRevisionState, ReviewedWholePaperTeacherRef, TrustedReviewedWholePaperOcrPage } from './reviewed-whole-paper-state'
import type { ReviewedWholePaperQuestionSnapshotOwner } from '../content/implementation/reviewed-whole-paper-question-snapshot-owner'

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

/**
 * HTTP-facing data is intentionally limited to teacher-entered centi-points
 * and reviewed question text/learner answer. Correct answers, score totals,
 * snapshots and follow-up disposition are all server-derived.
 */
export type ReviewedWholePaperManualGradeItem = {
  itemRef?: string
  ordinal: number
  state?: 'active' | 'removed'
  maxPointsCenti?: number
  earnedPointsCenti?: number
  questionText?: string
  studentAnswer?: string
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
  constructor(private readonly store: ReviewedWholePaperStore, private readonly questionSnapshots?: ReviewedWholePaperQuestionSnapshotOwner) {}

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

  /** A draft can only be abandoned by its original teacher; terminal drafts never write learning facts. */
  async abandon(input: { actor: ReviewedWholePaperTeacherActor, attemptRef: string, expectedAttemptVersion: number }): Promise<ReviewedWholePaperAggregate> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    await this.ownedDraft(input.attemptRef, privacyOwnerRef)
    return this.store.abandon({ attemptRef: input.attemptRef, expectedAttemptVersion: input.expectedAttemptVersion, privacyOwnerRef })
  }

  async reviseManualGrades(input: {
    actor: ReviewedWholePaperTeacherActor
    attemptRef: string
    expectedAttemptVersion: number
    items: ReviewedWholePaperManualGradeItem[]
    matchingScope?: { learnerRef: `student:${number}`, classRef: `class:${number}`, courseRef: `course:${number}`, bindingRef: `course-content-binding:${string}`, lessonRef: `lesson:${number}` }
  }): Promise<ReviewedWholePaperAggregate> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    const current = await this.ownedDraft(input.attemptRef, privacyOwnerRef)
    if (current.attemptVersion !== input.expectedAttemptVersion) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
    if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 100) throw new LearningCoreError('invalid_command', '整卷批改题目无效')
    const existing = new Map(current.items.map(item => [item.itemRef, item]))
    const seen = new Set<string>()
    const next: ReviewedWholePaperItemState[] = await Promise.all(input.items.map(async (item, index) => {
      if (!item || typeof item !== 'object' || !Number.isSafeInteger(item.ordinal) || item.ordinal < 1 || item.ordinal > 100
        || (item.state !== undefined && item.state !== 'active' && item.state !== 'removed')) throw new LearningCoreError('invalid_command', '整卷批改题目无效')
      const prior = item.itemRef === undefined ? undefined : existing.get(item.itemRef)
      if (item.itemRef !== undefined && (!/^reviewed-whole-paper-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(item.itemRef) || !prior)) {
        throw new LearningCoreError('invalid_state', '整卷批改题目已变化，请重新读取')
      }
      const itemRef = prior ? prior.itemRef : this.itemRef(input.attemptRef, current.activeRevision + 1, item.ordinal, index)
      if (seen.has(itemRef)) throw new LearningCoreError('invalid_command', '整卷批改题目重复')
      seen.add(itemRef)
      if (item.state === 'removed') {
        if (!prior) throw new LearningCoreError('invalid_command', '整卷批改不能移除未知题目')
        return { ...prior, state: 'removed', itemVersion: prior.itemVersion + 1 }
      }
      const maxPointsCenti = item.maxPointsCenti
      const earnedPointsCenti = item.earnedPointsCenti
      if (typeof maxPointsCenti !== 'number' || !Number.isSafeInteger(maxPointsCenti) || maxPointsCenti < 0 || maxPointsCenti > 10_000_000
        || typeof earnedPointsCenti !== 'number' || !Number.isSafeInteger(earnedPointsCenti) || earnedPointsCenti < 0 || earnedPointsCenti > maxPointsCenti) {
        throw new LearningCoreError('invalid_command', '整卷批改分值或后续处理无效')
      }
      const textChanged = item.questionText !== undefined || item.studentAnswer !== undefined
      const questionText = item.questionText === undefined ? prior?.questionText : this.reviewText(item.questionText, 20_000)
      const studentAnswer = item.studentAnswer === undefined ? prior?.studentAnswer : this.reviewText(item.studentAnswer, 4_000)
      if ((questionText === undefined) !== (studentAnswer === undefined)) throw new LearningCoreError('invalid_command', '整卷题面与学生作答必须同时提供')
      // QuestionSupply never sees current HTTP text. A first manual revision
      // only stores normalized text/answer; a later CAS revision can match the
      // already persisted pair against the current teacher scope.
      const snapshot = !textChanged && prior?.questionText && prior.studentAnswer && input.matchingScope && this.questionSnapshots
        ? await this.questionSnapshots.matchReviewedWholePaperQuestion({ teacherRef: privacyOwnerRef, ...input.matchingScope, questionText: prior.questionText, studentAnswer: prior.studentAnswer })
        : undefined
      const matchedBinding = snapshot?.kind === 'matched' ? {
        questionRef: snapshot.questionRef, snapshotRef: snapshot.snapshotRef, snapshotVersion: snapshot.snapshotVersion,
        snapshotHash: snapshot.snapshotHash, answerRuleHash: snapshot.answerRuleHash, lessonRef: snapshot.lessonRef,
        knowledgePointRef: snapshot.knowledgePointRef, answerIsCorrect: snapshot.answerIsCorrect,
      } : undefined
      const snapshotBinding = textChanged ? undefined : matchedBinding ?? prior?.snapshotBinding
      const followUpDisposition = snapshotBinding ? (snapshotBinding.answerIsCorrect ? 'no_follow_up' : 'follow_up') : 'score_only'
      return {
        itemRef, ordinal: item.ordinal, state: 'active', itemVersion: prior ? prior.itemVersion + 1 : 1,
        maxPointsCenti, earnedPointsCenti, followUpDisposition,
        ...(questionText && studentAnswer ? { questionText, studentAnswer } : {}),
        ...(snapshotBinding ? { snapshotBinding } : {}),
      }
    }))
    if (next.filter(item => item.state === 'active').length < 1 || new Set(next.filter(item => item.state === 'active').map(item => item.ordinal)).size !== next.filter(item => item.state === 'active').length) {
      throw new LearningCoreError('invalid_command', '整卷批改题目序号无效')
    }
    if (current.items.some(item => item.state === 'active' && !seen.has(item.itemRef))) throw new LearningCoreError('invalid_state', '整卷批改不能静默移除既有题目')
    const active = next.filter(item => item.state === 'active')
    const revision = {
      revision: current.activeRevision + 1,
      itemCount: active.length,
      totalMaxPointsCenti: active.reduce((sum, item) => sum + (item.maxPointsCenti || 0), 0),
      totalEarnedPointsCenti: active.reduce((sum, item) => sum + (item.earnedPointsCenti || 0), 0),
      followUpItemCount: active.filter(item => item.followUpDisposition === 'follow_up').length,
      snapshotHash: createHash('sha256').update(JSON.stringify({ schemaVersion: 1, items: next })).digest('hex'),
    }
    return this.submitRevision({ actor: input.actor, attemptRef: input.attemptRef, expectedAttemptVersion: input.expectedAttemptVersion, revision, items: next })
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

  private itemRef(attemptRef: string, revision: number, ordinal: number, index: number) {
    const hash = createHash('sha256').update(`item:${attemptRef}:${revision}:${ordinal}:${index}`).digest('hex')
    return `reviewed-whole-paper-item:${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`
  }

  private reviewText(value: unknown, maximum: number) {
    if (typeof value !== 'string') throw new LearningCoreError('invalid_command', '整卷题面或学生作答无效')
    const normalized = value.normalize('NFC').replace(/\r\n?/g, '\n').trim()
    if (!normalized || Array.from(normalized).length > maximum) throw new LearningCoreError('invalid_command', '整卷题面或学生作答无效')
    return normalized
  }

  private notFound() {
    return new LearningCoreError('not_found', '整卷批改不存在')
  }
}
