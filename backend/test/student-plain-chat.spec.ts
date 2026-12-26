import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { coachCalculator } from '../src/student/coach-calculator'
import { interactiveFeedbackFilter } from '../src/student/student-coach-agent'
import { coachInteractionRule } from '../src/rag/ai-learning-coach.prompt'
import { LlmService } from '../src/rag/llm.service'
import { SourceCitationService } from '../src/rag/source-citation.service'
import { selectTextbookPilot } from '../src/student/local-v19-textbook-coach'
import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { buildConversationPrompt, ConversationContext } from '../src/rag/conversation-context'
import { RetrievalService } from '../src/rag/retrieval.service'
import { findTheoremPages, theoremPageQuestion } from '../src/rag/textbook-theorem-evidence'
import { singleRuleTextFilter, StudentService } from '../src/student/student.service'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import type { ChatCompletionRequest } from '../src/learning-core/ports/chat-completion.port'
import { modelAgentFingerprint } from '../src/learning-core/coach-agent/coach-agent-capability'
import { COACH_COMPONENTS_WITH_FIGURES } from '../src/learning-core/public/v1/coach-agent-ui'
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'

function createFixture(withKb = false, teacherPrompt?: string) {
  const messages: any[] = []
  const session = {
    id: 41, userId: 8, subject: '语文', grade: '七年级', selectedKbIds: withKb ? '[11]' : '[]', selectedModelId: 7,
    selectedModel: { id: 7, displayName: '普通模型', usageTag: null },
  }
  let retrievalCalls = 0
  let modelReply = '这是普通对话回答。'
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
      return { content: modelReply, sources: [] }
    },
    answerWithModelStream: async (question: string, chunks: unknown[], _modelId: number, options: any) => {
      calls.push({ kind: 'stream', question, chunks, options })
      const stream = async function* () { yield modelReply.slice(0, 4); yield modelReply.slice(4) }
      return { sources: [], stream: stream() }
    },
  }
  const service = new StudentService(
    prisma,
    { readConversationContext: async () => ({ background: '测试教材背景：等式两边做相同运算。', chunks: [] }), retrieve: async () => { retrievalCalls += 1; return [] } } as any,
    llm, { areKnowledgeBasesReady: async () => true } as any, {} as any, { resolve: async () => [], selectForAnswer: () => [] } as any,
  )
  ;(service as any).filterAccessibleKbIds = async (_user: number, ids: number[]) => ids
  return { service, calls, llm, messages, prisma, session, getRetrievalCalls: () => retrievalCalls,
    setModelReply: (text: string) => { modelReply = text } }
}

test('本地 v19 只通过固定主模型发送获准片段，落点变更或主模型失败均直接停止', async t => {
  const fixture = createFixture(true)
  const { service, session, prisma, messages } = fixture
  const dir = await mkdtemp(join(tmpdir(), 'v19-coach-test-'))
  const path = join(dir, 'approval.json')
  const env = { APP_HOST: '127.0.0.1', LOCAL_V19_COACH_APPROVAL_PATH: path,
    DATABASE_URL: 'postgresql://xiangyang_staging@127.0.0.1:55433/xiangyang_staging?schema=public',
    TEXTBOOK_COACH_PILOT_TARGETS: '', TEXTBOOK_COACH_PILOT_APPROVAL_PATH: '' }
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]))
  Object.assign(process.env, env)
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await rm(dir, { recursive: true, force: true })
  })
  const digest = (s: string) => createHash('sha256').update(s).digest('hex')
  const url = 'https://primary.example.test/chat'
  const primary = { id: 7, provider: 'ollama', modelCode: 'fixture-model', apiEndpoint: url, maxTokensLimit: 100,
    isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: '' }
  const otherModelIds: number[] = []
  prisma.aiModel.findFirst = async ({ where }: any) => {
    if (where.id !== primary.id) otherModelIds.push(where.id)
    return primary
  }
  prisma.aiModel.findUnique = async () => primary
  prisma.$executeRaw = async () => 1
  session.selectedKbIds = '[51]'
  const core = '已准核心段。'
  const adjacent = '已准相邻段。'
  const prefix = '未批准页首。'
  const source = { documentId: 397, documentVersionId: 19, knowledgeBaseId: 51, documentName: '测试教材.pdf',
    fileType: 'pdf', fileHash: '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',
    chunkId: 45, pageStart: 10, pageEnd: 10, knowledgeBaseName: '测试教材', snippet: '未批准摘要。' }
  prisma.documentVersionContent = { findMany: async ({ where }: any) => {
    assert.equal(where.documentVersionId, 19)
    assert.equal(where.documentVersion.document.currentReadyVersionId, 19)
    return [
      { id: 20, pageNumber: 10, content: prefix + core + '未批准页尾。' },
      { id: 21, pageNumber: 11, content: adjacent + '未批准邻页。' },
    ]
  } }
  const defaultFindMessage = prisma.chatMessage.findFirst
  prisma.chatMessage.findFirst = async (args: any) => typeof args.where.sequence === 'number'
    ? messages.find(m => m.role === args.where.role && m.sequence === args.where.sequence)
    : defaultFindMessage(args)
  const citationService = new SourceCitationService(prisma)
  ;(service as any).retrieval = { retrieve: async (_q: string, ids: number[], count: number, documentIds: number[], scope: unknown) => {
    assert.deepEqual([ids, count, documentIds, scope], [[51], 1, [397], { documentId: 397, lexicalOnly: true }])
    return [{ ...source, content: '未批准整节内容。' }]
  } }
  ;(service as any).sourceCitations = { resolve: async () => [source], selectForAnswer: citationService.selectForAnswer.bind(citationService) }
  let providerAnswer = '任意两根木条的长度之和，必须大于第三根。'
  ;(service as any).llm = new LlmService(prisma, { get: () => ({
    displayName: 'mock', supportsStreaming: () => true,
    buildStreamRequest: (_key: string, payload: unknown) => ({ url, method: 'POST', body: payload }),
    parseStreamLine: (line: string) => line === 'data: [DONE]' ? { done: true } : { content: providerAnswer },
  }) } as any, {} as any)

  let fail = false
  const outbound: Array<Array<{ role: string; content: string }>> = []
  t.mock.method(globalThis, 'fetch', async (destination: string, init: RequestInit) => {
    assert.equal(destination, url)
    assert.equal(init.redirect, 'error')
    outbound.push(JSON.parse(String(init.body)).messages)
    return fail ? new Response('', { status: 503 }) : new Response('data: test\n\ndata: [DONE]\n\n')
  })
  const ask = async (content: string, onDelta?: (text: string) => void) => {
    for await (const event of service.streamMessage(41, 8, undefined, { content })) {
      if (event.type === 'text_delta') onDelta?.(event.text)
      if (event.type === 'completed') return event
    }
  }
  await assert.rejects(ask('这条定义怎么理解？'), /缺少授权/)
  assert.equal(outbound.length, 0)
  const approval = {
    routeEvidence: 'test: route', excerptEvidence: 'test: excerpt', studentUserId: 8,
    model: { id: 7, provider: 'ollama', modelCode: primary.modelCode, endpointSha256: digest(url) },
    excerpts: [{ corePage: 10, passages: [
      { contentId: 20, start: prefix.length, end: prefix.length + core.length, sha256: digest(core) },
      { contentId: 21, start: 0, end: adjacent.length, sha256: digest(adjacent) },
    ] }],
  }
  await writeFile(path, JSON.stringify(approval))
  assert.equal(await selectTextbookPilot(9, 41, [51]), undefined)
  const firstQuestion = '三根木条要满足什么条件，才能围成一个三角形？'
  const answer = await ask(firstQuestion)
  assert.equal(answer?.type, 'completed')
  assert.match(answer?.content || '', /教材依据.*\[S1\]/)
  assert.deepEqual(answer?.sources.map(x => [x.documentVersionId, x.fileHash, x.pageStart]),
    [[19, source.fileHash, 10]])
  assert.deepEqual(messages.at(-1).sources, answer?.sources)
  const followUp = '那要是两条短的加起来刚好一样长呢？'
  await ask(followUp)
  assert.deepEqual(outbound[1].slice(1), [{ role: 'user', content: firstQuestion }, { role: 'user', content: followUp }])
  assert.match(outbound[1][0].content, /等于最长边.*恰能连接.*三个顶点共线/)
  for (const prompt of outbound.flat().filter(message => message.role === 'system')) {
    assert.ok(prompt.content.includes(core) && prompt.content.includes(adjacent))
    assert.doesNotMatch(prompt.content, /未批准|课堂约定|测试教材背景/)
  }

  const switchTopic = await ask('换个知识点，为什么三角形的内角和是180度？')
  assert.match(switchTopic?.content || '', /教材片段没有足够依据/)
  assert.deepEqual(switchTopic?.sources, [])
  assert.equal(messages.at(-1).contentType, null)
  const followUpAfterSwitch = await ask('为什么？')
  assert.deepEqual(followUpAfterSwitch?.sources, [])
  const exerciseSource = await ask('三角形的三边关系一节，请给出练习题原文和标准答案。')
  assert.match(exerciseSource?.content || '', /教材片段没有足够依据/)
  assert.deepEqual(exerciseSource?.sources, [])
  assert.equal(outbound.length, 2)
  providerAnswer = '教材资料不足以支持本题。一般来说，任意两边之和大于第三边。'
  const ungrounded = await ask(firstQuestion)
  assert.doesNotMatch(ungrounded?.content || '', /\[S1\]/)
  assert.deepEqual(ungrounded?.sources, [])
  assert.equal(outbound.length, 3)
  primary.apiEndpoint = 'https://alternate.example.test/chat'
  await assert.rejects(ask(firstQuestion), /主模型回答失败/)
  assert.equal(outbound.length, 3)
  primary.apiEndpoint = url
  fail = true
  await assert.rejects(ask(firstQuestion), /主模型回答失败/)
  assert.equal(outbound.length, 4)
  assert.deepEqual(otherModelIds, [])
  assert.equal(messages.at(-1).contentType, 'process_failed')
  await assert.rejects(service.sendMessage(41, 8, { content: '请解释三条边。' }), /请使用学生端流式对话/)
  assert.equal(outbound.length, 4)

  fail = false
  providerAnswer = '任意两边之和大于第三边。可以组成三角形。'
  const paperQuestion = '有三根纸条，长4、6、9厘米，能把它们首尾相接做出三角形吗？为什么？'
  const paperAnswer = await ask(paperQuestion)
  assert.deepEqual(paperAnswer?.sources.map(x => x.pageStart), [10])
  assert.match(outbound[4][0].content, /4\s*\+\s*6\s*=\s*10\s*>\s*9/)
  assert.equal(outbound[4].at(-1)?.content, paperQuestion)
  const numberQuestion = '边长分别为5、7、11，这三条能组成一个三角形吗？'
  providerAnswer = '任意两边之和大于第三边。[S1]\n若 $5+7=11$，三点共线。'
  const numberDeltas: string[] = []
  const numberAnswer = await ask(numberQuestion, text => numberDeltas.push(text))
  assert.deepEqual(numberAnswer?.sources.map(x => x.pageStart), [10])
  assert.match(outbound[5][0].content, /5\s*\+\s*7\s*=\s*12\s*>\s*11/)
  assert.match(numberDeltas.join(''), /5\s*\+\s*7\s*=\s*12\s*>\s*11/)
  assert.doesNotMatch(numberDeltas.join(''), /5\s*\+\s*7\s*=\s*11/)
  assert.equal(numberDeltas.join(''), numberAnswer?.content)
  const mixedTopic = await ask('用三根木条拼成三角形以后，内角和是多少？')
  assert.match(mixedTopic?.content || '', /教材片段没有足够依据/)
  assert.deepEqual(mixedTopic?.sources, [])
  assert.equal(outbound.length, 6)

  const otherBook = { kbId: 11, documentId: 82, versionId: 47, fileHash: digest('fixture source PDF') }
  const otherSource = {
    ...source, knowledgeBaseId: otherBook.kbId, documentId: otherBook.documentId,
    documentVersionId: otherBook.versionId, fileHash: otherBook.fileHash, pageStart: 42, pageEnd: 42,
  }
  const otherPassage = '一周有七天。'
  const otherPrefix = '未批准页首。'
  session.selectedKbIds = '[11]'
  await writeFile(path, JSON.stringify({ approvals: [approval, {
    ...approval,
    book: otherBook,
    excerpts: [{ corePage: 42, queryTerms: ['星期与星期几'], passages: [{
      contentId: 90, start: otherPrefix.length, end: otherPrefix.length + otherPassage.length, sha256: digest(otherPassage),
    }] }],
  }] }))
  prisma.documentVersionContent = { findMany: async ({ where }: any) => {
    assert.equal(where.documentVersionId, otherBook.versionId)
    assert.equal(where.documentVersion.documentId, otherBook.documentId)
    assert.equal(where.documentVersion.document.knowledgeBaseId, otherBook.kbId)
    assert.equal(where.documentVersion.document.currentReadyVersionId, otherBook.versionId)
    return [{ id: 90, pageNumber: 42, content: otherPrefix + otherPassage + '未批准页尾。' }]
  } }
  const otherQuestion = '我想学星期与星期几，一周有几天？'
  ;(service as any).retrieval = { retrieve: async (query: string, ids: number[], count: number, documentIds: number[], scope: unknown) => {
    assert.equal(query, otherQuestion)
    assert.deepEqual([ids, count, documentIds, scope], [[11], 1, [82], { documentId: 82, lexicalOnly: true }])
    return [otherSource]
  } }
  let resolvedSource = otherSource
  ;(service as any).sourceCitations.resolve = async () => [resolvedSource]
  providerAnswer = '一周有七天。[S1]'
  const otherAnswer = await ask(otherQuestion)
  assert.deepEqual(otherAnswer?.sources.map(x => [x.documentId, x.documentVersionId, x.fileHash, x.pageStart]),
    [[82, 47, otherBook.fileHash, 42]])
  assert.deepEqual(messages.at(-1).sources, otherAnswer?.sources)
  assert.ok(outbound[6][0].content.includes(otherPassage))
  assert.doesNotMatch(outbound[6][0].content, /未批准|两条短边之和等于最长边|已准核心段/)
  const otherFollowUp = await ask('那为什么呢？')
  assert.equal(otherFollowUp?.sources[0]?.pageStart, 42)
  assert.deepEqual(outbound[7].slice(1), [{ role: 'user', content: otherQuestion }, { role: 'user', content: '那为什么呢？' }])

  resolvedSource = { ...otherSource, documentVersionId: 46 }
  const stale = await ask(otherQuestion)
  assert.match(stale?.content || '', /教材片段没有足够依据/)
  assert.deepEqual(stale?.sources, [])
  const noEvidence = await ask('请问土星的公转周期？')
  assert.deepEqual(noEvidence?.sources, [])
  assert.equal(outbound.length, 8)

  session.selectedKbIds = '[53]'
  await assert.rejects(ask(otherQuestion), /缺少授权/)
  await assert.rejects(service.sendMessage(41, 8, { content: otherQuestion }), /请使用学生端流式对话/)
  assert.equal(outbound.length, 8)

  delete process.env.LOCAL_V19_COACH_APPROVAL_PATH
  process.env.TEXTBOOK_COACH_PILOT_APPROVAL_PATH = path
  assert.equal(await selectTextbookPilot(8, 41, [11]), undefined)
  process.env.TEXTBOOK_COACH_PILOT_TARGETS = '8:41:11'
  assert.deepEqual(await selectTextbookPilot(8, 41, [11]), {})
  assert.equal(await selectTextbookPilot(9, 41, [11]), undefined)
  assert.equal(await selectTextbookPilot(8, 42, [11]), undefined)
  const routeRevision = digest('approved gateway route')
  await writeFile(path, JSON.stringify({ approvals: [{
    ...approval, book: otherBook,
    model: { id: 7, alias: 'approved-school-coach', routeRevision },
    excerpts: [{ corePage: 42, queryTerms: ['星期与星期几'], passages: [{
      contentId: 90, start: otherPrefix.length, end: otherPrefix.length + otherPassage.length, sha256: digest(otherPassage),
    }] }],
  }] }))
  session.selectedKbIds = '[11]'
  resolvedSource = otherSource
  const gatewayCalls: ChatCompletionRequest[] = []
  let gatewayFailure = false
  let gatewayAlias = 'different-alias'
  ;(service as any).streamGatewayRouting = { enabled: true }
  ;(service as any).reportTool = { route: async () => assert.fail('试点问答不得把问题交给普通报告模型') }
  ;(service as any).findGatewayStreamModel = async () => ({ id: 7, modelAlias: gatewayAlias, maxTokens: 100 })
  ;(service as any).llm = new LlmService(prisma, {} as any, {
    complete: async () => { assert.fail('pilot must not fall back to a non-streaming request') },
    async *stream(request) {
      gatewayCalls.push(request)
      if (gatewayFailure) throw new Error('approved route changed')
      yield { content: '一周有七天。[S1]' }
    },
  })
  await assert.rejects(ask(otherQuestion), /指定的主模型不可用/)
  assert.equal(gatewayCalls.length, 0)
  gatewayAlias = 'approved-school-coach'
  const viaGateway = await ask(otherQuestion)
  assert.deepEqual(viaGateway?.sources.map(x => [x.documentVersionId, x.pageStart]), [[47, 42]])
  assert.equal(gatewayCalls[0].modelAlias, gatewayAlias)
  assert.equal(gatewayCalls[0].expectedRouteRevision, routeRevision)
  const prompt = String(gatewayCalls[0].messages[0].content)
  assert.match(prompt, /一周有七天/)
  assert.doesNotMatch(prompt, /未批准/)
  gatewayFailure = true
  await assert.rejects(ask(otherQuestion), /主模型回答失败/)
  assert.equal(gatewayCalls.length, 2)
  assert.equal(outbound.length, 8)
})

