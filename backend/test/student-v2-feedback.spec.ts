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
    identityId: 41,
    publicId: '22222222-2222-4222-8222-222222222222',
    learnerId: 9,
    origin: 'v2' as const,
    sessionId: 7,
    messageId: 22,
    identityVersion: 1,
  }),
}

function canonicalFeedbackFixture(ownerId = 9) {
  let feedbackCreate: any
  let revisionCreate: any
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    tutorAnswerIdentity: { updateMany: async ({ where }: any) => {
      assert.equal(where.learnerId, 9)
      assert.equal(where.v2MessageId, 22)
      return { count: ownerId === where.learnerId ? 1 : 0 }
    } },
    tutorResponseFeedbackSubmitReceipt: { findUnique: async () => null, create: async () => ({}) },
    tutorResponseFeedback: {
      findUnique: async () => null,
      create: async (args: any) => {
        feedbackCreate = args
        return { id: 3, publicId: '33333333-3333-4333-8333-333333333333', ...args.data, updatedAt: new Date('2026-08-30T00:00:00.000Z') }
      },
    },
    tutorResponseFeedbackRevision: { create: async (args: any) => {
      revisionCreate = args
      return { publicId: '44444444-4444-4444-8444-444444444444' }
    } },
    chatMessageFeedbackV2: { upsert: async () => assert.fail('canonical feedback must not write the legacy table') },
    chatMessageV2: {
      findUnique: async () => ({ id: 22, sessionId: 7, role: 'assistant', content: '周长是封闭图形一周的长度。[S1]',
        sources: [{ citationLabel: 'S1', documentId: 480, knowledgeBaseId: 65, pageStart: 71, rawSecret: 'do-not-store' }],
        sequence: 4, session: { userId: ownerId } }),
      findFirst: async () => ({ id: 21, content: '什么是周长？' }),
    },
  }
  return { owner: new TutorQualityFeedbackHandler(new PrismaTutorQualityFeedbackStore(prisma), answerIdentity as any),
    feedback: () => feedbackCreate, revision: () => revisionCreate }
}

test('学生可把自己的 AI 回答连同问题和来源快照提交到待审核 benchmark', async () => {
  const fixture = canonicalFeedbackFixture()
  const result = await fixture.owner.submit(feedbackCommand())
  assert.deepEqual(fixture.feedback().data, { answerIdentityId: 41, learnerId: 9, rating: 'not_helpful', category: 'SOURCE_WRONG', reviewStatus: 'pending' })
  assert.equal(fixture.revision().data.questionSnapshot, '什么是周长？')
  assert.equal(fixture.revision().data.answerSnapshot, '周长是封闭图形一周的长度。[S1]')
  assert.deepEqual(fixture.revision().data.sourcesSnapshot, [{ citationLabel: 'S1', documentRef: 'document:480', contentRef: 'knowledge-base:65', chapter: null, pageStart: 71, pageEnd: null, fileHash: null }])
  assert.equal(JSON.stringify(fixture.revision()).includes('do-not-store'), false)
  assert.equal(result.feedbackRef, 'tutor-quality-feedback:33333333-3333-4333-8333-333333333333')
  assert.equal(result.answerRef, feedbackCommand().answerRef)
  assert.equal(result.rating, 'NOT_HELPFUL')
  assert.equal(result.category, 'SOURCE_WRONG')
  assert.equal(result.detail, feedbackCommand().detail)
  assert.equal(result.correction, feedbackCommand().correction)
  assert.equal(result.reviewStatus, 'PENDING')
  assert.equal(result.stateVersion, 1)
  assert.equal(result.revisionRef, 'tutor-quality-feedback-revision:44444444-4444-4444-8444-444444444444')
})

test('不能提交其他用户的 AI 回答', async () => {
  const fixture = canonicalFeedbackFixture(10)
  await assert.rejects(() => fixture.owner.submit(feedbackCommand({ rating: 'HELPFUL', category: undefined, detail: undefined, correction: undefined })),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found')
  assert.equal(fixture.feedback(), undefined)
  assert.equal(fixture.revision(), undefined)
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
  const fixture = canonicalFeedbackFixture()
  await fixture.owner.submit(feedbackCommand({ rating: 'HELPFUL', category: 'OTHER', detail: '不应保存', correction: undefined }))
  assert.equal(fixture.feedback().data.reviewStatus, 'not_required')
  assert.equal(fixture.feedback().data.category, null)
  assert.equal(fixture.revision().data.detail, null)
  assert.equal(fixture.revision().data.questionSnapshot, null)
  assert.equal(fixture.revision().data.answerSnapshot, null)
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
