import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ConflictException } from '@nestjs/common'
import { StudentService } from '../src/student/student.service'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { StudentV2Service } from '../src/student-v2/student-v2.service'

function createV1Service(prisma: any, aiRouter: any = {}) {
  return new StudentService(
    prisma,
    {} as any,
    {
      answerWithModel: async () => ({ content: '测试老师的回答。', sources: [] }),
      answerWithModelStream: async () => ({
        stream: (async function* () { yield '测试老师的回答。' })(),
      }),
    } as any,
    {} as any,
    aiRouter,
    { selectForAnswer: () => [] } as any,
  )
}

function createV1ChatSessions(prisma: any) {
  return new StudentChatSessionService(prisma, { invalidateConversation: async () => {}, assertClearAllSupported: async () => {} })
}

function createV2Service(prisma: any) {
  return new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any, undefined, undefined, undefined, undefined, { hardDeleteV2Sessions: async (tx: unknown, input: unknown) => { assert.equal(tx, prisma); assert.deepEqual(input, { learnerId: 8, sessionIds: [32] }) } } as any)
}

function createV1ConversationPrisma() {
  const messages: any[] = []
  const session = {
    id: 41,
    userId: 8,
    subject: '数学',
    grade: '七年级',
    selectedKbIds: '[]',
    selectedModelId: 7,
    selectedModel: null,
  }
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSession: {
      findFirst: async () => session,
      updateMany: async () => ({ count: 1 }),
      update: async () => session,
    },
    chatMessage: {
      findFirst: async ({ where, orderBy }: any) => orderBy ? messages.at(-1) : messages.find(m => m.requestKey === where.requestKey) || null,
      findUniqueOrThrow: async ({ where }: any) => messages.find(m => m.id === where.id),
      updateMany: async ({ where, data }: any) => {
        const rows = messages.filter(m => m.id === where.id && m.contentType === where.contentType)
        rows.forEach(m => Object.assign(m, data)); return { count: rows.length }
      },
      count: async () => messages.length,
      create: async ({ data }: any) => {
        const message = { id: messages.length + 1, ...data }
        messages.push(message)
        return message
      },
      findMany: async () => [...messages],
    },
    knowledgeBase: { findMany: async () => [{ id: 6 }] },
    aiModel: {
      findMany: async () => [],
      findFirst: async () => ({ id: 7 }),
      findUnique: async () => ({ displayName: '测试老师', usageTag: 'test', provider: 'test', modelCode: 'test-model' }),
    },
  }
  return { prisma, messages }
}

test('TEST-TUTOR-002: V1 keeps soft-delete semantics for one conversation', async () => {
  let invalidated: any = null
  const updates: any[] = []
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSession: {
      findFirst: async () => ({ id: 31, userId: 8 }),
      update: async (args: any) => {
        updates.push(args)
        return {}
      },
    },
  }

  const result = await new StudentChatSessionService(prisma, {
    invalidateConversation: async (_tx: unknown, input: unknown) => { invalidated = input },
    assertClearAllSupported: async () => {},
  }, { softDeleteV1Session: async (tx: unknown, input: unknown) => { assert.equal(tx, prisma); assert.deepEqual(input, { learnerId: 8, sessionId: 31 }) } } as any).delete(31, 8)

  assert.deepEqual(result, { message: '删除成功' })
  assert.deepEqual(invalidated, { chatSessionId: 31, conversationRef: 'student-v1:31' })
  assert.deepEqual(updates[updates.length - 1], { where: { id: 31 }, data: { status: 0 } })
})

test('TEST-TUTOR-002: V1 clearAll rejects a bound round stream before deleting messages', async () => {
  let messagesDeleted = false
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSession: {
      findMany: async () => [{ id: 31 }],
      deleteMany: async () => ({}),
    },
    chatMessage: { deleteMany: async () => { messagesDeleted = true } },
  }

  await assert.rejects(
    () => new StudentChatSessionService(prisma, {
      invalidateConversation: async () => {},
      assertClearAllSupported: async () => {
        throw new ConflictException({ code: 'ROUND_STREAM_HARD_DELETE_NOT_AVAILABLE', message: '包含学习教练流记录的会话暂不支持清空' })
      },
    }).clearAll(8),
    (error: unknown) => error instanceof ConflictException && error.getStatus() === 409,
  )
  assert.equal(messagesDeleted, false)
})

test('TEST-TUTOR-002: V2 keeps hard-delete semantics for one conversation', async () => {
  let deleted: any = null
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSessionV2: {
      findUnique: async () => ({ id: 32, userId: 8 }),
      delete: async (args: any) => {
        deleted = args
        return {}
      },
    },
  }

  const result = await createV2Service(prisma).deleteSession(32, 8)

  assert.deepEqual(result, { deleted: true })
  assert.deepEqual(deleted, { where: { id: 32 } })
})

