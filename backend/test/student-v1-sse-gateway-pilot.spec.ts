import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentService } from '../src/student/student.service'
import { LegacyTutorLearningUnit } from '../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import type { AskLearningCommand, LearningStreamEvent } from '../src/learning-core/public/v1'

const command: AskLearningCommand = {
  type: 'ask',
  actor: { actorId: 'student:8', role: 'student' },
  context: {
    requestId: 'request-v1-stream',
    idempotencyKey: 'ask-v1-stream',
    correlationId: 'cycle-v1-stream',
    occurredAt: '2026-08-24T05:00:00.000Z',
  },
  conversationRef: 'student-v1:41',
  content: '代入消元法怎么用？',
  studentName: '小满',
  knowledgeBaseRefs: ['knowledge-base:6'],
}

function createFixture(options?: {
  failGateway?: boolean
  gatewayAliases?: Record<string, string>
  selectedModel?: { provider: string, modelCode: string }
  failIfGreetingTouchesModelOrRag?: boolean
}) {
  const order: string[] = []
  const messages: any[] = []
  let modelSelect: Record<string, boolean> | undefined
  let domesticDirectCalls = 0
  const domesticDirectModelIds: number[] = []
  let lastAnswerOptions: Record<string, unknown> | undefined
  const receiptAttempts: unknown[] = []
  let lastRetrievalQuestion: string | undefined
  const session = {
    id: 41,
    userId: 8,
    subject: '数学',
    selectedKbIds: '[6]',
    selectedModelId: 7,
  }
  const source = {
    citationLabel: 'S1',
    knowledgeBaseId: 6,
    knowledgeBaseName: '七年级数学',
    documentId: 9,
    chunkId: 11,
    documentVersionId: 19,
    documentVersionRef: 'document-version:9:2',
    documentName: '数学七年级下册.pdf',
    fileType: 'pdf',
    fileHash: 'book-hash',
    snippet: '代入消元法可以把二元一次方程组转化为一元一次方程。',
  }
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSession: {
      findFirst: async () => session,
      updateMany: async () => {
        order.push('claim-user-sequence')
        return { count: 1 }
      },
      update: async () => {
        order.push('complete-session')
        return session
      },
    },
    chatMessage: {
      findFirst: async ({ where, orderBy }: any) => orderBy ? messages.at(-1) : messages.find(m => m.requestKey === where.requestKey) || null,
      findUniqueOrThrow: async ({ where }: any) => messages.find(m => m.id === where.id),
      updateMany: async ({ where, data }: any) => {
        const rows = messages.filter(m => m.id === where.id && m.contentType === where.contentType)
        rows.forEach(m => Object.assign(m, data))
        order.push(data.contentType === null ? 'complete-assistant' : 'persist-chunk')
        return { count: rows.length }
      },
      count: async () => messages.length,
      create: async ({ data }: any) => {
        order.push(data.role === 'user' ? 'persist-user' : 'persist-assistant')
        const message = { id: messages.length + 1, createdAt: new Date(), ...data }
        messages.push(message)
        return message
      },
      findMany: async () => [...messages].reverse(),
    },
    aiModel: {
      findFirst: async () => ({ id: 17 }),
      findUnique: async () => ({ fallbackModelId: null }),
      findMany: async ({ select, where }: any) => {
        if (options?.failIfGreetingTouchesModelOrRag) {
          assert.fail('纯问候不应等待模型选择')
        }
        modelSelect = select
        if (where?.id === 17) return [{
          id: 17,
          provider: 'zhipu',
          modelCode: 'glm-5.3',
          maxTokensLimit: 8192,
        }]
        return [{
          id: 7,
          provider: options?.selectedModel?.provider || 'deepseek',
          modelCode: options?.selectedModel?.modelCode || 'deepseek-chat',
          maxTokensLimit: 8192,
        }]
      },
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 6 }],
    },
    knowledgeBaseInstruction: {
      findMany: async () => [],
    },
    knowledgeDocument: {
      findMany: async () => [{ id: 9, fileName: '数学七年级下册.pdf' }],
    },
  }
  const llm: any = {
    answerWithGatewayModelStream: async (
      _question: string,
      _chunks: unknown[],
      _modelAlias: string,
      _maxTokens: number,
      answerOptions: Record<string, unknown>,
    ) => {
      lastAnswerOptions = answerOptions
      if (answerOptions?.upstreamReceipt) receiptAttempts.push(answerOptions.upstreamReceipt)
      const stream = async function* () {
        if (options?.failGateway) throw new Error('upstream stream failed')
        yield '先把一个未知数表示出来'
        yield '，再代入另一个方程。[S1]'
      }
      return { sources: [], stream: stream() }
    },
    answerWithGatewayModel: async () => {
      if (options?.failGateway) throw new Error('upstream unavailable')
      return { content: '不应调用', sources: [] }
    },
    answerWithModelStream: async (
      _question: string,
      _chunks: unknown[],
      modelId: number,
      answerOptions: Record<string, unknown>,
    ) => {
      domesticDirectCalls += 1
      domesticDirectModelIds.push(modelId)
      lastAnswerOptions = answerOptions
      if (answerOptions?.upstreamReceipt) receiptAttempts.push(answerOptions.upstreamReceipt)
      const stream = async function* () {
        yield '这是 DeepSeek 直连的流式回答。[S1]'
      }
      return { sources: [], stream: stream() }
    },
    answerWithModel: async (_question: string, _chunks: unknown[], modelId: number) => {
      domesticDirectCalls += 1
      domesticDirectModelIds.push(modelId)
      return { content: '这是 DeepSeek 直连的回答。', sources: [] }
    },
    answer: async () => {
      domesticDirectCalls += 1
      assert.fail('Gateway-enabled V1 stream must not call the domestic synthesized fallback')
    },
  }
  const service = new StudentService(
    prisma,
    {
      readConversationContext: async () => ({ background: source.snippet, chunks: [{ chunkId: 11, documentId: 9, knowledgeBaseId: 6, content: source.snippet, score: 0.91 }] }),
      retrieve: async (question: string) => {
        lastRetrievalQuestion = question
        return [{
        chunkId: 11,
        documentId: 9,
        fileName: '数学七年级下册.pdf',
        content: source.snippet,
        score: 0.91,
        knowledgeBaseId: 6,
        }]
      },
    } as any,
    llm,
    {
      areKnowledgeBasesReady: async () => {
        if (options?.failIfGreetingTouchesModelOrRag) {
          assert.fail('纯问候不应等待教材索引')
        }
        return true
      },
    } as any,
    {} as any,
    {
      resolve: async () => [source],
      selectForAnswer: () => [source],
    } as any,
    new ChatGatewayRouting(true, options?.gatewayAliases || {
      'deepseek:deepseek-chat': 'teacher-primary',
    }),
  )
  return {
    learningUnit: new LegacyTutorLearningUnit(service, {} as any),
    order,
    messages,
    getModelSelect: () => modelSelect,
    getDomesticDirectCalls: () => domesticDirectCalls,
    getDomesticDirectModelIds: () => domesticDirectModelIds,
    getLastAnswerOptions: () => lastAnswerOptions,
    receiptAttempts,
    getLastRetrievalQuestion: () => lastRetrievalQuestion,
  }
}