test('已存在的选书会话保留普通原页入口，试点仅作用于登记的单册会话', async t => {
  const fixture = createFixture(true)
  const env = {
    APP_HOST: '0.0.0.0',
    TEXTBOOK_COACH_PILOT_ACCOUNT_IDS: '8',
    TEXTBOOK_COACH_PILOT_TARGETS: '8:42:11',
    TEXTBOOK_COACH_PILOT_APPROVAL_PATH: '',
  }
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]))
  Object.assign(process.env, env)
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  const ordinarySource = {
    documentId: 82, documentVersionId: 47, fileHash: 'f'.repeat(64), citationLabel: 'S1',
    knowledgeBaseId: 11, documentName: '合成教材.pdf', fileType: 'pdf',
    chunkId: 85, pageStart: 42, pageEnd: 42, knowledgeBaseName: '合成教材', snippet: '合成原页。',
  }
  const secondSource = {
    ...ordinarySource, knowledgeBaseId: 12, documentId: 83, documentVersionId: 48,
    fileHash: 'e'.repeat(64), pageStart: 19, pageEnd: 19,
  }
  const sources = new Map([[11, ordinarySource], [12, secondSource]])
  const ordinaryAnswer = '等式的两边同加一个数，等式仍成立。[S1]'
  fixture.setModelReply(ordinaryAnswer)
  const citationService = new SourceCitationService(fixture.prisma)
  ;(fixture.service as any).retrieval.retrieve = async (_question: string, ids: number[]) =>
    [{ ...sources.get(ids[0]), content: '等式的两边同加一个数，等式仍成立。' }]
  ;(fixture.service as any).sourceCitations = {
    resolve: async (chunks: { knowledgeBaseId: number }[]) => chunks.map(chunk => sources.get(chunk.knowledgeBaseId)),
    selectForAnswer: citationService.selectForAnswer.bind(citationService),
  }
  const reportCalls: number[] = []
  ;(fixture.service as any).reportTool = { route: async (id: number) => {
    assert.equal(id, 41, '登记会话缺批准时也不能进入普通报告模型')
    reportCalls.push(id)
    return null
  } }
  const ask = async (id: number) => {
    for await (const event of fixture.service.streamMessage(id, 8, undefined, { content: '请说明这道教材问题。' })) {
      if (event.type === 'completed') return event
    }
  }
  for (const [selectedKbIds, source] of [
    ['[12]', secondSource], ['[11,12]', ordinarySource], ['[11]', ordinarySource],
  ] as const) {
    fixture.session.selectedKbIds = selectedKbIds
    const answer = await ask(41)
    assert.equal(answer?.content, ordinaryAnswer)
    assert.deepEqual(answer?.sources, [source])
    assert.deepEqual(fixture.messages.at(-1).sources, [source])
  }
  assert.equal(fixture.calls.length, 3)

  fixture.session.id = 42
  await assert.rejects(ask(42), /缺少授权/)
  await assert.rejects(async () => {
    for await (const event of fixture.service.streamMessage(42, 8, undefined, {
      content: '你好', learningMode: 'socratic_guidance',
    })) assert.notEqual(event.type, 'completed', '缺批准时不能用普通问候完成登记会话')
  }, /缺少授权/)
  fixture.session.selectedKbIds = '[12]'
  await assert.rejects(ask(42), /缺少授权/)
  assert.equal(fixture.calls.length, 3, '登记者缺批准或换教材时，普通模型也不能接管')
  assert.deepEqual(reportCalls, [41, 41, 41])
})

test('学习模式的可用性与检索读取相同的已授权文档版本', async () => {
  const fixture = createFixture(true)
  const snapshot = new Map([[21, { versionId: 7, knowledgeBaseId: 11 }]])
  const chunk = { chunkId: 31, documentId: 21, documentVersionId: 7, knowledgeBaseId: 11,
    content: '用于学习回合的合成内容', score: 0 }
  const reads: string[] = []
  const service = fixture.service as any
  service.retrieval.captureReadSnapshot = async (ids: number[], docs: number[]) => {
    assert.deepEqual([ids, docs], [[11], [21]])
    reads.push('snapshot')
    return snapshot
  }
  service.embedder.areKnowledgeBasesReady = async (ids: number[], pinned: unknown) => {
    assert.deepEqual(ids, [11])
    assert.equal(pinned, snapshot)
    reads.push('ready')
    return true
  }
  service.retrieval.retrieve = async (_query: string, ids: number[], _limit: number, docs: number[], _scope: unknown, pinned: unknown) => {
    assert.deepEqual([ids, docs], [[11], [21]])
    assert.equal(pinned, snapshot)
    reads.push('retrieve')
    return [chunk]
  }
  await fixture.service.sendMessage(41, 8, { content: '请讲本节的运算法则。', learningMode: 'socratic_guidance', learningTarget: '认识等式' })
  const saved = fixture.messages.at(-1)
  assert.deepEqual(reads, ['snapshot', 'ready', 'retrieve'])
  assert.deepEqual(saved.textbookRetrievalTrace, { version: 1, kbIds: [11], mode: 'versioned', attempts: 1,
    lastCandidates: [{ kbId: 11, documentId: 21, versionId: 7, chunkId: 31, pageStart: null, pageEnd: null }],
    candidateCount: 1, resolvedSourceCount: 0, verifiedPageCount: null, topScore: 0, sourceCount: 0, reason: 'sources_unresolved' })
  assert.deepEqual(saved.sources, [])
})

test('未选书和原选书已失权都不读取教材，私有回执区分原因', async () => {
  for (const revoked of [false, true]) {
    const fixture = createFixture(revoked)
    ;(fixture.service as any).filterAccessibleKbIds = async () => []
    await fixture.service.sendMessage(41, 8, { content: '说明等量关系。' })
    const trace = fixture.messages.at(-1).textbookRetrievalTrace
    assert.deepEqual(trace.kbIds, [])
    assert.equal(trace.attempts, 0)
    assert.equal(trace.candidateCount, null)
    assert.equal(trace.sourceCount, 0)
    assert.equal(trace.reason, revoked ? 'access_denied' : 'not_selected')
  }
})

test('教材未就绪时，非流式和流式都说明原因，只记录本轮读数且不再调用模型', async () => {
  const fixture = createFixture(true)
  let reads = 0
  ;(fixture.service as any).retrieval.readConversationContext = async () => {
    reads++
    return { background: '合成材料', chunks: [], textbookRead: { mode: 'versioned', failure: 'not_ready' } }
  }
  const dto = { content: '讲一讲所选教材的第一单元。' }
  const expectedNotice = '这本教材还在准备中，本次回答没有引用教材。'
  const first = await fixture.service.sendMessage(41, 8, dto)
  assert.equal(first.content, expectedNotice)
  const deltas: string[] = []
  for await (const event of fixture.service.streamMessage(41, 8, undefined, dto)) {
    if (event.type === 'text_delta') deltas.push(event.text)
  }
  assert.deepEqual(deltas, [expectedNotice])
  assert.equal(reads, 2)
  assert.equal(fixture.calls.length, 0)
  for (const message of fixture.messages.filter(row => row.role === 'assistant')) {
    assert.deepEqual(message.textbookRetrievalTrace, { version: 1, kbIds: [11], mode: 'versioned', attempts: 1,
      candidateCount: null, resolvedSourceCount: null, verifiedPageCount: null, topScore: null, sourceCount: 0, reason: 'not_ready' })
  }
})

test('普通选书问答保存实际引用的同版 PDF 原页，不保存与正文物理页冲突的来源', async () => {
  const f = createFixture(true)
  const candidates = [33, 10, 12].map((pageStart, index) => ({
    citationLabel: `S${index + 1}`, knowledgeBaseId: 11, knowledgeBaseName: '合成数学',
    documentId: 21, documentVersionId: 7, documentVersionRef: 'document-version:21:1',
    chunkId: 50 + index, documentName: '合成教材.pdf', fileType: 'Application/PDF', fileHash: 'f'.repeat(64),
    pageStart, pageEnd: pageStart, snippet: `第${pageStart}页正文`,
  }))
  const citationService = new SourceCitationService(f.prisma)
  ;(f.service as any).sourceCitations = {
    resolve: async () => candidates,
    selectForAnswer: citationService.selectForAnswer.bind(citationService),
  }
  ;(f.service as any).retrieval.readConversationContext = async () => ({
    background: '合成教材', chunks: candidates.map(source => ({ ...source, content: source.snippet })),
  })
  const ask = async (dto: { content: string }) => {
    for await (const event of f.service.streamMessage(41, 8, undefined, dto)) {
      if (event.type === 'completed') return event
    }
  }

  f.setModelReply('性质见 PDF 物理页第 10 页，判定见 PDF 物理第 12 页。[S1]')
  const stale = await ask({ content: '请说明菱形的性质和判定。' })
  assert.deepEqual(stale?.sources, [])
  assert.deepEqual(f.messages.at(-1).sources, [])
  assert.deepEqual(f.messages.at(-1).textbookRetrievalTrace, {
    version: 1, kbIds: [11], mode: 'versioned', attempts: 1, candidateCount: 3, resolvedSourceCount: 3,
    lastCandidates: candidates.map(src => ({ kbId: 11, documentId: 21, versionId: 7, chunkId: src.chunkId, pageStart: src.pageStart, pageEnd: src.pageEnd })),
    verifiedPageCount: null, topScore: null, sourceCount: 0, reason: 'sources_filtered',
  })
  assert.match(f.calls.at(-1)?.options.conversationBackground || '', /实际由本轮片段支持的结论后标注对应编号/)

  f.setModelReply('性质见 PDF 第 10 页 [S2]，判定见 PDF 第 12 页 [S3]。')
  const matched = await ask({ content: '请给两条结论各自的教材依据。' })
  assert.deepEqual(matched?.sources, candidates.slice(1))
  assert.deepEqual(f.messages.at(-1).sources, candidates.slice(1))
})

test('八上英语首问有依据，教材外追问附带旁支编号时完成帧与重读都只保留首问来源', async () => {
  const f = createFixture(true)
  const citations = new SourceCitationService(f.prisma)
  const pages = [10, 11, 112].map((page, index) => ({
    citationLabel: `S${index + 1}`, knowledgeBaseId: 11, knowledgeBaseName: '合成八上英语',
    documentId: 21, documentVersionId: 7, chunkId: 51 + index, documentName: '合成教材.pdf',
    fileType: 'pdf', fileHash: 'a'.repeat(64), pageStart: page, pageEnd: page,
    snippet: ['Unit 1 A Fresh Start', 'We practice calligraphy.', 'Listening Scripts'][index],
  }))
  citations.resolve = async () => pages
  Object.assign(f.service, { sourceCitations: citations })
  ;(f.service as any).retrieval.readConversationContext = async () => ({
    background: '合成英语', chunks: pages.map(source => ({ ...source, content: source.snippet })),
  })
  const ask = async (content: string, reply: string) => {
    f.setModelReply(reply)
    for await (const event of f.service.streamMessage(41, 8, undefined, { content })) {
      if (event.type === 'completed') return event
    }
    assert.fail('问答应完成')
  }
  const first = await ask('只看这册八上英语，Unit 1 的英文题目是什么？请举一个这个单元提到的休闲活动。',
    '英文标题是 A Fresh Start [S1]，活动是练书法 [S2]。')
  assert.deepEqual(first.sources, pages.slice(0, 2))
  const follow = await ask('教材有没有给出火星第一个游乐场的开园日期？',
    '没有。\n\n本单元介绍了休闲活动 [S1][S3]，比如练书法 [S2]。\n\n“火星第一个游乐场”不在教材内容里。')
  assert.match(follow.content, /没有。/)
  assert.deepEqual(follow.sources, [])
  const absent = await ask('教材有没有给出火星第一个游乐场的开园日期？',
    '没有。这册八上英语教材里没有出现“火星上的游乐场”这类内容，更没有开园日期。第一单元介绍了休闲活动 [S1][S2]。这个问题在教材范围内没有答案。')
  assert.match(absent.content, /教材里没有出现/)
  assert.deepEqual(absent.sources, [])
  const saved = (await new StudentChatSessionService(f.prisma, {} as any).listMessages(41, 8))
    .filter(message => message.role === 'assistant')
  assert.deepEqual(saved.map(m => [m.content, m.sources]), [[first.content, first.sources], [follow.content, []], [absent.content, []]])
})

test('八上英语原追问只从正文写出有依据的同版页，流式到刷新均一致', async () => {
  const fixture = createFixture(true)
  const citationService = new SourceCitationService(fixture.prisma)
  const candidates = [
    [10, 'Unit 1 A Fresh Start. Section A.', 'Unit 1 A Fresh Start'],
    [11, 'Unit 1. We practice calligraphy in our free time.', 'Unit 1 A Fresh Start'],
    [18, 'Unit 8 A Different Topic. A lesson about cloud formations.', 'Unit 8 A Different Topic'],
    [19, 'Section B. A class project about the weather forecast.', 'Unit 1 A Fresh Start'],
  ].map(([page, snippet, chapter], index) => ({
    citationLabel: `S${index + 1}`, knowledgeBaseId: 11, knowledgeBaseName: '合成八上英语',
    documentId: 21, documentVersionId: 7, documentVersionRef: 'document-version:21:1',
    chunkId: 51 + index, documentName: '合成八上英语.pdf', fileType: 'application/pdf',
    fileHash: 'a'.repeat(64), pageStart: Number(page), pageEnd: Number(page), snippet: String(snippet), chapter: String(chapter),
  }))
  Object.assign(fixture.prisma, {
    documentOutlineVersion: { findMany: async () => [] },
    documentVersionChunk: { findFirst: async ({ where }) => {
      const source = candidates.find(candidate => candidate.chunkId === where.id
        && candidate.documentVersionId === where.documentVersionId
        && candidate.fileHash === where.documentVersion.sourceFileHash)
      return source ? { blockIdRange: { blockIndices: [source.chunkId] } } : null
    } },
    documentVersionBlock: { findMany: async ({ where }) => candidates
      .filter(source => where.blockIndex.in.includes(source.chunkId))
      .map(source => ({ content: source.snippet, source: { pageNumber: source.pageStart } })) },
  })
  let resolved = candidates
  fixture.session.subject = '英语'
  fixture.session.grade = '八年级'
  citationService.resolve = async () => resolved
  Object.assign(fixture.service, { sourceCitations: citationService })
  ;(fixture.service as any).retrieval.readConversationContext = async () => ({
    background: '合成单元正文',
    chunks: resolved.map(source => ({ ...source, chapterPath: source.chapter, content: source.snippet })),
  })
  const firstQuestion = '按目前选的八上英语教材，第一单元英文标题是什么？举一个本单元的活动。'
  const sourceQuestion = '刚才提到的第一单元标题和练书法，这两个信息能在本册哪一页找到？请给可点开的同版 PDF 原页，找不到就直接说。'
  const shortQuestion = '请给出刚才标题和活动的可点开的同版教材原页。'
  const ask = async (content: string) => {
    const deltas: string[] = []
    for await (const event of fixture.service.streamMessage(41, 8, undefined, { content })) {
      if (event.type === 'text_delta') deltas.push(event.text)
      if (event.type === 'completed') return { ...event, deltas }
    }
    assert.fail('受控问答应正常完成')
  }
  fixture.setModelReply('标题是 A Fresh Start [S1]，活动是练书法（practice calligraphy）[S2]。')
  const first = await ask(firstQuestion)
  assert.match(first.content, /A Fresh Start/)
  assert.deepEqual(first.sources, candidates.slice(0, 2))
  assert.ok(first.deltas.length > 1, '普通解释继续即时流式')

  const priorTurn = fixture.messages.slice()
  const restorePriorTurn = () => { fixture.messages.splice(0, fixture.messages.length, ...priorTurn) }
  fixture.setModelReply('我无法提供可点击的链接。标题在第 9 页，活动见教材原文。[S3]')
  const callsBeforeFollowUp = fixture.calls.length
  const followUp = await ask(sourceQuestion)
  assert.equal(fixture.calls.length, callsBeforeFollowUp, '纯原页请求不把模型草稿发到学生端')
  assert.deepEqual(followUp.sources.map(source => source.pageStart), [10, 11])
  assert.deepEqual(followUp.deltas, [followUp.content])
  assert.doesNotMatch(followUp.deltas.join(''), /无法提供|第\s*(?:9|18|19)\s*页/)
  assert.match(followUp.content, /第\s*10\s*页/)
  assert.match(followUp.content, /第\s*11\s*页/)
  const restored = (await new StudentChatSessionService(fixture.prisma, {} as any).listMessages(41, 8))
    .filter(message => message.role === 'assistant').at(-1)
  assert.deepEqual([restored?.content, restored?.sources], [followUp.content, followUp.sources])

  restorePriorTurn()
  const nonStreaming = await fixture.service.sendMessage(41, 8, { content: sourceQuestion })
  assert.deepEqual([nonStreaming.content, nonStreaming.sources], [followUp.content, followUp.sources])

  restorePriorTurn()
  const shorthand = await ask(shortQuestion)
  assert.deepEqual(shorthand.sources.map(source => source.pageStart), [10, 11])
  restorePriorTurn()
  const natural = await ask('能发一下刚才那两处的同版教材原页吗？我想直接点开。')
  assert.deepEqual(natural.sources.map(source => source.pageStart), [10, 11])
  restorePriorTurn()
  const asksForPages = await ask('请说明刚才的标题和活动在哪一页？请提供同版可点开的教材原页，找不到就说明。')
  assert.deepEqual(asksForPages.sources.map(source => source.pageStart), [10, 11])
  assert.deepEqual(asksForPages.deltas, [asksForPages.content], '说明页码和无依据提示仍是纯原页请求')

  for (const sources of [
    candidates.slice(2),
    [candidates[0], candidates[3]],
    [candidates[0], { ...candidates[1], documentVersionId: 8, fileHash: 'b'.repeat(64) }],
    [],
  ]) {
    restorePriorTurn()
    resolved = sources
    fixture.setModelReply('教材片段见 [S3][S4]。')
    const unsupported = await ask(sourceQuestion)
    assert.deepEqual(unsupported.sources, [])
    assert.deepEqual(unsupported.deltas, [unsupported.content])
    assert.match(unsupported.content, /核验/)
  }
  assert.equal(fixture.calls.length, callsBeforeFollowUp)

  restorePriorTurn()
  resolved = candidates
  fixture.setModelReply('第一单元的英文标题是 A Fresh Start。')
  const mixed = await ask('请给出同版教材可点开的原页并说明第一单元的英文标题是什么。')
  assert.match(mixed.content, /英文标题是 A Fresh Start/)
  assert.ok(mixed.deltas.length > 1, '包含解释的新问题保留普通流式')

  restorePriorTurn()
  const explanationQuestion = '给我解释一下第一单元标题和练书法的意思，并附上可点开的同版教材原页'
  const explanation = 'A Fresh Start 表示重新开始。[S1] 练书法是练习有章法地写汉字。[S2]'
  fixture.setModelReply(explanation)
  const explained = await ask(explanationQuestion)
  assert.equal(explained.content, explanation, '混合请求必须保留教学解释')
  assert.ok(explained.deltas.length > 1, '教学解释从首段开始按普通问答流式显示')
  assert.deepEqual(explained.sources.map(source => source.pageStart), [10, 11])
  const explainedOnReload = (await new StudentChatSessionService(fixture.prisma, {} as any).listMessages(41, 8))
    .filter(message => message.role === 'assistant').at(-1)
  assert.deepEqual([explainedOnReload?.content, explainedOnReload?.sources], [explained.content, explained.sources])

  restorePriorTurn()
  const explainedWithoutStream = await fixture.service.sendMessage(41, 8, { content: explanationQuestion })
  assert.deepEqual([explainedWithoutStream.content, explainedWithoutStream.sources], [explained.content, explained.sources])

  restorePriorTurn()
  fixture.setModelReply('请说明你要查看第二单元的哪一段。')
  const otherPages = await ask('请给出 Unit 2 可点开的同版教材原页。')
  assert.match(otherPages.content, /第二单元/)
  assert.ok(otherPages.deltas.length > 1, '其他原页需求继续沿原问答路径')
})

