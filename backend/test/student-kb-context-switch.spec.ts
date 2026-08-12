import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ConflictException } from '@nestjs/common'
import { StudentService } from '../src/student/student.service'
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter'

function createService(prisma: any) {
  return new StudentService(
    prisma,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  )
}

test('a conversation with messages cannot switch knowledge bases in place', async () => {
  let updateCalled = false
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({
        id: 281,
        userId: 1,
        selectedKbIds: '[62]',
        totalMessages: 4,
        _count: { messages: 4 },
      }),
      update: async () => {
        updateCalled = true
        return {}
      },
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 62 }, { id: 73 }],
    },
  }

  await assert.rejects(
    () => createService(prisma).updateSession(281, 1, { kbIds: [73] }),
    (error: unknown) => {
      assert.ok(error instanceof ConflictException)
      assert.equal(error.getStatus(), 409)
      assert.deepEqual(error.getResponse(), {
        code: 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION',
        message: '切换知识库需要新建对话，旧对话记录将保留',
      })
      return true
    },
  )
  assert.equal(updateCalled, false)
})

test('a message request cannot override the knowledge bases stored on its conversation', async () => {
  let messageWriteCount = 0
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({
        id: 281,
        userId: 1,
        subject: '语文',
        selectedKbIds: '[62]',
        selectedModelId: 10,
        selectedModel: null,
      }),
      update: async () => ({}),
    },
    chatMessage: {
      count: async () => 4,
      create: async () => {
        messageWriteCount++
        return {}
      },
    },
  }

  await assert.rejects(
    () => createService(prisma).sendMessage(281, 1, { content: '本册有哪些章节？', kbIds: [73] }),
    (error: unknown) => {
      assert.ok(error instanceof ConflictException)
      assert.equal(error.getStatus(), 409)
      assert.deepEqual(error.getResponse(), {
        code: 'KB_CONTEXT_MISMATCH',
        message: '当前对话的知识库状态已变化，请刷新页面或新建对话',
      })
      return true
    },
  )
  assert.equal(messageWriteCount, 0)
})

test('an empty conversation can adopt a different knowledge base', async () => {
  let savedData: any = null
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({
        id: 300,
        userId: 1,
        selectedKbIds: '[62]',
        totalMessages: 0,
        _count: { messages: 0 },
      }),
      updateMany: async ({ data }: any) => {
        savedData = data
        return { count: 1 }
      },
      findUnique: async () => ({ id: 300, ...savedData }),
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 62 }, { id: 73 }],
    },
  }

  await createService(prisma).updateSession(300, 1, { kbIds: [73] })

  assert.deepEqual(savedData, { selectedKbIds: '[73]' })
})

test('a concurrent first message wins over an in-place knowledge-base switch', async () => {
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({
        id: 303,
        userId: 1,
        selectedKbIds: '[62]',
        totalMessages: 0,
        _count: { messages: 0 },
      }),
      updateMany: async () => ({ count: 0 }),
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 62 }, { id: 73 }],
    },
  }

  await assert.rejects(
    () => createService(prisma).updateSession(303, 1, { kbIds: [73] }),
    (error: unknown) => error instanceof ConflictException && error.getStatus() === 409,
  )
})

test('the actual message count blocks a switch even when the cached counter is stale', async () => {
  let updateCalled = false
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({
        id: 301,
        userId: 1,
        selectedKbIds: '[62]',
        totalMessages: 0,
        _count: { messages: 1 },
      }),
      update: async () => {
        updateCalled = true
        return {}
      },
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 62 }, { id: 73 }],
    },
  }

  await assert.rejects(
    () => createService(prisma).updateSession(301, 1, { kbIds: [73] }),
    (error: unknown) => error instanceof ConflictException && error.getStatus() === 409,
  )
  assert.equal(updateCalled, false)
})

