import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Service } from '../src/student-v2/student-v2.service'
import { HttpException } from '@nestjs/common'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { PrismaTutorQualityFeedbackStore } from '../src/learning-core/tutor-quality/adapters/prisma-tutor-quality-feedback-store'
import { TutorQualityFeedbackHandler } from '../src/learning-core/tutor-quality/implementation/tutor-quality-feedback-handler'
import type { SubmitTutorQualityFeedbackCommand } from '../src/learning-core/tutor-quality/public/v1/tutor-quality-feedback.interface'
import { StudentV2Controller } from '../src/student-v2/student-v2.controller'

const feedbackCommand = (overrides: Partial<SubmitTutorQualityFeedbackCommand> = {}): SubmitTutorQualityFeedbackCommand => ({
  type: 'submit_tutor_quality_feedback' as const,
  actor: { actorId: 'student:9', role: 'student' as const },
  context: {
    requestId: 'request-1',
    idempotencyKey: 'feedback-1',
    correlationId: 'feedback-1',
    occurredAt: '2026-08-30T00:00:00.000Z',
  },
  answerRef: 'tutor-answer:22222222-2222-4222-8222-222222222222',
  rating: 'NOT_HELPFUL' as const,
  category: 'SOURCE_WRONG' as const,
  detail: '链接打开后不是对应教材页',
  correction: '正确来源应为第 71 页“周长”小节。',
  ...overrides,
})

const answerIdentity = {
  resolve: async () => ({
    publicId: '22222222-2222-4222-8222-222222222222',
    learnerId: 9,
    origin: 'v2' as const,
    sessionId: 7,
    messageId: 22,
    identityVersion: 1,
  }),
}

test('学生可把自己的 AI 回答连同问题和来源快照提交到待审核 benchmark', async () => {
  let upsertArgs: any = null
  const prisma: any = {
    chatMessageV2: {
      findUnique: async () => ({
        id: 22,
        sessionId: 7,
        role: 'assistant',
        content: '周长是封闭图形一周的长度。[S1]',
        sources: [{ citationLabel: 'S1', documentId: 480, sectionCode: '5-2', pageStart: 71 }],
        sequence: 4,
        session: { userId: 9, subject: '数学', knowledgeBaseId: 65 },
      }),
      findFirst: async () => ({ id: 21, content: '什么是周长？' }),
    },
    chatMessageFeedbackV2: {
      upsert: async (args: any) => {
        upsertArgs = args
        return {
          id: 3,
          rating: 'NOT_HELPFUL',
          category: 'SOURCE_WRONG',
          detail: '链接打开后不是对应教材页',
          correction: '正确来源应为第 71 页“周长”小节。',
          reviewStatus: 'PENDING',
          updatedAt: new Date('2026-07-21T10:00:00.000Z'),
        }
      },
    },
  }
  const owner = new TutorQualityFeedbackHandler(new PrismaTutorQualityFeedbackStore(prisma), answerIdentity as any)

  const result = await owner.submit(feedbackCommand())

  assert.deepEqual(upsertArgs.where, { messageId_userId: { messageId: 22, userId: 9 } })
  assert.deepEqual(upsertArgs.create, {
    messageId: 22,
    userId: 9,
    sessionId: 7,
    questionMessageId: 21,
    rating: 'NOT_HELPFUL',
    category: 'SOURCE_WRONG',
    detail: '链接打开后不是对应教材页',
    correction: '正确来源应为第 71 页“周长”小节。',
    questionSnapshot: '什么是周长？',
    answerSnapshot: '周长是封闭图形一周的长度。[S1]',
    sourcesSnapshot: [{ citationLabel: 'S1', documentId: 480, sectionCode: '5-2', pageStart: 71 }],
    subject: '数学',
    knowledgeBaseId: 65,
    reviewStatus: 'PENDING',
  })
  assert.equal(upsertArgs.update.questionSnapshot, '什么是周长？')
  assert.equal(upsertArgs.update.answerSnapshot, '周长是封闭图形一周的长度。[S1]')
  assert.deepEqual(result, {
    feedbackRef: 'tutor-quality-feedback:3',
    answerRef: 'tutor-answer:22222222-2222-4222-8222-222222222222',
    rating: 'NOT_HELPFUL',
    category: 'SOURCE_WRONG',
    detail: '链接打开后不是对应教材页',
    correction: '正确来源应为第 71 页“周长”小节。',
    reviewStatus: 'PENDING',
    updatedAt: '2026-07-21T10:00:00.000Z',
  })
})

