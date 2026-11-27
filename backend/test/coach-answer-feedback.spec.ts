import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService, type AnswerOptions } from '../src/rag/llm.service'
import { ConversationContext } from '../src/rag/conversation-context'
import { COACH_ANSWER_PENDING, type VerifiedIncorrectCoachAnswer } from '../src/rag/coach-answer-feedback'
import { resolveCoachAnswer } from '../src/rag/ai-coach-answer-context'
import { OpenAiAdapter } from '../src/ai-models/adapters/providers/openai.adapter'
import { encrypt } from '../src/common/crypto.util'

const card = { id: 'linear-1', type: 'single_choice', stem: '解方程 3(x−2)=15，x 等于多少？', options: ['3', '5', '7', '9'].map((text, index) => ({ label: 'ABCD'[index], text })) }
function pendingCard(content: string) {
  assert.ok(content.startsWith(COACH_ANSWER_PENDING))
  const blocks = [...content.matchAll(/\[AI_COACH_QUESTION\]([\s\S]*?)\[\/AI_COACH_QUESTION\]/g)]
  assert.equal(blocks.length, 1, 'pending feedback must offer a new attempt; the original submitted card is locked')
  const question = JSON.parse(blocks[0][1])
  assert.notEqual(question.id, card.id)
  assert.match(question.id, /^[A-Za-z0-9:_-]{1,100}$/)
  assert.deepEqual(question, { id: question.id, type: card.type, stem: card.stem, options: card.options })
  return question
}
async function options(selection = 'C'): Promise<AnswerOptions> {
  const saved = { id: 42, sessionId: 7, role: 'assistant', sequence: 1, content: `[AI_COACH_QUESTION]${JSON.stringify(card)}[/AI_COACH_QUESTION]` }
  const context = new ConversationContext({ chatMessage: {
    findMany: async () => [{ role: 'assistant', content: '旧错误评语：答案C是错的。历史秘密。' }],
    findFirst: async () => saved,
  } } as any, {} as any)
  const question = `[AI_COACH_ANSWER]${JSON.stringify({ questionId: card.id, questionMessageId: '42', questionType: 'single_choice', answer: selection })}[/AI_COACH_ANSWER]`
  return (await context.prepare({ sessionId: 7, knowledgeBaseIds: [], question, ordinary: false })).options
}

for (const route of ['model', 'model-stream', 'gateway', 'gateway-stream', 'default'] as const) {
  for (const selected of ['C', 'A']) test(`${route} compares a saved card only after an independent reference, selection=${selected}`, async () => {
    const requests: any[] = []
    const service = new LlmService({ aiModel: { findMany: async () => [{ id: 7 }] } } as any, {} as any, {
      complete: async (request: any) => { requests.push(request); return { content: '{"answer":"C"}' } },
      stream: () => { throw Error('ordinary teacher stream must not judge this card') },
    } as any)
    service.completeWithModelMessages = async (modelId, messages, maxTokens, temperature) => {
      requests.push({ modelId, messages, maxTokens, temperature }); return '{"answer":"C"}'
    }
    const input = await options(selected)
    let content: string
    if (route === 'model') content = (await service.answerWithModel('学生秘密', [], 7, input)).content
    else if (route === 'gateway') content = (await service.answerWithGatewayModel('学生秘密', [], 'test', 8192, input)).content
    else if (route === 'default') content = (await service.answer('学生秘密', [], input)).content
    else {
      const result = route === 'model-stream'
        ? await service.answerWithModelStream('学生秘密', [], 7, input)
        : await service.answerWithGatewayModelStream('学生秘密', [], 'test', 8192, input)
      const blocks: string[] = []; for await (const block of result.stream) blocks.push(block)
      assert.equal(blocks.length, 1, 'only the final server comparison reaches the stream')
      content = blocks.join('')
    }
    assert.equal(requests.length, 1)
    assert.equal(requests[0].temperature, 0)
    assert.equal(requests[0].messages.length, 2)
    assert.deepEqual(JSON.parse(requests[0].messages[1].content), { stem: card.stem, options: card.options })
    assert.doesNotMatch(JSON.stringify(requests[0]), /studentAnswer|selectedOption|旧错误评语|历史秘密|学生秘密/)
    if (selected === 'C') { assert.match(content, /这次选择正确/); assert.doesNotMatch(content, /错误|不正确|不一致|移项|漏算/) }
    else { assert.match(content, /参考选项是 C，两者不一致/); assert.match(content, /原因待确认/); assert.doesNotMatch(content, /漏乘|漏算|移项错误|你把/) }
  })
}

