import { LearningCoreError } from '../../public/v1/errors'
import { createHash } from 'node:crypto'
import type { TutorQualityFeedbackStore } from '../implementation/tutor-quality-feedback-handler'
import type { PendingTutorQualityFeedback, TutorQualityFeedbackHistory, TutorQualityFeedbackOutcome, TutorQualityFeedbackReviewOutcome } from '../public/v1/tutor-quality-feedback.interface'
import { createTutorQualityFeedbackSanitizedPayload } from '../implementation/tutor-quality-feedback-sanitized-payload'
import { TutorQualityFeedbackStateMachine } from '../implementation/tutor-quality-feedback-state-machine'

type FeedbackRow = {
  id: number
  rating: string
  category: string | null
  detail: string | null
  correction: string | null
  reviewStatus: string
  updatedAt: Date
}

type TutorQualityPrismaStore = {
  $transaction<T>(work: (tx: TutorQualityPrismaStore) => Promise<T>): Promise<T>
  chatMessage: {
    findUnique(args: unknown): Promise<null | {
      id: number
      sessionId: number
      role: string
      content: string
      attachments: unknown
      sources: unknown
      sequence: number
      session: { userId: number }
    }>
    findFirst(args: unknown): Promise<null | { content: string; attachments: unknown }>
  }
  chatMessageV2: {
    findUnique(args: unknown): Promise<null | {
      id: number
      sessionId: number
      role: string
      content: string
      sources: unknown
      sequence: number
      session: { userId: number; subject: string; knowledgeBaseId: number | null }
    }>
    findFirst(args: unknown): Promise<null | { id: number; content: string }>
  }
  tutorAnswerIdentity: { updateMany(args: unknown): Promise<{ count: number }> }
  tutorResponseFeedback: {
    findUnique(args: unknown): Promise<null | CanonicalFeedbackRow>
    findFirst(args: unknown): Promise<null | CanonicalReviewRow>
    create(args: unknown): Promise<CanonicalFeedbackRow>
    findMany(args: unknown): Promise<CanonicalReviewRow[]>
    updateMany(args: unknown): Promise<{ count: number }>
  }
  tutorResponseFeedbackReviewReceipt: {
    findUnique(args: unknown): Promise<null | ReviewReceipt>
    create(args: unknown): Promise<ReviewReceipt>
  }
  tutorResponseFeedbackRevision: { create(args: unknown): Promise<unknown>; findFirst(args: unknown): Promise<null | { publicId: string }> }
  tutorResponseFeedbackSubmitReceipt: { findUnique(args: unknown): Promise<null | SubmitReceipt>; create(args: unknown): Promise<unknown> }
  user: { findUnique(args: unknown): Promise<null | { id: number; status: number; roles: Array<{ role: { name: string; permissions: Array<{ permission: { code: string } }> } }> }> }
  auditLog: { create(args: unknown): Promise<unknown> }
}

type CanonicalFeedbackRow = {
  id: number
  publicId: string
  rating: string
  category: string | null
  reviewStatus: string
  updatedAt: Date
}

type CanonicalReviewRow = CanonicalFeedbackRow & {
  stateVersion: number
  currentRevisionVersion: number
  currentRevision: {
    publicId: string; category: string | null; detail: string | null; correction: string | null
    questionSnapshot: string | null; answerSnapshot: string | null; sourcesSnapshot: unknown
    hasAttachment: boolean; questionTruncated: boolean; answerTruncated: boolean; sourcesTruncated: boolean; submittedAt: Date
  }
}

type ReviewReceipt = {
  reviewerId: number
  idempotencyKey: string
  requestFingerprint: string
  feedbackId: number
  revisionPublicId: string
  decision: string
  reviewStatus: string
  stateVersion: number
  reviewedAt: Date
}

type SubmitReceipt = {
  learnerId: number; idempotencyKey: string; requestFingerprint: string; feedbackId: number; feedbackPublicId: string; revisionPublicId: string
  rating: string; category: string | null; detail: string | null; correction: string | null; reviewStatus: string; stateVersion: number; updatedAt: Date
}

/** The V2 legacy tables remain private implementation detail of the feedback owner. */
export class PrismaTutorQualityFeedbackStore implements TutorQualityFeedbackStore {
  constructor(private readonly prisma: TutorQualityPrismaStore) {}

  async submit(input: Parameters<TutorQualityFeedbackStore['submit']>[0]): Promise<Omit<TutorQualityFeedbackOutcome, 'answerRef'>> {
    return this.submitCanonical(input)
  }