test('only Markdown evidence keeps both title-and-example response paths on the ordinary model', async (t) => {
  const question = '第一单元的英文标题是什么？举一个本单元的活动。'
  const answer = '标题是 A Fresh Start，本单元有唱歌活动。[S1]'
  const chunk = { chunkId: 51, documentId: 21, knowledgeBaseId: 11, fileName: 'synthetic.md',
    content: '# Unit 1 A Fresh Start\nStudents sing songs after school.', score: 1 }
  const source = { citationLabel: 'S1', chunkId: chunk.chunkId, documentId: chunk.documentId,
    knowledgeBaseId: chunk.knowledgeBaseId, knowledgeBaseName: '合成教材', documentName: chunk.fileName,
    fileType: 'text/markdown', fileHash: 'a'.repeat(64), snippet: chunk.content }
  for (const kind of ['stream', 'record'] as const) await t.test(kind, async () => {
    const fixture = createFixture(true)
    fixture.session.subject = '英语'
    fixture.setModelReply(answer)
    Object.assign(fixture.service, { sourceCitations: {
      resolve: async () => [source],
      prepareUnitExamplePages: async () => ({ chunks: [], sources: [] }),
      selectForAnswer: () => [source],
    } })
    ;(fixture.service as any).retrieval.readConversationContext = async () => ({ background: '合成 Markdown 教材', chunks: [chunk] })
    if (kind === 'stream') {
      const deltas: string[] = []
      for await (const event of fixture.service.streamMessage(41, 8, undefined, { content: question })) {
        if (event.type === 'text_delta') deltas.push(event.text)
        if (event.type === 'completed') assert.deepEqual(event.sources, [source])
      }
      assert.equal(deltas.join(''), answer)
      assert.ok(deltas.length > 1)
    } else {
      const result = await fixture.service.sendMessage(41, 8, { content: question })
      assert.deepEqual([result.content, result.sources], [answer, [source]])
    }
    assert.deepEqual(fixture.calls.map(call => [call.kind, call.chunks]), [[kind, [chunk]]])
  })
})

test('legacy PDF text answers normally but cannot prove a same-version original page', async (t) => {
  const question = '第一单元的英文标题是什么？举一个本单元的活动。'
  const answer = '标题是 A Fresh Start，活动是练书法。[S1]'
  const followUp = '刚才的单元标题和练书法分别在哪一页？请给可点开的同版 PDF 原页。'
  const document = { id: 21, knowledgeBaseId: 11, fileName: 'legacy-synthetic.pdf', fileType: 'pdf',
    fileHash: 'a'.repeat(64), knowledgeBase: { name: '合成旧教材' } }
  const content = 'UNIT\n1 A Fresh Start\nWe practice calligraphy after school.'
  const metadata = { chapterPath: 'Unit 1 A Fresh Start', pageStart: 7, pageEnd: 7 }
  const chunk = { chunkId: 51, documentId: document.id, knowledgeBaseId: document.knowledgeBaseId,
    fileName: document.fileName, score: 1, content, ...metadata }

  for (const kind of ['stream', 'record'] as const) await t.test(kind, async () => {
    const fixture = createFixture(true)
    fixture.session.subject = '英语'
    fixture.setModelReply(answer)
    Object.assign(fixture.prisma, {
      knowledgeChunk: { findMany: async () => [{ id: chunk.chunkId, documentId: document.id, document, content, metadata }] },
      knowledgeDocument: { findMany: async () => [document] },
      documentOutline: { findMany: async () => [] },
    })
    Object.assign(fixture.service, { sourceCitations: new SourceCitationService(fixture.prisma) })
    ;(fixture.service as any).retrieval.readConversationContext = async () => ({ background: '合成旧版 PDF 正文', chunks: [chunk] })

    const ask = async (content: string) => {
      if (kind === 'record') return fixture.service.sendMessage(41, 8, { content })
      const deltas: string[] = []
      for await (const event of fixture.service.streamMessage(41, 8, undefined, { content })) {
        if (event.type === 'text_delta') deltas.push(event.text)
        if (event.type === 'completed') return { ...event, deltas }
      }
      assert.fail('应完成回答')
    }
    const first = await ask(question)
    assert.equal(first.content, answer)
    if ('deltas' in first) assert.ok(Array.isArray(first.deltas) && first.deltas.length > 1)
    assert.deepEqual(fixture.calls.map(call => [call.kind, call.chunks]), [[kind, [chunk]]])
    assert.deepEqual(first.sources.map(source => [source.chunkId, source.documentVersionId, source.verifiedPdfPage]),
      [[chunk.chunkId, undefined, undefined]])

    const last = await ask(followUp)
    assert.match(last.content, /未能核验支持本次请求的同版教材原页/)
    assert.deepEqual(last.sources, [])
    assert.equal(fixture.calls.length, 1)
    const saved = (await new StudentChatSessionService(fixture.prisma, {} as any).listMessages(41, 8))
      .filter(message => message.role === 'assistant')
    assert.deepEqual(saved.map(message => [message.content, message.sources]),
      [[first.content, first.sources], [last.content, last.sources]])
  })
})

