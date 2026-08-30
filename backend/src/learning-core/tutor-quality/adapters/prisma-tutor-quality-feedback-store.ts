import { LearningCoreError } from '../../public/v1/errors'
import type { TutorQualityFeedbackStore } from '../implementation/tutor-quality-feedback-handler'
import type { PendingTutorQualityFeedback, TutorQualityFeedbackOutcome, TutorQualityFeedbackReviewOutcome } from '../public/v1/tutor-quality-feedback.interface'
import { createTutorQualityFeedbackSanitizedPayload } from '../implementation/tutor-quality-feedback-sanitized-payload'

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
  chatMessageFeedbackV2: { upsert(args: unknown): Promise<FeedbackRow> }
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

/** The V2 legacy tables remain private implementation detail of the feedback owner. */
export class PrismaTutorQualityFeedbackStore implements TutorQualityFeedbackStore {
  constructor(private readonly prisma: TutorQualityPrismaStore) {}

  async submit(input: Parameters<TutorQualityFeedbackStore['submit']>[0]): Promise<Omit<TutorQualityFeedbackOutcome, 'answerRef'>> {
    if (input.origin === 'v1') return this.submitV1(input)
    return this.submitV2(input)
  }

  async listPending(input: { reviewerId: number; requestId: string; limit: number }): Promise<PendingTutorQualityFeedback[]> {
    return this.prisma.$transaction(async tx => {
      await this.requireReviewerAndAudit(tx, input.reviewerId, 'tutor_feedback_review_read', input.requestId, null)
      const rows = await tx.tutorResponseFeedback.findMany({
        where: { reviewStatus: 'pending', rating: 'not_helpful', answerIdentity: { availability: 'active' } },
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
        where: { publicId: feedbackId, reviewStatus: 'pending', rating: 'not_helpful', answerIdentity: { availability: 'active' } },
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
      const feedback = await tx.tutorResponseFeedback.findFirst({ where: { publicId: feedbackId, reviewStatus: 'pending', stateVersion: input.expectedStateVersion, currentRevision: { publicId: revisionId }, answerIdentity: { availability: 'active' } }, select: { id: true } })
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

  private async submitV2(input: Parameters<TutorQualityFeedbackStore['submit']>[0]): Promise<Omit<TutorQualityFeedbackOutcome, 'answerRef'>> {
    const message = await this.prisma.chatMessageV2.findUnique({
      where: { id: input.answerId },
      select: {
        id: true, sessionId: true, role: true, content: true, sources: true, sequence: true,
        session: { select: { userId: true, subject: true, knowledgeBaseId: true } },
      },
    })
    if (!message || message.role !== 'assistant') throw new LearningCoreError('not_found', 'AI 回答不存在')
    if (message.session.userId !== input.learnerId) throw new LearningCoreError('forbidden', '无权反馈该回答')
    const question = await this.prisma.chatMessageV2.findFirst({
      where: { sessionId: message.sessionId, role: 'user', sequence: { lt: message.sequence } },
      orderBy: { sequence: 'desc' }, select: { id: true, content: true },
    })
    const snapshot = {
      questionMessageId: question?.id || null, rating: input.rating, category: input.category,
      detail: input.detail, correction: input.correction, questionSnapshot: question?.content || '',
      answerSnapshot: message.content, sourcesSnapshot: message.sources as any,
      subject: message.session.subject, knowledgeBaseId: message.session.knowledgeBaseId,
      reviewStatus: input.rating === 'NOT_HELPFUL' ? 'PENDING' : 'NOT_REQUIRED',
    }
    const feedback = await this.prisma.chatMessageFeedbackV2.upsert({
      where: { messageId_userId: { messageId: message.id, userId: input.learnerId } },
      create: { messageId: message.id, userId: input.learnerId, sessionId: message.sessionId, ...snapshot },
      update: snapshot,
      select: { id: true, rating: true, category: true, detail: true, correction: true, reviewStatus: true, updatedAt: true },
    })
    if (!Number.isSafeInteger(feedback.id) || feedback.id <= 0
      || (feedback.rating !== 'HELPFUL' && feedback.rating !== 'NOT_HELPFUL')
      || (feedback.category !== null && !['ANSWER_INCORRECT', 'CHAPTER_PAGE_WRONG', 'SOURCE_WRONG', 'INCOMPLETE', 'IRRELEVANT', 'OTHER'].includes(feedback.category))
      || (feedback.reviewStatus !== 'PENDING' && feedback.reviewStatus !== 'NOT_REQUIRED')
      || !Number.isFinite(feedback.updatedAt.getTime())) {
      throw new Error('invalid_tutor_quality_feedback_state')
    }
    return {
      feedbackRef: `tutor-quality-feedback:${feedback.id}`, rating: feedback.rating as TutorQualityFeedbackOutcome['rating'],
      category: feedback.category as TutorQualityFeedbackOutcome['category'], detail: feedback.detail,
      correction: feedback.correction, reviewStatus: feedback.reviewStatus as TutorQualityFeedbackOutcome['reviewStatus'], updatedAt: feedback.updatedAt.toISOString(),
    }
  }

  /** V1 reuses the canonical aggregate; raw legacy rows never leave this adapter. */
  private async submitV1(input: Parameters<TutorQualityFeedbackStore['submit']>[0]): Promise<Omit<TutorQualityFeedbackOutcome, 'answerRef'>> {
    const answerIdentityId = input.answerIdentityId
    if (typeof answerIdentityId !== 'number' || !Number.isSafeInteger(answerIdentityId) || answerIdentityId < 1) {
      throw new LearningCoreError('invalid_state', 'AI 回答反馈状态不可用')
    }
    const feedback = await this.prisma.$transaction(async tx => {
      const existing = await tx.tutorResponseFeedback.findUnique({
        where: { answerIdentityId },
        select: { id: true, publicId: true, rating: true, category: true, reviewStatus: true, updatedAt: true },
      })
      if (existing) return existing

      const message = await tx.chatMessage.findUnique({
        where: { id: input.answerId },
        select: {
          id: true, sessionId: true, role: true, content: true, attachments: true, sources: true, sequence: true,
          session: { select: { userId: true } },
        },
      })
      if (!message || message.role !== 'assistant' || message.session.userId !== input.learnerId) {
        throw new LearningCoreError('not_found', 'AI 回答不存在')
      }
      const question = input.rating === 'NOT_HELPFUL'
        ? await tx.chatMessage.findFirst({
          where: { sessionId: message.sessionId, role: 'user', sequence: { lt: message.sequence } },
          orderBy: { sequence: 'desc' }, select: { content: true, attachments: true },
        })
        : null
      if (input.rating === 'NOT_HELPFUL' && !question) throw new LearningCoreError('invalid_state', 'AI 回答上下文不可用')

      const payload = createTutorQualityFeedbackSanitizedPayload({
        rating: input.rating,
        questionText: question?.content,
        answerText: message.content,
        hasAttachment: Array.isArray(question?.attachments) && question.attachments.length > 0,
        sources: this.toV1Sources(message.sources),
      })
      const rating = input.rating === 'HELPFUL' ? 'helpful' : 'not_helpful'
      const reviewStatus = input.rating === 'HELPFUL' ? 'not_required' : 'pending'
      const created = await tx.tutorResponseFeedback.create({
        data: {
          answerIdentityId,
          learnerId: input.learnerId,
          rating,
          category: input.category,
          reviewStatus,
        },
        select: { id: true, publicId: true, rating: true, category: true, reviewStatus: true, updatedAt: true },
      })
      await tx.tutorResponseFeedbackRevision.create({
        data: {
          feedbackId: created.id,
          version: 1,
          rating,
          category: input.category,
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
      })
      return created
    })
    if (!isCanonicalFeedbackRow(feedback)) throw new Error('invalid_tutor_quality_feedback_state')
    return {
      feedbackRef: `tutor-quality-feedback:${feedback.publicId}`,
      rating: feedback.rating === 'helpful' ? 'HELPFUL' : 'NOT_HELPFUL',
      category: feedback.category as TutorQualityFeedbackOutcome['category'],
      detail: input.rating === 'NOT_HELPFUL' ? input.detail : null,
      correction: input.rating === 'NOT_HELPFUL' ? input.correction : null,
      reviewStatus: feedback.reviewStatus === 'pending' ? 'PENDING' : 'NOT_REQUIRED',
      updatedAt: feedback.updatedAt.toISOString(),
    }
  }

  private toV1Sources(value: unknown) {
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

function isCanonicalFeedbackRow(value: CanonicalFeedbackRow): boolean {
  return Number.isSafeInteger(value.id) && value.id > 0
    && typeof value.publicId === 'string' && /^[0-9a-f-]{36}$/i.test(value.publicId)
    && (value.rating === 'helpful' || value.rating === 'not_helpful')
    && (value.category === null || ['ANSWER_INCORRECT', 'CHAPTER_PAGE_WRONG', 'SOURCE_WRONG', 'INCOMPLETE', 'IRRELEVANT', 'OTHER'].includes(value.category))
    && (value.reviewStatus === 'pending' || value.reviewStatus === 'not_required')
    && Number.isFinite(value.updatedAt.getTime())
}