test('ordinary GPT stream forwards only its own request UUID for upstream proof', async () => {
  const traceId = '5ce26379-94d9-4222-abcc-64eeac4292e9'
  const fixture = createFixture({
    selectedModel: { provider: 'openai', modelCode: 'gpt-6.2-sol' },
    gatewayAliases: { 'openai:gpt-6.2-sol': 'gpt-6-2-sol' },
  })
  const events: LearningStreamEvent[] = []
  for await (const event of fixture.learningUnit.stream({ ...command, context: { ...command.context, requestId: traceId } })) {
    events.push(event)
  }
  assert.deepEqual(fixture.getLastAnswerOptions()?.upstreamReceipt, { traceId, attempt: 'primary' })
  assert.deepEqual(events.map(event => event.type), ['text_delta', 'text_delta', 'completed'])
})

test('LearningUnit V1 stream uses the Gateway alias and completes after assistant persistence', async () => {
  const fixture = createFixture({
    selectedModel: { provider: 'openai', modelCode: 'gpt-4o-mini' },
    gatewayAliases: {
      'openai:gpt-4o-mini': 'teacher-primary',
    },
  })
  const events: LearningStreamEvent[] = []

  for await (const event of fixture.learningUnit.stream(command)) {
    if (event.type === 'text_delta' && !fixture.order.includes('first-delta')) {
      fixture.order.push('first-delta')
    }
    if (event.type === 'completed') fixture.order.push('completed-event')
    events.push(event)
  }

  assert.deepEqual(events.map(event => event.type), ['text_delta', 'text_delta', 'completed'])
  const completed = events[2]
  if (completed.type !== 'completed') {
    assert.fail('expected completed event')
    return
  }
  const outcome = completed.outcome
  if (!outcome) {
    assert.fail('expected completed outcome')
    return
  }
  assert.equal(outcome.answer.sources[0].documentRef, 'document:9')
  assert.equal(outcome.answer.sources[0].documentVersionRef, 'document-version:9:2')
  assert.deepEqual(fixture.messages.find(message => message.role === 'assistant')?.sources, [{
    citationLabel: 'S1',
    knowledgeBaseId: 6,
    knowledgeBaseName: '七年级数学',
    documentId: 9,
    chunkId: 11,
    documentVersionId: 19,
    documentVersionRef: 'document-version:9:2',
    documentName: '数学七年级下册.pdf',
    fileType: 'pdf',
    fileHash: 'book-hash',
    snippet: '代入消元法可以把二元一次方程组转化为一元一次方程。',
  }])
  assert.equal(outcome.stateVersion, 2)
  assert.deepEqual(fixture.order, [
    'claim-user-sequence',
    'persist-user',
    'persist-assistant',
    'complete-session',
    'persist-chunk',
    'first-delta',
    'persist-chunk',
    'claim-user-sequence',
    'complete-assistant',
    'completed-event',
  ])
  assert.equal(fixture.getModelSelect()?.encryptedApiKey, undefined)
  assert.equal(fixture.getDomesticDirectCalls(), 0)
})