test('不能提交其他用户的 AI 回答', async () => {
  let writeCount = 0
  const prisma: any = {
    chatMessageV2: {
      findUnique: async () => ({
        id: 22,
        sessionId: 7,
        role: 'assistant',
        content: '回答',
        sources: [],
        sequence: 4,
        session: { userId: 10, subject: '数学', knowledgeBaseId: 65 },
      }),
    },
    chatMessageFeedbackV2: {
      upsert: async () => { writeCount++; return {} },
    },
  }
  const owner = new TutorQualityFeedbackHandler(new PrismaTutorQualityFeedbackStore(prisma), answerIdentity as any)

  await assert.rejects(
    () => owner.submit(feedbackCommand({ rating: 'HELPFUL', category: undefined, detail: undefined, correction: undefined })),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden',
  )
  assert.equal(writeCount, 0)
})

test('V2 兼容 Adapter 将核心反馈错误映射为稳定 HTTP 错误', async () => {
  const controller = new StudentV2Controller(
    { getAnswerRef: async () => 'tutor-answer:22222222-2222-4222-8222-222222222222' } as any,
    {} as any,
    undefined,
    { submit: async () => { throw new LearningCoreError('invalid_command', 'AI 回答反馈命令无效') } },
  )
  await assert.rejects(
    () => controller.submitMessageFeedback(22, { rating: 'HELPFUL' } as any, {
      method: 'POST', headers: {}, user: { id: 9, roles: ['student'], activeRole: 'student' },
    }, {}),
    (error: unknown) => error instanceof HttpException
      && error.getStatus() === 400
      && (error.getResponse() as { code?: unknown }).code === 'invalid_command',
  )
})

test('满意反馈不进入待审核 benchmark', async () => {
  let upsertArgs: any = null
  const prisma: any = {
    chatMessageV2: {
      findUnique: async () => ({
        id: 22,
        sessionId: 7,
        role: 'assistant',
        content: '回答',
        sources: [],
        sequence: 4,
        session: { userId: 9, subject: '数学', knowledgeBaseId: 65 },
      }),
      findFirst: async () => ({ id: 21, content: '问题' }),
    },
    chatMessageFeedbackV2: {
      upsert: async (args: any) => {
        upsertArgs = args
        return {
          id: 3,
          ...args.create,
          updatedAt: new Date('2026-07-21T10:00:00.000Z'),
        }
      },
    },
  }
  const owner = new TutorQualityFeedbackHandler(new PrismaTutorQualityFeedbackStore(prisma), answerIdentity as any)

  await owner.submit(feedbackCommand({ rating: 'HELPFUL', category: 'OTHER', detail: '不应保存', correction: undefined }))

  assert.equal(upsertArgs.create.reviewStatus, 'NOT_REQUIRED')
  assert.equal(upsertArgs.create.category, null)
  assert.equal(upsertArgs.create.detail, null)
})

test('重新加载会话时返回当前用户已提交的反馈', async () => {
  let messageQuery: any = null
  const prisma: any = {
    chatSessionV2: {
      findUnique: async () => ({ id: 7, userId: 9 }),
    },
    chatMessageV2: {
      findMany: async (args: any) => {
        messageQuery = args
        return [{
          id: 22,
          sessionId: 7,
          role: 'assistant',
          content: '回答',
          sources: [],
          sequence: 2,
          createdAt: new Date('2026-07-21T10:00:00.000Z'),
          tutorAnswerIdentity: {
            publicId: '22222222-2222-4222-8222-222222222222',
            availability: 'active',
            deletedAt: null,
          },
          feedbacks: [{
            id: 3,
            rating: 'NOT_HELPFUL',
            category: 'INCOMPLETE',
            detail: '缺少后半段',
            reviewStatus: 'PENDING',
            updatedAt: new Date('2026-07-21T10:01:00.000Z'),
          }],
        }]
      },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.getMessages(7, 9)

  assert.deepEqual(messageQuery.select.feedbacks.where, { userId: 9 })
  assert.equal(result[0].feedback?.rating, 'NOT_HELPFUL')
  assert.equal('feedbacks' in result[0], false)
  assert.equal(result[0].answerRef, 'tutor-answer:22222222-2222-4222-8222-222222222222')
})

test('V2 删除先在同一 transaction 委托 canonical feedback 清理，再保留原会话删除结果', async () => {
  const calls: string[] = []
  const transaction: any = {
    chatSessionV2: {
      findUnique: async () => ({ id: 7, userId: 9 }),
      delete: async () => { calls.push('session.delete') },
      deleteMany: async () => ({ count: 2 }),
    },
  }
  const service = new StudentV2Service(
    { $transaction: async (work: any) => work(transaction) } as any,
    {} as any, {} as any, {} as any, {} as any,
    undefined, undefined, undefined, undefined,
    { hardDeleteV2Sessions: async (_tx: any, input: any) => { calls.push(`feedback:${JSON.stringify(input)}`) } } as any,
  )

  assert.deepEqual(await service.deleteSession(7, 9), { deleted: true })
  assert.deepEqual(calls, ['feedback:{"learnerId":9,"sessionIds":[7]}', 'session.delete'])
})
