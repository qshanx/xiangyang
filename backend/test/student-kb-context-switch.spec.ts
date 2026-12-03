import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ConflictException } from '@nestjs/common'
import { StudentService } from '../src/student/student.service'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { StudentController } from '../src/student/student.controller'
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

function createChatSessions(prisma: any) {
  return new StudentChatSessionService(prisma, { invalidateConversation: async () => {}, assertClearAllSupported: async () => {} })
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
    () => createChatSessions(prisma).update(281, 1, { kbIds: [73] }),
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

test('an empty conversation adopts a different knowledge base and clears its pinned instruction in the same write', async () => {
  let savedData: any = null
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({
        id: 300,
        userId: 1,
        selectedKbIds: '[62]',
        instructionVersionId: 9,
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

  await createChatSessions(prisma).update(300, 1, { kbIds: [73] })

  assert.deepEqual(savedData, { selectedKbIds: '[73]', instructionVersionId: null })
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
    () => createChatSessions(prisma).update(303, 1, { kbIds: [73] }),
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
    () => createChatSessions(prisma).update(301, 1, { kbIds: [73] }),
    (error: unknown) => error instanceof ConflictException && error.getStatus() === 409,
  )
  assert.equal(updateCalled, false)
})

test('subject knowledge bases are listed through ContentCatalog rather than the legacy student service', async () => {
  const controller = new StudentController(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {
      listAvailable: async () => [{
        contentRef: 'knowledge-base:77',
        title: '七年级语文·人教版（上下册）',
        description: null,
        subject: '语文',
        grade: '七年级',
        textbook: '人教版',
        version: null,
        availableDocumentCount: 1,
        isTextbook: true, isPublished: true, studentUsable: false, indexMode: 'preparing',
        documentStats: { total: 1, pass: 0, warn: 0, fail: 0, unassessed: 1 }, chunkStats: { total: 4 },
      }],
    } as any,
  )

  const result = await controller.getSubjectKbs('语文', { user: { id: 1 } })

  assert.deepEqual(result, [{
    id: 77,
    name: '七年级语文·人教版（上下册）',
    description: null,
    subjectName: '语文',
    gradeName: '七年级',
    textbookName: '人教版',
    version: null,
    isTextbook: true, isPublished: true, studentUsable: false, indexMode: 'preparing',
    documentStats: { total: 1, pass: 0, warn: 0, fail: 0, unassessed: 1 },
    chunkStats: { total: 4 },
    promptName: null,
  }])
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
      updateMany: async ({ where, data }: any) => {
        assert.deepEqual(where, { id: 302, userId: 1, selectedKbIds: '[73,62]' })
        savedData = data
        return { count: 1 }
      },
      findUnique: async () => ({ id: 302, ...savedData }),
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 62 }, { id: 73 }],
    },
  }

  await createChatSessions(prisma).update(302, 1, { kbIds: [62, 73] })

  assert.deepEqual(savedData, { selectedKbIds: '[62,73]' })
})

test('the streaming message endpoint rejects a knowledge-base mismatch before writing', async () => {
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({ id: 281, userId: 1, selectedKbIds: '[62]' }),
    },
  }

  await assert.rejects(
    async () => {
      for await (const _event of createService(prisma).streamMessage(
        281,
        1,
        '小满',
        { content: '本册有哪些章节？', kbIds: [73] },
      )) {}
    },
    (error: unknown) => error instanceof ConflictException && error.getStatus() === 409,
  )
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
  assert.equal(body.details, undefined, 'non-round business envelopes retain their existing public shape')
})

test('Student V1 HTTP routes delegate session lifecycle to the dedicated deep module', () => {
  const controller = readFileSync(resolve(__dirname, '../src/student/student.controller.ts'), 'utf8')
  const studentService = readFileSync(resolve(__dirname, '../src/student/student.service.ts'), 'utf8')

  assert.match(controller, /type: 'create_tutor_conversation'/)
  assert.match(controller, /type: 'update_tutor_conversation_context'/)
  assert.match(controller, /type: 'close_all_tutor_conversations'/)
  assert.doesNotMatch(controller, /this\.chatSessions!\.(create|update)\(/)
  assert.doesNotMatch(controller, /this\.chatSessions!\.clearAll\(/)
  assert.doesNotMatch(studentService, /async createSession\(/)
  assert.doesNotMatch(studentService, /async updateSession\(/)
  assert.doesNotMatch(studentService, /async clearAllSessions\(/)
})