test('TEST-TUTOR-002: V1 and V2 retain their current default session shapes', async () => {
  let v1Data: any = null
  let v2Data: any = null
  const v1Prisma: any = {
    aiModel: { findFirst: async () => null },
    chatSession: {
      create: async ({ data }: any) => {
        v1Data = data
        return { id: 51, ...data }
      },
    },
  }
  const v2Prisma: any = {
    chatSessionV2: {
      create: async ({ data }: any) => {
        v2Data = data
        return { id: 52, knowledgeBaseId: null, ...data }
      },
    },
  }

  await createV1ChatSessions(v1Prisma).create(8, { subject: '数学', grade: '七年级' })
  await createV2Service(v2Prisma).createSession(8, { subject: '数学' })

  assert.deepEqual(v1Data, {
    userId: 8,
    title: '关于数学的对话',
    subject: '数学',
    grade: '七年级',
    selectedModelId: null,
  })
  assert.equal(v2Data.userId, 8)
  assert.equal(v2Data.title, '数学 · 对话')
  assert.equal(v2Data.subject, '数学')
  assert.equal(v2Data.totalMessages, 0)
  assert.equal(v2Data.status, 1)
})

test('TEST-TUTOR-010: V1 streaming and non-streaming greetings keep the same answer and sources', async () => {
  const nonStreaming = createV1ConversationPrisma()
  const streaming = createV1ConversationPrisma()
  const normalResult = await createV1Service(nonStreaming.prisma).sendMessage(
    41,
    8,
    { content: '你好' },
    '小满',
  )
  const events: any[] = []
  for await (const event of createV1Service(streaming.prisma).streamMessage(
    41,
    8,
    '小满',
    { content: '你好' },
  )) events.push(event)

  const streamedText = events
    .filter(event => event.type === 'text_delta')
    .map(event => event.text)
    .join('')
  const completed = events.find(event => event.type === 'completed')
  assert.equal(streamedText, normalResult.content)
  assert.deepEqual(completed?.sources, [])
})

test('TEST-TUTOR-010: V1 guided-learning streaming greeting bypasses knowledge-base retrieval before its first response', async () => {
  const { prisma } = createV1ConversationPrisma()
  prisma.chatSession.findFirst = async () => ({
    id: 41,
    userId: 8,
    subject: '数学',
    grade: '七年级',
    selectedKbIds: '[6]',
    selectedModelId: null,
  })
  let retrievalCalled = false
  const service = new StudentService(
    prisma,
    { retrieve: async () => { retrievalCalled = true; return [] } } as any,
    {} as any,
    {} as any,
    {} as any,
    { selectForAnswer: () => [] } as any,
  )

  const events: any[] = []
  for await (const event of service.streamMessage(41, 8, '小满', { content: '你好', kbIds: [6], learningMode: 'socratic_guidance' })) events.push(event)

  assert.equal(retrievalCalled, false)
  assert.equal(events[0]?.type, 'text_delta')
  assert.equal(events[0]?.text, '你好！我是Seven老师。你可以问我当前教材里的知识点、课文内容或练习题，我会结合已选择的课程资料帮助你。')
})

test('TEST-TUTOR-010: V1 guided-learning streaming greeting emits its first response without waiting for learning-evidence replay', async () => {
  const { prisma } = createV1ConversationPrisma()
  prisma.chatSession.findFirst = async () => ({
    id: 41,
    userId: 8,
    subject: '数学',
    grade: '七年级',
    selectedKbIds: '[6]',
    selectedModelId: null,
  })
  const service = createV1Service(prisma)
  const iterator = service.streamMessage(41, 8, '小满', { content: '你好', kbIds: [6], learningMode: 'socratic_guidance' }, {
    idempotencyKey: 'greeting-replay-pending',
    query: async () => await new Promise(() => {}),
  } as any)[Symbol.asyncIterator]()

  const firstEvent = await Promise.race([
    iterator.next(),
    new Promise<IteratorResult<any>>(resolve => setTimeout(() => resolve({ done: true, value: 'timed_out' }), 25)),
  ])

  assert.notEqual(firstEvent.value, 'timed_out')
  assert.equal(firstEvent.value?.type, 'text_delta')
  assert.equal(firstEvent.value?.text, '你好！我是Seven老师。你可以问我当前教材里的知识点、课文内容或练习题，我会结合已选择的课程资料帮助你。')
})
test('TEST-TUTOR-010: V1 stream reports a stable error when the conversation is unavailable', async () => {
  const service = createV1Service({
    chatSession: { findFirst: async () => null },
  })

  await assert.rejects(
    async () => {
      for await (const _event of service.streamMessage(41, 8, '小满', { content: '你好' })) {}
    },
    (error: any) => error?.code === 'CHAT_SESSION_NOT_FOUND'
      && error?.message === '对话不存在或无权访问',
  )
})

test('TEST-TUTOR-011: V1 attachment metadata remains observable through the conversation Interface', async () => {
  const { prisma } = createV1ConversationPrisma()
  let parsedAttachments: any[] = []
  const aiRouter = {
    parseAttachments: async (attachments: any[]) => {
      parsedAttachments = attachments
      return { parsed: [], textSections: [] }
    },
    buildEnrichedQuestion: (content: string) => content,
  }
  const attachment = {
    type: 'pdf',
    url: '/uploads/chat/math.pdf',
    fileName: '数学题.pdf',
    mimeType: 'application/pdf',
    size: 1024,
  }
  const service = createV1Service(prisma, aiRouter)

  await service.sendMessage(41, 8, { content: '请帮我看这道题', attachments: [attachment] }, '小满')
  const messages = await createV1ChatSessions(prisma).listMessages(41, 8)

  assert.deepEqual(parsedAttachments, [attachment])
  assert.deepEqual(messages[0].attachments, [attachment])
  assert.equal(messages[0].role, 'user')
})