  async history(input: { learnerId: number; answerPublicIds: string[] }): Promise<Map<string, TutorQualityFeedbackHistory | null>> {
    if (input.answerPublicIds.length === 0) return new Map()
    const rows = await this.prisma.tutorResponseFeedback.findMany({
      where: { learnerId: input.learnerId, answerIdentity: { publicId: { in: input.answerPublicIds }, availability: 'active', deletedAt: null } },
      select: { id: true, publicId: true, rating: true, category: true, reviewStatus: true, stateVersion: true, updatedAt: true,
        answerIdentity: { select: { publicId: true } }, currentRevision: { select: { publicId: true, detail: true, correction: true } } },
    } as any) as any[]
    const result = new Map<string, TutorQualityFeedbackHistory | null>()
    for (const row of rows) {
      if (!row?.answerIdentity?.publicId || !row.currentRevision?.publicId || !isCanonicalFeedbackRow(row)) continue
      result.set(row.answerIdentity.publicId, this.toHistory(row))
    }
    return result
  }

  async listPending(input: { reviewerId: number; requestId: string; limit: number }): Promise<PendingTutorQualityFeedback[]> {
    return this.prisma.$transaction(async tx => {
      await this.requireReviewerAndAudit(tx, input.reviewerId, 'tutor_feedback_review_read', input.requestId, null)
      const rows = await tx.tutorResponseFeedback.findMany({
        where: { reviewStatus: 'pending', rating: 'not_helpful', answerIdentity: { availability: 'active', deletedAt: null } },
        orderBy: [{ updatedAt: 'asc' }, { publicId: 'asc' }], take: input.limit,
        select: { id: true, publicId: true, rating: true, category: true, reviewStatus: true, updatedAt: true, stateVersion: true, currentRevisionVersion: true, currentRevision: { select: { publicId: true, category: true, detail: true, correction: true, questionSnapshot: true, answerSnapshot: true, sourcesSnapshot: true, hasAttachment: true, questionTruncated: true, answerTruncated: true, sourcesTruncated: true, submittedAt: true } } },
      })
      return rows.map(row => this.toPending(row))
    })
  }

  async getPending(input: { reviewerId: number; requestId: string; feedbackRef: string }): Promise<PendingTutorQualityFeedback> {
    return this.prisma.$transaction(async tx => {
      await this.requireReviewerAndAudit(tx, input.reviewerId, 'tutor_feedback_review_read', input.requestId, { feedbackRef: input.feedbackRef })
      const feedbackId = input.feedbackRef.slice('tutor-quality-feedback:'.length)
      const row = await tx.tutorResponseFeedback.findFirst({
        where: { publicId: feedbackId, reviewStatus: 'pending', rating: 'not_helpful', answerIdentity: { availability: 'active', deletedAt: null } },
        select: { id: true, publicId: true, rating: true, category: true, reviewStatus: true, updatedAt: true, stateVersion: true, currentRevisionVersion: true, currentRevision: { select: { publicId: true, category: true, detail: true, correction: true, questionSnapshot: true, answerSnapshot: true, sourcesSnapshot: true, hasAttachment: true, questionTruncated: true, answerTruncated: true, sourcesTruncated: true, submittedAt: true } } },
      })
      if (!row) throw new LearningCoreError('not_found', '待复核反馈不存在')
      return this.toPending(row)
    })
  }