test('同版正文即使无法定位页码也送到普通教练，只有已核实原页才编号和保存', async t => {
  const question = '只按我选的八上英语教材，第一单元的英文标题是什么？请举出本单元教材里的一种休闲活动。'
  const identity = { knowledgeBaseId: 11, documentId: 21, documentVersionId: 7, fileName: 'synthetic.pdf', score: 1 }
  const opening = { ...identity, chunkId: 51, content: 'Unit 1 A Fresh Start', citationUnavailable: true as const }
  const activity = { ...identity, chunkId: 52, content: 'We practice calligraphy after school.', pageStart: 12, pageEnd: 12 }
  const source = { ...identity, chunkId: 52, citationLabel: 'S1', documentName: identity.fileName, knowledgeBaseName: '合成教材',
    fileType: 'pdf', fileHash: 'a'.repeat(64), pageStart: 12, pageEnd: 12, snippet: activity.content }
  for (const stream of [false, true]) for (const hasPage of [false, true]) {
    await t.test(`${stream ? '流式补查' : '非流式'} / ${hasPage ? '部分可引用' : '无可引用页'}`, async () => {
      const f = createFixture(true)
      let reports = 0
      if (stream) Object.assign(f.service, { reportTool: { route: async () => { reports++; return null } } })
      const sources = hasPage ? [source] : []
      const answer = hasPage ? '标题是 A Fresh Start，活动是练书法 [S1]。' : '标题是 A Fresh Start，未核实活动。'
      const retrieval = (f.service as any).retrieval
      retrieval.readConversationContext = async () => ({ background: '合成教材', chunks: stream ? [] : [activity] })
      retrieval.retrieve = async () => [activity]
      const citations = new SourceCitationService(f.prisma)
      citations.resolve = async chunks => chunks.length ? [source] : []
      citations.prepareUnitExamplePages = async () => ({ chunks: hasPage ? [activity, opening] : [opening], sources })
      Object.assign(f.service, { sourceCitations: citations })
      const requests: ChatCompletionRequest[] = []
      const llm = new LlmService(f.prisma, {} as any, {
        async complete(request) { requests.push(request); return { content: answer } },
        async *stream(request) { requests.push(request); yield { content: answer } },
      })
      f.llm.answerWithModel = (q, chunks, _, options) => llm.answerWithGatewayModel(q, chunks, 'fixture', 256, options)
      f.llm.answerWithModelStream = (q, chunks, _, options) => llm.answerWithGatewayModelStream(q, chunks, 'fixture', 256, options)
      if (stream) {
        const events: any[] = []
        for await (const event of f.service.streamMessage(41, 8, undefined, { content: question })) events.push(event)
        assert.equal(reports, 0, '明确的单册学习无需先调用报告意图模型')
        assert.equal(events.at(-1).type, 'completed')
        assert.equal(events.filter(event => event.type === 'text_delta').map(event => event.text).join(''), answer)
        assert.deepEqual(events.at(-1).sources, sources)
      } else {
        const result = await f.service.sendMessage(41, 8, { content: question })
        assert.deepEqual([result.content, result.sources], [answer, sources])
      }
      assert.equal(requests.length, 1)
      const prompt = String(requests[0].messages[0].content)
      assert.match(prompt, /Unit 1 A Fresh Start/)
      assert.equal(prompt.includes(activity.content), hasPage)
      assert.deepEqual(prompt.match(/\[S\d+\] \[文档:/g) ?? [], hasPage ? ['[S1] [文档:'] : [])
      assert.equal(prompt.includes('PDF 第 12 页'), hasPage)
      const saved = (await new StudentChatSessionService(f.prisma, {} as any).listMessages(41, 8)).at(-1)
      assert.deepEqual([saved?.content, saved?.sources], [answer, sources])
    })
  }
})

test('八上英语纯原页追问用匹配同版正文物理页，摘要或歧义时保留零引用', async (t) => {
  const identity = { knowledgeBaseId: 11, documentId: 21, documentVersionId: 7 }
  const digest = 'a'.repeat(64)
  const chapter = 'Unit 1 A Fresh Start'
  const sourceQuestion = '刚才提到的第一单元标题和练书法，这两个信息能在本册哪一页找到？请给可点开的同版 PDF 原页，找不到就直接说。'
  for (const [name, activityPages, expectedPages, generated, singlePage, repeatedActivity, pageText] of [
    ['only the physical heading and activity pages', [12], [10, 12], false, false],
    ['activity spans two physical pages', [11, 12], [], false, false],
    ['activity page outside the original chunk', [13], [], false, false],
    ['generated summary in a multi-page chunk is not original page evidence', [12], [], true, false],
    ['single-page chunk with original text is verified', [11], [10, 11], false, true],
    ['single-page chunk with only a generated summary is refused', [11], [], true, true],
    ['two independently supported activity pages select one exact occurrence', [12], [10, 12], false, false, true],
    ['PDF heading keeps a line break between the unit label and its number', [12], [10, 12], false, false, false,
      { title: 'ＵＮＩＴ \r\n　１ A Fresh Start\nSection A' }],
    ['generic reading instructions are not a leisure activity', [12], [], false, false, false,
      { activity: 'Read the instructions carefully before you start.' }],
    ['a neighboring unit marked on the original page overrides the stale chapter path', [12], [], false, false, false,
      { activity: 'UNIT\n2 Another Chapter\nThe class practises calligraphy every week.' }],
    ['a genuine reading activity is still valid', [12], [], false, false, false,
      { activity: 'We read adventure books after school.', firstPages: [10, 12], example: '读冒险故事' }],
    ['an independently verified activity beyond the usual verbs is still valid', [12], [], false, false, false,
      { activity: 'Students sing songs after school.', firstPages: [10, 12], example: '唱歌' }],
  ] as const) await t.test(name, async () => {
    const title = pageText?.title ?? chapter + '. Section A.'
    const activity = pageText?.activity ?? 'Unit 1. We practice calligraphy in our free time.'
    const fixture = createFixture(true)
    fixture.session.subject = '英语'
    fixture.session.grade = '八年级'
    const raw = [
      { id: 51, content: title, metadata: { chapterPath: chapter, pageStart: 10, pageEnd: 10 }, blockIdRange: { blockIndices: [20] } },
      { id: 52, content: activity, metadata: { chapterPath: chapter, pageStart: 11, pageEnd: singlePage ? 11 : 12 },
        blockIdRange: { blockIndices: singlePage ? [22] : [21, 22] } },
    ]
    const blocks = [
      { blockIndex: 20, content: title, source: { pageNumber: 10 } },
      { blockIndex: 21, content: 'This page has an unrelated activity.', source: { pageNumber: 11 } },
      { blockIndex: 22, content: activity, source: { sourcePages: activityPages, ...(generated ? { contentRole: 'knowledge_point_ai_summary' } : {}) } },
    ]
    if (repeatedActivity) {
      raw.push({ id: 53, content: activity, metadata: { chapterPath: chapter, pageStart: 14, pageEnd: 14 }, blockIdRange: { blockIndices: [23] } })
      blocks.push({ blockIndex: 23, content: activity, source: { pageNumber: 14 } })
    }
    const chunks = raw.map(row => ({ ...identity, chunkId: row.id, fileName: 'synthetic.pdf', score: 1, content: row.content, ...row.metadata }))
    Object.assign(fixture.prisma, {
      knowledgeDocumentVersion: { findFirst: async () => ({ ...identity, id: 7, versionRef: 'document-version:21:1',
        sourceFileType: 'application/pdf', sourceFileHash: digest, sourceFileNameSnapshot: 'synthetic.pdf',
        document: { id: 21, knowledgeBaseId: 11, knowledgeBase: { id: 11, name: '合成教材' } } }) },
      documentVersionChunk: {
        findMany: async () => raw,
        findFirst: async ({ where: { id, ...scope } }) => {
          assert.deepEqual(scope, { documentVersionId: 7,
            documentVersion: { documentId: 21, status: 'ready', sourceFileHash: digest, document: { knowledgeBaseId: 11 } } })
          return raw.find(row => row.id === id) ?? null
        },
      },
      documentOutlineVersion: { findMany: async () => [] },
      documentVersionBlock: { findMany: async ({ where }) => where.blockIndex?.in
        ? blocks.filter(block => where.blockIndex.in.includes(block.blockIndex)) : blocks },
    })
    Object.assign(fixture.service, { sourceCitations: new SourceCitationService(fixture.prisma) })
    ;(fixture.service as any).retrieval.readConversationContext = async () => ({ background: '合成同版正文', chunks })
    const ask = async (content: string) => {
      const deltas: string[] = []
      for await (const event of fixture.service.streamMessage(41, 8, undefined, { content })) {
        if (event.type === 'text_delta') deltas.push(event.text)
        if (event.type === 'completed') return { ...event, deltas }
      }
      assert.fail('同版原页提问应完成')
    }
    fixture.setModelReply(`标题是 A Fresh Start [S1]，活动是${pageText?.example ?? '练书法'} [S2]。`)
    const first = await ask('只按选中的八上英语教材，第一单元的英文标题是什么？请举出本单元教材里的一种休闲活动。')
    const verifiedActivity = expectedPages.length > 0 || Boolean(pageText?.firstPages)
    assert.equal(fixture.calls.at(-1)?.chunks.some(chunk => (chunk as { content: string }).content.includes(activity)),
      verifiedActivity, '只有合格活动原文才进入模型输入')
    if (expectedPages.length) {
      assert.deepEqual(first.sources.map(source => [source.pageStart, source.pageEnd]), expectedPages.map(page => [page, page]))
      assert.ok(first.deltas.length > 1, '首问的讲解保持正常流式')
    } else {
      assert.deepEqual(first.sources.map(source => source.pageStart), pageText?.firstPages ?? [10])
    }
    const callsBefore = fixture.calls.length
    const result = await ask(sourceQuestion)
    assert.equal(fixture.calls.length, callsBefore)
    assert.deepEqual(result.sources.map(source => source.pageStart), expectedPages)
    const trace = fixture.messages.at(-1).textbookRetrievalTrace
    assert.equal(trace.verifiedPageCount, expectedPages.length)
    assert.equal(trace.sourceCount, expectedPages.length)
    assert.equal(trace.reason, expectedPages.length ? null : 'original_page_unverified')
    assert.ok(result.sources.every(source => source.pageStart === source.pageEnd && source.fileHash === digest && source.documentVersionId === 7))
    assert.deepEqual(result.deltas, [result.content])
    if (!expectedPages.length) assert.match(result.content, /未能核验/)
    else {
      assert.ok(result.content.includes(`单元标题见 PDF 物理第 ${expectedPages[0]} 页`))
      assert.ok(result.content.includes(`该活动见 PDF 物理第 ${expectedPages[1]} 页`))
    }
    const saved = (await new StudentChatSessionService(fixture.prisma, {} as any).listMessages(41, 8))
      .filter(message => message.role === 'assistant').at(-1)
    assert.deepEqual([saved?.content, saved?.sources], [result.content, result.sources])
    assert.equal('textbookRetrievalTrace' in saved!, false)
  })
})

type HeadingEvidence = 'outline' | 'property-page' | 'ambiguous' | 'exercise-only' | 'inline-before-theorem'

function theoremFixture(headingEvidence: HeadingEvidence, propertyContent?: string) {
  const f = createFixture(true)
  const document = {
    id: 90120, knowledgeBaseId: 11, fileName: '【教材】八年级下册数学合成.pdf',
    fileType: 'application/pdf', fileHash: 'd'.repeat(64), qualityStatus: 2,
    knowledgeBase: { id: 11, name: '合成数学' }, _count: { chunks: 4 },
  }
  const pages = [
    { pageNumber: 10, content: propertyContent ?? [
      ...(headingEvidence === 'exercise-only' || headingEvidence === 'inline-before-theorem' ? [] : ['6.1 菱形的性质与判定']),
      ...(headingEvidence === 'ambiguous' ? ['6.2 矩形的性质与判定'] : []),
      '菱形是平行四边形，其对角线互相平分。',
      headingEvidence === 'inline-before-theorem' ? '6.1 菱形的性质与判定 定理 菱形的对角线互相垂直。' : '定理 菱形的对角线互相垂直。',
      ...(headingEvidence === 'exercise-only' ? ['随堂练习', '6.1 菱形的性质与判定'] : []),
    ].join('\n') },
    { pageNumber: 12, content: '判定定理 对角线互相垂直的平行四边形是菱形。' },
    { pageNumber: 13, content: '随堂练习：用菱形的性质与判定解释对角线是否垂直。' },
    { pageNumber: 33, content: '第六章复习：菱形，两条对角线，性质和判定。' },
  ].map((page, index) => ({ ...page, id: index + 1, documentId: document.id, contentType: 'PAGE', sortOrder: index }))
  const outlines = [{
    documentId: document.id, chapterLabel: '第六章', chapterTitle: '特殊平行四边形', pageStart: 9, pageEnd: 32,
    sections: [
      { sectionTitle: '菱形的性质与判定', sectionCode: '6-1', sectionNo: '6.1', pageNumber: headingEvidence === 'outline' ? 10 : undefined },
      { sectionTitle: '矩形的性质与判定', sectionCode: '6-2', sectionNo: '6.2', pageNumber: 14 },
    ],
  }]
  let selectedDocument = document
  let genericChunkReads = 0
  f.prisma.knowledgeDocument.findMany = async () => [selectedDocument]
  f.prisma.knowledgeDocument.findUnique = async () => selectedDocument
  f.prisma.knowledgeBase.findUnique = async () => document.knowledgeBase
  f.prisma.documentContent = { findMany: async ({ where }: any) => {
    if (where.documentId !== selectedDocument.id || where.document?.fileHash !== selectedDocument.fileHash) return []
    return pages.filter(page => page.pageNumber >= where.pageNumber.gte
      && (where.pageNumber.lte === undefined || page.pageNumber <= where.pageNumber.lte))
  } }
  f.prisma.documentOutline = { findMany: async () => outlines }
  f.prisma.knowledgeChunk = { findMany: async ({ where }: any) => {
    if (where.id?.in?.length === 0) return []
    genericChunkReads += 1
    return pages.slice(2).map(page => ({ ...page, document, chunkIndex: page.sortOrder, metadata: { pageStart: page.pageNumber } }))
  } }
  const retrieval = new RetrievalService(f.prisma, {
    isLexicalMode: () => true, areKnowledgeBasesReady: async () => true,
  } as any, { getOutline: async () => outlines } as any)
  Object.assign(f.service, { retrieval, conversation: new ConversationContext(f.prisma, retrieval), sourceCitations: new SourceCitationService(f.prisma) })

  const question = '按所选的八下数学教材，菱形的两条对角线有什么关系？分别说说性质和判定。'
  const followUp = '刚才这两条结论在教材哪一小节？请只给直接支持性质和判定的 PDF 原页，找不到就说明。'
  const ask = async (content: string) => {
    for await (const event of f.service.streamMessage(41, 8, undefined, { content })) {
      if (event.type === 'completed') return event
    }
    assert.fail('问答应保存并正常完成')
  }
  return {
    f, ask, question, followUp, document, pages,
    get genericChunkReads() { return genericChunkReads },
    replaceDocument() { selectedDocument = { ...document, id: 90121, fileHash: 'e'.repeat(64) } },
  }
}

async function verifyTheoremPagesWithHeading(headingEvidence: HeadingEvidence) {
  const fixture = theoremFixture(headingEvidence)
  const { f, ask, question, followUp, document, pages } = fixture
  const originals = (sources: unknown) => {
    assert.ok(Array.isArray(sources))
    return sources.map(source => [source.documentId, source.fileHash, source.chunkId, source.pageStart, source.pageEnd])
  }
  const expected = [10, 12].map(page => [document.id, document.fileHash, 0, page, page])
  f.setModelReply('菱形的对角线**互相垂直且互相平分**。对角线互相垂直的平行四边形是菱形。性质见 PDF **第 33 页**。')

  const first = await ask(question)
  assert.match(first.content, /互相垂直且互相平分/)
  assert.match(first.content, /对角线互相垂直的平行四边形是菱形/)
  assert.doesNotMatch(first.content, /第 33 页/)
  assert.match(first.content, /\*\*互相垂直且互相平分\*\*/)
  assert.deepEqual(originals(first.sources), expected)
  assert.equal(fixture.genericChunkReads, 0)
  assert.equal(f.calls.length, 1)
  assert.deepEqual(f.calls[0].chunks.map((chunk: any) => chunk.pageStart), [10, 12])
  assert.match((f.calls[0].chunks[0] as { content: string }).content, /互相平分/)

  const follow = await ask(followUp)
  assert.match(follow.content, /性质见 PDF 物理第 10 页.*\n判定见 PDF 物理第 12 页/)
  if (headingEvidence === 'outline') assert.match(follow.content, /^教材小节：菱形的性质与判定/u)
  else if (headingEvidence === 'property-page') {
    assert.match(follow.content, /^PDF 物理第 10 页的小节标题：菱形的性质与判定/u)
    assert.deepEqual(follow.sources?.map(source => source.section), ['菱形的性质与判定', undefined])
  } else {
    assert.match(follow.content, /未能核实小节/u)
    assert.doesNotMatch(follow.content, /小节标题|菱形的性质与判定|矩形的性质与判定/u)
  }
  assert.deepEqual(originals(follow.sources), expected)
  assert.equal(f.calls.length, 1, '追问原页直接使用已核实的页码')
  const restored = (await new StudentChatSessionService(f.prisma, {} as any).listMessages(41, 8))
    .filter(message => message.role === 'assistant')
  assert.deepEqual(restored.map(message => message.content), [first.content, follow.content])
  assert.deepEqual(restored.map(message => originals(message.sources)), [expected, expected])

  const [criterion] = pages.splice(1, 1)
  const missing = await ask(question)
  assert.match(missing.content, /无法|不足|没有找到|未找到/)
  assert.deepEqual(missing.sources, [])
  assert.equal(f.calls.length, 1, '缺直接定理页时不让模型用练习或复习页补证据')

  pages.splice(1, 0, criterion)
  assert.deepEqual(originals((await ask(question)).sources), expected)
  fixture.replaceDocument()
  const changed = await ask(followUp)
  assert.match(changed.content, /无法|不足|没有找到|未找到|重新/)
  assert.deepEqual(changed.sources, [], '相同课名和页码也不能把旧追问换成另一版')
  assert.equal(f.calls.length, 2)

  assert.equal(theoremPageQuestion('在《九下数学教材》中，菱形的对角线有什么性质和判定？', []), undefined)
  assert.equal(theoremPageQuestion('第九章讲的菱形对角线有什么性质和判定？', []), undefined)
  assert.equal(theoremPageQuestion('菱形有哪些性质和判定？', []), undefined)
}

test('普通数学问答先核对同版两条定理的物理页，追问和历史保留实际页码', async t => {
  await t.test('目录落在两条定理同一小节', () => verifyTheoremPagesWithHeading('outline'))
  await t.test('目录无物理起页，只报性质原页的明确小节标题', () => verifyTheoremPagesWithHeading('property-page'))
  await t.test('性质原页有冲突的小节标题，只报告已验证页码', () => verifyTheoremPagesWithHeading('ambiguous'))
  await t.test('性质原页只有练习标题，只报告已验证页码', () => verifyTheoremPagesWithHeading('exercise-only'))
  await t.test('同一行的定理前缀不能充当独立小节标题', () => verifyTheoremPagesWithHeading('inline-before-theorem'))
})

test('原问的同页证明送到模型，追问保留独立页眉与同版双页', async t => {
  for (const [heading, proof, expected, pairedHeader, label = '证明：'] of [
    ['1菱形的性质与判定', '由菱形的定义及平行四边形的性质可知，两条对角线 AC 和 BD 互相平分。', '对角线AC和BD互相平分'],
    ['1 菱形的性质与判定 3', '因为四边形 ABCD 是菱形，所以 OA=OC，OB=OD。', 'OA=OC,OB=OD'],
    ['1 菱 形 的 性 质 与 判 定', 'OM=OP，ON=OQ（菱形的两条对角线互相平分），所以两组线段相等。',
      '菱形的两条对角线互相平分', '1 菱形的性质与判定'],
    ['1 菱形的性质与判定', '菱形的两条对角线互相平分。', '菱形的两条对角线互相平分', '1 菱形的性质与判定', '补充说明：'],
  ]) await t.test(heading, async () => {
    const property = '定理 菱形的对角线互相垂直。'
    const example = '例1 这段例题不应发给模型。'
    const { f, ask, question, followUp, pages } = theoremFixture('property-page', pairedHeader
      ? [heading, label + proof, '定理 菱形的四条边都相等。', property, example].join(' ')
      : [heading, property, '证明：' + proof, example].join('\n'))
    if (pairedHeader) pages[1].content = pairedHeader + ' 观察下面的四边形。' + pages[1].content
    const requests: ChatCompletionRequest[] = []
    const llm = new LlmService(f.prisma, {} as any, {
      async complete() { assert.fail('应走流式') },
      async *stream(request) {
        requests.push(request)
        const context = String(request.messages[0].content)
        yield { content: context.includes(expected)
          ? '菱形的对角线互相垂直且互相平分 [S1]。对角线互相垂直的平行四边形是菱形 [S2]。' : '没有看到证明。' }
      },
    })
    f.llm.answerWithModelStream = (q, chunks, _, options) => llm.answerWithGatewayModelStream(q, chunks, 'fixture', 256, options)
    let reports = 0
    Object.assign(f.service, { reportTool: { route: async () => { reports++; return null } } })
    const first = await ask(question)
    assert.equal(reports, 0, '明确的单册定理学习无需先调用报告意图模型')
    const prompt = String(requests[0].messages[0].content)
    assert.ok(prompt.includes(expected), '送入模型的性质页须包含同页证明')
    assert.match(prompt, /判定定理：对角线互相垂直的平行四边形是菱形/u)
    assert.doesNotMatch(prompt, /这段例题不应发给模型|四条边都相等/u)
    if (expected.includes('=')) assert.doesNotMatch(prompt, /互相平分/u)
    assert.match(first.content, /互相平分/u)
    const follow = await ask(followUp)
    assert.equal(requests.length, 1)
    assert.match(follow.content, /第 10 页的小节标题：菱形的性质与判定/u)
    const restored = (await new StudentChatSessionService(f.prisma, {} as any).listMessages(41, 8))
      .filter(message => message.role === 'assistant')
    assert.deepEqual(restored.map(row => [row.content, row.sources]), [first, follow].map(row => [row.content, row.sources]))
    for (const row of [first, follow]) assert.deepEqual(row.sources?.map(source => source.pageStart), [10, 12])
  })
})

test('空格页眉必须双页同节，跨定理的括号依据不能来自例题、条件或其他图形', () => {
  const property = '定理 菱形的对角线互相垂直。'
  const criterion = '判定定理 对角线互相垂直的平行四边形是菱形。'
  const title = '1 菱形的性质与判定 '
  const intermediate = '定理 菱形的四条边都相等。'
  const proof = '证明：OM=OP（菱形的对角线互相平分）。'
  const find = (before: string, heading: string) => findTheoremPages([
    { pageNumber: 10, content: title + before + property },
    { pageNumber: 12, content: heading + criterion },
  ], { mode: 'answer', topic: '菱形', relation: '对角线' })![0]
  assert.equal(find(proof + intermediate, title).sectionHeading, '菱形的性质与判定')
  assert.match(find('菱形的两条对角线相互平分。' + intermediate, title).statement, /菱形的两条对角线相互平分/u)
  for (const wrong of ['', '2 菱形的性质与判定 ', '1 矩形的性质与判定 ', '目录 ' + title, title + '方法有很多。', title + '2 矩形的性质与判定 ']) {
    assert.equal(find(proof + intermediate, wrong).sectionHeading, undefined, wrong)
  }
  for (const before of [
    '已知：菱形的两条对角线互相平分。' + intermediate,
    '判断下列说法。菱形的两条对角线互相平分。' + intermediate,
    '例1 判断下列说法。菱形的性质与判定\n菱形的两条对角线互相平分。' + intermediate,
    '甲'.repeat(200) + '已知：菱形的性质与判定 菱形的两条对角线互相平分。' + intermediate,
    '例1 补充说明：菱形的两条对角线互相平分。' + intermediate,
    '补充说明：矩形的两条对角线互相平分。' + intermediate,
    '补充说明：菱形的两条对角线互相平分吗？' + intermediate,
    '补充说明：菱形的两条对角线互相平分。定理 矩形的对角线相等。',
    '例1 ' + proof + intermediate, proof + '定理 矩形的两条对角线相等。',
    '思考：OM=OP，ON=OQ（菱形的两条对角线互相平分），这样写正确吗？' + intermediate,
    '例：' + proof + intermediate,
    '设 OM=OP，ON=OQ（菱形的两条对角线互相平分），求线段的长度。' + intermediate,
    proof + '反例：' + intermediate, proof.replace('菱形', '矩形') + intermediate,
    proof.replace('菱形', '若菱形') + intermediate, proof.replace('平分', '平分吗') + intermediate,
    proof + '定理 菱形的四条边都相等。定理 菱形的对角相等。',
  ]) assert.equal(find(before, title).statement, '性质定理：菱形的对角线互相垂直。', before)
})

test('PDF 字形拆成部首角时仍提取定理，两页无独立标题则不猜小节', () => {
  const pages = [
    { pageNumber: 10, content: '1 菱 形 的 性 质 与 判 定 定 理 菱 形 的 对 ⻆ 线 互 相 垂 直 。证 明 ：由菱形的定义及平⾏四边形的性质可知，两条对⻆线 AC 和 BD 互相平分。' },
    { pageNumber: 12, content: '判 定定 理 对 ⻆ 线 互 相 垂 直的 平 ⾏ 四 边 形 是 菱 形 。' },
  ]
  const result = findTheoremPages(pages, { mode: 'answer', topic: '菱形', relation: '对角线' })
  assert.deepEqual(result?.map(item => item.page), [10, 12])
  assert.match(result![0].statement, /对角线AC和BD互相平分/u)
  assert.equal(result![0].sectionHeading, undefined)
})

test('性质定理不混入异图、假设、反问、例题或另一条定理的证明', () => {
  for (const proof of [
    '例一：求证菱形ABCD的对角线相互平分。证明：因为四边形 ABCD 是菱形，所以 OA=OC，OB=OD。',
    '证明：菱形ABCD的四条边相等，所以AB=AD，AB=AD。', '证明：菱形ABCD中OA=OC，OA=OD。',
    '证明：矩形的两条对角线 AC 和 BD 互相平分。', '证明：如果对角线互相平分，则它是平行四边形。',
    '证明：对角线 AC 和 BD 是否互相平分？', '证明：对角线 AC 和 BD 并不互相平分。',
    '已知：两条对角线互相平分。', '例1 证明：菱形的两条对角线互相平分。',
    '定理 平行四边形的两条对边相等。证明：对角线互相平分。',
    '证明：四边形 ABCD 是平行四边形，两条对角线互相平分。', '证明：矩形的性质不同。其对角线互相平分。',
    '证明：因为四边形 ABCD 是矩形，所以 OA=OC，OB=OD。', '设对角线 AC 和 BD 互相平分。',
    '证明：菱形与矩形的两条对角线都互相平分。', '证明：若四边形 ABCD 是菱形，OA=OC，OB=OD。',
  ]) {
    const result = findTheoremPages([
      { pageNumber: 10, content: '例1 对角线互相平分。定理 菱形的对角线互相垂直。' + proof },
      { pageNumber: 12, content: '判定定理 对角线互相垂直的平行四边形是菱形。' },
    ], { mode: 'answer', topic: '菱形', relation: '对角线' })
    assert.equal(result?.[0].statement, '性质定理：菱形的对角线互相垂直。', proof)
  }
})

test('原有非 PAGE 结构化数学索引继续使用已支持的检索及追问', async () => {
  const knowledgeBaseId = 11
  const documentId = 90122
  const candidate = { chunkId: 82, documentId, knowledgeBaseId, documentVersionId: 93,
    fileName: '【教材】八年级下册数学合成.pdf', content: '合成的结构化正文', score: 1, pageStart: 12 }
  const fileHash = 'f'.repeat(64)
  const document = { id: documentId, knowledgeBaseId, fileName: candidate.fileName, fileType: 'pdf', fileHash,
    _count: { chunks: 1 }, currentReadyVersionId: 93, currentReadyVersion: {
      id: 93, status: 'ready', parserVersion: 'codex-structured-textbook-rag/v3', sourceFileHash: fileHash,
      sourceFileNameSnapshot: candidate.fileName, sourceFileType: 'pdf', _count: { chunks: 1 },
    } }
  let ordinaryRetrievals = 0
  const service = new RetrievalService({
    knowledgeDocument: { findMany: async () => [document] },
    documentVersionContent: { findMany: async () => assert.fail('旧结构化索引没有 PAGE 格式') },
  } as any, { areKnowledgeBasesReady: async () => true } as any, {} as any)
  Object.assign(service, {
    readConversationBackground: async () => '合成教材背景',
    retrieve: async () => { ordinaryRetrievals += 1; return [candidate] },
  })
  const question = '菱形的两条对角线有什么关系？分别说说性质和判定。'
  const pinned = await (service as any).captureSnapshot([knowledgeBaseId], undefined, false, true)
  assert.equal(pinned.get(documentId).versionId, null)
  assert.equal(pinned.get(documentId).readyParserVersion, document.currentReadyVersion.parserVersion)
  const first = await service.readConversationContext(question, [knowledgeBaseId], [])
  const follow = await service.readConversationContext('刚才这两条结论在哪一小节？请给 PDF 原页。', [knowledgeBaseId], [
    { role: 'user', content: question }, { role: 'assistant', content: '合成答复。' },
  ])
  assert.deepEqual([first.chunks, follow.chunks], [[candidate], [candidate]])
  assert.equal(ordinaryRetrievals, 2)
})

const comparisonQuestion = '请直接在聊天框中回答这道数学题，限 160 字。甲组为 12.30、12.45、12.60 厘米，乙组为 10.20、10.50、10.80 厘米。请用一张七列 Markdown 表格对比组别、第一次、第二次、第三次、最小值、最大值、平均值，数值保留两位小数。用两条有序列表说明发现，关键词加粗，最后用一个公式表示平均值。'
const comparisonTable = [
  '| 组别 | 第一次 | 第二次 | 第三次 | 最小值 | 最大值 | 平均值 |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  '| 甲组 | 12.30 | 12.45 | 12.60 | 12.30 | 12.60 | 12.45 |',
  '| 乙组 | 10.20 | 10.50 | 10.80 | 10.20 | 10.80 | 10.50 |',
].join('\n')
const averageFormula = '$$\\bar{x}=\\frac{x_1+x_2+x_3}{3}$$'
const mistakenComparison = [
  comparisonTable, '',
  '1. 两组数据都**逐次递增**，每次增加 0.15 厘米，**极差**都是 0.30 厘米。',
  '2. 甲组每个值都比乙组对应值大 **2.10 厘米**，两组**平均值**也相差 1.95 厘米。',
  '', averageFormula,
].join('\n')

function statisticsRequest(extra: Record<string, unknown> = {}) {
  return '@calculate' + JSON.stringify({
    series: [{ name: '甲组', values: [12.3, 12.45, 12.6] }, { name: '乙组', values: [10.2, 10.5, 10.8] }],
    columns: ['min', 'max', 'mean'], table: true, places: 2, unit: '厘米', findings: true, formula: true, ...extra,
  })
}

test('计算请求绑定原式，四则、分数、比较、根式、百分比、应用题和改数不信模型心算', () => {
  for (const [question, plan, expected] of [
    ['三加四等于几？', { expressions: ['3*4'] }, '3+4 = **7**'],
    ['请问 3＋4＝6 对吗？', { compare: ['3+4', '6'] }, '7 > 6'],
    ['0.1 + 0.2', { expressions: ['0.1+0.2'] }, '**0.3**'],
    ['算一下 (18.5 - 3.5) × 4 ÷ 6。', { expressions: ['18.5-3.5'] }, '**10**'],
    ['5/6 减去 1/4 是多少？', { expressions: ['5/6-1/4'] }, '**7/12**'],
    ['7/9 和 5/6 比大小', { compare: ['7/9', '5/6'] }, '**7/9 < 5/6**'],
    ['√144 + 2³', { expressions: ['sqrt(144)+2^3'] }, '**20**'],
    ['240 元打八折，再减 15 元', { expressions: ['240*0.8-15'], unit: '元' }, '**177** 元'],
    ['有 80 人，20 人参加。求占比。', { expressions: ['20/80'], percent: true }, '**25%**'],
    ['温度从 -4.5 摄氏度到 2.75 摄氏度', { expressions: ['2.75-(-4.5)'] }, '**7.25**'],
    ['七除以零', { expressions: ['7/0'] }, '除数不能为 0'],
    ['手上有两个橘子，又得到一个，手上有几个？', { expressions: ['2+1'] }, '**3**'],
    ['二分之一加三分之一，得多少？', { expressions: ['1/2+1/3'] }, '**5/6**'],
  ] as const) {
    const raw = JSON.stringify(plan)
    const calculator = coachCalculator(question)
    const answer = calculator.render(raw)
    assert.ok(answer.includes(expected), question + ' ' + answer)
    const filter = calculator.filter()
    for (const c of '@calculate' + raw) assert.equal(filter(c), '')
    assert.equal(filter('', true), answer)
  }
})

test('兼容入口对解不等式保留代数讲解和数值核验，提示请求不添加完整解答要求', async () => {
  const content = '解不等式 2x+3>7'
  const answer = '两边同时减 3 得 $2x>4$，所以 $x>2$。'
  for (const stream of [false, true]) {
    const f = createFixture()
    f.setModelReply(answer)
    if (stream) {
      for await (const _event of f.service.streamMessage(41, 8, '测试', { content })) { /* consume */ }
    } else await f.service.sendMessage(41, 8, { content })
    assert.ok(f.messages.at(-1).content.endsWith('$x>2$'))
    assert.match(f.calls[0].options.algebraGuidance, /解不等式/)
    assert.equal(f.calls[0].options.calculationGuidance, undefined)
  }
  const hint = coachCalculator(content + '，只给我提示，不要告诉我结果。')
  assert.equal(hint.answerOptions.algebraGuidance, undefined)
  assert.doesNotMatch(hint.checkText('所以 x>2。'), /x>2/)
})

test('引用教材的兼容流仍提供计算工具，中文分数从原式核算且不把书页当作结果', async () => {
  const f = createFixture(true)
  f.setModelReply('二分之一加三分之一是七分之五。')
  let answer = ''
  for await (const event of f.service.streamMessage(41, 8, '测试', { content: '二分之一加三分之一，结果是多少？' })) {
    if (event.type === 'text_delta') answer += event.text
  }
  assert.match(f.calls[0].options.calculationGuidance, /@calculate/)
  assert.equal(answer, '(1÷2)+(1÷3) = **5/6**')
  assert.equal(f.messages.at(-1).content, answer)
  const small = createFixture(true)
  small.setModelReply('@calculate{"expressions":["2+1"]}')
  const result = await small.service.sendMessage(41, 8, { content: '手上有两个橘子，又得到一个，手上有几个？' })
  assert.match(small.calls[0].options.calculationGuidance, /@calculate/)
  assert.equal(result.content, '2+1 = **3**')
  assert.equal(coachCalculator('第一单元在第几页？', undefined, true).checkText('在第 9 页[S1]。'), '在第 9 页[S1]。')
  const explanation = '把一个整体平均分成两份，取其中一份。'
  for (const cited of [false, true]) {
    const literal = coachCalculator('二分之一是什么意思？', undefined, cited)
    assert.equal(literal.checkText(explanation), explanation)
    const checked = literal.checkText('一半就是 1 ÷ 2 = 0.6。')
    assert.ok(checked.includes('平均分成') && checked.includes('0.5') && !checked.includes('0.6'))
    assert.equal(coachCalculator('二分之一化成小数', undefined, cited).render('{"expressions":["1/2"]}'),
      '把一个整体平均分成 **2 份**，取其中的 **1 份**，就是 1/2。\n\n1÷2 = **0.5**')
    const percent = literal.render('{"expressions":["1/2"],"percent":true}')
    assert.ok(percent.includes('平均分成 **2 份**') && percent.includes('取其中的 **1 份**') && percent.includes('**50%**'))
  }
})

test('完整算式保留一元符号、根号和平方，比较不能吞掉分母或从纯文本断言大小', () => {
  for (const [question, answer] of [
    ['sqrt(144)+2', '**14**'], ['负三加四', '**1**'], ['− 3+4', '**1**'], ['八的平方是多少', '**64**'],
    ['算一下八的平方', '**64**'], ['-sqrt(144)+2', '**-10**'], ['负根号 144 加二', '**-10**'],
  ]) {
    const q = coachCalculator(question)
    assert.ok(q.hold)
    assert.ok(q.render('{"expressions":["144+2"]}').includes(answer), question)
    assert.ok(q.checkText('六十三').includes(answer), question)
  }
  const q = coachCalculator('7/9 和 5/6 比大小')
  assert.match(q.checkText('7/9 更大。'), /还没能核实/)
  const casual = coachCalculator('请比较一下 7/9 和 5/6')
  assert.ok(casual.render('{"compare":["7","5"]}').includes('7/9 < 5/6'))
  const compound = coachCalculator('1/2+1 和 2/3 比大小')
  assert.ok(compound.render('{"compare":["1/2+1","2/3"]}').includes('1/2+1 > 2/3'))
  assert.equal(q.render('{"compare":["7","5"]}'), '核算得 **7/9 < 5/6**。')
})

test('比较时核算伴随的中间式，三角形的范围既不含端点也不采信模型填写的边界', () => {
  const q = coachCalculator('如果两边分别是 3 和 4，第三边可以等于 7 吗？为什么？')
  const result = q.render('{"expressions":["3+4","4-3"],"compare":["7","3+4"]}')
  assert.equal(result, '3+4 = **7**\n\n4-3 = **1**\n\n核算得 **7 = 3+4**。')
  assert.match(q.render('{"expressions":["3+4","4/0"],"compare":["7","3+4"]}'), /还没能核实/)
  assert.match(q.render('{"triangleSide":{"sides":[3,4],"target":6}}'), /还没能核实/)
  assert.match(q.render('{"triangleSide":{"sides":[3,4],"target":7}}'), /不可以.*\n\n.*\n\n.*1 < 第三边 < 7.*共线/)
  assert.match(q.render('{"triangleSide":{"sides":[3,4],"target":7},"answer":8}'), /还没能核实/)
  assert.match(q.render('{"triangleSide":{"sides":[3,4],"target":7,"relation":"<"}}'), /还没能核实/)
  const less = coachCalculator('如果两边分别是 3 和 4，第三边可以小于 7 吗？')
  assert.match(less.render('{"triangleSide":{"sides":[3,4],"target":7}}'), /一定小于 7，不可以等于或大于 7/)
  assert.match(coachCalculator('两边长为 3 和 4，第三边能取 1 吗？').render('{"triangleSide":{"sides":[3,4],"target":1}}'), /不可以/)
  assert.match(coachCalculator('两边长为 3 和 4，第三边能取 5 吗？').render('{"triangleSide":{"sides":[3,4],"target":5}}'), /第三边可以取 5/)
  assert.match(coachCalculator('三边为 2 米、5 厘米、4 米。').render('{"triangleSide":{"sides":[2,5],"target":4},"unit":"米"}'), /还没能核实/)
})

test('不提前揭答，原答可在本轮引用，切换任务不拿旧题覆盖新文本', () => {
  for (const text of ['3+4，先别告诉我答案，教我怎么想。', '把 3+4 改写成一道练习，答案留空。']) {
    const q = coachCalculator(text)
    for (const result of [q.checkText('先观察加号。'), q.checkText('结果是七'), q.render('{"expressions":["3+4"]}')]) {
      assert.doesNotMatch(result, /7|七/)
      if (text.includes('留空')) assert.ok(result.includes('3+4 = ____'))
      assert.ok(result.trim())
    }
  }
  const saved = { title: '求 3+4 的和。', studentOriginalAnswer: '6' }
  const question = coachCalculator('我写的6错在哪里？', undefined, false, saved)
  assert.equal(question.render('{"original":true,"expressions":["3+4"]}'),
    '3+4 = **7**\n\n原答 6 与核算结果不一致。')
  const changed = coachCalculator('现在改聊语文，举一个多音字。', undefined, false, saved)
  const reply = '1. 行走。 2. 银行。'
  assert.equal(changed.checkText(reply), reply)
  const switched = coachCalculator('现在改聊语文，举一个多音字。', '甲组 2、3、4，求平均数。')
  assert.ok(!switched.terminal && !switched.required)
  assert.equal(switched.checkText('行有两种读音。'), '行有两种读音。')
  assert.equal(switched.checkText(reply), reply)
  const request = '改聊语文，举三个多音字。'
  const examples = '三个例子是行、长、重。'
  assert.equal(coachCalculator(request, '甲组 2、3、4，求平均数。').checkText(examples), examples)
  assert.equal(coachCalculator('刚才那题先不聊了，' + request, undefined, false, saved).checkText(examples), examples)
  assert.match(coachCalculator('再核算一遍', '甲组 2、3、4，求平均数。').checkText('平均数为 9。'), /还没能核实/)
})

test('无关中文数量词、教材页码和普通鼓励不会变成计算结果', () => {
  for (const [question, reply] of [
    ['这两个量怎么一起变化？', '一起看示意图。'],
    ['请只回复：三角形有三个角。', '三角形有三个角。'],
    ['等式两边同时加一后怎么核对？', '见 PDF 物理第 17 页[S1]。'],
  ]) {
    assert.equal(coachCalculator(question, undefined, true).checkText(reply), reply)
  }
  assert.equal(coachCalculator('继续解释刚才选的计算', undefined, false, { title: '1+1' })
    .checkText('一起检查符号。'), '一起检查符号。')
})

test('原算式核对覆盖错误口算，统计参数前的自由文字、无关标题和辅助列不进入结果', () => {
  const q = coachCalculator('请核对 3 + 4 等于多少。')
  for (const reply of ['等于六', '3 + 4 = 6', '结果是 999']) assert.equal(q.checkText(reply), '3 + 4 = **7**')
  const equality = coachCalculator('3+4=6 对吗？')
  assert.ok(equality.checkText('是的。').includes('7 > 6'))
  assert.equal(equality.render('{"expressions":["3+4"],"compare":["3+4","6"]}'),
    '3+4 = **7**\n\n核算得 **7 > 6**，原式不成立。')
  const service = coachCalculator(comparisonQuestion)
  const reply = service.checkText('先公布错误的 2.10。\n' + statisticsRequest({ title: '我的临时标题' }))
  assertMeasurementFindings(reply)
  assert.ok(!reply.includes('我的临时标题') && !reply.includes('先公布'))
  const blank = coachCalculator('甲组 2、3、4，乙组 7、11、12。平均数留空。')
    .render(JSON.stringify({ series: [{ name: '甲组', values: [2, 3, 4] }, { name: '乙组', values: [7, 11, 12] }],
      table: true, columns: ['sum', 'count'], blanks: ['mean'], findings: true }))
  assert.equal(blank.split('待求').length, 3)
  assert.doesNotMatch(blank, /总和|个数|极差/)
})

test('无对应输入、超限、数值越界、不支持的操作和不完整工具参数均不可执行', () => {
  const q = coachCalculator('一本 13 元的书，买 9 本。')
  for (const raw of [
    '', '{', '{}', '{"expressions":["13*9"],"compare":["9","13"]}', '{"expressions":["13*9"],"answer":5}', '{"expressions":["13*9"]}未验证结论',
    ...['13*19', '13/0', '9^99999', '1e500', 'NaN', '13', 'eval(9)', '9+process.exit()', '13*9;while(true){}'].map(s => JSON.stringify({ expressions: [s] })),
    JSON.stringify({ expressions: Array(20).fill('13*9') }), JSON.stringify({ expressions: ['13*9'], unit: '<script>' }),
    JSON.stringify({ expressions: ['13*9'], places: 200 }),
  ]) assert.match(q.render(raw), /还没能核实/, raw)
  assert.match(q.checkText('一共需要 118 元。'), /还没能核实/)
  assert.match(q.checkText('一共需要一百一十八元。'), /还没能核实/)
  const changed = coachCalculator('再算 12+8。', undefined, false, { title: '原题是 3+4。' })
  assert.match(changed.render('{"original":true,"expressions":["3+4"]}'), /还没能核实/)
  assert.match(coachCalculator('换个例子，买 8 本每本 11 元的书。', '一本 13 元，买 9 本。')
    .render('{"previous":true,"expressions":["13*9"]}'), /还没能核实/)
})

test('错题核算与原答比较只使用已保存的题目和原答，模型不能改写其中任一数值', () => {
  const original = { title: '求 3+4 的和。', studentOriginalAnswer: '6' }
  const q = coachCalculator('帮我重新核实原题。', undefined, false, original)
  assert.ok(q.terminal && q.required)
  const result = q.render('{"expressions":["3*4"],"compare":["12","3*4"]}')
  assert.equal(q.checkText('答案是6。'), result)
  assert.equal(result, '3+4 = **7**\n\n原答 6 与核算结果不一致。')
  const changed = coachCalculator('每盒 5 元，买 3 盒。', undefined, false, original)
  assert.match(changed.checkText('一共 19 元。'), /还没能核实/)
  assert.equal(changed.render('{"expressions":["5*3"],"unit":"元"}'), '5×3 = **15** 元')
})

test('追问只复用相邻的用户原始读数，显示精度不能把不同的均值与中位数说成相等', () => {
  const q = coachCalculator('求刚才的极差', '甲组 0.00、0.01、0.01 厘米。')
  assert.ok(q.render('{"expressions":["0.01-0.00"],"unit":"厘米","previous":true}').includes('**0.01**'))
  const rounded = q.render('{"series":[{"values":[0,0.01,0.01]}],"columns":["mean","median"],"unit":"厘米","previous":true,"findings":true}')
  assert.match(rounded, /未舍入的平均值小于中位数/)
  assert.doesNotMatch(rounded, /0\.01 = 0\.01/)
})


function assertMeasurementFindings(text: string) {
  assert.ok(text.startsWith(comparisonTable + '\n'))
  assert.ok(text.endsWith(averageFormula))
  const findings = text.slice(comparisonTable.length, -averageFormula.length).trim()
  assert.equal(findings.match(/^\d+\.\s/gm)?.length, 2)
  assert.match(findings, /\*\*[^*]+\*\*/)
  assert.doesNotMatch(findings, /极差\**都是|每个值都比/)
  assert.match(findings, /^1\. .*甲组 0\.15.*乙组 0\.30.*极差.*0\.30、0\.60/m)
  assert.match(findings, /^2\. .*甲组减乙组.*2\.10、1\.95、1\.80.*平均值.*1\.95/m)
}

for (const withKb of [true, false]) test('同一批测量数据的增量、极差和逐项差在发送和保存前一致核算 ' + (withKb ? '单册' : '无教材'), async () => {
  const f = createFixture(withKb)
  f.llm.answerWithModelStream = async () => ({ stream: (async function* () { yield* statisticsRequest() })() })
  let visible = ''
  for await (const event of f.service.streamMessage(41, 8, '测试', { content: comparisonQuestion, agentUiVersion: 2 })) {
    if (event.type === 'text_delta') {
      visible += event.text
      assert.equal(f.messages.at(-1).content, visible)
    }
    if (event.type === 'completed') {
      assert.equal(event.content, visible)
      assert.equal(event.assistantMessage?.content, visible)
    }
  }
  assertMeasurementFindings(visible)
  const restored = await new StudentChatSessionService(f.prisma, {} as any).listMessages(41, 8)
  assert.equal(restored.at(-1)?.content, visible)
  const sync = createFixture(withKb)
  sync.setModelReply(statisticsRequest())
  const result = await sync.service.sendMessage(41, 8, { content: comparisonQuestion })
  assert.equal(result.content, visible)
  assert.equal(sync.messages.at(-1).content, visible)
})

test('测量工具按字符分片传参，标题、表格和公式发送后与刷新相同', async () => {
  const content = '用二级标题“测量记录”开头。请用七列表格列出两组长度（厘米），表头为组别、第一次、第二次、第三次、最小值、最大值、平均值。甲组 12.30、12.45、12.60，乙组 10.20、10.50、10.80。保留两位小数。再用编号列两条发现，加粗关键词，最后用公式说明平均值。'
  const reply = statisticsRequest({ title: '测量记录' })
  const f = createFixture()
  f.llm.answerWithModelStream = async () => ({ stream: (async function* () { yield* reply })() })
  let visible = ''
  for await (const event of f.service.streamMessage(41, 8, '测试', { content, agentUiVersion: 2 })) {
    if (event.type === 'text_delta') {
      visible += event.text
      assert.doesNotMatch(visible, /每次相差\s*\**0\.15|波动幅度相同/)
      assert.equal(f.messages.at(-1).content, visible)
    }
    if (event.type === 'completed') {
      assert.equal(event.content, visible)
      assert.equal(event.assistantMessage?.content, visible)
    }
  }
  assert.ok(visible.startsWith('## 测量记录\n\n'))
  assertMeasurementFindings(visible.slice('## 测量记录\n\n'.length))
  assert.doesNotMatch(visible, /不同物体/)
  assert.equal((await new StudentChatSessionService(f.prisma, {} as any).listMessages(41, 8)).at(-1)?.content, visible)
  const sync = createFixture()
  sync.setModelReply(reply)
  assert.equal((await sync.service.sendMessage(41, 8, { content })).content, visible)
})

test('绕过工具的测量断言和错误表格不得发送或保存，按结构化请求选择发现顺序', async () => {
  for (const model of [
    '组内', '两组数据都是每次增加零点一五，差距始终不变。',
    comparisonTable + '\n1. 甲组每个值都比乙组对应值大 **2.10 厘米**，平均值也相差 1.95 厘米。',
    comparisonTable + '\n1. **甲组**每次测量值都比乙组对应值大 **2.10 厘米**，两组**平均值**也相差 2.10 厘米。\n2. 两组数据都**逐次递增**，且**极差**相同，均为 0.30 厘米，说明变化幅度一致。',
    mistakenComparison.replace('12.45 |', '99.99 |').replace('10.20 | 10.80 | 10.50', '0 | 1 | 2'),
    '三项全相等。$$x=0$$',
  ]) {
    const f = createFixture()
    f.setModelReply(model)
    const result = await f.service.sendMessage(41, 8, { content: comparisonQuestion })
    assert.match(result.content, /还没能核实/)
    assert.equal(f.calls[0].question, comparisonQuestion)
    assert.match(f.calls[0].options.calculationGuidance, /@calculate/)
    assert.equal(f.messages.at(-1).content, result.content)
    const filter = coachCalculator(comparisonQuestion).filter()
    for (const ch of model) assert.equal(filter(ch), '')
    assert.equal(filter('', true), result.content)
  }
  const f = createFixture()
  f.setModelReply(statisticsRequest({ betweenFirst: true }))
  const result = await f.service.sendMessage(41, 8, { content: comparisonQuestion })
  assert.match(result.content, /^1\. .*甲组减乙组.*2\.10、1\.95、1\.80.*1\.95.*\n2\. .*相邻增量.*0\.30、0\.60/m)
})

test('改数后按十进制计算，等距、负数、非等距、四舍五入都不借用模型原结论', async () => {
  const f = createFixture()
  f.setModelReply(statisticsRequest({ series: [
    { name: '甲组', values: [12.30, 12.45, 12.60] }, { name: '乙组', values: [10.2, 10.35, 10.50] },
  ] }))
  const equal = comparisonQuestion.replace('10.20、10.50、10.80', '10.20、10.35、10.50')
  const { content } = await f.service.sendMessage(41, 8, { content: equal })
  assert.match(content, /甲组 0\.15，乙组 0\.15.*0\.30、0\.30/)
  assert.match(content, /2\.10、2\.10、2\.10.*平均值.*2\.10/)
  const other = comparisonQuestion.replace('12.30、12.45、12.60', '-1.005、0.005、0.015')
    .replace('10.20、10.50、10.80', '0.00、0.01、0.01')
  f.setModelReply(statisticsRequest({ series: [
    { name: '甲组', values: [-1.005, 0.005, 0.015] }, { name: '乙组', values: [0, 0.01, 0.01] },
  ] }))
  const answer = (await f.service.sendMessage(41, 8, { content: other })).content
  assert.ok(answer.includes('| 甲组 | -1.01 | 0.01 | 0.02 | -1.01 | 0.02 | -0.33 |'))
  assert.match(answer, /甲组 1\.01、0\.01，乙组 0\.01、0\.00.*1\.02、0\.01/)
  assert.match(answer, /-1\.01、-0\.01、0\.01.*相差约 0\.34/)
})

test('互动提交在任意切片均保留教学反馈，不产生未落库的收录回执', () => {
  for (const claim of ['这道题已记入错题本，之后可以回看。', '已经帮你**加入错题本**！', '已为你收录', '已收藏到错题集。', '收\u200b录成功。', '已入库。']) {
    const filter = interactiveFeedbackFilter()
    let visible = ''
    for (const char of '主语是第三人称单数。' + claim) {
      visible += filter(char)
      assert.ok(!visible.includes('已'))
    }
    visible += filter('', true)
    assert.match(visible, /^主语是第三人称单数。这次互动不会自动加入错题本。/)
  }
  const filter = interactiveFeedbackFilter()
  assert.equal(interactiveFeedbackFilter()('主语是第三人称单数，应该选 B goes，已记入错题本。', true),
    '主语是第三人称单数，应该选 B goes。这次互动不会自动加入错题本。需要保留这道题，可以到错题本拍照上传。')
  assert.match(interactiveFeedbackFilter()('已收录，正确答案是 B。', true), /不会自动加入错题本.*正确答案是 B。$/)
  for (const [reply, expected] of [
    ['正确答案是 B（这道题已记入错题本）。', '正确答案是 B。'],
    ['已收录，复习时注意第三人称单数应该用 goes。', '复习时注意第三人称单数应该用 goes。'],
    ['正确答案是 B，已收录（主语是第三人称）。', '主语是第三人称'],
    ['已收录。之后可以直接回看。注意主语。', '注意主语。'],
  ]) {
    const stream = interactiveFeedbackFilter()
    const feedback = [...reply].map(char => stream(char)).join('') + stream('', true)
    assert.ok(feedback.includes(expected), feedback)
    assert.doesNotMatch(feedback, /已记入|已收录|直接回看/)
    assert.equal(feedback, interactiveFeedbackFilter()(reply, true))
  }
  assert.doesNotMatch(interactiveFeedbackFilter()('已经帮你保存了，之后可以直接回看。', true), /已|回看/)
  assert.equal(filter('A 不正确。应选 B') + filter('', true), 'A 不正确。应选 B')
})

test('网关逐字返回数字组名的测量表，末行没有换行仍仅呈现计算工具的结果', async () => {
  const f = createFixture()
  const numericLabels = (text: string) => text.replace('甲组', '1组').replace('乙组', '2组')
  const reply = numericLabels(statisticsRequest())
  let calls = 0
  f.prisma.aiModel.findMany = async () => [{ id: 7, provider: 'openai', modelCode: 'test-model', maxTokensLimit: 800 }]
  Object.assign(f.service, { streamGatewayRouting: new ChatGatewayRouting(true, { 'openai:test-model': 'measurement' }) })
  f.llm.answerWithGatewayModelStream = async (_q: string, _c: unknown[], alias: string) => {
    assert.equal(alias, 'measurement')
    calls++
    return { stream: (async function* () { yield* reply })() }
  }
  let visible = ''
  for await (const event of f.service.streamMessage(41, 8, '测试', { content: numericLabels(comparisonQuestion) })) {
    if (event.type === 'text_delta') visible += event.text
  }
  assert.equal(calls, 1)
  assert.ok(visible.startsWith(numericLabels(comparisonTable)))
  assert.match(visible, /^1\. .*极差.*0\.30、0\.60.*\n2\. .*1组减2组.*2\.10、1\.95、1\.80 厘米。?/m)
  assert.ok(visible.endsWith(averageFormula))
  assert.equal(f.messages.at(-1).content, visible)
})

test('测量表要求留空或自己计算时，保留原始列，发现与公式不提前揭答案', async () => {
  for (const content of [comparisonQuestion + '平均值列先留空，平均值的差让我自己算。', comparisonQuestion + '平均值两格待填。']) {
    const f = createFixture()
    f.setModelReply(statisticsRequest({ blanks: ['mean'] }))
    const result = await f.service.sendMessage(41, 8, { content })
    assert.equal(result.content, comparisonTable.replace('12.45 |\n', '待求 |\n').replace('10.80 | 10.50 |', '10.80 | 待求 |'))
    assert.equal(f.messages.at(-1).content, result.content)
  }
})

test('自己测量是数据来源，不等同于要求留给学生自己计算', async () => {
  const f = createFixture()
  f.setModelReply(statisticsRequest())
  const result = await f.service.sendMessage(41, 8, { content: '以下是我自己测的。' + comparisonQuestion })
  assertMeasurementFindings(result.content)
})

test('加列、换统计项顺序、三组和未排序的偶数个读数仍走工具', async () => {
  for (const columns of [['min', 'max', 'mean', 'median'], ['min', 'max', 'median', 'mean']]) {
    const f = createFixture()
    f.setModelReply(statisticsRequest({ columns }))
    const result = await f.service.sendMessage(41, 8, { content: comparisonQuestion + '再加一列中位数。' })
    assert.ok(result.content.includes(columns.at(-1) === 'median' ? '平均值 | 中位数' : '中位数 | 平均值'))
    assert.match(result.content, /12\.45 = 12\.45/)
  }
  const f = createFixture()
  f.setModelReply(statisticsRequest({ columns: ['median', 'range'], formula: false, series: [
    { name: '甲组', values: [8, 2, 5, 1] }, { name: '乙组', values: [9, -2, 0, 1] }, { name: '丙组', values: [3, 2, 1, 4] },
  ] }))
  const result = await f.service.sendMessage(41, 8, { content: '甲组8、2、5、1厘米，乙组9、-2、0、1厘米，丙组3、2、1、4厘米，比较中位数和极差。' })
  assert.match(result.content, /甲组 \| 8\.00 \| 2\.00 \| 5\.00 \| 1\.00 \| 3\.50 \| 7\.00/)
  assert.match(result.content, /乙组 .*0\.50 \| 11\.00/)
})

test('缺数、换单位、改组、改数和越界输入不能让模型直接给出计算结论', async () => {
  for (const content of [
    comparisonQuestion.replace('10.80 厘米', '10.80 毫米'), comparisonQuestion.replace('、10.80', ''),
    comparisonQuestion + '丙组为 11.22、12.33、13.44 厘米。', comparisonQuestion.replace('10.50', '待测'),
    comparisonQuestion.replace('12.30', '12.32'), comparisonQuestion.replace('甲组', '丁组'),
  ]) {
    const f = createFixture()
    f.setModelReply(statisticsRequest())
    assert.match((await f.service.sendMessage(41, 8, { content })).content, /还没能核实/)
  }
})

test('提示和分步不被接管，普通讲解保留原意', async () => {
  for (const [content, reply] of [
    [comparisonQuestion + '只给提示，不要给出答案。', '先数一数组里有几个读数。'],
    [comparisonQuestion + '请一步一步带着我做，先让我算，等我回答。', '先看看甲组有几个读数？'],
    ['请解释什么是平均数。', '把总和平均分给每一个数据。'],
  ]) {
    const f = createFixture()
    f.setModelReply(reply)
    assert.equal((await f.service.sendMessage(41, 8, { content })).content, reply)
  }
})

test('主模型未输出时备用模型也核对测量结论，有正文后中断不拼接另一份答案', async () => {
  for (const interrupt of [false, true]) {
    const f = createFixture()
    const models: number[] = []
    f.prisma.aiModel.findFirst = async ({ where }: any) => ({ id: where.id?.not ? 19 : 7 })
    f.llm.answerWithModelStream = async (_q: string, _c: unknown[], id: number) => {
      models.push(id)
      if (id === 19) return { stream: (async function* () { yield statisticsRequest() })() }
      return { stream: (async function* () {
        if (interrupt) yield statisticsRequest().slice(0, -2)
        throw new Error('disconnected')
      })() }
    }
    let visible = ''
    const ask = async () => {
      for await (const event of f.service.streamMessage(41, 8, '测试', { content: comparisonQuestion })) {
        if (event.type === 'text_delta') visible += event.text
      }
    }
    if (interrupt) {
      await assert.rejects(ask, /回答未完成/)
      assert.equal(visible, '')
      assert.equal(f.messages.at(-1).contentType, 'process_failed')
      assert.deepEqual(models, [7])
    } else {
      await ask()
      assertMeasurementFindings(visible)
      assert.deepEqual(models, [7, 19])
    }
    assert.equal(f.messages.at(-1).content, visible)
  }
})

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


for (const [negotiated, observe, retainsCapability, scene = false] of [
  [false, false, false], [true, false, false], [true, true, false], [true, true, true],
  [true, true, false, true], [true, true, true, true],
] as const) test('页面使用的 Agent 请求在路由证明过期时重新核验后继续回答' + (observe
  ? '，Sol 回执和组件' + (retainsCapability ? '保留' : '撤回')
  : negotiated ? '，新路由须重新取得呈现准入' : '') + (scene ? '，含通用绘图' : ''), async t => {
  const f = createFixture()
  const model: any = { id: 7, provider: 'openai', modelCode: 'test-model', isActive: 1, capability: 'chat', fallbackModelId: null, maxTokensLimit: 1000, temperature: 0, topP: 1, timeoutMs: null, encryptedApiKey: 'synthetic', apiEndpoint: 'https://gateway.example.test' }
  const stale = 'a'.repeat(64), current = 'b'.repeat(64)
  const modelAlias = observe ? 'gpt-6-2-sol' : 'coach'
  model.agentCapability = { protocolVersion: 1, alias: modelAlias, routeRevision: stale, configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: 'test-model', evidence: syntheticAgentEvidence('test-model') }
  let stored = model.agentCapability, updatedAt = new Date('2026-11-10T00:00:00Z')
  f.prisma.aiModel.findUnique = async () => ({ ...model, agentCapability: stored, updatedAt })
  f.prisma.aiModel.findMany = async () => [{ ...model, agentCapability: stored, updatedAt }]
  f.prisma.aiModel.updateMany = async ({ data }: any) => { stored = data.agentCapability; updatedAt = new Date(updatedAt.getTime() + 1000); return { count: 1 } }
  const components: boolean[] = []
  const scenes: number[] = []
  const requestOptions = negotiated ? { componentVersion: scene ? COACH_COMPONENTS_WITH_FIGURES : '03c-components-v1' } : {}
  if (negotiated) {
    const flags = {
      STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true',
      STUDENT_COACH_COMPONENTS_V1_ENABLED: 'true',
      COACH_COMPONENTS_V1_VERIFIED_ROUTES: [stale, ...(retainsCapability ? [current] : [])]
        .map(revision => ['agent', modelAlias, 'test-model', revision].join(':')).join(','),
    }
    for (const [key, value] of Object.entries(flags)) {
      const previous = process.env[key]
      t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
      process.env[key] = value
    }
  }
  const trace = (requestId: string) => ({ requestId, idempotencyKey: requestId, correlationId: requestId,
    conversationRef: 'student-v1:41', occurredAt: new Date().toISOString() })
  const first = trace('5ce26379-94d9-4222-abcc-64eeac4292e9')
  const second = trace('656d506e-a711-4d09-bde5-5cf2c8507e3d')
  const metrics: Array<{ outcome: unknown; details: unknown }> = []
  f.prisma.$executeRaw = async (_sql: unknown, ...values: unknown[]) => {
    if (values[0] === 'coach_upstream_model') metrics.push({ outcome: values[5], details: JSON.parse(String(values[9])) })
  }
  let omitRouteReceipt = false
  const requests: Array<{ revision?: string; toolChoice?: string }> = []
  const port = new HttpChatCompletionAdapter({ baseUrl: 'https://gateway.example.test', accessSecret: 'synthetic' }, async (_url, options) => {
    const revision = (options?.headers as Record<string, string>)['X-AI-Expected-Route-Revision']
    const request = JSON.parse(String(options?.body))
    assert.equal(request.model, modelAlias)
    assert.doesNotMatch(String(options?.body), /5ce26379|656d506e/)
    requests.push({ revision, toolChoice: request.tool_choice })
    components.push(JSON.stringify(request.messages).includes('03c-components-v1'))
    const drawings = request.tools?.filter((tool: any) => tool.function.name === 'draw_interactive_scene').length ?? 0
    scenes.push(drawings)
    assert.equal(JSON.stringify(request.messages).includes('draw_interactive_scene'), drawings === 1)
    const textReplies = request.tools?.filter((tool: any) => tool.function.name === 'reply_in_text').length ?? 0
    assert.equal(textReplies, drawings)
    assert.equal(JSON.stringify(request.messages).includes('reply_in_text'), drawings === 1)
    if (revision && request.tool_choice !== 'none') {
      const system = String(request.messages[0].content)
      assert.equal(system.includes('需要画图时必须调用 present_learning_ui'), drawings === 0)
      assert.equal(system.includes('静态数学图形使用 present_learning_ui'), drawings === 1)
    }
    assert.doesNotMatch(JSON.stringify(request.messages), /xy1-scene-inline/)
    if (revision === stale) return Response.json({ error: { code: 'route_revision_mismatch' } }, { status: 409 })
    const stream = (delta: object, finish_reason: string) => new Response(
      'data: ' + JSON.stringify({ model: 'test-model', choices: [{ delta, finish_reason }] }) + '\n\ndata: [DONE]\n\n',
      { headers: { 'X-AI-Route-Revision': current, ...(omitRouteReceipt ? {} : { 'X-AI-Route-Result': 'primary' }) } },
    )
    if (drawings) {
      assert.equal(request.tool_choice, 'required')
      return stream({ tool_calls: [{ id: 'selected', index: 0, type: 'function',
        function: { name: 'reply_in_text', arguments: JSON.stringify({ text: '三角形有三个角。' }) } }] }, 'tool_calls')
    }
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
  const observed = new LlmService(f.prisma, {} as any, port)
  f.llm.observeCoachGatewayStream = observed.observeCoachGatewayStream.bind(observed)
  ;(f.service as any).streamGatewayRouting = new ChatGatewayRouting(true, { 'openai:test-model': modelAlias })
  ;(f.service as any).agentChat = port
  const events: any[] = []
  for await (const event of f.service.streamMessage(41, 8, '小满', { content: '请只回复：三角形有三个角。', kbIds: [], agentUiVersion: 2, ...requestOptions }, observe ? first : undefined)) events.push(event)
  assert.equal(events.filter(event => event.type === 'text_delta').map(event => event.text).join(''), '三角形有三个角。')
  assert.equal(events[events.length - 1].type, 'completed')
  assert.equal(stored.routeRevision, current)
  assert.equal(f.messages.at(-1)?.agentState?.binding?.primary?.capability?.routeRevision, current)
  assert.deepEqual(requests, [
    { revision: stale, toolChoice: scene ? 'required' : 'auto' },
    { revision: undefined, toolChoice: 'required' },
    { revision: current, toolChoice: 'none' },
    { revision: current, toolChoice: scene && retainsCapability ? 'required' : 'auto' },
  ])
  if (observe) {
    assert.equal(events.at(-1)?.evidenceCorrelationId, first.correlationId)
    assert.doesNotMatch(JSON.stringify(events), /upstreamModel|modelStatus|gatewayRoute|test-model/)
  }
  omitRouteReceipt = observe
  const next: Array<{ type: string }> = []
  for await (const event of f.service.streamMessage(41, 8, '小满', { content: '那有几条边？', kbIds: [], agentUiVersion: 2, ...requestOptions }, observe ? second : undefined)) next.push(event)
  assert.equal(next.at(-1)?.type, 'completed')
  assert.deepEqual(requests.slice(4), [{ revision: current, toolChoice: scene && retainsCapability ? 'required' : 'auto' }])
  assert.deepEqual(components, [negotiated, false, false, retainsCapability, retainsCapability])
  assert.deepEqual(scenes, components.map(permitted => Number(scene && permitted)))
  assert.equal(f.messages.at(-1)?.content, '三角形有三个角。')
  assert.deepEqual(metrics, observe ? [
    { outcome: 'failed', details: { traceId: first.requestId, attempt: 'primary', gatewayRoute: 'unknown', modelStatus: 'incomplete' } },
    { outcome: 'success', details: { traceId: first.requestId, attempt: 'primary', gatewayRoute: 'primary', modelStatus: 'reported', upstreamModel: 'test-model' } },
    { outcome: 'success', details: { traceId: second.requestId, attempt: 'primary', gatewayRoute: 'unknown', modelStatus: 'reported', upstreamModel: 'test-model' } },
  ] : [])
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
    const system = buildConversationPrompt('', options)
    assert.match(system, /一、知识学习闭环[\s\S]*课堂约定[\s\S]*相同大小的整体/)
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

function useMathAgent(f: ReturnType<typeof createFixture>, port: { stream(request: ChatCompletionRequest): AsyncIterable<{ content: string }> }) {
  const model: any = { id: 7, provider: 'openai', modelCode: 'test-model', isActive: 1, capability: 'chat',
    fallbackModelId: null, maxTokensLimit: 1000, encryptedApiKey: 'synthetic', apiEndpoint: 'https://gateway.example.test' }
  model.agentCapability = { protocolVersion: 1, alias: 'coach', routeRevision: 'a'.repeat(64), configFingerprint: modelAgentFingerprint(model),
    verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: 'test-model', evidence: syntheticAgentEvidence('test-model') }
  f.prisma.aiModel.findUnique = async () => model
  f.prisma.aiModel.findMany = async () => [model]
  Object.assign(f.service, { streamGatewayRouting: new ChatGatewayRouting(true, { 'openai:test-model': 'coach' }),
    agentChat: port })
}

test('学习教练经原 Agent 工具流直接保存交互讲解，不创建待答或额外模型轮次', async t => {
  const f = createFixture()
  const values = { STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true', STUDENT_COACH_COMPONENTS_V1_ENABLED: 'true',
    COACH_COMPONENTS_V1_VERIFIED_ROUTES: 'agent:coach:test-model:' + 'a'.repeat(64) }
  for (const [name, value] of Object.entries(values)) {
    const prior = process.env[name]
    t.after(() => { if (prior === undefined) delete process.env[name]; else process.env[name] = prior })
    process.env[name] = value
  }
  let calls = 0
  const content = '为什么经过同一个地方时刻会不同？'
  const drawing = { title: '位置的变化', param: ['t', 0, 2, 0, '时间'], views: [{ axes: ['时间', '位置'], marks: [['plot', 't*(2-t)']] }],
    explanation: '同一个位置可以对应不同的时刻。', observation: '先看出发点。' }
  useMathAgent(f, { async *stream(request) {
    assert.equal(++calls, 1)
    assert.equal(request.toolChoice, 'required')
    assert.equal(request.messages.at(-1)?.content, content)
    assert.deepEqual(request.tools?.map(tool => tool.function.name).sort(), ['assign_independent_question', 'calculate', 'draw_interactive_scene', 'present_learning_ui', 'reply_in_text'])
    const system = String(request.messages[0].content)
    assert.ok(!system.includes('需要画图时必须调用 present_learning_ui'))
    assert.match(system, /静态题图.*present_learning_ui/)
    const decision = system.indexOf('draw_interactive_scene')
    assert.ok(system.includes('静态数学图形使用 present_learning_ui') && decision > system.indexOf('静态数学图形使用 present_learning_ui'))
    assert.ok(system.includes('[xy1-pair]') && decision > system.indexOf('[xy1-pair]'))
    assert.ok(system.includes('先选讲解方式') && system.includes('直接回答'))
    assert.match(JSON.stringify(request.tools?.find(t => t.function.name === 'draw_interactive_scene')), /vertical_circle/)
    assert.equal(system.split('draw_interactive_scene').length, 2)
    assert.ok(!system.includes('摩天轮'))
    yield { model: 'test-model', content: '', toolCallDeltas: [{ index: 0, id: 'end', function: { name: 'draw_interactive_scene', arguments: JSON.stringify(drawing) } }] }
    yield { content: '', finishReason: 'tool_calls' }
  } })
  let received = ''
  for await (const event of f.service.streamMessage(41, 8, undefined, { content, agentUiVersion: 2, componentVersion: COACH_COMPONENTS_WITH_FIGURES })) {
    if (event.type === 'text_delta') received += event.text
    if (event.type === 'completed') assert.equal(event.content, received)
    assert.notEqual(event.type, 'agent_ui')
  }
  assert.equal(calls, 1)
  assert.equal(received, f.messages.at(-1)?.content)
  assert.equal(received.split('[xy1-scene-inline]').length, 2)
  assert.ok(received.startsWith(drawing.explanation) && received.endsWith(drawing.observation))
  assert.deepEqual(f.messages.at(-1)?.agentState?.receipts, [])

  // A book makes the report tool available; it does not request a report.
  const book = createFixture(true)
  Object.assign(book.service, { reportTool: { route: async () => assert.fail('不应生成报告') } })
  const bookRequests = captureStudyRequests(book, true)
  for await (const _event of book.service.streamMessage(41, 8, undefined, {
    content: '这两个量怎么一起变化？', agentUiVersion: 2, componentVersion: COACH_COMPONENTS_WITH_FIGURES,
  })) { /* drain the stream */ }
  assert.equal(bookRequests.length, 1)
  const tools = bookRequests[0].tools?.map(tool => tool.function.name)
  assert.ok(tools?.includes('handle_learning_report') && tools.includes('draw_interactive_scene'))
  assert.equal(bookRequests[0].toolChoice, 'auto')
  assert.ok(!tools?.includes('reply_in_text'))

  for (const question of ['只要一个提示', '这题我只要一个小提示。', '只要一个简短的提示', '直接说吧，不用画图',
    '我不想看图，解释一下原因。', '不画图，讲讲这个过程。', '只给我文字', '只要表格']) {
    const other = createFixture()
    const requests = captureStudyRequests(other, true)
    for await (const _event of other.service.streamMessage(41, 8, undefined, {
      content: question, agentUiVersion: 2, componentVersion: COACH_COMPONENTS_WITH_FIGURES,
    })) { /* drain the stream */ }
    assert.equal(requests.length, 1)
    assert.ok(!requests[0].tools?.some(tool => tool.function.name === 'draw_interactive_scene'))
    assert.ok(!requests[0].tools?.some(tool => tool.function.name === 'reply_in_text'))
    assert.notEqual(requests[0].toolChoice, 'required')
    assert.doesNotMatch(String(requests[0].messages[0].content), /draw_interactive_scene/)
  }
})

test('#1593 同题分步不按轮数过期，换题、提交或明确退出不再继承', () => {
  const history = [{ role: 'user', content: '我还是没理解，你一步一步带着我做。' }]
  for (let i = 1; i <= 14; i++) {
    history.push({ role: 'assistant', content: '再检查常数项。' }, { role: 'user', content: '我算的是6' })
    assert.match(coachInteractionRule('是7吗？', history), /本轮逐步引导/)
  }
  for (const content of ['完整讲解', '换题', '完成本题', '[AI_COACH_ANSWER]', '开始学习数学']) {
    assert.equal(coachInteractionRule('继续', [...history, { role: 'user', content }]), '')
  }
  assert.equal(coachInteractionRule('继续', [...history, { role: 'assistant', content: '[AI_COACH_QUESTION]' }]), '')
})

function captureStudyRequests(f: ReturnType<typeof createFixture>, agent: boolean) {
  const requests: ChatCompletionRequest[] = []
  const port = { async complete(): Promise<never> { return assert.fail('expected streaming') },
    async *stream(request: ChatCompletionRequest) {
      // The Agent appends its reply to the running transcript after dispatch.
      requests.push({ ...request, messages: structuredClone(request.messages) })
      yield { model: 'test-model', content: '你想学习哪个单元？' }
      yield { model: 'test-model', content: '', finishReason: 'stop' }
    } }
  if (agent) useMathAgent(f, port)
  else {
    const llm = new LlmService(f.prisma, {} as any, port)
    f.llm.answerWithModelStream = (q, chunks, _, options) => llm.answerWithGatewayModelStream(q, chunks, 'fixture', 1024, options)
  }
  return requests
}

test('无教材时模板和普通词义不启动课程，明确开课和独立批改各走本轮任务', async () => {
  const f = createFixture()
  Object.assign(f.session, { learningRequirements: '我们开始学习吧，先问单元。' })
  const requests = captureStudyRequests(f, false)
  for (const [content, study, review] of [
    ['开始学习吧是什么意思？', false, false], ['开始学习吧，是什么意思？', false, false],
    ['请批改以下5道题，每题20分。1.6×7=42；2.15−8=8；3.1/2+1/4=3/4；4.3²=6；5.8÷2=4。', false, true],
    ['我们开始学习吧', true, true], ['现在进行时', true, true],
    ['停止学习', false, false], ['apple 是什么意思？', false, false],
    ['我想系统学习现在进行时', true, true], ['结束学习', false, false], ['请开始系统学习英语', true, true],
  ] as const) {
    for await (const _ of f.service.streamMessage(41, 8, undefined, { content })) {}
    const system = String(requests.at(-1)!.messages[0].content)
    assert.equal(system.includes('【系统学习入口】'), study, content)
    assert.equal(system.includes('【小测汇总与试卷批改】'), review, content)
    assert.equal(requests.at(-1)!.messages.at(-1)?.content, content)
  }
})

test('单原页引用在任意分片下只保留当轮标号，不损坏数学区间、点和元组', () => {
  const filter = singleRuleTextFilter()
  const text = '不能。等号不成立[S2]，三点共线。严格大于[来源于 S2]。'
    + '规则[来源于 S1, S2]。**S2**：推导[2]。保留[S1]，(a,b,c)、(2)、[2,7]、[x]。'
  const result = Array.from(text, c => filter(c)).join('') + filter('', true)
  assert.match(result, /不能。等号不成立，三点共线。/)
  assert.match(result, /严格大于。规则\[(?:来源于 )?S1\]。/)
  assert.match(result, /推导。保留\[S1\]，\(a,b,c\)、\(2\)、\[2,7\]、\[x\]。/)
  assert.doesNotMatch(result, /\bS2\b|\[2\]/)
})

for (const agent of [false, true]) {
  test((agent ? 'Agent' : '普通流式') + ' V1 英语小测汇总保留本轮五张题卡和实际作答，排除上轮及越权材料', async () => {
    const f = createFixture(true)
    const requests = captureStudyRequests(f, agent)
    const add = (role: string, content: string, sources?: unknown[], agentState?: unknown) => {
      const id = f.messages.length + 1
      f.messages.push({ id, sequence: id, sessionId: 41, role, content, sources, agentState })
    }
    add('assistant', '上轮无关内容')
    const stems = ['Look! The boy ____ basketball.', 'They ____ doing their homework now.', 'run 的 -ing 形式？',
      'Listen! Someone ____ (sing) in the classroom.', 'She is reading a book. 改为一般疑问句。']
    const options = [['plays', 'is playing', 'play', 'playing'], ['am', 'is', 'are', 'be'], ['runing', 'running', 'runying', 'runs']]
    const answers = ['B', 'C', 'B', 'in sing', '不会']
    for (const [i, stem] of stems.entries()) {
      const card = { id: 'quiz-' + i, type: i < 3 ? 'single_choice' : 'fill_blank', stem: (agent ? '' : '给定语境。'.repeat(176)) + stem,
        options: options[i]?.map((text, j) => ({ text, label: 'ABCD'[j] })) }
      // The student can switch away from an Agent after the third question.
      const searched = i === 2
      const aside = searched ? '过期检索说明。' : i === 0 ? '扩窗外的其他说明。' : ''
      add('assistant', aside + '课前小测 第 ' + (i + 1) + '/5 题\n[AI_COACH_QUESTION]' + JSON.stringify(card) + '[/AI_COACH_QUESTION]',
        undefined, searched ? { version: 1, runId: 'search', status: 'completed', ui: { version: 1, presentations: [] },
          materialContext: { system: '', knowledgeBaseIds: [11], selectedKbIds: '[11]' },
          receipts: [{ name: 'search_learning_material', fingerprint: 'saved', callId: 'call', afterTextOffset: 0, input: {}, output: '历史工具正文' }] } : undefined)
      add('user', '[AI_COACH_ANSWER]' + JSON.stringify({ questionId: card.id, questionType: card.type, answer: answers[i], questionMessageId: String(f.messages.length) }) + '[/AI_COACH_ANSWER]')
      add('assistant', (i < 3 ? '答对了。' : '需要巩固。') + '核对说明。'.repeat(40))
      if (i === 0) add('assistant', '不可复用的旧资料', [{ knowledgeBaseId: 99 }])
      if (i < 4) add('user', '继续')
    }
    for await (const _ of f.service.streamMessage(41, 8, undefined, { content: '请逐题批改并引导我学习。', ...(agent ? { agentUiVersion: 2 } : {}) })) {}
    const history = requests.at(-1)!.messages.slice(1).map(row => row.content).join('\n')
    for (const [i, stem] of stems.entries()) {
      assert.equal(history.split(stem).length - 1, 1, stem)
      assert.ok(history.includes('"answer":"' + answers[i] + '"'))
    }
    assert.doesNotMatch(history, /上轮无关内容|不可复用的旧资料|过期检索说明|历史工具正文|扩窗外的其他说明/)
  })

  test((agent ? 'Agent' : '普通流式') + ' #1593 尊重小测选择及退出提示和带做', async () => {
    const f = createFixture(true)
    const requests = captureStudyRequests(f, agent)
    const ask = async (content: string) => {
      for await (const _ of f.service.streamMessage(41, 8, undefined, { content, ...(agent ? { agentUiVersion: 2 } : {}) })) {}
      return String(requests.at(-1)!.messages[0].content)
    }
    await ask('开始学习吧')
    for (const text of ['我选第一章，跳过小测，直接开始讲解。', '我选第二章，先做小测。']) {
      assert.doesNotMatch(await ask(text), /最后只问是否进行昨日内容小测/)
    }
    for (const text of ['我选第三章', '我想学因式分解里的完全平方公式。', '对，我选的就是用完全平方公式做因式分解。']) {
      const prompt = await ask(text)
      assert.match(prompt, /学习目标：[^]+当前进度：[^]+历史进度未确认[^]+最后只问是否进行昨日内容小测/)
    }
    assert.doesNotMatch(await ask('我选B'), /本轮已选章/)
    assert.match(await ask('这道题我还是不会，先给我一点提示。'), /本轮仅给一个必要线索/)
    assert.match(await ask('我还是没理解，你一步一步带着我做。'), /本轮逐步引导/)
    for (const text of ['请给我答案', '不要只给提示，请给答案。', '不用一步一步带着我做，给我答案。']) {
      assert.doesNotMatch(await ask(text), /本轮仅给一个必要线索|本轮逐步引导/)
    }
  })

  test((agent ? 'Agent' : '普通流式') + ' #1593 教材名称不等于选章，项目偏好不能提前小测', async () => {
    const f = createFixture(true)
    Object.assign(f.session, { subject: '数学', learningRequirements: '每节前自动问是否要进行昨日内容小测。' })
    const requests = captureStudyRequests(f, agent)
    for (const content of ['开始学习鲁教版八年级上册数学。', '我选第一章']) {
      for await (const _ of f.service.streamMessage(41, 8, undefined, { content, ...(agent ? { agentUiVersion: 2 } : {}) })) {}
      const system = String(requests.at(-1)!.messages[0].content)
      assert.match(system, /没有可核实的同版目录/)
      assert.match(system, /未选定前在此停下，不询问小测/)
      assert.match(system, /选定章节后再按学习指令询问/)
      assert.match(system, content.startsWith('开始') ? /本轮仅选章/ : /本轮已选章/)
    }
  })

  test((agent ? 'Agent' : '普通流式') + ' V1 会话先选单元，5 题可跳过，按真实作答逐题讲解；普通提问不强制开课', async () => {
    const f = createFixture(true, '合成教师要求：按时态对比。')
    Object.assign(f.session, { subject: '英语', learningRequirements: '合成偏好：用短句。' })
    ;(f.service as any).retrieval.readConversationContext = async () => ({ background: '合成目录：Unit 1 现在进行时，Unit 2 一般现在时。', chunks: [] })
    const requests = captureStudyRequests(f, agent)
    for (const content of ['开始学习吧', 'Unit 1 现在进行时', '这次跳过小测']) {
      for await (const _ of f.service.streamMessage(41, 8, undefined, { content, ...(agent ? { agentUiVersion: 2 } : {}) })) {}
      const messages = requests.at(-1)!.messages
      const system = String(messages[0].content)
      for (const part of ['合成目录：Unit 1', '合成教师要求', '不得直接进入第一单元', '5 道代表性', '可跳过', '待核对',
        '未作答', '正确率', '【分步提示】', '【完整解析】', '【易错点提醒】', '3 题课后小测', '不强制', '【可交互题目协议】']) {
        assert.ok(system.includes(part), part)
      }
      assert.equal(JSON.stringify(messages).split('合成偏好：用短句。').length - 1, 1)
      assert.ok(!/课前小测固定为 3 题|首次从零学习直接开始讲解|出3-5道/.test(system))
      if (content !== '开始学习吧') assert.ok(messages.some(m => m.content === '你想学习哪个单元？'))
      assert.equal(messages.at(-1)?.content, content)
    }
    assert.equal(requests.length, 3)
  })

  test((agent ? 'Agent' : '普通流式') + ' 知识点快捷入口和课时引导保持原教学规则', async () => {
    const f = createFixture(true)
    const source = { knowledgeBaseId: 11, documentId: 21, documentVersionId: 32, chunkId: 43, citationLabel: 'S1',
      fileType: 'pdf', fileHash: 'a'.repeat(64), documentName: '合成英语.pdf', knowledgeBaseName: '合成英语',
      pageStart: 1, pageEnd: 1, snippet: '合成资料：be 动词和现在进行时。' }
    const citations = new SourceCitationService(f.prisma)
    citations.resolve = async () => [source]
    ;(f.service as any).sourceCitations = citations
    ;(f.service as any).retrieval.readConversationContext = async () => ({ background: '合成英语',
      chunks: [{ ...source, content: source.snippet, score: 1 }] })
    const requests = captureStudyRequests(f, agent)
    for (const content of ['我想学习知识点「be 动词」（所属课时：时态）。请基于当前教材，从这个知识点开始引导我。',
      '我想学习课时「现在进行时」，请从一个简短问题开始带我学习。']) {
      for await (const _ of f.service.streamMessage(41, 8, undefined, { content, ...(agent ? { agentUiVersion: 2 } : {}) })) {}
      const system = String(requests.at(-1)!.messages[0].content)
      assert.ok(system.includes(source.snippet))
      assert.doesNotMatch(system, /【系统学习入口】|5 道代表性/)
    }
    assert.equal(requests.length, 2)
  })

  test((agent ? 'Agent' : '普通流式') + ' 三边数值追问只给模型当轮原页，旧标号不能串到全等小节', async t => {
    const f = createFixture(true)
    const rule = '三角形任意两边之和大于第三边。'
    const example = '示例：两段首尾相接成直线。'
    const wrong = '探索三角形全等的条件。'
    const common = { knowledgeBaseId: 11, documentId: 21, documentVersionId: 32, fileType: 'pdf',
      fileHash: 'a'.repeat(64), documentName: '数学.pdf', knowledgeBaseName: '合成数学' }
    const index = { ...common, chunkId: 41, pageStart: 1, pageEnd: 1, snippet: '本册目录。' }
    const other = { ...common, chunkId: 42, pageStart: 27, pageEnd: 35, snippet: wrong }
    const page = { ...common, chunkId: 43, pageStart: 14, pageEnd: 15, snippet: '上一页的练习。' + rule + example }
    let followUp = false
    let numericReply = ''
    const hits = () => followUp ? [index, other, page] : [index, page]
    const citations = new SourceCitationService(f.prisma)
    citations.resolve = async () => hits().map((s, i) => ({ ...s, citationLabel: 'S' + (i + 1) }))
    f.prisma.documentVersionChunk = { findFirst: async ({ where }: any) => ({ blockIdRange: { blockIndices: [where.id] } }) }
    f.prisma.documentVersionBlock = { findMany: async ({ where }: any) => {
      const hit = hits().find(item => item.chunkId === where.blockIndex.in[0])!
      return hit === page ? [{ content: '上一页的练习。', source: { pageNumber: 14 } },
        { content: rule + example, source: { pageNumber: 15 } }] : [{ content: hit.snippet, source: { pageNumber: hit.pageStart } }]
    } }
    ;(f.service as any).sourceCitations = citations
    ;(f.service as any).retrieval.readConversationContext = async () => ({ background: '合成数学',
      chunks: hits().map(item => ({ ...item, content: item.snippet, score: 1 })) })
    const requests: ChatCompletionRequest[] = []
    const port = { async complete(): Promise<never> { return assert.fail('expected streaming') },
      async *stream(request: ChatCompletionRequest) {
        requests.push(request)
        const parts = numericReply ? Array.from(numericReply) : followUp
          ? Array.from('@calculate{"triangleSide":{"sides":[3,4],"target":7}}') : ['要严格大于。']
        for (const content of parts) yield { model: 'test-model', content }
        yield { model: 'test-model', content: '', finishReason: 'stop' }
      } }
    if (agent) useMathAgent(f, port)
    else {
      const llm = new LlmService(f.prisma, {} as any, port)
      f.llm.answerWithModelStream = (q, chunks, _, options) => llm.answerWithGatewayModelStream(q, chunks, 'fixture', 256, options)
    }
    const ask = async (content: string) => {
      const events: any[] = []
      for await (const event of f.service.streamMessage(41, 8, '小满', { content, ...(agent ? { agentUiVersion: 2 } : {}) })) events.push(event)
      const result = events.at(-1)
      assert.equal(result.type, 'completed')
      assert.equal(result.content, events.filter(event => event.type === 'text_delta').map(event => event.text).join(''))
      return result
    }
    const first = await ask('我想学三角形的三边关系')
    assert.deepEqual(first.sources.map((s: any) => [s.citationLabel, s.pageStart]), [['S2', 15]])
    followUp = true
    const second = await ask('如果两边分别是 3 和 4，第三边可以等于 7 吗？为什么？')
    const prompt = String(requests.at(-1)!.messages[0].content)
    const saved = await new StudentChatSessionService(f.prisma, {} as any).listMessages(41, 8)
    const restored = saved.find(row => row.content === second.content)!
    const pages = (list: any[]) => list.map(s => [s.citationLabel, s.pageStart, s.pageEnd])
    t.diagnostic(JSON.stringify({ agent, rule: prompt.includes(rule), example: prompt.includes(example),
      unrelated: prompt.includes(wrong), live: pages(second.sources), refreshed: pages(restored.sources as any[]) }))
    assert.deepEqual(pages(second.sources), [['S1', 15, 15]])
    assert.deepEqual(restored.sources, second.sources)
    assert.equal(restored.content, second.content)
    assert.match(second.content, /3 \+ 4 = 7/)
    assert.match(second.content, /1 < 第三边 < 7.*共线/)
    assert.equal(second.content.split('教材依据：').length, 2)
    assert.doesNotMatch(second.content, /\bS2\b|\[2\]/)
    assert.ok(prompt.includes(rule) && prompt.includes(example))
    assert.doesNotMatch(prompt, /探索三角形全等|上一页的练习|本册目录/)
    assert.doesNotMatch(JSON.stringify(requests.at(-1)!.messages.filter(msg => msg.role === 'assistant')), /\[S2\]/)
    assert.ok(saved.some(row => row.content === first.content && row.content.includes('[S2]')))
    if (agent) assert.ok(!requests.at(-1)!.tools?.some(tool => tool.function.name === 'search_learning_material'))
    followUp = false
    for (const valid of [false, true]) {
      numericReply = valid ? '@calculate{"triangleSide":{"sides":[3,4],"target":8}}' : '3+4=8，第三边可以取8。'
      const result = await ask('三根木棒长3、4、8，能围成三角形吗？')
      assert.equal(result.content.split('教材依据：').length, 2)
      assert.doesNotMatch(result.content, /3\+4=8|可以取8|@calculate/)
      assert.match(result.content, valid ? /1 < 第三边 < 7/ : /还没能核实/)
      assert.equal(f.messages.at(-1).content, result.content)
      if (valid) assert.deepEqual(pages(result.sources), [['S2', 15, 15]])
    }
    if (!agent) return
    // Drop the connection immediately after the authorized preface. The
    // saved source must still be current when the same request is retried.
    const repository = f.prisma.chatMessage
    const findFirst = repository.findFirst
    repository.findFirst = (args: any) => args.where.sequence === undefined ? findFirst(args)
      : f.messages.find(m => m.sequence === args.where.sequence && m.role === args.where.role)
    repository.update = async ({ where, data }: any) => Object.assign(f.messages.find(m => m.id === where.id), data)
    f.prisma.tutorAnswerIdentity = { findFirst: async () => null }
    for (const version of [32, 33]) {
      const dto = { content: '三根木棒长3、4、8，能围成三角形吗？', agentUiVersion: 2 as const }
      for await (const event of f.service.streamMessage(41, 8, '小满', dto)) {
        if (event.type === 'text_delta') { assert.match(event.text, /^教材依据：/); break }
      }
      const requestId = f.messages.at(-2).requestKey
      const trace = { requestId, idempotencyKey: requestId, correlationId: requestId,
        conversationRef: 'student-v1:41', occurredAt: new Date().toISOString() }
      f.prisma.knowledgeDocument.findMany = async () => [{ id: 21, knowledgeBaseId: 11,
        currentReadyVersion: { id: version, sourceFileHash: common.fileHash, status: 'ready' } }]
      const received: string[] = []
      const retry = async () => {
        for await (const event of f.service.streamMessage(41, 8, '小满', dto, trace)) {
          if (event.type === 'text_delta') received.push(event.text)
        }
      }
      numericReply = '3+4=8，第三边可以取8。'
      if (version === 32) {
        await retry()
        assert.equal(received.join(''), f.messages.at(-1).content)
        assert.equal(received.join('').split('教材依据：').length, 2)
        assert.match(received.join(''), /还没能核实/)
        assert.doesNotMatch(received.join(''), /可以取8/)
        assert.ok(requests.at(-1)!.tools?.some(tool => tool.function.name === 'calculate'))
      } else {
        await assert.rejects(retry, /教材范围已变化/)
        assert.deepEqual(received, [])
      }
    }
  })
}

test('普通 Agent 先流出本轮已核原文，讲解缺编号仍保存同页；拒答和错页不附来源', async () => {
  const f = createFixture(true)
  const source = { knowledgeBaseId: 11, documentId: 21, documentVersionId: 32, chunkId: 43, citationLabel: 'S1',
    fileType: 'pdf', fileHash: 'a'.repeat(64), documentName: '数学.pdf', knowledgeBaseName: '合成数学',
    pageStart: 29, pageEnd: 29, snippet: '三角形两边的和大于第三边。' }
  const citations = new SourceCitationService(f.prisma)
  const example = { ...source, chunkId: 44, citationLabel: 'S2', pageStart: 30, pageEnd: 30, snippet: '例题：三边长分别为 3、4、5。' }
  citations.resolve = async () => [source, example]
  f.prisma.documentVersionChunk = { findFirst: async ({ where }: any) => ({ blockIdRange: { blockIndices: [where.id] } }) }
  f.prisma.documentVersionBlock = { findMany: async ({ where }: any) => {
    const page = where.blockIndex.in.includes(example.chunkId) ? example : source
    return [{ content: page.snippet, source: { pageNumber: page.pageStart } }]
  } }
  let reply = ''
  const port = { async *stream() { yield { model: 'test-model', content: reply, finishReason: 'stop' } } }
  useMathAgent(f, port)
  ;(f.service as any).sourceCitations = citations
  ;(f.service as any).retrieval.readConversationContext = async () => ({ background: '合成数学', chunks: [source, example].map(item => ({ ...item, content: item.snippet, score: 1 })) })
  const outcomes: [string, number][] = []
  const cases = [
    ['任意一组都要满足。', 1], ['教材资料不足以支持本题。', 0], ['见第99页[S1]。', 0],
    ['见 PDF 物理第 99 页[S1]。', 0], ['见第29页[S1]。', 1], ['请看教材第99页[S1]。', 0],
    ['第99页有这个结论。', 0], ['教材中没有找到相关依据。', 0], ['抱歉，教材资料不足以支持本题。', 0],
    ['教材第29页有这个结论。', 1], ['对应印刷第 25 页。', 1], ['请看教材第 ９９ 页。', 0],
    ['例题见 PDF 物理第 30 页[S2]。', 2], ['例题见第 30 页[S2]。', 2],
    ['例题见第 30 页[S1]。', 0], ['例题见第 30 页[S3]。', 0],
  ] as const
  for (const [answer] of cases) {
    reply = answer
    const events: any[] = []
    for await (const event of f.service.streamMessage(41, 8, '小满', { content: '我想学三角形的三边关系', agentUiVersion: 2 })) events.push(event)
    const deltas = events.filter(event => event.type === 'text_delta').map(event => event.text)
    assert.deepEqual(deltas, ['教材依据：' + source.snippet + '[S1]\n\n', answer])
    assert.equal(events.at(-1).content, deltas.join(''))
    assert.equal(f.messages.at(-1).content, deltas.join(''))
    outcomes.push([answer, events.at(-1).sources.length])
    assert.deepEqual(f.messages.at(-1).sources ?? [], events.at(-1).sources)
  }
  assert.deepEqual(outcomes, cases)
  const saved = await new StudentChatSessionService(f.prisma, {} as any).listMessages(41, 8)
  const restored = saved.find(m => m.content.includes('例题见 PDF 物理第 30 页'))
  assert.deepEqual((restored?.sources as any[]).map(s => [s.citationLabel, s.documentVersionId, s.pageStart]),
    [['S1', 32, 29], ['S2', 32, 30]])
})

test('单册教材明确学习和数值追问直接开始教学流，不等报告模型返回', async () => {
  const f = createFixture(true)
  const events: string[] = []
  ;(f.service as any).reportTool = { route: async () => {
    events.push('报告开始')
    await new Promise<void>(resolve => setImmediate(resolve))
    events.push('报告返回')
    return null
  } }
  const questions = [
    '我想学三角形的三边关系', '如果两边分别是 3 和 4，第三边可以等于 7 吗？为什么？',
    '请带我复习勾股定理。', '若两条边长为 2.5 和 6，第三条边能大于 9 吗？',
  ]
  const responses = [
    ['这是普通对话回答。', '这是普通对话回答。'],
    ['@calculate{"triangleSide":{"sides":[3,4],"target":7}}', '1 < 第三边 < 7'],
    ['这是普通对话回答。', '这是普通对话回答。'],
    ['@calculate{"triangleSide":{"sides":[2.5,6],"target":9}}', '3.5 < 第三边 < 8.5'],
  ]
  for (const [index, content] of questions.entries()) {
    const [reply, expected] = responses[index]
    f.setModelReply(reply)
    let text = ''
    for await (const event of f.service.streamMessage(41, 8, '小满', { content })) {
      if (event.type === 'text_delta') {
        if (!text) events.push('教学正文')
        text += event.text
      }
      if (event.type === 'completed') assert.equal(event.content, text)
    }
    if (reply === expected) assert.equal(text, expected)
    else {
      assert.ok(text.includes(expected) && text.includes('不可以'), text)
      assert.match(f.calls[index].options.calculationGuidance, /triangleSide/)
    }
    assert.equal(f.messages.at(-1).content, text)
  }
  assert.deepEqual(events, questions.map(() => '教学正文'))
  assert.deepEqual(f.calls.map(c => [c.kind, c.question]), questions.map(q => ['stream', q]))
  for (const call of f.calls) assert.match(call.options.conversationBackground, /测试教材背景/)
})

test('单册教材报告及混合、歧义请求和非普通单册场景仍先经过报告工具', async () => {
  const study = '我想学三角形的三边关系'
  const requests = [
    { content: '帮我生成一份数学学习报告' }, { content: '把刚才那份的日期改一下' },
    { content: '好了没？' }, { content: '为什么？' }, { content: '我想学如何写报告的格式' },
    { content: '把第一单元的英文标题和活动整理成学习报告，举出一个例子。' },
    { content: '菱形的对角线有什么性质和判定？请做成一份周报。' },
    { content: study + '，请顺便整理成 Word' }, { content: '我想学报告中的函数关系' },
    { content: '若两边是 4 和 5，第三边能等于 9 吗？请写进总结。' },
    { content: study, attachments: [{ type: 'image', url: '/uploads/chat/1-2.png' }] },
    { content: study, learningMode: true }, { content: study, selected: '[]' }, { content: study, selected: '[11,12]' },
  ]
  for (const { selected, ...request } of requests) {
    const f = createFixture(true)
    if (selected) f.session.selectedKbIds = selected
    let routes = 0
    ;(f.service as any).reportTool = { route: async () => { routes++; return { content: '请明确报告范围' } } }
    f.prisma.chatMessage.update = async ({ where, data }: any) => Object.assign(f.messages.find(m => m.id === where.id), data)
    for await (const _ of f.service.streamMessage(41, 8, '小满', request as any)) {}
    assert.equal(routes, 1, JSON.stringify(request))
    assert.equal(f.calls.length, 0)
    assert.equal(f.messages.at(-1).content, '请明确报告范围')
  }
})

test('报告工具判断为普通聊天后，非流式入口仍使用原普通模型路径', async () => {
  const fixture = createFixture()
  let routes = 0
  ;(fixture.service as any).reportTool = { route: async () => { routes++; return null } }
  const response = await fixture.service.sendMessage(41, 8, { content: 'Word 报告是什么意思？' }, '小满')
  assert.equal(response.content, '这是普通对话回答。')
  assert.equal(routes, 1); assert.equal(fixture.calls[0].kind, 'record')
  assert.equal(fixture.messages.length, 2)
})