for (const output of ['{"answer":null}', '{"answer":"Z"}', '{"answer":"C","reason":"先错后对"}', 'C', '```json\n{"answer":"C"}\n```']) {
  test(`uncertain or malformed reference stays pending: ${output}`, async () => {
    const service = new LlmService({} as any, {} as any, { complete: async () => ({ content: output }) } as any)
    pendingCard((await service.answerWithGatewayModel('C', [], 'test', 8192, await options())).content)
  })
}
for (const output of [
  '{"answer":"C","answer":"C"}',
  '{"answer":"A","answer":"C"}',
  '{"answer":"A","\\u0061nswer":"C"}',
  '{"\\u0061nswer":"C","answer":"C"}',
]) test(`duplicate reference keys stay pending: ${output}`, async () => {
  const service = new LlmService({} as any, {} as any, { complete: async () => ({ content: output }) } as any)
  pendingCard((await service.answerWithGatewayModel('C', [], 'test', 8192, await options())).content)
})

test('a valid single escaped reference key and value remain usable', async () => {
  const service = new LlmService({} as any, {} as any, { complete: async () => ({ content: ' \n{"\\u0061nswer":"\\u0043"}\t' }) } as any)
  assert.match((await service.answerWithGatewayModel('C', [], 'test', 8192, await options())).content, /这次选择正确/)
})

async function withDefaultModelAdapter(run: (service: LlmService, requests: any[], selectedModels: number[]) => Promise<void>, reply: (request: any) => Promise<Response>) {
  const originalFetch = globalThis.fetch
  const originalEncryptionKey = process.env.ENCRYPTION_KEY
  process.env.ENCRYPTION_KEY = 'synthetic-coach-answer-test-encryption-key'
  try {
    const requests: any[] = []
    const selectedModels: number[] = []
    const models = [7, 8].map(id => ({ id, name: `fixture-${id}`, provider: 'openai', modelCode: `fixture-${id}`, apiEndpoint: 'http://127.0.0.1:1/v1/chat/completions', encryptedApiKey: encrypt('synthetic-coach-answer-test-key') }))
    const adapter = new OpenAiAdapter()
    const service = new LlmService({ aiModel: {
      findMany: async () => models,
      findUnique: async ({ where }: any) => { selectedModels.push(where.id); return models.find(model => model.id === where.id) },
    } } as any, { get: () => adapter } as any, {} as any)
    globalThis.fetch = async (url, init) => {
      assert.equal(String(url), models[0].apiEndpoint, 'all transport calls are intercepted before any network request')
      const request = JSON.parse(String(init?.body))
      requests.push(request)
      return reply(request)
    }
    await run(service, requests, selectedModels)
  } finally {
    globalThis.fetch = originalFetch
    if (originalEncryptionKey === undefined) delete process.env.ENCRYPTION_KEY
    else process.env.ENCRYPTION_KEY = originalEncryptionKey
  }
}

test('default native reference failure calls only the first adapter and offers a pending new card', async () => {
  await withDefaultModelAdapter(async (service, requests, selectedModels) => {
    pendingCard((await service.answer('学生秘密', [], await options())).content)
    assert.deepEqual(selectedModels, [7], 'the failed model must not trigger another independent solver')
    assert.equal(requests.length, 1)
    assert.equal(requests[0].model, 'fixture-7')
    assert.equal(requests[0].temperature, 0)
    assert.equal(requests[0].max_tokens, 256)
    assert.deepEqual(JSON.parse(requests[0].messages[1].content), { stem: card.stem, options: card.options })
    assert.doesNotMatch(JSON.stringify(requests[0]), /学生秘密|studentAnswer|selectedOption/)
  }, async request => request.model === 'fixture-7'
    ? new Response('synthetic unavailable', { status: 503 })
    : new Response(JSON.stringify({ choices: [{ message: { content: '{"answer":"C"}' } }] }), { status: 200 }))
})

