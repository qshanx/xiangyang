import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { buildConversationPrompt } from '../src/rag/conversation-context'
import { StudentService } from '../src/student/student.service'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { modelAgentFingerprint } from '../src/learning-core/coach-agent/coach-agent-capability'
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'

function createFixture(withKb = false, teacherPrompt?: string) {
  const messages: any[] = []
  const session = {
    id: 41, userId: 8, subject: '语文', grade: '七年级', selectedKbIds: withKb ? '[11]' : '[]', selectedModelId: 7,
    selectedModel: { id: 7, displayName: '普通模型', usageTag: null },
  }
  let retrievalCalls = 0
  const calls: Array<{ kind: 'record' | 'stream'; question: string; chunks: unknown[]; options: any }> = []
  const prisma: any = {
    knowledgeBase: { findMany: async () => [{ id: 11, name: '测试教材' }] },
    knowledgeBaseInstruction: { findMany: async () => teacherPrompt ? [{ instruction: { id: 1, name: '课堂约定', status: 1, systemPrompt: teacherPrompt } }] : [] },
    knowledgeDocument: { findMany: async () => [{ id: 21, fileName: '测试教材' }] },
    $transaction: async (work: any) => work(prisma),
    chatSession: { findFirst: async () => session, updateMany: async () => ({ count: 1 }), update: async () => session },
    chatMessage: {
      findFirst: async ({ where, orderBy }: any) => orderBy ? messages.at(-1) : messages.find(m => where.id === undefined ? m.requestKey === where.requestKey : m.id === where.id) || null,
      findUniqueOrThrow: async ({ where }: any) => messages.find(m => m.id === where.id),
      updateMany: async ({ where, data }: any) => {
        const rows = messages.filter(m => m.id === where.id
          && (where.sessionId === undefined || m.sessionId === where.sessionId)
          && (where.role === undefined || m.role === where.role)
          && (where.contentType === undefined || m.contentType === where.contentType))
        rows.forEach(m => Object.assign(m, data)); return { count: rows.length }
      },
      count: async () => messages.length,
      create: async ({ data }: any) => {
        const message = { id: messages.length + 1, createdAt: new Date(), ...data }
        messages.push(message)
        return message
      },
      findMany: async ({ where, orderBy, take }: any) => {
        const rows = [...messages].filter(m => m.id !== where?.id?.not
          && (where?.sessionId === undefined || m.sessionId === undefined || m.sessionId === where.sessionId)
          && (typeof where?.role !== 'string' || m.role === where.role)
          && (where?.sequence?.lt === undefined || m.sequence < where.sequence.lt)
          && (where?.sources === undefined || m.sources?.coachImageRecognition?.version === 1)
          && !m.contentType?.startsWith('process_'))
        return (orderBy?.sequence === 'asc' ? rows : rows.reverse()).slice(0, take)
      },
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
  return { service, calls, llm, messages, prisma, getRetrievalCalls: () => retrievalCalls }
}

test('未选教材的普通消息直接调用模型，不检索教材也不附加教练提示词', async () => {
  const fixture = createFixture()
  const response = await fixture.service.sendMessage(41, 8, { content: '谓语动词是什么？' }, '小满')
  assert.equal(response.content, '这是普通对话回答。')
  assert.equal(fixture.getRetrievalCalls(), 0)
  assert.deepEqual(fixture.calls, [{
    kind: 'record', question: '谓语动词是什么？', chunks: [],
    options: { rawConversation: true, richContentOutput: true, historyMessages: undefined, observationOperation: 'coach_chat' },
  }])
})

test('未选教材的问候也交给普通模型，而不是本地教练话术', async () => {
  const fixture = createFixture()
  const response = await fixture.service.sendMessage(41, 8, { content: '你好' }, '小满')
  assert.equal(response.content, '这是普通对话回答。')
  assert.deepEqual(fixture.calls, [{
    kind: 'record', question: '你好', chunks: [],
    options: { rawConversation: true, richContentOutput: true, historyMessages: undefined, observationOperation: 'coach_chat' },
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
    options: { rawConversation: true, richContentOutput: true, historyMessages: undefined, observationOperation: 'coach_chat' },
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

test('教材逐段讲解无正文时完成正常回复，下一轮仍可对话', async () => {
  const f = createFixture(true)
  const retrieval = (f.service as any).retrieval
  const ordinary = retrieval.readConversationContext
  const notice = '这次没有找到能核对的教材正文段落。'
  retrieval.readConversationContext = async (question: string) => question.includes('逐段')
    ? { chunks: [], articleFocused: true, background: notice, articleNotice: notice } : ordinary()
  const events: any[] = []
  for await (const event of f.service.streamMessage(41, 8, '小满', { content: '请逐段讲解这本教材的课文原文' })) events.push(event)
  assert.equal(events.at(-1).type, 'completed')
  assert.equal(events.at(-1).content, notice)
  assert.deepEqual(events.at(-1).sources, [])
  assert.equal(f.calls.length, 0)
  assert.equal(f.getRetrievalCalls(), 0)
  for await (const _ of f.service.streamMessage(41, 8, '小满', { content: '怎么判断一句话的主语？' })) {}
  assert.equal(f.calls.length, 1)
})

for (const content of ['教材第九页写了什么？', '书上是怎么讲的？']) {
  test(`无教材来源时拒绝编造原文：${content}`, async () => {
    const f = createFixture(true)
    await assert.rejects(async () => {
      for await (const _ of f.service.streamMessage(41, 8, '小满', { content })) {}
    }, /无法核验所选教材/)
    assert.equal(f.calls.length, 0)
  })
}

test('普通流式明确请求不存在的教材章节时，初查与补查均不调用模型或保存目录来源', async () => {
  for (const initialResult of [true, false]) {
    const f = createFixture(true)
    const missing = { chunkId: -99, documentId: 21, content: '当前已验收的教材目录中不存在“第九十九章”。' }
    const retrieval = (f.service as any).retrieval
    retrieval.readConversationContext = async () => ({ background: '已核对合成教材', chunks: initialResult ? [missing] : [] })
    retrieval.retrieve = async () => {
      assert.equal(initialResult, false, '初查已确认章节不存在时不应再次检索')
      return [missing]
    }
    const sourceCitations = (f.service as any).sourceCitations
    let resolutions = 0
    sourceCitations.resolve = async () => {
      resolutions++
      return [{ citationLabel: 'S1', documentId: 21 }]
    }
    sourceCitations.selectForAnswer = (_: string, sources: unknown[]) => sources

    const send = async (content: string) => {
      const events: any[] = []
      for await (const event of f.service.streamMessage(41, 8, '合成学生', { content })) events.push(event)
      return events
    }
    const events = await send('请根据教材说明第九十九章的主题。')
    assert.equal(f.calls.length, 0)
    assert.equal(resolutions, 0)
    assert.deepEqual(events[0], { type: 'text_delta', text: missing.content })
    assert.deepEqual(events.at(-1).sources, [])
    assert.deepEqual(f.messages.at(-1).sources, [])

    await send('为什么呢？')
    assert.equal(f.calls.length, 1, '旧问题提到的不存在章节不得阻止普通追问')
    assert.ok(f.calls[0].options.historyMessages?.length)

    await send('那第一章是怎么讲的？')
    assert.equal(f.calls.length, 2, '旧章的标记不得冒充当前章的检索结果')
  }
})

test('教材单词查询只允许包含完整目标词的片段作为出处', async () => {
  const f = createFixture(true)
  const retrieval = (f.service as any).retrieval
  const citations = (f.service as any).sourceCitations
  const unrelated = { id: 1, documentId: 21, content: 'The class went to a party.' }
  const matching = { id: 2, documentId: 22, content: 'Art is a school subject.' }
  const source = { documentId: 22, citationLabel: 'S1' }
  let results = [unrelated]
  retrieval.readConversationContext = async () => ({ background: '词汇示例', chunks: [unrelated] })
  retrieval.retrieve = async () => results
  citations.resolve = async (chunks: typeof results) => chunks.map(chunk => ({ ...source, documentId: chunk.documentId }))
  citations.selectForAnswer = (_: string, sources: unknown[]) => sources
  const question = { content: '请根据教材说明：art，标明出处并给出可点击教材来源。' }
  const send = async () => {
    const events: any[] = []
    for await (const event of f.service.streamMessage(41, 8, '小满', question)) events.push(event)
    return events
  }

  await assert.rejects(send, /无法核验所选教材/)
  question.content = '请根据教材说明：art，给我 PDF 页码和出处。'
  await assert.rejects(send, /无法核验所选教材/)
  assert.equal(f.calls.length, 0)

  results = [unrelated, matching]
  const events = await send()
  assert.equal(f.calls.length, 1)
  assert.deepEqual(events.at(-1).sources, [source])

  retrieval.readConversationContext = async () => ({ background: '词汇示例', chunks: [matching, unrelated] })
  retrieval.retrieve = async () => assert.fail('已找到可核验的原词时不重复检索')
  assert.deepEqual((await send()).at(-1).sources, [source])

  matching.content = 'Please don’t run in class.'
  question.content = "教材里的单词 don't 是什么意思？请给出处。"
  assert.deepEqual((await send()).at(-1).sources, [source])
})

test('教材单元编号和语法请求仍可使用语义匹配的来源', async () => {
  const f = createFixture(true)
  const chunk = { id: 1, documentId: 21, content: '第三单元学习一般过去时。' }
  const source = { documentId: 21, citationLabel: 'S1' }
  const retrieval = (f.service as any).retrieval
  const citations = (f.service as any).sourceCitations
  retrieval.readConversationContext = async () => ({ background: '第三单元', chunks: [chunk] })
  retrieval.retrieve = async () => assert.fail('已有单元片段，无须补查')
  citations.resolve = async (chunks: unknown[]) => chunks.length ? [source] : []
  citations.selectForAnswer = (_: string, sources: unknown[]) => sources
  const events: any[] = []
  for await (const event of f.service.streamMessage(41, 8, '小满', { content: '请根据教材解释 Unit 3 的语法，并标明出处。' })) events.push(event)

  assert.equal(f.calls.length, 1)
  assert.deepEqual(events.at(-1).sources, [source])
})

test('带图片要求教材原文但没有可核验来源时拒绝编造', async () => {
  const f = createFixture(true)
  ;(f.service as any).aiRouter = {
    parseAttachments: async () => ({ parsed: [], textSections: ['图片中是一道三角形题目。'] }),
    buildEnrichedQuestion: (question: string, _: unknown, sections: string[]) => sections.join('\n') + '\n' + question,
  }
  await assert.rejects(async () => {
    for await (const _ of f.service.streamMessage(41, 8, '小满', {
      content: '请根据图片说明教材原文和来源',
      attachments: [{ type: 'image', url: '/uploads/chat/1-2.png', fileName: 'question.png', mimeType: 'image/png' }],
    })) {}
  }, /无法核验所选教材/)
  assert.equal(f.calls.length, 0)
})


test('选库对话模型失败返回可重试提示，不冒充教材无内容', async () => {
  const f = createFixture(true)
  f.llm.answerWithModel = async () => { throw new Error('upstream unavailable') }
  await assert.rejects(
    f.service.sendMessage(41, 8, { content: '你好' }, '小满'),
    /当前老师暂时无法回答，请稍后再试/,
  )
  assert.equal(f.messages.length, 0)
})

test('普通对话主模型过载时切换到下一位可用老师，并保存新的选择', async () => {
  const f = createFixture()
  f.prisma.aiModel.findFirst = async () => ({ id: 19 })
  f.llm.answerWithModel = async (_question: string, _chunks: unknown[], modelId: number) => {
    if (modelId === 7) throw new Error('primary overloaded')
    assert.equal(modelId, 19)
    return { content: '我是备用老师，已经接手回答。', sources: [] }
  }

  const response = await f.service.sendMessage(41, 8, { content: '你好老师' }, '小满')

  assert.equal(response.content, '我是备用老师，已经接手回答。')
  assert.equal(Object.prototype.hasOwnProperty.call(response, 'debug'), false)
})

test('选库普通聊天不会因后台配置而隐式转入配置教练', async () => {
  const f = createFixture(true)
  let instructionResolutions = 0
  ;(f.service as any).chatSessions = {
    resolveTeachingInstruction: async () => {
      instructionResolutions += 1
      return { kind: 'clarify', message: '不应由普通聊天显示的配置教练追问' }
    },
  }

  const response = await f.service.sendMessage(41, 8, { content: '这句话是什么意思？' }, '小满')
  assert.equal(response.content, '这是普通对话回答。')
  assert.equal(instructionResolutions, 0)
  assert.equal(f.calls.length, 1)
})


test('页面使用的 Agent 请求在路由证明过期时重新核验后继续回答', async () => {
  const f = createFixture()
  const model: any = { id: 7, provider: 'openai', modelCode: 'test-model', isActive: 1, capability: 'chat', fallbackModelId: null, maxTokensLimit: 1000, temperature: 0, topP: 1, timeoutMs: null, encryptedApiKey: 'synthetic', apiEndpoint: 'https://gateway.example.test' }
  const stale = 'a'.repeat(64), current = 'b'.repeat(64)
  model.agentCapability = { protocolVersion: 1, alias: 'coach', routeRevision: stale, configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: 'test-model', evidence: syntheticAgentEvidence('test-model') }
  let stored = model.agentCapability, updatedAt = new Date('2026-11-10T00:00:00Z')
  f.prisma.aiModel.findUnique = async () => ({ ...model, agentCapability: stored, updatedAt })
  f.prisma.aiModel.findMany = async () => [{ ...model, agentCapability: stored, updatedAt }]
  f.prisma.aiModel.updateMany = async ({ data }: any) => { stored = data.agentCapability; updatedAt = new Date(updatedAt.getTime() + 1000); return { count: 1 } }
  const requests: Array<{ revision?: string; toolChoice?: string }> = []
  const port = new HttpChatCompletionAdapter({ baseUrl: 'https://gateway.example.test', accessSecret: 'synthetic' }, async (_url, options) => {
    const revision = (options?.headers as Record<string, string>)['X-AI-Expected-Route-Revision']
    const request = JSON.parse(String(options?.body))
    requests.push({ revision, toolChoice: request.tool_choice })
    if (revision === stale) return Response.json({ error: { code: 'route_revision_mismatch' } }, { status: 409 })
    const stream = (delta: object, finish_reason: string) => new Response(
      'data: ' + JSON.stringify({ model: 'test-model', choices: [{ delta, finish_reason }] }) + '\n\ndata: [DONE]\n\n',
      { headers: { 'X-AI-Route-Revision': current } },
    )
    if (request.tool_choice === 'required') {
      assert.equal(revision, undefined)
      const nonce = request.tools[0].function.parameters.properties.value.enum[0]
      return stream({ tool_calls: [{ index: 0, id: 'probe', type: 'function', function: { name: 'agent_probe_echo', arguments: JSON.stringify({ value: nonce }) } }] }, 'tool_calls')
    }
    if (request.messages.at(-1)?.role === 'tool') {
      assert.equal(revision, current)
      return stream({ content: JSON.parse(request.messages.at(-1).content).proof }, 'stop')
    }
    return stream({ content: '三角形有三个角。' }, 'stop')
  })
  ;(f.service as any).streamGatewayRouting = new ChatGatewayRouting(true, { 'openai:test-model': 'coach' })
  ;(f.service as any).agentChat = port
  const events: any[] = []
  for await (const event of f.service.streamMessage(41, 8, '小满', { content: '请只回复：三角形有三个角。', kbIds: [], agentUiVersion: 2 })) events.push(event)
  assert.equal(events.filter(event => event.type === 'text_delta').map(event => event.text).join(''), '三角形有三个角。')
  assert.equal(events[events.length - 1].type, 'completed')
  assert.equal(stored.routeRevision, current)
  assert.equal(f.messages.at(-1)?.agentState?.binding?.primary?.capability?.routeRevision, current)
  assert.deepEqual(requests, [
    { revision: stale, toolChoice: 'auto' },
    { revision: undefined, toolChoice: 'required' },
    { revision: current, toolChoice: 'none' },
    { revision: current, toolChoice: 'auto' },
  ])
  const next: Array<{ type: string }> = []
  for await (const event of f.service.streamMessage(41, 8, '小满', { content: '那有几条边？', kbIds: [], agentUiVersion: 2 })) next.push(event)
  assert.equal(next.at(-1)?.type, 'completed')
  assert.deepEqual(requests.slice(4), [{ revision: current, toolChoice: 'auto' }])
  assert.equal(f.calls.length, 0)
})

test('配置教练的历史清理不删除学生提到引用来源的原话', async () => {
  const f = createFixture()
  f.messages.push({
    id: 1,
    role: 'user',
    content: '请说明这道题的引用来源。我的疑问是为什么能约掉 x。',
    createdAt: new Date(),
  })
  const history = await (f.service as any).buildConversationHistory(41)
  assert.deepEqual(history, [{
    role: 'user',
    content: '请说明这道题的引用来源。我的疑问是为什么能约掉 x。',
  }])
})

test('默认日志和学生成功响应不携带合成敏感标记', async () => {
  const f = createFixture()
  const sensitiveQuestion = 'student-secret-should-not-log'
  const sensitiveAnswer = 'assistant-secret-should-not-log'
  const entries: string[] = []
  ;(f.service as any).logger = {
    log: (entry: unknown) => entries.push(String(entry)),
    warn: (entry: unknown) => entries.push(String(entry)),
    error: (entry: unknown) => entries.push(String(entry)),
  }
  f.llm.answerWithModel = async () => ({ content: sensitiveAnswer, sources: [] })

  const response = await f.service.sendMessage(41, 8, { content: sensitiveQuestion }, '小满')

  assert.equal(Object.prototype.hasOwnProperty.call(response, 'debug'), false)
  assert.equal(entries.join('\n').includes(sensitiveQuestion), false)
  assert.equal(entries.join('\n').includes(sensitiveAnswer), false)
})

test('选库连续对话每轮携带背景和上一轮消息', async () => {
  const f = createFixture(true)
  await f.service.sendMessage(41, 8, { content: '等式是什么？' }, '小满')
  await f.service.sendMessage(41, 8, { content: '再举个例子' }, '小满')
  assert.match(f.calls[1].options.conversationBackground, /等式/)
  assert.ok(f.calls[1].options.historyMessages.some((m: any) => m.content === '等式是什么？'))
  assert.ok(f.calls[1].options.historyMessages.some((m: any) => m.content === '这是普通对话回答。'))
})

for (const streaming of [false, true]) {
  test(`教师指令和历史在${streaming ? '流式' : '普通'}连续对话中一起传给模型`, async () => {
    const f = createFixture(true, '解释分数时请使用相同大小的整体。')
    await f.service.sendMessage(41, 8, { content: '1/2 + 1/3 怎么算？' }, '小满')
    if (streaming) {
      for await (const _ of f.service.streamMessage(41, 8, '小满', { content: '为什么不是 2/5？' })) {}
    } else await f.service.sendMessage(41, 8, { content: '为什么不是 2/5？' }, '小满')
    const options = f.calls[1].options
    assert.deepEqual(options.instructionPrompts, ['解释分数时请使用相同大小的整体。'])
    assert.deepEqual(options.historyMessages.map((m: any) => m.role), ['user', 'assistant'])
    assert.match(buildConversationPrompt('', options), /课堂约定[\s\S]*相同大小的整体/)
    assert.equal(f.messages.length, 4)
  })
}

test('普通流中途失败不重调模型、保存半段但不标成功', async () => {
  const f = createFixture(true)
  f.llm.answerWithModelStream = async () => ({ stream: (async function* () { yield '先通分'; throw new Error('disconnected') })() })
  f.llm.answerWithModel = async () => assert.fail('不应自动重试')
  const events: any[] = []
  await assert.rejects(async () => {
    for await (const event of f.service.streamMessage(41, 8, '小满', { content: '解释分数' })) events.push(event)
  }, /回答未完成/)
  assert.deepEqual(events, [{ type: 'text_delta', text: '先通分' }])
  assert.equal(f.messages.length, 2)
  assert.equal(f.messages[1].contentType, 'process_failed')
})

test('停止传到模型并阻止完成落库', async () => {
  const f = createFixture(true), abort = new AbortController()
  const original = f.llm.answerWithModelStream
  f.llm.answerWithModelStream = async (...args: any[]) => {
    assert.equal(args[3].signal, abort.signal)
    return original(...args)
  }
  await assert.rejects(async () => {
    for await (const _ of f.service.streamMessage(41, 8, '小满', { content: '解释分数' }, undefined, abort.signal)) abort.abort()
  }, { name: 'AbortError' })
  assert.equal(f.messages.length, 2)
  assert.equal(f.messages[1].contentType, 'process_stopped')
})

test('HTTP 断开经 LearningUnit 路由与兼容适配传到普通聊天模型，响应不再写完成事件', async () => {
  const { EventEmitter } = await import('node:events')
  const { StudentController } = await import('../src/student/student.controller')
  const { RoutedLearningUnit } = await import('../src/learning-core/implementation/routed-learning-unit')
  const { LegacyTutorLearningUnit } = await import('../src/learning-core/adapters/legacy/legacy-tutor-learning-unit')
  const f = createFixture(true)
  let receivedSignal: AbortSignal | undefined
  f.llm.answerWithModelStream = async (_q: string, _c: unknown[], _id: number, options: any) => {
    receivedSignal = options.signal
    return { stream: (async function* () { yield '刚开始回答'; options.signal.throwIfAborted(); yield '不应发送' })() }
  }
  const unit = new RoutedLearningUnit(new LegacyTutorLearningUnit(f.service, {} as any), {} as any)
  const controller = new StudentController(f.service, {} as any, {} as any, {} as any, unit, {} as any)
  const response: any = new EventEmitter(), writes: string[] = []
  response.setHeader = () => undefined
  response.end = () => assert.fail('断开后不应调用 end')
  response.write = (chunk: string) => { writes.push(chunk); if (chunk.includes('刚开始回答')) response.emit('close') }
  await controller.sendMessageStream(41, { content: '普通问题', kbIds: [11] }, { user: { id: 8, name: '小满' }, headers: {} }, response)
  assert.equal(receivedSignal?.aborted, true)
  assert.equal(response.listenerCount('close'), 0)
  assert.equal(writes.some(item => /event: done|event: error|不应发送/.test(item)), false)
  assert.equal(f.messages.length, 2)
  assert.equal(f.messages[1].contentType, 'process_stopped')
})

test('只有空白的流式回复保存失败过程，不记成功回答', async () => {
  const f = createFixture(true)
  f.llm.answerWithModelStream = async () => ({ stream: (async function* () { yield '  ' })() })
  await assert.rejects(async () => { for await (const _ of f.service.streamMessage(41, 8, '小满', { content: '你好' })) {} }, /回答未完成/)
  assert.equal(f.messages.length, 2)
  assert.equal(f.messages[1].contentType, 'process_failed')
})

for (const streaming of [false, true]) {
  test(`识图结果交给选择的老师，识图失败不继续无图回答 streaming=${streaming}`, async () => {
    const fixture = createFixture()
    let passedSignal: AbortSignal | undefined
    ;(fixture.service as any).aiRouter = {
      parseAttachments: async (_: any, signal: AbortSignal) => { passedSignal = signal; return { parsed: [], textSections: ['原图：x=10'] } },
      buildEnrichedQuestion: (question: string, _: any, sections: string[]) => sections.join(' ') + question,
    }
    const controller = new AbortController()
    const dto: any = { content: '检查步骤', attachments: [{ type: 'image', url: '/uploads/chat/1-2.png' }] }
    const run = async () => { if (streaming) { for await (const _ of fixture.service.streamMessage(41, 8, '测试', dto, undefined, controller.signal)) {} } else await fixture.service.sendMessage(41, 8, dto, '测试') }
    await run()
    assert.equal(fixture.calls.length, 1); assert.match(fixture.calls[0].question, /原图：x=10/)
    if (streaming) assert.equal(passedSignal, controller.signal)
    ;(fixture.service as any).aiRouter.parseAttachments = async () => { throw new Error('recognition unavailable') }
    await assert.rejects(run(), /recognition unavailable/); assert.equal(fixture.calls.length, 1)
  })
}

// Report routing must leave the established ordinary non-streaming model path intact.
for (const streaming of [false, true]) {
  for (const withKb of [false, true]) {
    test(`同会话后续追问重读服务端识图快照，保留用户原话 streaming=${streaming} withKb=${withKb}`, async () => {
      const f = createFixture(withKb)
      const recognition = '【图片识别结果】\n图片1：电源6V，R1=3Ω、R2=6Ω并联，求R1支路电流和总电流。'
      let recognitions = 0
      ;(f.service as any).aiRouter = {
        parseAttachments: async () => { recognitions++; return { parsed: [{ type: 'image', content: recognition }], textSections: [recognition] } },
        buildEnrichedQuestion: (question: string, _: unknown, sections: string[]) => sections.join('\n') + '\n' + question,
      }
      const run = async (dto: any) => {
        if (streaming) { for await (const _ of f.service.streamMessage(41, 8, '小满', dto)) {} }
        else await f.service.sendMessage(41, 8, dto, '小满')
      }
      await run({ content: '我的R1电流是1A，请看图。', attachments: [{ type: 'image', url: '/uploads/chat/1-2.png' }] })
      await run({ content: '还是刚才那张图，为什么？' })
      const history = f.calls[1].options.historyMessages.map((m: any) => m.content).join('\n')
      assert.match(history, /电源6V，R1=3Ω、R2=6Ω并联/)
      assert.match(history, /求R1支路电流和总电流/)
      assert.equal(f.messages[0].content, '我的R1电流是1A，请看图。')
      assert.equal(f.messages[0].sources.coachImageRecognition.text, recognition)
      assert.equal(recognitions, 1)
    })
  }
}

test('图片识别完成后回答失败仍保存快照，刷新后可追问；识别失败不留成功快照', async () => {
  const f = createFixture()
  const recognition = '【图片识别结果】\n6V，R1=3Ω和R2=6Ω并联。'
  ;(f.service as any).aiRouter = {
    parseAttachments: async () => ({ parsed: [{ type: 'image', content: recognition }], textSections: [recognition] }),
    buildEnrichedQuestion: (question: string) => recognition + question,
  }
  f.llm.answerWithModelStream = async () => ({ stream: (async function* () { yield '已读题'; throw new Error('disconnected') })() })
  const dto: any = { content: '请看图', attachments: [{ type: 'image', url: '/uploads/chat/1-2.png' }] }
  await assert.rejects(async () => { for await (const _ of f.service.streamMessage(41, 8, '小满', dto)) {} }, /回答未完成/)
  assert.equal(f.messages[0].sources?.coachImageRecognition?.text, recognition)
  assert.equal(f.messages[1].contentType, 'process_failed')
  await f.service.sendMessage(41, 8, { content: '按已经上传的图继续' }, '小满')
  assert.match(f.calls[0].options.historyMessages.map((m: any) => m.content).join('\n'), /R1=3Ω和R2=6Ω并联/)
  ;(f.service as any).aiRouter.parseAttachments = async () => { throw new Error('recognition unavailable') }
  await assert.rejects(async () => { for await (const _ of f.service.streamMessage(41, 8, '小满', dto)) {} }, /recognition unavailable/)
  assert.equal(f.messages.at(-2).sources.coachImageRecognition.text, null)
  await f.service.sendMessage(41, 8, { content: '继续看刚才那张图片' }, '小满')
  const failedImageHistory = f.calls.at(-1)!.options.historyMessages.map((m: any) => m.content).join('\n')
  assert.match(failedImageHistory, /该图识别未完成/)
  assert.doesNotMatch(failedImageHistory, /6V，R1=3Ω和R2=6Ω并联/)
})

test('停止发生在识别成功之后仍可刷新读取该图，非流式模型失败也保留快照', async () => {
  for (const streaming of [false, true]) {
    const f = createFixture()
    const recognition = '【图片识别结果】\n并联6V，R1=3Ω，R2=6Ω。'
    ;(f.service as any).aiRouter = {
      parseAttachments: async () => ({ parsed: [{ type: 'image', content: recognition }], textSections: [recognition] }),
      buildEnrichedQuestion: (question: string) => recognition + question,
    }
    const dto: any = { content: '检查图片', attachments: [{ type: 'image', url: '/uploads/chat/1-2.png' }] }
    const abort = new AbortController()
    if (streaming) {
      await assert.rejects(async () => {
        for await (const event of f.service.streamMessage(41, 8, '小满', dto, undefined, abort.signal)) {
          if (event.type === 'text_delta') abort.abort()
        }
      }, { name: 'AbortError' })
      assert.equal(f.messages[1].contentType, 'process_stopped')
    } else {
      f.llm.answerWithModel = async () => { throw new Error('overload') }
      await assert.rejects(f.service.sendMessage(41, 8, dto), /当前老师暂时无法回答/)
      assert.equal(f.messages[1].contentType, 'process_failed')
    }
    assert.equal(f.messages[0].sources.coachImageRecognition.text, recognition)
    const { ConversationContext } = await import('../src/rag/conversation-context')
    const restored = await new ConversationContext(f.prisma, {} as any).prepare({ sessionId: 41, knowledgeBaseIds: [], question: '继续看这张图', ordinary: true })
    assert.ok(restored.options.historyMessages?.some(m => m.content.includes(recognition)))
  }
})

test('超过12条历史后仍可选择最初题图，完整条件不按1500字截断，新图不覆盖首图', async () => {
  const f = createFixture()
  const first = '【图片识别结果】\n' + '图中的完整描述；'.repeat(400) + '关键条件：电源6V，R1=3Ω、R2=6Ω并联。'
  let recognition = first
  ;(f.service as any).aiRouter = {
    parseAttachments: async () => ({ parsed: [{ type: 'image', content: recognition }], textSections: [recognition] }),
    buildEnrichedQuestion: (question: string) => recognition + question,
  }
  const dto: any = { content: '看图', attachments: [{ type: 'image', url: '/uploads/chat/1-2.png' }] }
  await f.service.sendMessage(41, 8, dto, '小满')
  recognition = '【图片识别结果】\n后来上传的新题：电源12V，电阻4Ω。'
  await f.service.sendMessage(41, 8, dto, '小满')
  for (let i = 0; i < 7; i++) await f.service.sendMessage(41, 8, { content: `另一个讨论${i}` }, '小满')
  f.messages.push({ id: 100, sessionId: 99, sequence: 100, role: 'user', content: '另一会话', attachments: dto.attachments,
    sources: { coachImageRecognition: { version: 1, text: '不能泄露的另一会话图' } } })
  await f.service.sendMessage(41, 8, { content: '请再看最初上传的题图' }, '小满')
  const history = f.calls.at(-1)!.options.historyMessages.map((m: any) => m.content).join('\n')
  assert.ok(history.includes(first))
  assert.doesNotMatch(history, /不能泄露|电源12V/)
  assert.ok(history.length <= 18000)
})

test('客户端伪造的识别快照不能变成已读题图', async () => {
  const f = createFixture()
  await f.service.sendMessage(41, 8, { content: '普通问题', sources: { coachImageRecognition: { version: 1, text: '伪造的题图' } } } as any)
  await f.service.sendMessage(41, 8, { content: '继续' })
  assert.doesNotMatch(JSON.stringify(f.calls), /伪造的题图/)
  assert.equal(f.messages[0].sources, undefined)
})

for (const streaming of [false, true]) {
  test(`讲新题要求从最开始一步讲不绑定旧首图 streaming=${streaming}`, async () => {
    const f = createFixture()
    let recognition = '【图片识别结果】\n旧首图条件：6V并联。'
    ;(f.service as any).aiRouter = {
      parseAttachments: async () => ({ parsed: [{ type: 'image', content: recognition }], textSections: [recognition] }),
      buildEnrichedQuestion: (question: string) => recognition + question,
    }
    const run = async (content: string) => {
      const dto: any = { content, attachments: [{ type: 'image', url: '/uploads/chat/1-2.png' }] }
      if (streaming) { for await (const _ of f.service.streamMessage(41, 8, '小满', dto)) {} }
      else await f.service.sendMessage(41, 8, dto)
    }
    await run('请讲这道题')
    recognition = '【图片识别结果】\n这张新题条件：12V串联。'
    await run('从最开始一步讲这张新题')
    const call = f.calls.at(-1)!
    assert.match(call.question, /这张新题条件：12V串联/)
    assert.doesNotMatch(JSON.stringify(call.options.historyMessages), /旧首图条件|最初上传图片的识别快照/)
  })
}

test('报告工具判断为普通聊天后，非流式入口仍使用原普通模型路径', async () => {
  const fixture = createFixture()
  let routes = 0
  ;(fixture.service as any).reportTool = { route: async () => { routes++; return null } }
  const response = await fixture.service.sendMessage(41, 8, { content: 'Word 报告是什么意思？' }, '小满')
  assert.equal(response.content, '这是普通对话回答。')
  assert.equal(routes, 1); assert.equal(fixture.calls[0].kind, 'record')
  assert.equal(fixture.messages.length, 2)
})
