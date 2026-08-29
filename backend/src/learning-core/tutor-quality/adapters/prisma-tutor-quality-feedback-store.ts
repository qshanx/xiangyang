import { LearningCoreError } from '../../public/v1/errors'
import type { TutorQualityFeedbackStore } from '../implementation/tutor-quality-feedback-handler'
import type { TutorQualityFeedbackOutcome } from '../public/v1/tutor-quality-feedback.interface'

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
}

/** The V2 legacy tables remain private implementation detail of the feedback owner. */
export class PrismaTutorQualityFeedbackStore implements TutorQualityFeedbackStore {
  constructor(private readonly prisma: TutorQualityPrismaStore) {}

  async submit(input: Parameters<TutorQualityFeedbackStore['submit']>[0]): Promise<Omit<TutorQualityFeedbackOutcome, 'answerRef'>> {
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
}