test('subject knowledge bases remain selectable when parsed chunks exist despite failed document quality', async () => {
  const prisma: any = {
    subject: {
      findFirst: async () => ({ id: 3, name: '语文', isActive: 1 }),
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 77, name: '七年级语文·人教版（上下册）', description: null, subjectId: 3, gradeId: 6, textbookId: 11, isActive: 1, status: 1, createdAt: new Date('2026-07-01T00:00:00Z'), subject: { name: '语文' }, grade: { name: '七年级', sortOrder: 6 }, textbook: { name: '人教版' }, prompt: null }],
    },
    knowledgeDocument: {
      groupBy: async ({ by }: any) => {
        if (by.length === 2 && by.includes('qualityStatus')) {
          return [{ knowledgeBaseId: 77, qualityStatus: 3, _count: { id: 1 } }]
        }
        return [{ knowledgeBaseId: 77, _sum: { totalChunks: 128 } }]
      },
    },
  }

  const result = await createService(prisma).getSubjectKbs('语文', 1)

  assert.equal(result.length, 1)
  assert.equal(result[0].studentUsable, true)
  assert.deepEqual(result[0].documentStats, { total: 1, pass: 0, warn: 0, fail: 1, unassessed: 0 })
  assert.deepEqual(result[0].chunkStats, { total: 128 })
})

test('the same knowledge-base set in a different order is not treated as a switch', async () => {
  let savedData: any = null
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({
        id: 302,
        userId: 1,
        selectedKbIds: '[73,62]',
        totalMessages: 2,
        _count: { messages: 2 },
      }),
      update: async ({ data }: any) => {
        savedData = data
        return { id: 302, ...data }
      },
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 62 }, { id: 73 }],
    },
  }

  await createService(prisma).updateSession(302, 1, { kbIds: [62, 73] })

  assert.deepEqual(savedData, { selectedKbIds: '[62,73]' })
})

test('the streaming message endpoint rejects a knowledge-base mismatch before writing', async () => {
  let responseWriteCount = 0
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({ id: 281, userId: 1, selectedKbIds: '[62]' }),
    },
  }
  const response: any = {
    write: () => { responseWriteCount++ },
    end: () => {},
  }

  await assert.rejects(
    () => createService(prisma).sendMessageStream(
      281,
      1,
      '小满',
      { content: '本册有哪些章节？', kbIds: [73] },
      response,
    ),
    (error: unknown) => error instanceof ConflictException && error.getStatus() === 409,
  )
  assert.equal(responseWriteCount, 0)
})

test('persisting the first message claims the session KB before writing', async () => {
  let messageCreated = false
  const tx: any = {
    chatMessage: {
      count: async () => 0,
      create: async () => { messageCreated = true },
    },
    chatSession: {
      updateMany: async () => ({ count: 1 }),
    },
  }
  const prisma: any = { $transaction: async (work: any) => work(tx) }

  const sequence = await (createService(prisma) as any).persistUserMessage(304, 1, '[73]', '你好')

  assert.equal(sequence, 1)
  assert.equal(messageCreated, true)
})

test('persisting a message aborts when a concurrent KB switch wins', async () => {
  let messageCreated = false
  const tx: any = {
    chatMessage: {
      count: async () => 0,
      create: async () => { messageCreated = true },
    },
    chatSession: {
      updateMany: async () => ({ count: 0 }),
    },
  }
  const prisma: any = { $transaction: async (work: any) => work(tx) }

  await assert.rejects(
    () => (createService(prisma) as any).persistUserMessage(305, 1, '[73]', '你好'),
    (error: unknown) => error instanceof ConflictException && error.getStatus() === 409,
  )
  assert.equal(messageCreated, false)
})

test('the HTTP exception filter preserves a string business error code', () => {
  let status = 0
  let body: any = null
  const response: any = {
    status(value: number) {
      status = value
      return response
    },
    json(value: any) {
      body = value
      return response
    },
  }
  const host: any = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => ({ method: 'PATCH', url: '/api/student/chat-sessions/303' }),
    }),
  }

  new AllExceptionsFilter().catch(new ConflictException({
    code: 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION',
    message: '切换知识库需要新建对话，旧对话记录将保留',
  }), host)

  assert.equal(status, 409)
  assert.equal(body.code, 409)
  assert.equal(body.errorCode, 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION')
})
