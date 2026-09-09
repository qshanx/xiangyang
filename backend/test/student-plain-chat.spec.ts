import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentService } from '../src/student/student.service'

function createFixture(withKb = false) {
  const messages: any[] = []
  const session = {
    id: 41, userId: 8, subject: '语文', grade: '七年级', selectedKbIds: withKb ? '[11]' : '[]', selectedModelId: 7,
    selectedModel: { id: 7, displayName: '普通模型', usageTag: null },
  }
  let retrievalCalls = 0
  const calls: Array<{ kind: 'record' | 'stream'; question: string; chunks: unknown[]; options: any }> = []
  const prisma: any = {
    knowledgeBase: { findMany: async () => [{ id: 11, name: '测试教材' }] },
    knowledgeBaseInstruction: { findMany: async () => [] },
    knowledgeDocument: { findMany: async () => [{ id: 21, fileName: '测试教材' }] },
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
    { readConversationContext: async () => ({ background: '测试教材背景：等式两边做相同运算。', chunks: [] }), retrieve: async () => { retrievalCalls += 1; return [] } } as any,
    llm, { areKnowledgeBasesReady: async () => true } as any, {} as any, { resolve: async () => [], selectForAnswer: () => [] } as any,
  )
  ;(service as any).filterAccessibleKbIds = async (_user: number, ids: number[]) => ids
  return { service, calls, llm, getRetrievalCalls: () => retrievalCalls }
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

for (const content of ['你好', '这么快', '上一句是什么意思？', '讲一个教材外的科学例子']) {
  test(`选库空检索仍调用模型：${content}`, async () => {
    const f = createFixture(true)
    await f.service.sendMessage(41, 8, { content }, '小满')
    assert.equal(f.calls.length, 1)
    assert.match(f.calls[0].options.conversationBackground, /等式/)
  })
  test(`流式选库空检索仍调用模型：${content}`, async () => {
    const f = createFixture(true)
    for await (const event of f.service.streamMessage(41, 8, '小满', { content })) {}
    assert.equal(f.calls.length, 1)
    assert.match(f.calls[0].options.conversationBackground, /等式/)
  })
}


test('选库对话模型失败返回可重试提示，不冒充教材无内容', async () => {
  const f = createFixture(true)
  f.llm.answerWithModel = async () => { throw new Error('upstream unavailable') }
  const response = await f.service.sendMessage(41, 8, { content: '你好' }, '小满')
  assert.equal(response.content, '当前老师暂时无法回答，请稍后再试。')
})

test('选库连续对话每轮携带背景和上一轮消息', async () => {
  const f = createFixture(true)
  await f.service.sendMessage(41, 8, { content: '等式是什么？' }, '小满')
  await f.service.sendMessage(41, 8, { content: '再举个例子' }, '小满')
  assert.match(f.calls[1].options.conversationBackground, /等式/)
  assert.ok(f.calls[1].options.historyMessages.some((m: any) => m.content === '等式是什么？'))
  assert.ok(f.calls[1].options.historyMessages.some((m: any) => m.content === '这是普通对话回答。'))
})
