import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentService } from '../src/student/student.service'
import { StudentV2Service } from '../src/student-v2/student-v2.service'

function createV1Service(prisma: any, aiRouter: any = {}) {
  return new StudentService(
    prisma,
    {} as any,
    {} as any,
    {} as any,
    aiRouter,
    { selectForAnswer: () => [] } as any,
  )
}

function createV2Service(prisma: any) {
  return new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)
}

function createV1ConversationPrisma() {
  const messages: any[] = []
  const session = {
    id: 41,
    userId: 8,
    subject: '数学',
    grade: '七年级',
    selectedKbIds: '[]',
    selectedModelId: null,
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
      count: async () => messages.length,
      create: async ({ data }: any) => {
        const message = { id: messages.length + 1, ...data }
        messages.push(message)
        return message
      },
      findMany: async () => [...messages],
    },
    aiModel: {
      findFirst: async () => null,
    },
  }
  return { prisma, messages }
}

test('TEST-TUTOR-002: V1 keeps soft-delete semantics for one conversation', async () => {
  let update: any = null
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({ id: 31, userId: 8 }),
      update: async (args: any) => {
        update = args
        return {}
      },
    },
  }

  const result = await createV1Service(prisma).deleteSession(31, 8)

  assert.deepEqual(result, { message: '删除成功' })
  assert.deepEqual(update, { where: { id: 31 }, data: { status: 0 } })
})

test('TEST-TUTOR-002: V2 keeps hard-delete semantics for one conversation', async () => {
  let deleted: any = null
  const prisma: any = {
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

  await createV1Service(v1Prisma).createSession(8, { subject: '数学', grade: '七年级' })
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
  const writes: string[] = []
  let ended = false
  const response: any = {
    write: (chunk: string) => writes.push(chunk),
    end: () => { ended = true },
  }

  await createV1Service(streaming.prisma).sendMessageStream(
    41,
    8,
    '小满',
    { content: '你好' },
    response,
  )

  const streamedText = writes
    .filter(chunk => chunk.startsWith('data: '))
    .map(chunk => JSON.parse(chunk.slice('data: '.length)))
    .map(payload => payload.t || '')
    .join('')
  const doneChunk = writes.find(chunk => chunk.startsWith('event: done'))
  assert.equal(streamedText, normalResult.content)
  assert.match(doneChunk || '', /"sources":\[\]/)
  assert.equal(ended, true)
})

test('TEST-TUTOR-010: V1 stream reports a stable error when the conversation is unavailable', async () => {
  const writes: string[] = []
  let ended = false
  const response: any = {
    write: (chunk: string) => writes.push(chunk),
    end: () => { ended = true },
  }
  const service = createV1Service({
    chatSession: { findFirst: async () => null },
  })

  await service.sendMessageStream(41, 8, '小满', { content: '你好' }, response)

  assert.deepEqual(writes, [
    'event: error\ndata: {"errorCode":"CHAT_SESSION_NOT_FOUND","message":"对话不存在或无权访问"}\n\n',
  ])
  assert.equal(ended, true)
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
  const messages = await service.getMessages(41, 8)

  assert.deepEqual(parsedAttachments, [attachment])
  assert.deepEqual(messages[0].attachments, [attachment])
  assert.equal(messages[0].role, 'user')
})