test('LearningUnit V1 stream keeps an unmapped DeepSeek selection on the domestic direct provider', async () => {
  const fixture = createFixture({
    gatewayAliases: {
      'openai:gpt-4o-mini': 'teacher-primary',
    },
  })
  const events: LearningStreamEvent[] = []

  for await (const event of fixture.learningUnit.stream(command)) events.push(event)

  assert.deepEqual(events.map(event => event.type), ['text_delta', 'completed'])
  assert.equal(events[0].type === 'text_delta' ? events[0].text : '', '这是 DeepSeek 直连的流式回答。[S1]')
  assert.equal(fixture.getDomesticDirectCalls(), 1)
  assert.deepEqual(fixture.getDomesticDirectModelIds(), [7])
  assert.match(String(fixture.getLastAnswerOptions()?.conversationBackground), /代入消元法/)
})

test('learning round stream retrieves and teaches from the selected knowledge point in Socratic mode', async () => {
  const fixture = createFixture({ gatewayAliases: { 'openai:gpt-4o-mini': 'teacher-primary' } })
  const events: LearningStreamEvent[] = []

  for await (const event of fixture.learningUnit.stream({
    ...command,
    learningMode: 'socratic_guidance',
    learningTarget: '因式分解',
  })) events.push(event)

  assert.deepEqual(events.map(event => event.type), ['text_delta', 'completed'])
  assert.equal(fixture.getLastRetrievalQuestion(), '因式分解\n代入消元法怎么用？')
  assert.equal(fixture.getLastAnswerOptions()?.responseMode, 'teaching')
  assert.equal(fixture.getLastAnswerOptions()?.learningMode, 'socratic_guidance')
  assert.equal(fixture.getLastAnswerOptions()?.learningTarget, '因式分解')
})

test('a formal learning greeting preserves its local fast path', async () => {
  const fixture = createFixture({ failIfGreetingTouchesModelOrRag: true })
  const events: LearningStreamEvent[] = []

  for await (const event of fixture.learningUnit.stream({ ...command, content: '你好', learningMode: 'socratic_guidance', learningTarget: '因式分解' })) events.push(event)

  assert.equal(events[0]?.type, 'text_delta')
  assert.match(events[0]?.type === 'text_delta' ? events[0].text : '', /Seven老师/)
  assert.equal(fixture.getDomesticDirectCalls(), 0)
})

test('an ordinary Gateway failure switches to a separate available teacher before reporting failure', async () => {
  const fixture = createFixture({ failGateway: true })
  const events: LearningStreamEvent[] = []

  for await (const event of fixture.learningUnit.stream(command)) events.push(event)

  assert.deepEqual(events.map(event => event.type), ['text_delta', 'completed'])
  assert.equal(fixture.getDomesticDirectCalls(), 1)
  assert.equal(fixture.messages.length, 2)
})

test('ordinary GPT gateway failure correlates the primary and distinct fallback with the same request', async () => {
  const traceId = '5ce26379-94d9-4222-abcc-64eeac4292e9'
  const fixture = createFixture({
    failGateway: true,
    selectedModel: { provider: 'openai', modelCode: 'gpt-6.2-sol' },
    gatewayAliases: { 'openai:gpt-6.2-sol': 'gpt-6-2-sol' },
  })
  const events: LearningStreamEvent[] = []
  for await (const event of fixture.learningUnit.stream({ ...command, context: { ...command.context, requestId: traceId } })) events.push(event)
  assert.deepEqual(fixture.receiptAttempts, [{ traceId, attempt: 'primary' }, { traceId, attempt: 'fallback' }])
  assert.deepEqual(fixture.getDomesticDirectModelIds(), [17])
  assert.deepEqual(events.map(event => event.type), ['text_delta', 'completed'])
  assert.equal(fixture.messages.at(-1)?.content, '这是 DeepSeek 直连的流式回答。[S1]')
})
