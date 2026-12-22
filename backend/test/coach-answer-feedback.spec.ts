import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService, type AnswerOptions } from '../src/rag/llm.service'
import { ConversationContext } from '../src/rag/conversation-context'
import { COACH_ANSWER_PENDING, coachAnswerSolverMessages, evaluateCoachAnswerFeedback, type VerifiedIncorrectCoachAnswer } from '../src/rag/coach-answer-feedback'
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

test('a conflicting triangle verdict cannot approve a wrong answer or collect a false mistake', () => {
  const evaluate = (stem: string, choices: string[], selected: string, reference: string) =>
    evaluateCoachAnswerFeedback({
      sourceMessageId: 42, studentAnswer: selected, question: {
        id: 'triangle-1', type: 'single_choice', stem, options: choices.map((text, index) => ({ label: 'ABCD'[index], text })),
      },
    }, JSON.stringify({ answer: reference, hint: '比较短边之和与最长边。' }))
  const original = '已知三根木棒的长度分别为 3cm、4cm 和 6cm。用这三根木棒首尾相接围成的图形，能否构成一个三角形？'
  const choices = ['能，因为三根木棒都大于零。', '不能，因为其中两根木棒之和小于第三根木棒。', '能，因为它们首尾相接。', '不能，因为它们不共线。']
  for (const reference of ['A', 'B', 'C', 'D']) {
    for (const selected of ['A', 'B']) {
      const reply = evaluate(original, choices, selected, reference)
      assert.ok(reply.content.startsWith(COACH_ANSWER_PENDING))
      assert.equal(reply.incorrect, undefined)
    }
  }
  for (const [values, wrong, right] of [
    ['4、7、11', '4+7<11', '4+7=11，三点共线'],
    ['6、9、16', '9+6=16', '6+9<16'],
    ['0.3、0.2、0.1', '0.2+0.1<0.3', '0.2+0.1=0.3'],
  ]) {
    const stem = '三根木棒长 ' + values + ' 厘米，能围成三角形吗？'
    const reasons = ['不能，因为' + wrong + '。', '不能，因为' + right + '。', '能。']
    for (const selected of ['A', 'B']) {
      const disputed = evaluate(stem, reasons, selected, 'A')
      assert.ok(disputed.content.startsWith(COACH_ANSWER_PENDING))
      assert.equal(disputed.incorrect, undefined)
    }
    assert.match(evaluate(stem, reasons, 'B', 'B').content, /这次选择正确/)
    assert.ok(evaluate(stem, [reasons[0], '能。'], 'A', 'A').content.startsWith(COACH_ANSWER_PENDING))
    assert.ok(evaluate(stem, ['不能，因为看上去不合适。', reasons[1]], 'A', 'A').content.startsWith(COACH_ANSWER_PENDING))
  }
  const plain = ['不能', '能']
  const reasoned = ['能，因为三边为正。', '能，因为最短两边之和大于最长边。', '不能。']
  assert.ok(evaluate(original, reasoned, 'A', 'A').content.startsWith(COACH_ANSWER_PENDING))
  assert.match(evaluate(original, reasoned, 'B', 'B').content, /这次选择正确/)
  assert.ok(evaluate('3根木棒长 8、5 和 3 厘米，能围成一个三角形吗？', plain, 'B', 'B').content.startsWith(COACH_ANSWER_PENDING))
  assert.match(evaluate(original, plain, 'B', 'B').content, /这次选择正确/)
  assert.equal(evaluate(original, plain, 'A', 'B').incorrect?.correctLabel, 'B')
  for (const values of ['0.3、0.1、0.2', '4、9、3']) {
    const stem = '三条线段长 ' + values + ' 厘米，能围成三角形吗？'
    assert.ok(evaluate(stem, plain, 'B', 'B').content.startsWith(COACH_ANSWER_PENDING))
    assert.match(evaluate(stem, plain, 'A', 'A').content, /这次选择正确/)
  }
  // Only veto unambiguous, same-unit feasibility questions. Never generate a grade or re-key a card.
  for (const stem of ['三根木棒长 4 cm、7 mm、6 cm，能否围成三角形？', '边长为 3、4、6 的三角形，能否构成直角三角形？',
    '三根木棒长 3、4、6 厘米，能否构成三角形？请选择错误的说法。', '三根木棒长 5、6、7 厘米，折断第一根后能否围成三角形？']) {
    assert.match(evaluate(stem, plain, 'A', 'A').content, /这次选择正确/)
  }
})

test('single-choice side groups keep the saved units and require a unique independent match', () => {
  const original = ['$3 \text{ cm}$、$4 \text{ cm}$、$7 \text{ cm}$', '$5 \\text{ cm}$、$5 \\text{ cm}$、$10 \\text{ cm}$', '6 cm、8 cm、10 cm']
  const make = (choices: string[], selected: string, stem = '以下哪一组边长一定能构成三角形？') => ({
    sourceMessageId: 42, studentAnswer: selected, question: {
      id: 'groups', type: 'single_choice' as const, stem, options: choices.map((text, i) => ({ label: 'ABC'[i], text })),
    },
  })
  const question = make(original, 'C')
  const prompts = coachAnswerSolverMessages(question)
  assert.deepEqual(prompts, coachAnswerSolverMessages(make(original, 'B')), 'the independent solver cannot see the submission')
  assert.deepEqual(JSON.parse(String(prompts[1].content).split('\n')[0]), { stem: question.question.stem, options: question.question.options })
  assert.match(String(prompts[1].content), /3 \+ 4 = 7[\s\S]+5 \+ 5 = 10[\s\S]+6 \+ 8 = 14/)
  const check = (target: ReturnType<typeof make>, answer: string | null) =>
    evaluateCoachAnswerFeedback(target, JSON.stringify({ answer, hint: '先比较两条较短边的长度之和与最长边。' }))
  assert.match(check(question, 'C').content, /这次选择正确/)
  assert.equal(check(make(original, 'B'), 'C').incorrect?.correctLabel, 'C')
  const reordered = make([original[2], original[0], original[1]], 'A')
  assert.match(check(reordered, 'A').content, /这次选择正确/)
  const decimal = make(['0.3、0.1、0.2', '0.02、0.04、0.05'], 'B')
  assert.match(check(decimal, 'B').content, /这次选择正确/)
  for (const reply of [
    check(question, null), check(question, 'B'), check(reordered, 'C'), check(decimal, 'A'),
    check(make(['4、6、9', '6、9、8', '7、2、9'], 'C'), 'B'), check(make(['4、7、11', '5、9、14'], 'A'), 'A'),
  ]) {
    assert.ok(reply.content.startsWith(COACH_ANSWER_PENDING), reply.content)
    assert.equal(reply.incorrect, undefined)
  }
  for (const other of [
    make(original, 'C', '以下哪一组边长不能构成三角形？'),
    make(original, 'C', '以下哪一组边长能构成直角三角形？'),
    ...['6 cm、8 mm、10 cm', '6、8、10 的一半', '1/6、8、10', '6、8、10米以上', '6、8、10%'].map(a => make([a, original[0]], 'B')),
  ]) assert.doesNotMatch(String(coachAnswerSolverMessages(other)[1].content), /逐组核算/)
})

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
