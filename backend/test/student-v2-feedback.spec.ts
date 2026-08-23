import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Service } from '../src/student-v2/student-v2.service'
import { ForbiddenException } from '@nestjs/common'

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
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.submitMessageFeedback(22, 9, {
    rating: 'NOT_HELPFUL',
    category: 'SOURCE_WRONG',
    detail: '链接打开后不是对应教材页',
    correction: '正确来源应为第 71 页“周长”小节。',
  })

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
    id: 3,
    rating: 'NOT_HELPFUL',
    category: 'SOURCE_WRONG',
    detail: '链接打开后不是对应教材页',
    correction: '正确来源应为第 71 页“周长”小节。',
    reviewStatus: 'PENDING',
    updatedAt: new Date('2026-07-21T10:00:00.000Z'),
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
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  await assert.rejects(
    () => service.submitMessageFeedback(22, 9, { rating: 'HELPFUL' }),
    ForbiddenException,
  )
  assert.equal(writeCount, 0)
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
      upsert: async (args: any) => { upsertArgs = args; return args.create },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  await service.submitMessageFeedback(22, 9, {
    rating: 'HELPFUL',
    category: 'OTHER',
    detail: '不应保存',
  })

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
  assert.equal(result[0].feedback.rating, 'NOT_HELPFUL')
  assert.equal('feedbacks' in result[0], false)
})