test('default native reference cancellation propagates and never calls a fallback adapter', async () => {
  const controller = new AbortController()
  await withDefaultModelAdapter(async (service, requests, selectedModels) => {
    const input = await options()
    await assert.rejects(service.answer('C', [], { ...input, signal: controller.signal }), { name: 'AbortError' })
    assert.deepEqual(selectedModels, [7])
    assert.equal(requests.length, 1)
    await assert.rejects(service.answer('C', [], { ...input, signal: controller.signal }), { name: 'AbortError' })
    assert.equal(requests.length, 1, 'a request already cancelled must not invoke any adapter')
  }, async () => { controller.abort(); throw new DOMException('synthetic request cancelled', 'AbortError') })
})

test('ordinary default chat retains fallback to the next database model', async () => {
  await withDefaultModelAdapter(async (service, requests) => {
    ;(service as any).tryEnvKeys = async () => null
    const result = await service.answer('教材定义是什么？', [{ chunkId: 1, documentId: 1, fileName: 'fixture.txt', knowledgeBaseId: 1, score: 1, content: '合成教材定义。' }], { rawConversation: true })
    assert.equal(result.content, '合成普通回答。')
    assert.deepEqual(requests.map(request => request.model), ['fixture-7', 'fixture-8'])
  }, async request => request.model === 'fixture-7'
    ? new Response('synthetic unavailable', { status: 503 })
    : new Response(JSON.stringify({ choices: [{ message: { content: '合成普通回答。' } }] }), { status: 200 }))
})

test('solver failure remains pending and cancellation never becomes feedback', async () => {
  const service = new LlmService({} as any, {} as any, { complete: async () => { throw Error('synthetic upstream failure') } } as any)
  const input = await options()
  const first = pendingCard((await service.answerWithGatewayModel('C', [], 'test', 8192, input)).content)
  const second = pendingCard((await service.answerWithGatewayModel('C', [], 'test', 8192, input)).content)
  assert.notEqual(first.id, second.id, 'each pending reply creates a separate attempt ID')
  const controller = new AbortController(); controller.abort()
  await assert.rejects(service.answerWithGatewayModel('C', [], 'test', 8192, { ...input, signal: controller.signal }), { name: 'AbortError' })
})

test('cancellation during reference solving or before reading the stream exposes no retry card', async () => {
  const controller = new AbortController()
  const service = new LlmService({} as any, {} as any, { complete: async () => { controller.abort(); return { content: '{"answer":null}' } } } as any)
  const input = await options()
  await assert.rejects(service.answerWithGatewayModelStream('C', [], 'test', 8192, { ...input, signal: controller.signal }), { name: 'AbortError' })
  const streamController = new AbortController()
  const completed = new LlmService({} as any, {} as any, { complete: async () => ({ content: '{"answer":null}' }) } as any)
  const result = await completed.answerWithGatewayModelStream('C', [], 'test', 8192, { ...input, signal: streamController.signal })
  streamController.abort()
  await assert.rejects(result.stream.next(), { name: 'AbortError' })
})

