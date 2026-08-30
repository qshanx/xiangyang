import { LearningCoreError } from '../../public/v1/errors'
import type { TutorQualityFeedbackStore } from '../implementation/tutor-quality-feedback-handler'
import type { TutorQualityFeedbackOutcome } from '../public/v1/tutor-quality-feedback.interface'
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
    create(args: unknown): Promise<CanonicalFeedbackRow>
  }
  tutorResponseFeedbackRevision: { create(args: unknown): Promise<unknown> }
}

type CanonicalFeedbackRow = {
  id: number
  publicId: string
  rating: string
  category: string | null
  reviewStatus: string
  updatedAt: Date
}

/** The V2 legacy tables remain private implementation detail of the feedback owner. */
export class PrismaTutorQualityFeedbackStore implements TutorQualityFeedbackStore {
  constructor(private readonly prisma: TutorQualityPrismaStore) {}

  async submit(input: Parameters<TutorQualityFeedbackStore['submit']>[0]): Promise<Omit<TutorQualityFeedbackOutcome, 'answerRef'>> {
    if (input.origin === 'v1') return this.submitV1(input)
    return this.submitV2(input)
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
