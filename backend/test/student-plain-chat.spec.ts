import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentService } from '../src/student/student.service'

function createFixture() {
  const messages: any[] = []
  const session = {
    id: 41, userId: 8, subject: '语文', grade: '七年级', selectedKbIds: '[]', selectedModelId: 7,
    selectedModel: { id: 7, displayName: '普通模型', usageTag: null },
  }
  let retrievalCalls = 0
  const calls: Array<{ kind: 'record' | 'stream'; question: string; chunks: unknown[]; options: any }> = []
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSession: { findFirst: async () => session, updateMany: async () => ({ count: 1 }), update: async () => session },
    chatMessage: {
      count: async () => messages.length,
      create: async ({ data }: any) => {
        const message = { id: messages.length + 1, createdAt: new Date(), ...data }
        messages.push(message)
        return message
      },
      findMany: async () => [...messages],
    },
    aiModel: {
      findFirst: async () => ({ id: 7 }),
      findUnique: async () => ({ id: 7, displayName: '普通模型', usageTag: null, provider: 'openai', modelCode: 'test-model' }),
    },
  }
  const llm: any = {
    answerWithModel: async (question: string, chunks: unknown[], _modelId: number, options: any) => {
      calls.push({ kind: 'record', question, chunks, options })
      return { content: '这是普通对话回答。', sources: [] }
    },
    answerWithModelStream: async (question: string, chunks: unknown[], _modelId: number, options: any) => {
      calls.push({ kind: 'stream', question, chunks, options })
      const stream = async function* () { yield '这是普通'; yield '对话回答。' }
      return { sources: [], stream: stream() }
    },
  }
  const service = new StudentService(
    prisma,
    { retrieve: async () => { retrievalCalls += 1; return [] } } as any,
    llm, {} as any, {} as any, { selectForAnswer: () => [] } as any,
  )
  return { service, calls, getRetrievalCalls: () => retrievalCalls }
}

test('未选教材的普通消息直接调用模型，不检索教材也不附加教练提示词', async () => {
  const fixture = createFixture()
  const response = await fixture.service.sendMessage(41, 8, { content: '谓语动词是什么？' }, '小满')
  assert.equal(response.content, '这是普通对话回答。')
  assert.equal(fixture.getRetrievalCalls(), 0)
  assert.deepEqual(fixture.calls, [{
    kind: 'record', question: '谓语动词是什么？', chunks: [],
    options: { rawConversation: true, historyMessages: undefined },
  }])
})

test('未选教材的问候也交给普通模型，而不是本地教练话术', async () => {
  const fixture = createFixture()
  const response = await fixture.service.sendMessage(41, 8, { content: '你好' }, '小满')
  assert.equal(response.content, '这是普通对话回答。')
  assert.deepEqual(fixture.calls, [{
    kind: 'record', question: '你好', chunks: [],
    options: { rawConversation: true, historyMessages: undefined },
  }])
})

test('未选教材的流式消息直接调用模型，不检索教材也不附加教练提示词', async () => {
  const fixture = createFixture()
  const events: any[] = []
  for await (const event of fixture.service.streamMessage(41, 8, '小满', { content: '谓语动词是什么？' })) events.push(event)
  assert.equal(events.filter(event => event.type === 'text_delta').map(event => event.text).join(''), '这是普通对话回答。')
  assert.equal(fixture.getRetrievalCalls(), 0)
  assert.deepEqual(fixture.calls, [{
    kind: 'stream', question: '谓语动词是什么？', chunks: [],
    options: { rawConversation: true, historyMessages: undefined },
  }])
})