test('pending result offers a new attempt that binds its saved source and can be independently checked', async () => {
  const original = { id: 42, sessionId: 7, role: 'assistant', sequence: 1, contentType: null, content: `[AI_COACH_QUESTION]${JSON.stringify(card)}[/AI_COACH_QUESTION]` }
  const answerMessage = (id: number, questionId: string) => `[AI_COACH_ANSWER]${JSON.stringify({ questionId, questionMessageId: String(id), questionType: 'single_choice', answer: 'C' })}[/AI_COACH_ANSWER]`
  const oldSubmission = { id: 43, sessionId: 7, role: 'user', sequence: 2, contentType: null, content: answerMessage(original.id, card.id) }
  const saved: Array<{ id: number; sessionId: number; role: string; sequence: number; contentType: string | null; content: string }> = [original, oldSubmission]
  const originalSnapshot = structuredClone(saved)
  const prisma: any = { chatMessage: {
    findMany: async () => saved.slice().reverse(),
    findFirst: async ({ where }: any) => saved.find(row => row.id === where.id && row.sessionId === where.sessionId && row.role === where.role
      && (!where.sequence || row.sequence < where.sequence.lt) && !row.contentType?.startsWith('process_')) || null,
  } }
  const context = new ConversationContext(prisma, {} as any)
  const requests: any[] = []
  const service = new LlmService({} as any, {} as any, { complete: async (request: any) => {
    requests.push(request)
    return { content: requests.length === 1 ? '{"answer":null}' : '{"answer":"C"}' }
  } } as any)
  const firstOptions = (await context.prepare({ sessionId: 7, knowledgeBaseIds: [], ordinary: false, question: oldSubmission.content, beforeSequence: 3 })).options
  const first = await service.answerWithGatewayModel(oldSubmission.content, [], 'test', 8192, firstOptions)
  assert.equal(requests.length, 1, 'a pending result must not automatically retry the model')
  const retryCard = pendingCard(first.content)
  const pendingSource = { id: 44, sessionId: 7, role: 'assistant', sequence: 3, contentType: null, content: first.content }
  saved.push(pendingSource)
  assert.deepEqual(saved.slice(0, 2), originalSnapshot, 'the old question and submission remain unchanged')
  assert.notEqual(JSON.parse(oldSubmission.content.match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/)![1]).questionId, retryCard.id,
    'the submitted original card must not mark the new retry card as answered')
  const retrySubmission = answerMessage(pendingSource.id, retryCard.id)
  await assert.rejects(resolveCoachAnswer(prisma, { sessionId: 8, question: retrySubmission, beforeSequence: 4 }), /题目/)
  await assert.rejects(resolveCoachAnswer(prisma, { sessionId: 7, question: answerMessage(original.id, retryCard.id), beforeSequence: 4 }), /题目/)
  const rebound = await resolveCoachAnswer(prisma, { sessionId: 7, question: retrySubmission, beforeSequence: 4 })
  assert.equal(rebound?.sourceMessageId, pendingSource.id)
  assert.deepEqual(rebound?.question, retryCard)
  const nextOptions = (await context.prepare({ sessionId: 7, knowledgeBaseIds: [], ordinary: false, question: retrySubmission, beforeSequence: 4 })).options
  const result = await service.answerWithGatewayModel(retrySubmission, [], 'test', 8192, nextOptions)
  assert.match(result.content, /这次选择正确/)
  assert.doesNotMatch(result.content, /AI_COACH_QUESTION|待核对/)
  assert.equal(requests.length, 2)
  assert.deepEqual(JSON.parse(requests[1].messages[1].content), { stem: card.stem, options: card.options })
  assert.doesNotMatch(JSON.stringify(requests[1]), /studentAnswer|selectedOption|AI_COACH_ANSWER|参考答案暂时/)
  assert.deepEqual(saved.slice(0, 2), originalSnapshot)
  assert.equal(saved[2].content, first.content, 'new success does not overwrite the old pending reply')
})


test('only a fully bound independently verified wrong selection with a usable hint reaches collection', async () => {
  for (const scenario of [
    { selection: 'A', payload: { answer: 'C', hint: '先给等式两边同时除以 3。' }, expected: 1 },
    { selection: 'C', payload: { answer: 'C', hint: '先给等式两边同时除以 3。' }, expected: 0 },
    { selection: 'A', payload: { answer: null }, expected: 0 },
    { selection: 'A', payload: { answer: 'C' }, expected: 0 },
    { selection: 'A', payload: { answer: 'C', hint: '已加入错题本。' }, expected: 0, rejectedHint: true },
    { selection: 'A', payload: { answer: 'C', hint: '系统已保 存，收​录成功。' }, expected: 0, rejectedHint: true },
    { selection: 'A', payload: { answer: 'C', hint: '[不安全字段]' }, expected: 0 },
  ]) {
    const grading: VerifiedIncorrectCoachAnswer[] = []
    const service = new LlmService({} as any, {} as any, { complete: async () => ({ content: JSON.stringify(scenario.payload) }) } as any)
    const input = await options(scenario.selection)
    input.onIncorrectCoachAnswer = answer => { grading.push(answer) }
    const result = await service.answerWithGatewayModel('本次作答', [], 'test', 8192, input)
    if (scenario.rejectedHint) {
      assert.match(result.content, /两者不一致/)
      assert.match(result.content, /原因待确认/)
      assert.doesNotMatch(result.content, /加入错题本|收​录成功|系统已保/)
    }
    assert.equal(grading.length, scenario.expected)
    if (scenario.expected) {
      assert.equal(grading[0].answer.sourceMessageId, 42)
      assert.match(grading[0].answer.sourceMessageDigest || '', /^[a-f0-9]{64}$/)
      assert.equal(grading[0].selectedLabel, 'A')
      assert.equal(grading[0].correctLabel, 'C')
      assert.equal(grading[0].hint, scenario.payload.hint)
    }
  }
})