  async review(input: { reviewerId: number; requestId: string; idempotencyKey: string; fingerprint: string; feedbackRef: string; revisionRef: string; decision: 'accepted' | 'dismissed'; expectedStateVersion: number }): Promise<TutorQualityFeedbackReviewOutcome> {
    return this.prisma.$transaction(async tx => {
      await this.requireReviewerAndAudit(tx, input.reviewerId, 'tutor_feedback_review_decide', input.requestId, { feedbackRef: input.feedbackRef, revisionRef: input.revisionRef, decision: input.decision })
      const prior = await tx.tutorResponseFeedbackReviewReceipt.findUnique({ where: { reviewerId_idempotencyKey: { reviewerId: input.reviewerId, idempotencyKey: input.idempotencyKey } } })
      if (prior) return this.replayReviewReceipt(prior, input)
      const feedbackId = input.feedbackRef.slice('tutor-quality-feedback:'.length)
      const revisionId = input.revisionRef.slice('tutor-quality-feedback-revision:'.length)
      const revision = await tx.tutorResponseFeedbackRevision.findFirst({ where: { publicId: revisionId, feedback: { publicId: feedbackId } }, select: { publicId: true } })
      if (!revision) throw new LearningCoreError('not_found', '待复核反馈不存在')
      const feedback = await tx.tutorResponseFeedback.findFirst({ where: { publicId: feedbackId, reviewStatus: 'pending', stateVersion: input.expectedStateVersion, currentRevision: { publicId: revisionId }, answerIdentity: { availability: 'active', deletedAt: null } }, select: { id: true } })
      if (!feedback) throw new LearningCoreError('invalid_state', '反馈状态已更新，请刷新后重试')
      const reviewedAt = new Date()
      const reviewStatus = input.decision === 'accepted' ? 'ACCEPTED' : 'DISMISSED'
      await tx.tutorResponseFeedbackReviewReceipt.create({ data: { reviewerId: input.reviewerId, feedbackId: feedback.id, idempotencyKey: input.idempotencyKey, requestFingerprint: input.fingerprint, revisionPublicId: revisionId, decision: input.decision, reviewStatus, stateVersion: input.expectedStateVersion + 1, reviewedAt } })
      const updated = await tx.tutorResponseFeedback.updateMany({ where: { id: feedback.id, reviewStatus: 'pending', stateVersion: input.expectedStateVersion }, data: { reviewStatus: input.decision, reviewedById: input.reviewerId, reviewDecision: input.decision, reviewedAt, stateVersion: { increment: 1 } } })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '反馈状态已更新，请刷新后重试')
      return { feedbackRef: input.feedbackRef, revisionRef: input.revisionRef, reviewStatus: reviewStatus as TutorQualityFeedbackReviewOutcome['reviewStatus'], stateVersion: input.expectedStateVersion + 1, reviewedAt: reviewedAt.toISOString() }
    })
  }

  private replayReviewReceipt(receipt: ReviewReceipt, input: { reviewerId: number; idempotencyKey: string; fingerprint: string; feedbackRef: string; revisionRef: string }): TutorQualityFeedbackReviewOutcome {
    if (receipt.requestFingerprint !== input.fingerprint) throw new LearningCoreError('idempotency_conflict', '质量复核幂等键与已有决定冲突')
    return { feedbackRef: input.feedbackRef, revisionRef: input.revisionRef, reviewStatus: receipt.reviewStatus as TutorQualityFeedbackReviewOutcome['reviewStatus'], stateVersion: receipt.stateVersion, reviewedAt: receipt.reviewedAt.toISOString() }
  }

  /** V1/V2 have different private provenance records, but one canonical context/snapshot/write path. */
  private async submitCanonical(input: Parameters<TutorQualityFeedbackStore['submit']>[0]): Promise<Omit<TutorQualityFeedbackOutcome, 'answerRef'>> {
    const answerIdentityId = input.answerIdentityId
    if (typeof answerIdentityId !== 'number' || !Number.isSafeInteger(answerIdentityId) || answerIdentityId < 1) {
      throw new LearningCoreError('invalid_state', 'AI 回答反馈状态不可用')
    }
    try {
      return await this.prisma.$transaction(async tx => {
      await this.lockActiveAnswerIdentity(tx, input)
      const prior = await (tx as any).tutorResponseFeedbackSubmitReceipt.findUnique({
        where: { learnerId_idempotencyKey: { learnerId: input.learnerId, idempotencyKey: input.idempotencyKey } },
      })
      if (prior) return this.replaySubmitReceipt(prior, input)
      const existing: any = await tx.tutorResponseFeedback.findUnique({
        where: { answerIdentityId },
        select: { id: true, publicId: true, rating: true, category: true, reviewStatus: true, updatedAt: true, stateVersion: true, currentRevisionVersion: true, currentRevision: { select: { publicId: true, detail: true, correction: true, payloadHash: true } } },
      })
      if (existing && (existing.reviewStatus === 'accepted' || existing.reviewStatus === 'dismissed')) {
        throw new LearningCoreError('invalid_state', '已关闭的反馈不能再修改')
      }
      const context = await this.readContext(tx, input)
      const payload = createTutorQualityFeedbackSanitizedPayload({
        rating: input.rating,
        questionText: context.questionText,
        answerText: context.answerText,
        hasAttachment: context.hasAttachment,
        sources: context.sources,
      })
      const current = existing ? {
        rating: existing.rating, category: existing.category, detail: existing.currentRevision.detail,
        correction: existing.currentRevision.correction, reviewStatus: existing.reviewStatus,
        revisionVersion: existing.currentRevisionVersion, stateVersion: existing.stateVersion,
        payloadFingerprint: this.feedbackFingerprint(existing.rating, existing.category, existing.currentRevision.detail, existing.currentRevision.correction),
      } as any : null
      const next = new TutorQualityFeedbackStateMachine().submit(current, {
        rating: input.rating === 'HELPFUL' ? 'helpful' : 'not_helpful', category: input.category || undefined,
        detail: input.detail || undefined, correction: input.correction || undefined, expectedStateVersion: input.expectedStateVersion,
      })
      const feedback: any = existing || await tx.tutorResponseFeedback.create({
        data: { answerIdentityId, learnerId: input.learnerId, rating: next.rating, category: next.category, reviewStatus: next.reviewStatus },
        // The deferred FK is satisfied by the revision created below, not at this insert.
        select: { id: true, publicId: true, rating: true, category: true, reviewStatus: true, updatedAt: true, stateVersion: true, currentRevisionVersion: true },
      })
      let revision = feedback.currentRevision
      if (!existing || next.revisionVersion !== feedback.currentRevisionVersion) {
        revision = await (tx as any).tutorResponseFeedbackRevision.create({
        data: {
          feedbackId: feedback.id, version: next.revisionVersion, rating: next.rating, category: next.category,
          detail: input.detail,
          correction: input.correction,
          snapshotSchemaVersion: payload.snapshot.snapshotSchemaVersion,
          sanitizerVersion: payload.snapshot.sanitizerVersion,
          questionSnapshot: payload.snapshot.questionSnapshot,
          answerSnapshot: payload.snapshot.answerSnapshot,
          sourcesSnapshot: payload.snapshot.sourcesSnapshot,
          hasAttachment: payload.snapshot.hasAttachment,
          questionTruncated: payload.snapshot.questionTruncated,
          answerTruncated: payload.snapshot.answerTruncated,
          sourcesTruncated: payload.snapshot.sourcesTruncated,
          payloadHash: payload.snapshotHash,
        },
        select: { publicId: true },
        })
        if (existing) {
          const updated = await tx.tutorResponseFeedback.updateMany({ where: { id: feedback.id, stateVersion: existing.stateVersion }, data: { rating: next.rating, category: next.category, reviewStatus: next.reviewStatus, currentRevisionVersion: next.revisionVersion, stateVersion: { increment: 1 } } })
          if (updated.count !== 1) throw new LearningCoreError('invalid_state', '反馈状态已更新，请刷新后重试')
        }
      }
      const stateVersion = next.stateVersion
      const updatedAt = !existing || next.revisionVersion !== feedback.currentRevisionVersion ? new Date() : feedback.updatedAt
      const outcome = this.toOutcome({ ...feedback, rating: next.rating, category: next.category, reviewStatus: next.reviewStatus, stateVersion, updatedAt, currentRevision: { publicId: revision.publicId, detail: next.detail, correction: next.correction } })
      await (tx as any).tutorResponseFeedbackSubmitReceipt.create({ data: {
        learnerId: input.learnerId, answerIdentityId, feedbackId: feedback.id, feedbackPublicId: feedback.publicId, idempotencyKey: input.idempotencyKey,
        requestFingerprint: input.fingerprint, revisionPublicId: revision.publicId, rating: next.rating, category: next.category,
        detail: next.detail, correction: next.correction, reviewStatus: next.reviewStatus, stateVersion, updatedAt,
      } })
      return outcome
      })
    } catch (error) {
      if (!isUniqueConstraint(error)) throw error
      const receipt = await this.prisma.tutorResponseFeedbackSubmitReceipt.findUnique({
        where: { learnerId_idempotencyKey: { learnerId: input.learnerId, idempotencyKey: input.idempotencyKey } },
      } as any)
      if (receipt) return this.replaySubmitReceipt(receipt, input)
      throw new LearningCoreError('invalid_state', '反馈状态已更新，请刷新后重试')
    }
  }

  /**
   * A conditional no-op update is the transaction-local identity fence. PostgreSQL
   * locks the row and rechecks availability after a concurrent V1 soft delete.
   */
  private async lockActiveAnswerIdentity(tx: TutorQualityPrismaStore, input: Parameters<TutorQualityFeedbackStore['submit']>[0]): Promise<void> {
    const answerIdentityId = input.answerIdentityId
    const originWhere = input.origin === 'v1'
      ? { v1MessageId: input.answerId }
      : { v2MessageId: input.answerId }
    const locked = await tx.tutorAnswerIdentity.updateMany({
      where: {
        id: answerIdentityId,
        learnerId: input.learnerId,
        availability: 'active',
        deletedAt: null,
        ...originWhere,
      },
      data: { updatedAt: new Date() },
    })
    if (locked.count !== 1) throw new LearningCoreError('not_found', 'AI 回答不存在')
  }

  private replaySubmitReceipt(receipt: SubmitReceipt, input: Parameters<TutorQualityFeedbackStore['submit']>[0]): Omit<TutorQualityFeedbackOutcome, 'answerRef'> {
    if (receipt.requestFingerprint !== input.fingerprint || receipt.learnerId !== input.learnerId || receipt.feedbackId < 1) {
      throw new LearningCoreError('idempotency_conflict', 'AI 回答反馈幂等键与已有提交冲突')
    }
    return {
      feedbackRef: `tutor-quality-feedback:${receipt.feedbackPublicId}`,
      rating: receipt.rating === 'helpful' ? 'HELPFUL' : 'NOT_HELPFUL',
      category: receipt.category as TutorQualityFeedbackOutcome['category'], detail: receipt.detail, correction: receipt.correction,
      reviewStatus: receipt.reviewStatus === 'pending' ? 'PENDING' : 'NOT_REQUIRED',
      revisionRef: `tutor-quality-feedback-revision:${receipt.revisionPublicId}`,
      stateVersion: receipt.stateVersion, updatedAt: receipt.updatedAt.toISOString(), compatibilityId: receipt.feedbackId,
    }
  }

  private async readContext(tx: TutorQualityPrismaStore, input: Parameters<TutorQualityFeedbackStore['submit']>[0]) {
    const isV1 = input.origin === 'v1'
    const message = isV1
      ? await tx.chatMessage.findUnique({ where: { id: input.answerId }, select: { id: true, sessionId: true, role: true, content: true, attachments: true, sources: true, sequence: true, session: { select: { userId: true } } } })
      : await tx.chatMessageV2.findUnique({ where: { id: input.answerId }, select: { id: true, sessionId: true, role: true, content: true, sources: true, sequence: true, session: { select: { userId: true } } } })
    if (!message || message.role !== 'assistant' || message.session.userId !== input.learnerId) throw new LearningCoreError('not_found', 'AI 回答不存在')
    const question = input.rating === 'NOT_HELPFUL'
      ? (isV1
        ? await tx.chatMessage.findFirst({ where: { sessionId: message.sessionId, role: 'user', sequence: { lt: message.sequence } }, orderBy: { sequence: 'desc' }, select: { content: true, attachments: true } })
        : await tx.chatMessageV2.findFirst({ where: { sessionId: message.sessionId, role: 'user', sequence: { lt: message.sequence } }, orderBy: { sequence: 'desc' }, select: { content: true } }))
      : null
    if (input.rating === 'NOT_HELPFUL' && !question) throw new LearningCoreError('invalid_state', 'AI 回答上下文不可用')
    return {
      questionText: question?.content, answerText: message.content,
      hasAttachment: isV1 && Array.isArray((question as any)?.attachments) && (question as any).attachments.length > 0,
      sources: this.toSources((message as any).sources),
    }
  }

  private toOutcome(row: any): Omit<TutorQualityFeedbackOutcome, 'answerRef'> {
    if (!isCanonicalFeedbackRow(row) || !row.currentRevision?.publicId || !Number.isSafeInteger(row.stateVersion) || row.stateVersion < 1) throw new Error('invalid_tutor_quality_feedback_state')
    return {
      feedbackRef: `tutor-quality-feedback:${row.publicId}`,
      rating: row.rating === 'helpful' ? 'HELPFUL' : 'NOT_HELPFUL', category: row.category,
      detail: row.currentRevision.detail, correction: row.currentRevision.correction,
      reviewStatus: row.reviewStatus === 'pending' ? 'PENDING' : 'NOT_REQUIRED',
      revisionRef: `tutor-quality-feedback-revision:${row.currentRevision.publicId}`,
      stateVersion: row.stateVersion, updatedAt: row.updatedAt.toISOString(), compatibilityId: row.id,
    }
  }

  private toHistory(row: any): TutorQualityFeedbackHistory {
    return this.toOutcome(row) as TutorQualityFeedbackHistory
  }

  private feedbackFingerprint(rating: string, category: string | null, detail: string | null, correction: string | null): string {
    return createHash('sha256').update(JSON.stringify({
      version: 'tutor-quality-feedback-policy.v1', rating, category, detail, correction,
    })).digest('hex')
  }

  private toSources(value: unknown) {
    if (!Array.isArray(value)) return []
    return value.flatMap(source => {
      if (!source || typeof source !== 'object' || Array.isArray(source)) return []
      const row = source as Record<string, unknown>
      if (typeof row.citationLabel !== 'string' || row.citationLabel.trim() === '' || !positiveInt(row.documentId) || !positiveInt(row.knowledgeBaseId)) return []
      return [{
        citationLabel: row.citationLabel,
        documentRef: `document:${row.documentId}`,
        contentRef: `knowledge-base:${row.knowledgeBaseId}`,
        chapter: typeof row.chapter === 'string' ? row.chapter : undefined,
        pageStart: positiveInt(row.pageStart) ? row.pageStart : undefined,
        pageEnd: positiveInt(row.pageEnd) ? row.pageEnd : undefined,
        fileHash: typeof row.fileHash === 'string' && /^[a-f0-9]{64}$/i.test(row.fileHash) ? row.fileHash : undefined,
      }]
    })
  }

  private async requireReviewerAndAudit(tx: TutorQualityPrismaStore, reviewerId: number, action: string, requestId: string, target: object | null): Promise<void> {
    const reviewer = await tx.user.findUnique({ where: { id: reviewerId }, select: { id: true, status: true, roles: { select: { role: { select: { name: true, permissions: { select: { permission: { select: { code: true } } } } } } } } } })
    const hasExactRole = reviewer?.status === 1 && reviewer.roles.length === 1
      && reviewer.roles[0].role.name === 'admin_quality_reviewer'
      && reviewer.roles[0].role.permissions.some(entry => entry.permission.code === 'tutor_feedback:review')
    if (!hasExactRole) throw new LearningCoreError('forbidden', '无权进行质量复核')
    await tx.auditLog.create({ data: { userId: reviewerId, auditType: 'tutor_feedback_review', targetType: 'tutor_response_feedback', targetId: 0, action, afterValue: { requestId, ...target }, ipAddress: 'server' } })
  }

  private toPending(row: CanonicalReviewRow): PendingTutorQualityFeedback {
    const revision = row.currentRevision
    if (!row.publicId || !revision || typeof revision.publicId !== 'string' || row.category === null || revision.questionSnapshot === null || revision.answerSnapshot === null || !Array.isArray(revision.sourcesSnapshot) || !Number.isSafeInteger(row.stateVersion) || row.stateVersion < 1 || !Number.isFinite(revision.submittedAt.getTime())) throw new LearningCoreError('invalid_state', '待复核反馈数据不可用')
    return { feedbackRef: `tutor-quality-feedback:${row.publicId}`, revisionRef: `tutor-quality-feedback-revision:${revision.publicId}`, category: row.category as PendingTutorQualityFeedback['category'], detail: revision.detail, correction: revision.correction, questionSnapshot: revision.questionSnapshot, answerSnapshot: revision.answerSnapshot, sourcesSnapshot: revision.sourcesSnapshot, hasAttachment: revision.hasAttachment, questionTruncated: revision.questionTruncated, answerTruncated: revision.answerTruncated, sourcesTruncated: revision.sourcesTruncated, submittedAt: revision.submittedAt.toISOString(), stateVersion: row.stateVersion }
  }
}

function positiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function isUniqueConstraint(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && (error as { code?: unknown }).code === 'P2002')
}

function isCanonicalFeedbackRow(value: CanonicalFeedbackRow): boolean {
  return Number.isSafeInteger(value.id) && value.id > 0
    && typeof value.publicId === 'string' && /^[0-9a-f-]{36}$/i.test(value.publicId)
    && (value.rating === 'helpful' || value.rating === 'not_helpful')
    && (value.category === null || ['ANSWER_INCORRECT', 'CHAPTER_PAGE_WRONG', 'SOURCE_WRONG', 'INCOMPLETE', 'IRRELEVANT', 'OTHER'].includes(value.category))
    && (value.reviewStatus === 'pending' || value.reviewStatus === 'not_required')
    && Number.isFinite(value.updatedAt.getTime())
}
