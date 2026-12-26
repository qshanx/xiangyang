import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'
import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Prisma, PrismaClient } from '@prisma/client'
import { LegacyTutorLearningUnit } from '../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { RoutedLearningUnit } from '../src/learning-core/implementation/routed-learning-unit'
import { StudentService } from '../src/student/student.service'
import { StudentController } from '../src/student/student.controller'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { coachMaterialRules, StudentCoachAgentOwner } from '../src/student/student-coach-agent'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { WrongQuestionConversationSession } from '../src/student/wrong-question-conversation'
import { taskFromMessage } from '../src/student/wrong-question-card-protocol'
import { coachAgentHistory, newCoachAgentState } from '../src/student/coach-agent-state'
import { modelAgentFingerprint, readVerifiedCoachAgentCapability, readVerifiedCoachAgentBinding } from '../src/learning-core/coach-agent/coach-agent-capability'
import { coachToolFingerprint, type CoachAgentExecution } from '../src/learning-core/coach-agent/coach-agent-runner'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { decodeCoachAgentUi, type CoachUiInput, type CoachUiSubmission } from '../src/learning-core/public/v1/coach-agent-ui'
import { TutorAnswerIdentityTransactionParticipant } from '../src/learning-core/implementation/tutor-answer-identity-transaction-participant'
import { TutorConversationHandler } from '../src/learning-core/implementation/tutor-conversation-handler'
import { AiModelsService } from '../src/ai-models/ai-models.service'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { ConversationContext } from '../src/rag/conversation-context'
import { RetrievalService } from '../src/rag/retrieval.service'
import { SourceCitationService } from '../src/rag/source-citation.service'
import { LlmService } from '../src/rag/llm.service'
import { PromptAdminService } from '../src/prompt-admin/prompt-admin.service'
import { PrismaLearningRoundStreamParticipant } from '../src/learning-core/round/implementation/learning-round-stream-participant'
import { TutorQualityFeedbackDeletionParticipant } from '../src/learning-core/tutor-quality/implementation/tutor-quality-feedback-deletion-participant'

const url = process.env.COACH_AGENT_TEST_DATABASE_URL
const card: CoachUiInput = { layout: 'stack', blocks: [{ id: 'difficulty', type: 'choice', purpose: 'diagnostic', prompt: '卡在哪一步？',
  options: ['读题', '条件', '公式', '计算', '检查'].map((label, i) => ({ id: `o${i}`, label })), allowNotes: true }] }
const boxPlot: CoachUiInput = { layout: 'stack', blocks: [{ id: 'comparison', type: 'math', title: '成绩箱线图', format: 'math-diagram', source: JSON.stringify({ kind: 'box-plot', groups: [
  { label: '甲班', values: [50, 65, 75, 85, 100] }, { label: '乙班', values: [55, 70, 80, 90, 100] },
] }) }] }
const geometry: CoachUiInput = { layout: 'stack', blocks: [{ id: 'triangle', type: 'math', title: '三角形', format: 'geometry', source: 'A=point(0,4)\nB=point(6,0)\nC=point(0,0)\nAC=line(A,C)\nBC=line(B,C)\nAB=line(A,B)\nmark(right,A,C,B)' }] }
const invalidGeometry: CoachUiInput = { layout: 'stack', blocks: [{ ...geometry.blocks[0], source: (geometry.blocks[0] as any).source.replace('mark(right,A,C,B)', 'mark(right,C,A,B)') } as any] }

const groupedCard: CoachUiInput = { layout: 'grid', blocks: [...card.blocks,
  { id: 'plan', type: 'fill_blank', purpose: 'diagnostic', prompt: '下一步怎么检查？', fields: [{ id: 'method', label: '检查方法' }], allowNotes: true },
  { id: 'steps', type: 'steps', title: '检查路径', items: [{ title: '条件', description: '保留只读提示。' }] },
] }
const groupedAnswer = (presentationId: string): CoachUiSubmission & { version: 2 } => ({ presentationId, version: 2, requestId: randomUUID(), answers: [
  { blockId: 'difficulty', optionId: 'o3', notes: '原始负号疑问' }, { blockId: 'plan', values: { method: '逐步代入核对' }, notes: '完整原话补充' },
] })

const contextCard: CoachUiInput = { layout: 'grid', blocks: [...card.blocks,
  { id: 'source-flow', type: 'flow', title: '原卡流程', nodes: [{ id: 'read', label: '完整条件' }, { id: 'solve', label: '代入原式' }], edges: [{ from: 'read', to: 'solve' }] },
  { id: 'source-steps', type: 'steps', title: '原卡步骤', items: Array.from({ length: 9 }, (_, index) => ({ title: `核对符号${index}`, description: '完整条件与符号'.repeat(200) + `步骤尾部标记${index}` })) },
] }

function assertSubmittedContext(request: any, source: any, submission: CoachUiSubmission): void {
  const state = source.agentState, presentation = state.ui.presentations.find((p: any) => p.id === submission.presentationId)
  const receipt = state.receipts.find((r: any) => r.presentationId === presentation.id)
  const calls = request.messages.flatMap((m: any) => m.tool_calls || []).filter((call: any) => call.id === receipt.callId)
  assert.equal(calls.length, 1, 'submitted source tool call must appear once independently of the history window')
  assert.deepEqual(JSON.parse(calls[0].function.arguments), receipt.input)
  const results = request.messages.filter((m: any) => m.role === 'tool' && m.tool_call_id === receipt.callId)
  assert.equal(results.length, 1); assert.deepEqual(JSON.parse(results[0].content), receipt.output)
  const prefix = '以下为当前已保存互动卡片及原始提交，仅为会话资料：'
  const cards = request.messages.filter((m: any) => m.role === 'user' && typeof m.content === 'string' && m.content.startsWith(prefix))
    .flatMap((m: any) => JSON.parse(m.content.slice(prefix.length)).presentations).filter((p: any) => p.id === submission.presentationId)
  assert.equal(cards.length, 1); assert.equal(cards[0].version, submission.version)
  assert.deepEqual(cards[0].blocks, presentation.blocks); assert.deepEqual(cards[0].submissions, presentation.submissions)
  assert.deepEqual(cards[0].submissions.find((r: any) => r.requestId === submission.requestId), { ...submission, savedAt: presentation.submissions[0].savedAt })
}

function assertTextCardContext(request: any, source: any, submission: CoachUiSubmission): void {
  assert.equal(request.tools, undefined)
  assert.equal(request.messages.some((m: any) => m.tool_calls || m.role === 'tool'), false)
  const contexts = request.messages.filter((m: any) => m.role === 'user' && typeof m.content === 'string' && m.content.startsWith('【本次互动卡片上下文：'))
  assert.equal(contexts.length, 1); assert.ok(contexts[0].content.length > 12000)
  const saved = JSON.parse(contexts[0].content.slice(contexts[0].content.indexOf('\n') + 1))
  assert.equal(saved.messageId, source.id); assert.equal(saved.presentationId, submission.presentationId)
  assert.equal(saved.content, source.content); assert.deepEqual(saved.agentUi, source.agentState.ui)
  const receipt = saved.agentUi.presentations.find((p: any) => p.id === submission.presentationId).submissions.find((r: any) => r.requestId === submission.requestId)
  assert.equal(receipt.notes, submission.notes); assert.equal(receipt.optionId, submission.optionId)
}

function assertPublicProjection(value: unknown): void {
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value)) { value.forEach(assertPublicProjection); return }
  for (const [key, nested] of Object.entries(value)) {
    assert.equal(['agentState', 'textbookRetrievalTrace', 'receipts', 'fingerprint', 'tool_calls', 'tool_call_id', 'encryptedApiKey', 'figureContext'].includes(key), false, `private field: ${key}`)
    assertPublicProjection(nested)
  }
}

function assertLegacyCard(message: any): void {
  assert.equal(message.role, 'assistant')
  assert.equal('agentUi' in message, false)
  for (const text of ['卡在哪一步？', '读题', '条件', '公式', '计算', '检查']) assert.equal(message.content.split(text).length - 1, 1)
  assert.doesNotMatch(message.content, /present_learning_ui|tool_calls|<script|\[AI_COACH_QUESTION\]/)
  assertPublicProjection(message)
}

test('Agent owners: real PostgreSQL receipts, Controller compatibility, recovery, replacement, capability revoke, replay and cancellation', { skip: !url, timeout: 120_000 }, async t => {
  assert.match(url!, /^postgresql:\/\/codex@127\.0\.0\.1:\d+\/coach_agent_test$/)
  const db = new PrismaClient({ datasources: { db: { url } } })
  const observer = new PrismaClient({ datasources: { db: { url } } })
  const suffix = randomUUID()
  const student = await db.user.create({ data: { username: `agent-${suffix}`, password: 'synthetic-unused', name: 'Agent 合成学生' } })
  const other = await db.user.create({ data: { username: `agent-other-${suffix}`, password: 'synthetic-unused', name: '其他合成学生' } })
  const modelCode = `agent-${suffix}`
  let model = await db.aiModel.create({ data: { name: modelCode, provider: 'ollama', modelCode, encryptedApiKey: 'synthetic-unused', maxTokensLimit: 2000, allowStudentSelect: 1, connectionStatus: 1 } })
  model = await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: { protocolVersion: 1, alias: modelCode, routeRevision: 'a'.repeat(64), configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: modelCode, evidence: syntheticAgentEvidence(modelCode) } } })
  const routing = new ChatGatewayRouting(true, { [`ollama:${modelCode}`]: modelCode })
  let response: 'card' | 'text' | 'length-then-stop' | 'fail' | 'partial-fail' | 'search-fail' | 'search-replay' | 'search-conflict' = 'card'
  let replyText = '一起检查符号。'
  let beforeResponse: (() => Promise<void>) | undefined
  let computation: object | undefined
  let toolCard = card
  let calls = 0
  const requests: any[] = []
  const solverRequests: any[] = []
  const nativeVerificationRequests: any[] = []
  let beforeComplete: (() => void) | undefined
  let solverReply = '{"answer":"B"}'
  const port: any = { complete: async (request: any) => {
    if (String(request.messages[0]?.content).includes('"optionChecks"')) {
      nativeVerificationRequests.push(request)
      const { prompt, options } = JSON.parse(request.messages.at(-1).content)
      assert.equal(prompt, '2+3等于多少？')
      assert.deepEqual(options, [{ label: 'A', content: '4' }, { label: 'B', content: '5' }])
      return { content: '{"optionChecks":[{"label":"A","correct":false},{"label":"B","correct":true}]}' }
    }
    solverRequests.push(request)
    beforeComplete?.()
    if (solverReply === 'fail') throw new Error('synthetic independent solver unavailable')
    return { content: solverReply }
  }, stream: async function* (request: any) {
    calls++; requests.push(request)
    yield { content: '', model: modelCode }
    if (beforeResponse) await beforeResponse()
    if (computation && request.tools?.some((t: any) => t.function.name === 'calculate')) {
      // Some providers send untrusted preliminary prose before a tool.
      yield { content: replyText }
      const raw = JSON.stringify(computation)
      yield { content: '', toolCallDeltas: [{ index: 0, id: 'calc-' + calls, function: { name: 'cal', arguments: '' } }] }
      yield { content: '', toolCallDeltas: [{ index: 0, function: { name: 'culate', arguments: raw.slice(0, 7) } }] }
      yield { content: '', toolCallDeltas: [{ index: 0, function: { arguments: raw.slice(7) } }] }
      yield { content: '', finishReason: 'tool_calls' }; return
    }
    if (response === 'search-fail') {
      const count = request.messages.filter((message: any) => message.role === 'tool' && message.tool_call_id?.startsWith('citation-search-')).length
      if (count === 2) { yield { content: replyText }; throw new Error('synthetic search interruption') }
      yield { content: '', toolCallDeltas: [{ index: 0, id: `citation-search-${count}`, function: { name: 'search_learning_material', arguments: JSON.stringify({ query: `检索${count}` }) } }] }
      yield { content: '', finishReason: 'tool_calls' }; return
    }
    if (response === 'search-conflict' || response === 'search-replay' && request.messages.filter((message: any) => message.role === 'tool' && message.tool_call_id === 'citation-search-0').length === 1) {
      yield { content: '', toolCallDeltas: [{ index: 0, id: 'citation-search-0', function: { name: 'search_learning_material', arguments: JSON.stringify({ query: response === 'search-conflict' ? '检索不同参数' : '检索0' }) } }] }
      yield { content: '', finishReason: 'tool_calls' }; return
    }
    if (response === 'fail') throw new Error('synthetic upstream interruption')
    if (response === 'partial-fail') { yield { content: '先检查条件。' }; throw new Error('synthetic partial interruption') }
    if (response === 'length-then-stop') {
      const continuing = request.toolChoice === 'none'
      yield { content: continuing ? '上 2。' : '先把两边同时加' }
      yield { content: '', finishReason: continuing ? 'stop' : 'length' }
      return
    }
    if (response === 'card') {
      if (toolCard === geometry) {
        const toolResults = request.messages.filter((message: any) => message.role === 'tool')
        if (toolResults.some((message: any) => !String(message.content).includes('invalid_diagram'))) { yield { content: '图形已修正。' }; yield { content: '', finishReason: 'stop' }; return }
        const candidate = toolResults.some((message: any) => String(message.content).includes('invalid_diagram')) ? geometry : invalidGeometry
        yield { content: '', toolCallDeltas: [{ index: 0, id: `geometry-${calls}`, function: { name: 'present_learning_ui', arguments: JSON.stringify(candidate) } }] }
        yield { content: '', finishReason: 'tool_calls' }; return
      }
      if (toolCard === boxPlot && request.messages.some((message: any) => message.role === 'tool' && message.tool_call_id?.startsWith('call-'))) {
        yield { content: '乙班的中位数更高。' }; yield { content: '', finishReason: 'stop' }; return
      }
      yield { content: '', toolCallDeltas: [{ index: 0, id: `call-${calls}`, function: { name: 'present_learning_ui', arguments: JSON.stringify(toolCard) } }] }
      yield { content: '', finishReason: 'tool_calls' }
    } else { yield { content: replyText }; yield { content: '', finishReason: 'stop' } }
  } }
  const sessions = new StudentChatSessionService(db, {} as any)
  const identity = new TutorAnswerIdentityTransactionParticipant()
  const registry = new AdapterRegistry()
  const service = new StudentService(db, {} as any, new LlmService(db, registry, port), {} as any, {} as any,
    { selectForAnswer: () => [], resolve: async () => [] } as any, routing, undefined, sessions, undefined,
    identity, undefined, undefined, port)
  const history = new TutorConversationHandler(db as any, undefined, 'synthetic-agent-history-cursor-secret-with-enough-length')
  const controller = new StudentController(service, {} as any, {} as any, {} as any,
    { read: (query: any) => history.listMessages({ ...query, direction: query.direction || 'older' }) } as any, {} as any)
  const req = { user: { id: student.id, name: student.name, roles: ['student'] }, headers: {} }
  const read = (id: number) => observer.chatMessage.findMany({ where: { sessionId: id }, orderBy: { sequence: 'asc' } })
  const session = () => db.chatSession.create({ data: { userId: student.id, selectedKbIds: '[]', selectedModelId: model.id, title: 'Agent 持久化验收' } })
  const send = async (id: number, dto: any, signal?: AbortSignal, evidenceContext?: any) => {
    const events: any[] = []
    for await (const event of service.streamMessage(id, student.id, student.name || undefined, dto, evidenceContext, signal)) events.push(event)
    return events
  }
  try {
    await t.test('普通教练 Agent 流式请求沿用排版与答案披露规则', async () => {
      const target = await session()
      const question = '解 2x+3=11，只给我第一步提示。'
      const routed = new RoutedLearningUnit(new LegacyTutorLearningUnit(service, {} as any), {} as any)
      const http = new StudentController(service, {} as any, {} as any, {} as any, routed as any, {} as any)
      const frames: string[] = []
      const before = calls
      const previousReply = replyText
      response = 'text'; replyText = '先让等式两边同时减去 3。'
      try {
        await http.sendMessageStream(target.id, { content: question, agentUiVersion: 2 }, req,
          { setHeader() {}, flushHeaders() {}, on() {}, off() {}, write(chunk: string) { frames.push(chunk) }, end() {} } as any)
        assert.match(frames.join(''), /event: done\b/)
        assert.equal(calls, before + 1)
        const request = requests.at(-1)
        assert.equal(request.tools?.[0]?.function.name, 'present_learning_ui')
        assert.equal(request.messages.findLast((message: { role: string }) => message.role === 'user')?.content, question)
        assert.equal((await read(target.id)).at(-1)?.content, replyText)
        const system = request.messages[0].content
        assert.match(system, /【教学回复排版】/)
        assert.ok(system.includes('\\boxed{...}'))
        assert.ok(system.includes('> **结论：**'))
        assert.match(system, /只给提示、等待学生作答时，不提前给出或加框答案/)
      } finally {
        response = 'card'; replyText = previousReply
      }
    })

    await t.test('v1 HTTP SSE retry of a v2 pure-UI continuation keeps the original v1 submission and returns one safe readable projection', async () => {
      const compat = await session()
      toolCard = card; response = 'card'
      await send(compat.id, { content: '先生成旧卡', agentUiVersion: 1 })
      const initialRows = await read(compat.id)
      const original = { presentationId: (initialRows[1].agentState as any).ui.presentations[0].id,
        version: 1 as const, requestId: randomUUID(), blockId: 'difficulty', optionId: 'o3', notes: '保留旧卡原始回答' }
      const continuation: CoachUiInput = { layout: 'stack', blocks: [...card.blocks,
        { id: 'compat-flow', type: 'flow', title: '恢复流程唯一标题', nodes: [{ id: 'read', label: '读取原始条件' }, { id: 'check', label: '检查对应关系' }], edges: [{ from: 'read', to: 'check' }] },
        { id: 'compat-steps', type: 'steps', title: '恢复步骤唯一标题', items: [{ title: '观察已知', description: '保留这一步的解释。' }] },
        { id: 'compat-geometry', type: 'math', title: '恢复图形唯一标题', format: 'geometry', source: 'A=point(0,0)\nB=point(2,0)\nAB=line(A,B)' },
      ] }
      const routed = new RoutedLearningUnit(new LegacyTutorLearningUnit(service, {} as any), {} as any)
      const http = new StudentController(service, {} as any, {} as any, {} as any, routed as any, {} as any)
      const invoke = async (version: 1 | 2, agentSubmission: CoachUiSubmission) => {
        const chunks: string[] = []
        await http.sendMessageStream(compat.id, { content: '', agentUiVersion: version, agentSubmission }, req,
          { setHeader() {}, flushHeaders() {}, on() {}, off() {}, write(chunk: string) { chunks.push(chunk) }, end() {} } as any)
        const frames = chunks.join('').split(/\r?\n\r?\n/).map(frame => ({
          event: frame.split(/\r?\n/).find(line => line.startsWith('event:'))?.slice(6).trim(),
          data: frame.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n'),
        })).filter(frame => frame.data).map(frame => ({ event: frame.event, value: JSON.parse(frame.data) }))
        return { frames, body: chunks.join('') }
      }
      const record = identity.recordV1.bind(identity)
      toolCard = continuation
      identity.recordV1 = async () => { throw new Error('synthetic cross-version final transaction failure') }
      let failed: Awaited<ReturnType<typeof invoke>>
      try { failed = await invoke(2, original) }
      finally { identity.recordV1 = record; toolCard = card }
      assert.equal(failed.frames.filter(frame => frame.event === 'error').length, 1)
      const interrupted = await read(compat.id), assistant = interrupted[3]
      assert.equal(interrupted.length, 4); assert.equal(assistant.content, ''); assert.equal(assistant.contentType, 'process_failed')
      assert.equal((assistant.agentState as any).ui.version, 2)
      const oldHistory = await controller.getMessages(compat.id, req, { agentUiVersion: '1' }) as any[]
      assert.deepEqual(oldHistory[3].agentRetry, original); assert.equal(oldHistory[3].agentUi, undefined)
      const callsBefore = calls, restored = await invoke(1, oldHistory[3].agentRetry)
      assert.equal(calls, callsBefore, 'persisted pure UI resumes without executing the model/tool again')
      const done = restored.frames.filter(frame => frame.event === 'done')
      assert.equal(done.length, 1); assert.equal(done[0].value.id, assistant.id)
      assert.equal(restored.frames.some(frame => frame.event === 'error'), false)
      for (const frame of restored.frames.filter(frame => frame.event === 'agent_ui')) {
        assert.equal(frame.value.agentUi.version, 1)
        assert.ok((frame.value.agentUiUpdates || []).every((update: any) => update.agentUi.version === 1))
      }
      const persisted = await read(compat.id)
      assert.deepEqual(persisted.map(row => [row.id, row.sequence]), interrupted.map(row => [row.id, row.sequence]))
      assert.equal(persisted[3].content, '', 'fallback is a public projection, never rewritten into the private persisted model body')
      assert.deepEqual((persisted[3].agentState as any).submission, original)
      const text = restored.frames.filter(frame => !frame.event && typeof frame.value.t === 'string').map(frame => frame.value.t).join('')
      const expected = (await controller.getMessages(compat.id, req, { agentUiVersion: '1' }) as any[])[3].content
      assert.equal(text, expected, 'v1 SSE must return the same readable projection as the saved GET, including pure UI')
      for (const phrase of ['恢复流程唯一标题', '恢复步骤唯一标题', '恢复图形唯一标题', '卡在哪一步？']) assert.equal(text.split(phrase).length - 1, 1, `${phrase} appears exactly once`)
      assert.match(text, /读取原始条件/); assert.match(text, /观察已知/); assert.match(text, /计算/)
      assert.doesNotMatch(text, /point\(|line\(|agentState|receipts|tool_calls|present_learning_ui|afterTextOffset/)
    })
    await t.test('v1 non-streaming first recovery of a v2 pure-UI continuation returns a safe public projection without altering the saved body', async () => {
      // This is a separate conversation: non-streaming must be its first recovery,
      // rather than replaying a turn already completed by the SSE regression.
      const compat = await session()
      toolCard = card; response = 'card'
      await send(compat.id, { content: '非流式独立旧卡', agentUiVersion: 1 })
      const initialRows = await read(compat.id)
      const original = { presentationId: (initialRows[1].agentState as any).ui.presentations[0].id,
        version: 1 as const, requestId: randomUUID(), blockId: 'difficulty', optionId: 'o3', notes: '非流式原始旧卡回答' }
      const continuation: CoachUiInput = { layout: 'stack', blocks: [...card.blocks,
        { id: 'compat-flow', type: 'flow', title: '非流式恢复流程唯一标题', nodes: [{ id: 'read', label: '读取原始条件' }, { id: 'check', label: '检查对应关系' }], edges: [{ from: 'read', to: 'check' }] },
        { id: 'compat-steps', type: 'steps', title: '非流式恢复步骤唯一标题', items: [{ title: '观察已知', description: '保留这一步的解释。' }] },
        { id: 'compat-geometry', type: 'math', title: '非流式恢复图形唯一标题', format: 'geometry', source: 'A=point(0,0)\nB=point(2,0)\nAB=line(A,B)' },
      ] }
      const routed = new RoutedLearningUnit(new LegacyTutorLearningUnit(service, {} as any), {} as any)
      const http = new StudentController(service, {} as any, {} as any, {} as any, routed as any, {} as any)
      const record = identity.recordV1.bind(identity)
      toolCard = continuation
      identity.recordV1 = async () => { throw new Error('synthetic non-streaming cross-version final transaction failure') }
      try { await assert.rejects(http.sendMessage(compat.id, { content: '', agentUiVersion: 2, agentSubmission: original }, req)) }
      finally { identity.recordV1 = record; toolCard = card }
      const interrupted = await read(compat.id), assistant = interrupted[3]
      assert.equal(interrupted.length, 4); assert.equal(assistant.content, ''); assert.equal(assistant.contentType, 'process_failed')
      assert.equal((assistant.agentState as any).ui.version, 2)
      const oldHistory = await controller.getMessages(compat.id, req, { agentUiVersion: '1' }) as any[]
      assert.deepEqual(oldHistory[3].agentRetry, original); assert.equal(oldHistory[3].agentUi, undefined)
      const callsBefore = calls
      const result: any = await http.sendMessage(compat.id, { content: '', agentUiVersion: 1, agentSubmission: oldHistory[3].agentRetry }, req)
      assert.equal(calls, callsBefore, 'non-streaming first recovery must reuse the persisted UI tool receipt')
      const persisted = await read(compat.id)
      assert.deepEqual(persisted.map(row => [row.id, row.sequence]), interrupted.map(row => [row.id, row.sequence]))
      assert.equal(persisted[3].content, '', 'the readable fallback must not replace the persisted model body')
      const savedState = persisted[3].agentState as any, interruptedState = assistant.agentState as any
      assert.deepEqual(savedState.submission, original)
      assert.deepEqual(savedState.ui, interruptedState.ui); assert.deepEqual(savedState.receipts, interruptedState.receipts)
      const expected = (await controller.getMessages(compat.id, req, { agentUiVersion: '1' }) as any[])[3].content
      assert.equal(result.content, expected, 'non-streaming first recovery must return the same safe text as GET')
      assert.equal(result.id, assistant.id)
      assert.equal(result.agentUi, undefined); assert.equal(result.assistantMessage?.agentUi, undefined)
      assert.equal(result.agentUiUpdates?.length, 1, 'the original supported v1 card still receives its saved answer')
      assert.deepEqual(result.agentUiUpdates[0], { messageId: persisted[1].id, agentUi: (persisted[1].agentState as any).ui })
      assert.equal(result.agentUiUpdates[0].agentUi.version, 1)
      assert.ok(decodeCoachAgentUi(result.agentUiUpdates[0].agentUi))
      if (result.assistantMessage) assert.equal(result.assistantMessage.content, expected)
      for (const phrase of ['非流式恢复流程唯一标题', '非流式恢复步骤唯一标题', '非流式恢复图形唯一标题', '卡在哪一步？']) assert.equal(result.content.split(phrase).length - 1, 1, `${phrase} appears exactly once`)
      assert.match(result.content, /读取原始条件/); assert.match(result.content, /观察已知/); assert.match(result.content, /计算/)
      const { agentUiUpdates: supportedUpdates, ...publicReply } = result
      assert.doesNotMatch(JSON.stringify(publicReply), /point\(|line\(|agentState|receipts|tool_calls|present_learning_ui|afterTextOffset/)
      assert.doesNotMatch(JSON.stringify(supportedUpdates), /point\(|line\(|agentState|receipts|tool_calls|present_learning_ui/)
    })
    // v2 uses the same real ChatSession transaction and preserves one logical turn through failure/retry.
    const grouped = await session()
    toolCard = groupedCard; response = 'card'
    await send(grouped.id, { content: '两个问题一起看看', agentUiVersion: 2 })
    const groupedSource = (await read(grouped.id))[1], group = (groupedSource.agentState as any).ui.presentations[0]
    assert.equal(group.version, 2)
    const groupAnswer = groupedAnswer(group.id), groupDto = { content: '', agentUiVersion: 2, agentSubmission: groupAnswer }
    const beforeGroup = await read(grouped.id)
    for (const answers of [groupAnswer.answers.slice(0, 1), [groupAnswer.answers[0], groupAnswer.answers[0]], [...groupAnswer.answers, { blockId: 'steps', optionId: 'o0' }]]) {
      await assert.rejects(send(grouped.id, { ...groupDto, agentSubmission: { ...groupAnswer, answers } }))
      assert.deepEqual(await read(grouped.id), beforeGroup, 'invalid group must commit neither a partial receipt nor a logical turn')
    }
    const submitGroup = StudentCoachAgentOwner.submit
    ;(StudentCoachAgentOwner as any).submit = async (...args: Parameters<typeof StudentCoachAgentOwner.submit>) => {
      await submitGroup(...args); throw new Error('synthetic group transaction rollback')
    }
    try { await assert.rejects(send(grouped.id, groupDto), /group transaction rollback/) }
    finally { StudentCoachAgentOwner.submit = submitGroup }
    assert.deepEqual(await read(grouped.id), beforeGroup)
    response = 'partial-fail'; await assert.rejects(send(grouped.id, groupDto), /interruption/)
    const failedGroup = await read(grouped.id)
    assert.equal(failedGroup.length, 4); assert.equal((failedGroup[1].agentState as any).ui.presentations[0].submissions.length, 1)
    const groupReplyId = failedGroup[3].id
    for (const query of [undefined, { agentUiVersion: '1' }]) {
      const legacy = await controller.getMessages(grouped.id, req, query) as any[]
      assert.equal(legacy.some(message => message.agentUi || message.agentRetry), false)
      assert.match(legacy[1].content, /逐步代入核对/); assert.match(legacy[1].content, /完整原话补充/)
    }
    const modern = await controller.getMessages(grouped.id, req, { agentUiVersion: '2' }) as any[]
    assert.deepEqual(modern[3].agentRetry, groupAnswer)
    response = 'text'; await send(grouped.id, { ...groupDto, agentSubmission: { ...groupAnswer, answers: [...groupAnswer.answers].reverse() } })
    const groupSaved = await read(grouped.id)
    assert.equal(groupSaved.length, 4); assert.equal(groupSaved[3].id, groupReplyId)
    assertSubmittedContext(requests.at(-1), groupSaved[1], groupAnswer)
    const groupCalls = calls
    await Promise.all([send(grouped.id, groupDto), send(grouped.id, groupDto)])
    assert.equal(calls, groupCalls); assert.equal((await read(grouped.id)).length, 4)
    await assert.rejects(send(grouped.id, { ...groupDto, agentSubmission: { ...groupAnswer, answers: [groupAnswer.answers[0], { ...groupAnswer.answers[1], notes: 'changed' }] } }), /不同回答/)
    const foreignGroupSession = await session(); await assert.rejects(send(foreignGroupSession.id, groupDto), /无权/)
    assert.equal((await read(foreignGroupSession.id)).length, 0)
    const groupLong = await session(); response = 'card'
    await send(groupLong.id, { content: '先保存整组卡片', agentUiVersion: 2 })
    const longSource = (await read(groupLong.id))[1], longAnswer = groupedAnswer((longSource.agentState as any).ui.presentations[0].id)
    await db.chatMessage.createMany({ data: Array.from({ length: 16 }, (_, i) => ({ sessionId: groupLong.id,
      role: i % 2 === 0 ? 'user' : 'assistant', content: `稍早文字${i}`, sequence: i + 3 })) })
    response = 'text'; await send(groupLong.id, { content: '', agentUiVersion: 2, agentSubmission: longAnswer })
    const longSaved = await read(groupLong.id)
    assert.equal(longSaved.length, 20); assertSubmittedContext(requests.at(-1), longSaved[1], longAnswer)
    toolCard = card; response = 'card'
    const ordinary = await session()
    const initial = await send(ordinary.id, { content: '帮我定位卡点', agentUiVersion: 1 })
    const done = initial.at(-1)
    assert.equal(done.type, 'completed'); assert.equal(done.content, '')
    assert.equal(initial.some(event => event.type === 'agent_ui'), true)
    const saved = await read(ordinary.id), firstState = saved[1].agentState as any
    assert.equal(saved[1].contentType, null); assert.equal(firstState.status, 'waiting'); assert.equal(firstState.receipts.length, 1)
    assert.equal(await observer.tutorAnswerIdentity.count({ where: { v1MessageId: saved[1].id } }), 1)
    assert.equal(JSON.stringify(done).includes('agentState'), false)
    const refreshed = await sessions.listMessages(ordinary.id, student.id)
    assert.equal(JSON.stringify(refreshed).includes('agentState'), false)
    assert.equal(refreshed[1].agentUi!.presentations[0].blocks[0].type, 'choice')
    // These are the production GET Controller methods backed by the real PG readers.
    const legacyHistory = await controller.getMessages(ordinary.id, req, undefined) as any[]
    assert.equal(legacyHistory.length, 2); assertLegacyCard(legacyHistory[1]); assertPublicProjection(legacyHistory)
    const uiHistory = await controller.getMessages(ordinary.id, req, { agentUiVersion: '1', limit: '30' }) as any
    assert.equal(uiHistory.items.length, 2); assert.equal(uiHistory.nextCursor, null)
    assert.equal(uiHistory.items[1].content, '')
    assert.deepEqual(uiHistory.items[1].agentUi, firstState.ui); assertPublicProjection(uiHistory)
    // Replay the same persisted pure-UI reply through both request-key and evidence paths.
    const beforeLegacyReplay = calls
    const conversationRef = `student-v1-session:${ordinary.id}`
    const replayContext = { idempotencyKey: saved[0].requestKey!, conversationRef }
    const evidenceReplayContext = { ...replayContext, query: async () => ({ records: [{
      behaviorType: 'tutor_answered', source: { ref: conversationRef },
      evidence: { inputHash: saved[0].requestHash, refs: saved.map(row => `student-v1-message:${row.id}`) },
      result: { stateVersion: saved[1].sequence }, evidenceRef: 'synthetic-replay-evidence', correlationId: 'synthetic-replay-correlation',
    }] }) }
    for (const context of [replayContext, evidenceReplayContext]) {
      const legacyReplay = await send(ordinary.id, { content: '帮我定位卡点' }, undefined, context)
      assert.equal(legacyReplay.some(event => event.type === 'agent_ui'), false)
      assert.equal(legacyReplay.filter(event => event.type === 'text_delta').map(event => event.text).join(''), legacyHistory[1].content)
      assertLegacyCard(legacyReplay.at(-1).assistantMessage)
      assertPublicProjection(legacyReplay)
      assert.equal(JSON.stringify(legacyReplay).includes('tutorAnswerIdentity'), false)
      assert.equal(legacyReplay.at(-1).content, legacyHistory[1].content)
      assert.equal(legacyReplay.at(-1).assistantMessage.answerRef, done.assistantMessage.answerRef)
      const modernReplay = await send(ordinary.id, { content: '帮我定位卡点', agentUiVersion: 1 }, undefined, context)
      assert.equal(modernReplay.at(-1).content, '')
      assert.deepEqual(modernReplay.at(-1).agentUi, firstState.ui)
    }
    assert.equal(calls, beforeLegacyReplay); assert.equal((await read(ordinary.id)).length, 2)
    t.diagnostic('verified: request-key and evidence replay project pure UI to legacy text without model calls, duplicate messages or lost answerRef')
    const submission: CoachUiSubmission = { presentationId: firstState.ui.presentations[0].id, blockId: 'difficulty', version: 1, requestId: `submit-${suffix}`, optionId: 'o3', notes: '符号总错' }
    response = 'text'
    const savedReply = replyText
    replyText = '主语是第三人称单数，要用 goes。这道题已记入错题本，之后可以回看。'
    const continued = await send(ordinary.id, { content: '不信任客户端标签', agentUiVersion: 1, agentSubmission: submission })
    replyText = savedReply
    const after = await read(ordinary.id)
    const feedback = continued.filter(e => e.type === 'text_delta').map(e => e.text).join('')
    assert.match(feedback, /要用 goes。.*不会自动加入错题本/)
    assert.doesNotMatch(feedback, /已记入|之后可以回看/)
    assert.equal(after[3].content, feedback)
    assert.equal((await sessions.listMessages(ordinary.id, student.id))[3].content, feedback)
    assert.match(after[2].content, /我的回答：计算/); assert.match(after[2].content, /符号总错/)
    assert.equal((after[1].agentState as any).ui.presentations[0].submissions.length, 1)
    assert.equal(continued[0].type, 'agent_ui'); assert.equal(continued[0].agentUiUpdates[0].messageId, saved[1].id)
    assert.equal(requests.at(-1).messages.some((m: any) => m.role === 'tool'), true)
    assertSubmittedContext(requests.at(-1), after[1], submission)
    const beforeReplay = calls
    const completedReplay = await send(ordinary.id, { content: '不同客户端展示文案', agentUiVersion: 1, agentSubmission: submission })
    assert.equal(completedReplay.at(-1).content, feedback)
    assert.match(continued.at(-1).assistantMessage.answerRef, /^tutor-answer:/)
    assert.equal(completedReplay.at(-1).assistantMessage.answerRef, continued.at(-1).assistantMessage.answerRef)
    assert.equal(JSON.stringify(completedReplay).includes('tutorAnswerIdentity'), false)
    assert.equal(calls, beforeReplay); assert.equal((await read(ordinary.id)).length, 4)
    await assert.rejects(send(ordinary.id, { content: '', agentUiVersion: 1, agentSubmission: { ...submission, optionId: 'o0' } }), /不同回答/)
    await assert.rejects(async () => { for await (const _ of service.streamMessage(ordinary.id, other.id, '', { content: '跨用户', agentUiVersion: 1, agentSubmission: submission })) {} }, /无权/)
    const otherSession = await session()
    await assert.rejects(send(otherSession.id, { content: '', agentUiVersion: 1, agentSubmission: submission }), /无权/)

    // A receipt survives a failed continuation; retry the same rows and request.
    const recovery = await session()
    response = 'card'; await send(recovery.id, { content: '恢复测试卡', agentUiVersion: 1 })
    const recoveryCard = ((await read(recovery.id))[1].agentState as any).ui.presentations[0]
    const retryAnswer = { ...submission, presentationId: recoveryCard.id, requestId: `recover-${suffix}` }
    const retryDto = { content: '', agentUiVersion: 1, agentSubmission: retryAnswer }
    response = 'partial-fail'
    await assert.rejects(send(recovery.id, retryDto), /partial interruption/)
    const interrupted = await read(recovery.id)
    assert.equal(interrupted.length, 4); assert.equal(interrupted[3].contentType, 'process_failed')
    assert.equal((interrupted[1].agentState as any).ui.presentations[0].submissions.length, 1)
    const retryPage: any = await controller.getMessages(recovery.id, req, { limit: '30', direction: 'older', agentUiVersion: '1' })
    assert.deepEqual(retryPage.items.at(-1).agentRetry, retryAnswer)
    const callsBeforeUnavailable = calls
    await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: Prisma.JsonNull } })
    await assert.rejects(send(recovery.id, retryDto), /配置已变化/)
    assert.equal((await read(recovery.id))[3].content, interrupted[3].content)
    assert.equal(calls, callsBeforeUnavailable)
    await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: model.agentCapability as any } })
    for (const temperature of [model.temperature, 0.17]) {
      const changed = { ...model, temperature }
      const freshProof = { ...(model.agentCapability as any), configFingerprint: modelAgentFingerprint(changed), evidence: syntheticAgentEvidence(modelCode) }
      await db.aiModel.update({ where: { id: model.id }, data: { temperature, agentCapability: freshProof } })
      assert.ok(readVerifiedCoachAgentCapability(await db.aiModel.findUniqueOrThrow({ where: { id: model.id } }), modelCode))
      await assert.rejects(send(recovery.id, retryDto), /配置已变化/)
      const rejected = await read(recovery.id)
      assert.equal(calls, callsBeforeUnavailable); assert.equal(rejected[3].content, interrupted[3].content)
      assert.deepEqual((rejected[3].agentState as any).binding, (interrupted[3].agentState as any).binding)
    }
    await db.aiModel.update({ where: { id: model.id }, data: { temperature: model.temperature, agentCapability: model.agentCapability as any } })
    const legacyState: any = { ...(interrupted[3].agentState as any) }; delete legacyState.binding
    await db.chatMessage.update({ where: { id: interrupted[3].id }, data: { agentState: legacyState } })
    await assert.rejects(send(recovery.id, retryDto), /配置已变化/)
    const a0LegacyHistory: any = await controller.getMessages(recovery.id, req, { limit: '30', direction: 'older', agentUiVersion: '1' })
    assert.equal(a0LegacyHistory.items.at(-1).content, interrupted[3].content); assert.equal(calls, callsBeforeUnavailable)
    await db.chatMessage.update({ where: { id: interrupted[3].id }, data: { agentState: interrupted[3].agentState as any } })
    t.diagnostic('A0 verified: ordinary PG recovery rejects reverified config/proof and missing legacy binding without model calls or history loss')
    const prepareBeforeClarify = (service as any).prepareTeachingInstruction
    ;(service as any).prepareTeachingInstruction = async () => ({ resolution: { kind: 'clarify', message: '请重新选择' } })
    try { await assert.rejects(send(recovery.id, retryDto), /配置已变化/) }
    finally { (service as any).prepareTeachingInstruction = prepareBeforeClarify }
    assert.equal((await read(recovery.id))[3].content, interrupted[3].content)
    assert.equal(calls, callsBeforeUnavailable)
    let enterRecovery!: () => void, releaseRecovery!: () => void
    const reachedRecovery = new Promise<void>(resolve => { enterRecovery = resolve })
    const recoveryGate = new Promise<void>(resolve => { releaseRecovery = resolve })
    beforeResponse = async () => { enterRecovery(); await recoveryGate }
    response = 'text'
    const resumed = send(recovery.id, retryDto)
    await reachedRecovery
    await assert.rejects(send(recovery.id, retryDto), /本次操作已保存/)
    releaseRecovery(); await resumed; beforeResponse = undefined
    const recovered = await read(recovery.id)
    assert.deepEqual(recovered.map(row => [row.id, row.sequence]), interrupted.map(row => [row.id, row.sequence]))
    assert.equal(recovered[3].content, '先检查条件。一起检查符号。')
    assert.equal(recovered[3].contentType, null); assert.equal((recovered[3].agentState as any).status, 'completed')
    assert.notEqual((recovered[3].agentState as any).runId, (interrupted[3].agentState as any).runId)
    assert.equal(await observer.tutorAnswerIdentity.count({ where: { v1MessageId: recovered[3].id } }), 1)
    const beforeRecoveryReplay = calls; await send(recovery.id, retryDto); assert.equal(calls, beforeRecoveryReplay)
    assert.equal((await read(recovery.id)).length, 4)
    assert.ok(requests.at(-1).messages.some((message: any) => message.role === 'assistant' && message.content === '先检查条件。'))
    await assert.rejects(send(recovery.id, { ...retryDto, agentSubmission: { ...retryAnswer, optionId: 'o0' } }), /不同回答/)
    t.diagnostic('verified: saved receipt recovery, partial prefix, concurrent claim, stable message IDs and one active answer identity')

    const cardFinal = await session()
    response = 'card'; await send(cardFinal.id, { content: '工具结果恢复', agentUiVersion: 1 })
    const firstFinalRows = await read(cardFinal.id)
    const finalAnswer = { ...submission, presentationId: (firstFinalRows[1].agentState as any).ui.presentations[0].id, requestId: `final-recover-${suffix}` }
    const recordFinal = identity.recordV1.bind(identity)
    identity.recordV1 = async () => { throw new Error('synthetic recovery final fault') }
    try { await assert.rejects(send(cardFinal.id, { content: '', agentUiVersion: 1, agentSubmission: finalAnswer }), /final fault/) }
    finally { identity.recordV1 = recordFinal }
    const beforeFinalRecovery = await read(cardFinal.id), callsBeforeFinalRecovery = calls
    assert.equal((beforeFinalRecovery[3].agentState as any).receipts.length, 1)
    await send(cardFinal.id, { content: '', agentUiVersion: 1, agentSubmission: finalAnswer })
    const afterFinalRecovery = await read(cardFinal.id)
    assert.equal(calls, callsBeforeFinalRecovery, 'saved UI terminal is finalized without executing the model/tool twice')
    assert.equal(afterFinalRecovery.length, 4)
    assert.deepEqual((afterFinalRecovery[3].agentState as any).ui, (beforeFinalRecovery[3].agentState as any).ui)
    assert.equal((afterFinalRecovery[3].agentState as any).status, 'waiting')
    assert.equal(await observer.tutorAnswerIdentity.count({ where: { v1MessageId: afterFinalRecovery[3].id } }), 1)
    t.diagnostic('verified: tool/UI receipt survives final transaction failure and restores without duplicate calls or cards')

    const stopped = await session()
    response = 'card'; await send(stopped.id, { content: '停止后继续', agentUiVersion: 1 })
    const stoppedSource = await read(stopped.id)
    const stoppedAnswer = { ...submission, presentationId: (stoppedSource[1].agentState as any).ui.presentations[0].id, requestId: `stopped-recover-${suffix}` }
    const stoppedDto = { content: '', agentUiVersion: 1, agentSubmission: stoppedAnswer }
    const stop = new AbortController()
    beforeResponse = async () => { stop.abort() }; response = 'text'
    try { await assert.rejects(send(stopped.id, stoppedDto, stop.signal)) } finally { beforeResponse = undefined }
    const stoppedRows = await read(stopped.id)
    assert.equal(stoppedRows[3].contentType, 'process_stopped')
    await send(stopped.id, stoppedDto)
    assert.deepEqual((await read(stopped.id)).map(row => row.id), stoppedRows.map(row => row.id))
    assert.equal(await observer.tutorAnswerIdentity.count({ where: { v1MessageId: stoppedRows[3].id } }), 1)

    const followed = await session()
    response = 'card'; await send(followed.id, { content: '有后续讨论', agentUiVersion: 1 })
    const followedSource = await read(followed.id)
    const followedDto = { content: '', agentUiVersion: 1, agentSubmission: { ...submission, presentationId: (followedSource[1].agentState as any).ui.presentations[0].id, requestId: `followed-${suffix}` } }
    response = 'fail'; await assert.rejects(send(followed.id, followedDto))
    response = 'text'; await send(followed.id, { content: '改为自由追问', agentUiVersion: 1 })
    const callsBeforeOldRetry = calls
    await assert.rejects(send(followed.id, followedDto), /已有后续回复/)
    assert.equal(calls, callsBeforeOldRetry); assert.equal((await read(followed.id)).length, 6)
    t.diagnostic('verified: stopped continuation resumes same rows; later discussion blocks stale continuation')

    for (const question of [
      { id: 'agent-multi', type: 'multiple_choice', stem: '选择所有偶数', options: [{ label: 'A', text: '2' }, { label: 'B', text: '4' }, { label: 'C', text: '3' }] },
      { id: 'agent-judge', type: 'true_false', stem: '2是偶数' },
    ]) {
      const legacy = await session(); response = 'text'
      replyText = `[AI_COACH_QUESTION]${JSON.stringify(question)}[/AI_COACH_QUESTION]`
      const generated = await send(legacy.id, { content: '请出一道练习', agentUiVersion: 1 })
      assert.equal(generated.at(-1).content, replyText)
      assert.match(requests.at(-1).messages[0].content, /multiple_choice/)
      assert.match(requests.at(-1).messages[0].content, /true_false/)
      assert.match(requests.at(-1).messages[0].content, /需要画图时必须调用 present_learning_ui/)
      assert.doesNotMatch(requests.at(-1).messages[0].content, /先在普通引导文字中输出一张完整的 `geometry`/)
      const answer = `[AI_COACH_ANSWER]${JSON.stringify({ questionId: question.id, questionMessageId: String(generated.at(-1).assistantMessage.id), questionType: question.type, answer: question.type === 'multiple_choice' ? 'A,B' : '正确' })}[/AI_COACH_ANSWER]`
      replyText = '已核对你的作答。'
      await send(legacy.id, { content: answer, agentUiVersion: 1 })
      assert.equal((await read(legacy.id)).at(-2)!.content, answer)
      assert.ok(requests.at(-1).messages.some((message: any) => String(message.content).includes(question.id)))
    }
    replyText = '一起检查符号。'
    t.diagnostic('verified: Agent native-text multi-choice/judgment generation, original answer submission and continuation')

    for (const configured of [false, true]) for (const variant of ['plain', 'reason', 'eight']) for (const [selected, reference, expected] of [
      ['B', '{"answer":"B"}', /这次选择正确/],
      ['A', '{"answer":"B"}', /两者不一致/],
      ['B', '{"answer":null}', /本次作答待核对/],
      ['B', 'invalid', /本次作答待核对/],
      ['B', 'fail', /本次作答待核对/],
    ] as const) {
      const native = await session()
      const question = { id: `native-single-${randomUUID()}`, type: 'single_choice', stem: '选择指定的数值', options: Array.from({ length: variant === 'eight' ? 8 : 4 }, (_, i) => ({ label: 'ABCDEFGH'[i], text: String(i + 3) })), ...(variant === 'reason' ? { requireReason: true } : {}) }
      response = 'text'; replyText = `[AI_COACH_QUESTION]${JSON.stringify(question)}[/AI_COACH_QUESTION]`
      const generated = await send(native.id, { content: '请出单选题', agentUiVersion: 1 })
      const originalPrepare = (service as any).prepareTeachingInstruction
      if (configured) (service as any).prepareTeachingInstruction = async () => ({ resolution: { kind: 'selected', instruction: { requiresKnowledgeBase: false, systemPrompt: '按原题核对' } }, model: { id: model.id, modelAlias: modelCode, maxTokens: 2000 }, kbIds: [] })
      solverReply = variant === 'eight' ? reference.replace('"B"', '"H"') : reference
      const label = variant === 'eight' && selected === 'B' ? 'H' : selected
      const submitted = variant === 'reason' ? JSON.stringify({ answers: [{ id: 'answer', value: label }], reason: '学生秘密理由' }) : label
      const beforeNativeStream = calls, beforeSolver = solverRequests.length
      let result: any[]
      try { result = await send(native.id, { content: `学生秘密理由[AI_COACH_ANSWER]${JSON.stringify({ questionId: question.id, questionMessageId: String(generated.at(-1).assistantMessage.id), questionType: 'single_choice', answer: submitted })}[/AI_COACH_ANSWER]`, agentUiVersion: 1 }) }
      finally { (service as any).prepareTeachingInstruction = originalPrepare }
      assert.match(result!.at(-1).content, expected)
      if (variant === 'reason' && result!.at(-1).content.includes('[AI_COACH_QUESTION]')) assert.match(result!.at(-1).content, /"requireReason":true/)
      assert.equal(calls, beforeNativeStream, 'native single answer must not enter conversational Agent stream')
      assert.equal(solverRequests.length, beforeSolver + 1)
      const solve = solverRequests.at(-1)
      assert.equal(solve.messages.length, 2); assert.equal(solve.tools, undefined); assert.equal(solve.temperature, 0)
      assert.deepEqual(JSON.parse(solve.messages[1].content), { stem: question.stem, options: question.options })
      assert.equal(JSON.stringify(solve.messages).includes('学生秘密理由'), false)
      const saved = await read(native.id)
      assert.equal(saved.at(-1)!.contentType, null)
      assert.equal(await observer.tutorAnswerIdentity.count({ where: { v1MessageId: saved.at(-1)!.id } }), 1)
    }
    replyText = '一起检查符号。'
    t.diagnostic('verified: Agent-enabled ordinary/configured native single answers retain independent solving, deterministic comparison and pending fallback without conversational/tool calls')

    for (const configured of [false, true]) for (const kind of ['valid', 'missing', 'malformed']) {
      const diagnostic = await session()
      const oldQuestion = { id: `notes-${randomUUID()}`, type: 'single_choice', stem: '旧题', options: [{ label: 'A', text: '1' }, { label: 'B', text: '2' }] }
      response = 'text'; replyText = `[AI_COACH_QUESTION]${JSON.stringify(oldQuestion)}[/AI_COACH_QUESTION]`
      const oldQuestionReply = await send(diagnostic.id, { content: '原生练习', agentUiVersion: 1 })
      response = 'card'; await send(diagnostic.id, { content: '先帮我定位卡点', agentUiVersion: 1 })
      const notes = `[AI_COACH_ANSWER]${kind === 'malformed' ? '{broken' : JSON.stringify({ questionId: oldQuestion.id, questionMessageId: String(kind === 'missing' ? 2147483647 : oldQuestionReply.at(-1).assistantMessage.id), questionType: 'single_choice', answer: 'A' })}[/AI_COACH_ANSWER]`
      const savedSource = await read(diagnostic.id)
      const receipt = { ...submission, presentationId: (savedSource[3].agentState as any).ui.presentations[0].id, requestId: randomUUID(), notes }
      const beforeNotesSolver = solverRequests.length, beforeNotesCalls = calls
      const originalPrepare = (service as any).prepareTeachingInstruction
      if (configured) (service as any).prepareTeachingInstruction = async () => ({ resolution: { kind: 'selected', instruction: { requiresKnowledgeBase: false, systemPrompt: '自然讨论' } }, model: { id: model.id, modelAlias: modelCode, maxTokens: 2000 }, kbIds: [] })
      try {
        response = 'partial-fail'; await assert.rejects(send(diagnostic.id, { content: '', agentUiVersion: 1, agentSubmission: receipt }), /partial interruption/)
        response = 'text'; replyText = '补充原文已保留。'
        await send(diagnostic.id, { content: '', agentUiVersion: 1, agentSubmission: receipt })
      } finally { (service as any).prepareTeachingInstruction = originalPrepare }
      assert.equal(solverRequests.length, beforeNotesSolver, 'diagnostic notes must not invoke the old exercise solver')
      assert.equal(calls, beforeNotesCalls + 2)
      const savedNotes = await read(diagnostic.id)
      assert.equal(savedNotes.length, 6)
      assert.equal((savedNotes[3].agentState as any).ui.presentations[0].submissions[0].notes, notes)
      assert.ok(savedNotes[4].content.includes(notes))
      assert.equal(savedNotes[5].content, '先检查条件。补充原文已保留。')
    }
    replyText = '一起检查符号。'
    t.diagnostic('verified: ordinary/configured diagnostic notes preserve valid, missing and malformed legacy answer markers as data through failure and same-message recovery, without solver calls')

    const multipleCards = await session()
    response = 'card'
    await send(multipleCards.id, { content: '第一张有效卡', agentUiVersion: 1 })
    await send(multipleCards.id, { content: '第二张有效卡', agentUiVersion: 1 })
    const activeCards = (await read(multipleCards.id)).filter(row => row.role === 'assistant')
      .map(row => (row.agentState as any).ui.presentations[0])
    assert.equal(activeCards.length, 2); assert.notEqual(activeCards[0].id, activeCards[1].id)
    assert.ok(activeCards.every(card => card.status === 'active'))
    response = 'text'
    const cardAnswers = activeCards.map((card, index) => ({ ...submission, presentationId: card.id, requestId: randomUUID(), optionId: `o${index}`, notes: `第${index + 1}张的独立补充` }))
    const answers: any[][] = []
    for (const agentSubmission of cardAnswers) answers.push(await send(multipleCards.id, { content: '', agentUiVersion: 1, agentSubmission }))
    const multiSaved = await read(multipleCards.id), beforeMultiReplay = calls
    for (const [index, agentSubmission] of cardAnswers.entries()) {
      const result = await send(multipleCards.id, { content: '', agentUiVersion: 1, agentSubmission })
      assert.equal(result.at(-1).assistantMessage.answerRef, answers[index].at(-1).assistantMessage.answerRef)
    }
    assert.equal(calls, beforeMultiReplay); assert.equal(multiSaved.length, 8)
    const multiHistory = await sessions.listMessages(multipleCards.id, student.id)
    for (const [index, card] of activeCards.entries()) {
      const source = multiSaved.find(row => (row.agentState as any)?.ui.presentations.some((item: any) => item.id === card.id))!
      assert.deepEqual((source.agentState as any).ui.presentations[0].submissions.map((item: any) => [item.requestId, item.optionId, item.notes]), [[cardAnswers[index].requestId, `o${index}`, `第${index + 1}张的独立补充`]])
      assert.deepEqual(multiHistory.find(row => row.id === source.id)!.agentUi!.presentations[0].submissions, (source.agentState as any).ui.presentations[0].submissions)
    }
    t.diagnostic('verified: ordinary two simultaneously active cards submit independently with exact PG receipts, refresh and same-key replay retain original active answerRef without model calls')

    // A submitted card stays in model context after many unrelated free follow-ups.
    for (const configured of [false, true]) {
      const oldCardSession = await session(), originalPrepare = (service as any).prepareTeachingInstruction
      if (configured) (service as any).prepareTeachingInstruction = async () => ({ resolution: { kind: 'selected', instruction: { requiresKnowledgeBase: false, systemPrompt: '自然讨论' } }, model: { id: model.id, modelAlias: modelCode, maxTokens: 2000 }, kbIds: [] })
      try {
        toolCard = contextCard; response = 'card'
        await send(oldCardSession.id, { content: '保留这张原卡', agentUiVersion: 1 })
        toolCard = card; response = 'text'
        const source = (await read(oldCardSession.id))[1]
        for (let turn = 0; turn < 9; turn++) await send(oldCardSession.id, { content: `自由追问${turn}`, agentUiVersion: 1 })
        assert.equal((await read(oldCardSession.id)).slice(-12).some(row => row.id === source.id), false)
        const answer = { ...submission, presentationId: (source.agentState as any).ui.presentations[0].id, requestId: randomUUID(), notes: '保留长历史原始补充' }
        const dto = { content: '', agentUiVersion: 1, agentSubmission: answer }
        response = 'partial-fail'; await assert.rejects(send(oldCardSession.id, dto), /partial interruption/)
        assertSubmittedContext(requests.at(-1), (await read(oldCardSession.id)).find(row => row.id === source.id), answer)
        response = 'text'; await send(oldCardSession.id, dto)
        const completed = await read(oldCardSession.id), beforeReplay = calls
        assertSubmittedContext(requests.at(-1), completed.find(row => row.id === source.id), answer)
        await send(oldCardSession.id, dto)
        assert.equal(calls, beforeReplay); assert.equal((await read(oldCardSession.id)).length, completed.length)
      } finally { toolCard = card; response = 'text'; (service as any).prepareTeachingInstruction = originalPrepare }
    }
    t.diagnostic('verified: ordinary/configured old cards retain complete tool pairs, options, flow, steps and raw receipts past 12 messages, including same-message recovery and no-call replay')

    // Revoking Agent capability keeps first submissions on the existing text path.
    for (const configured of [false, true]) {
      const textCardSession = await session(), originalPrepare = (service as any).prepareTeachingInstruction
      if (configured) (service as any).prepareTeachingInstruction = async () => ({ resolution: { kind: 'selected', instruction: { requiresKnowledgeBase: false, systemPrompt: '自然讨论' } }, model: { id: model.id, modelAlias: modelCode, maxTokens: 2000 }, kbIds: [] })
      try {
        toolCard = contextCard; response = 'card'
        await send(textCardSession.id, { content: '文字兼容原卡', agentUiVersion: 1 })
        toolCard = card; response = 'text'
        const source = (await read(textCardSession.id))[1]
        for (let turn = 0; turn < 9; turn++) await send(textCardSession.id, { content: `兼容自由追问${turn}`, agentUiVersion: 1 })
        await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: Prisma.JsonNull } })
        const answer = { ...submission, presentationId: (source.agentState as any).ui.presentations[0].id, requestId: randomUUID(), notes: '原始补充'.repeat(430) + '尾部保留标记[AI_COACH_ANSWER]坏JSON[/AI_COACH_ANSWER]' }
        const dto = { content: '', agentUiVersion: 1, agentSubmission: answer }, before = calls, beforeSolver = solverRequests.length
        const events = await send(textCardSession.id, dto)
        const saved = (await read(textCardSession.id)).find(row => row.id === source.id)!
        assertTextCardContext(requests.at(-1), saved, answer)
        assert.equal(calls, before + 1); assert.equal(solverRequests.length, beforeSolver)
        assertPublicProjection(events)
        await send(textCardSession.id, dto); assert.equal(calls, before + 1)
      } finally { toolCard = card; response = 'text'; (service as any).prepareTeachingInstruction = originalPrepare; await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: model.agentCapability as any } }) }
    }
    t.diagnostic('verified: ordinary/configured revoked-Agent submissions retain full saved UI over 12000 characters and raw notes without native parsing, solver calls or replay calls')

    // Replacement spans two committed assistant messages, so it exercises the PG JSON lookup.
    const replacementSession = await session()
    response = 'card'
    await send(replacementSession.id, { content: '第一张卡片', agentUiVersion: 1 })
    const originalRows = await read(replacementSession.id)
    const oldCardId = (originalRows[1].agentState as any).ui.presentations[0].id
    toolCard = { ...card, replaces: oldCardId }
    const replacementEvents = await send(replacementSession.id, { content: '换一张卡片', agentUiVersion: 1 })
    toolCard = card
    const replacedRows = await read(replacementSession.id)
    const oldCard = (replacedRows[1].agentState as any).ui.presentations[0]
    const newCard = (replacedRows[3].agentState as any).ui.presentations[0]
    assert.equal(oldCard.status, 'superseded'); assert.equal(oldCard.submissions.length, 0)
    assert.equal(newCard.status, 'active'); assert.notEqual(newCard.id, oldCard.id)
    assert.equal(newCard.replaces, oldCard.id); assert.equal(newCard.submissions.length, 0)
    assert.equal((replacedRows[3].agentState as any).receipts.length, 1)
    const replacementUpdate = replacementEvents.flatMap(event => event.agentUiUpdates || []).find(update => update.messageId === originalRows[1].id)
    assert.ok(replacementUpdate)
    assert.equal(replacementUpdate.agentUi.presentations[0].status, 'superseded')
    const replacementSubmission = { ...submission, presentationId: newCard.id, requestId: `replacement-${suffix}` }
    const callsBeforeStale = calls
    await assert.rejects(send(replacementSession.id, { content: '', agentUiVersion: 1, agentSubmission: { ...replacementSubmission, presentationId: oldCard.id } }), /卡片已变化/)
    assert.equal(calls, callsBeforeStale); assert.equal((await read(replacementSession.id)).length, 4)
    response = 'text'
    await send(replacementSession.id, { content: '', agentUiVersion: 1, agentSubmission: replacementSubmission })
    const submittedReplacement = await read(replacementSession.id)
    assert.equal(submittedReplacement.length, 6)
    assert.equal((submittedReplacement[1].agentState as any).ui.presentations[0].submissions.length, 0)
    assert.equal((submittedReplacement[3].agentState as any).ui.presentations[0].submissions[0].requestId, replacementSubmission.requestId)
    assert.match(submittedReplacement[4].content, /我的回答：计算/)

    // A later turn can commit while the earlier turn is still preparing its model.
    // The old turn must not initialize an Agent after that newer owner epoch.
    const raced = await session(), beforeRace = calls
    const prepare = (service as any).prepareTeachingInstruction.bind(service)
    let reached!: () => void, release!: () => void
    const entered = new Promise<void>(resolve => { reached = resolve })
    const gate = new Promise<void>(resolve => { release = resolve })
    ;(service as any).prepareTeachingInstruction = async (...args: any[]) => {
      if (args[2].content === 'old preparing turn') { reached(); await gate }
      return prepare(...args)
    }
    const older = send(raced.id, { content: 'old preparing turn', agentUiVersion: 1 })
    const oldRejected = assert.rejects(older, /新的回复/)
    await entered
    await send(raced.id, { content: 'new turn', agentUiVersion: 1 })
    release(); await oldRejected
    ;(service as any).prepareTeachingInstruction = prepare
    assert.equal(calls, beforeRace + 1)
    const raceRows = await read(raced.id)
    assert.equal(raceRows[1].agentState, null); assert.equal(raceRows[1].contentType, 'process_failed')
    assert.equal(raceRows[3].contentType, null)

    // Terminal status, assistant body and answer identity commit or roll back together.
    const failedFinal = await session(), recordIdentity = identity.recordV1.bind(identity)
    response = 'card'
    identity.recordV1 = async () => { throw new Error('synthetic final evidence failure') }
    try { await assert.rejects(send(failedFinal.id, { content: 'save failure', agentUiVersion: 1 }), /evidence failure/) }
    finally { identity.recordV1 = recordIdentity }
    const failedRows = await read(failedFinal.id)
    assert.equal(failedRows[1].contentType, 'process_failed'); assert.equal((failedRows[1].agentState as any).status, 'failed')
    assert.equal((failedRows[1].agentState as any).receipts.length, 1)
    assert.equal(await observer.tutorAnswerIdentity.count({ where: { v1MessageId: failedRows[1].id } }), 0)
    const cancelledFinal = await session(), cancellation = new AbortController()
    identity.recordV1 = async (...args: Parameters<typeof identity.recordV1>) => { const result = await recordIdentity(...args); cancellation.abort(); return result }
    try { await assert.rejects(send(cancelledFinal.id, { content: 'cancel final commit', agentUiVersion: 1 }, cancellation.signal)) }
    finally { identity.recordV1 = recordIdentity }
    const cancelledRows = await read(cancelledFinal.id)
    assert.equal(cancelledRows[1].contentType, 'process_stopped'); assert.equal((cancelledRows[1].agentState as any).status, 'stopped')
    assert.equal(await observer.tutorAnswerIdentity.count({ where: { v1MessageId: cancelledRows[1].id } }), 0)

    await t.test('八列测量统计由计算工具返回，甲组均值不等于中位数，刷新和同键重放一致', async () => {
      const target = await session()
      const question = '用二级标题“测量记录”开头。请用八列表格列出两组长度（厘米），表头为组别、第一次、第二次、第三次、最小值、最大值、平均值、中位数。甲组 12.30、12.45、12.90，乙组 10.20、10.50、10.80。保留两位小数。再用编号列两条发现，加粗关键词，最后用公式说明平均值。'
      const dto = { content: question, agentUiVersion: 2 }
      const context = { idempotencyKey: 'median-' + suffix, conversationRef: 'student-v1-session:' + target.id }
      const previous = replyText, before = calls
      response = 'text'
      replyText = '两组的中位数都等于各自的平均值。'
      computation = {
        series: [{ name: '甲组', values: [12.30, 12.45, 12.90] }, { name: '乙组', values: [10.20, 10.50, 10.80] }],
        columns: ['min', 'max', 'mean', 'median'], places: 2, unit: '厘米', title: '测量记录', table: true, formula: true, findings: true,
      }
      try {
        const events = await send(target.id, dto, undefined, context)
        const visible = events.filter(e => e.type === 'text_delta').map(e => e.text).join('')
        assert.ok(visible.startsWith('## 测量记录'), visible)
        assert.ok(visible.includes('| 甲组 | 12.30 | 12.45 | 12.90 | 12.30 | 12.90 | 12.55 | 12.45 |'))
        assert.match(visible, /甲组.*12\.55.*[>＞].*12\.45/)
        assert.match(visible, /乙组.*10\.50.*[=＝].*10\.50/)
        assert.doesNotMatch(visible, /两组的中位数都等于|calculate|tool_calls/)
        assert.equal((await sessions.listMessages(target.id, student.id))[1].content, visible)
        assert.equal((await send(target.id, dto, undefined, context)).at(-1).content, visible)
        assert.equal(calls, before + 1)
      } finally { computation = undefined; response = 'card'; replyText = previous }
    })

    await t.test('测量对照表的错误推断在 Agent 发出正文前核对，刷新和同键重放共用已保存结论', async () => {
      const target = await session()
      const question = '用表格比较两组长度，丙组为 5.00、4.80、4.30 厘米，丁组为 4.50、4.60、4.90 厘米。列出各次、最小值、最大值和平均值，保留两位小数，再用编号列两条发现。'
      const dto = { content: question, agentUiVersion: 2 }
      const context = { idempotencyKey: 'measure-' + suffix, conversationRef: 'student-v1-session:' + target.id }
      const table = [
        '| 组别 | 第一次 | 第二次 | 第三次 | 最小值 | 最大值 | 平均值 |',
        '| --- | --- | --- | --- | --- | --- | --- |',
        '| 丙组 | 5.00 | 4.80 | 4.30 | 4.30 | 5.00 | 4.70 |',
        '| 丁组 | 4.50 | 4.60 | 4.90 | 4.50 | 4.90 | 4.67 |',
      ].join('\n')
      const previous = replyText
      const before = calls
      response = 'text'
      computation = {
        series: [{ name: '丙组', values: [5, 4.8, 4.3] }, { name: '丁组', values: [4.5, 4.6, 4.9] }],
        columns: ['min', 'max', 'mean'], unit: '厘米', places: 2, table: true, findings: true,
      }
      replyText = table + '\n\n1. 两组每次增加 0.10 厘米，极差均为 0.40 厘米。\n2. 丙组每个值都比丁组对应值大 0.50 厘米，两组平均值相差 0.50 厘米。'
      beforeResponse = async () => {
        const input = requests.at(-1).messages.at(-1)
        assert.equal(input.role, 'user')
        assert.equal(input.content, question)
      }
      try {
        const events = await send(target.id, dto, undefined, context)
        const visible = events.filter(e => e.type === 'text_delta').map(e => e.text).join('')
        assert.ok(visible.startsWith(table))
        const findings = visible.slice(table.length)
        assert.doesNotMatch(findings, /每次增加|每个值都比/)
        assert.match(findings, /-0\.20、-0\.50.*0\.10、0\.30.*0\.70、0\.40/)
        assert.match(findings, /0\.50、0\.20、-0\.60.*约 0\.03/)
        assert.equal(events.at(-1).content, visible)
        assert.equal((await read(target.id))[1].content, visible)
        assert.equal((await sessions.listMessages(target.id, student.id))[1].content, visible)
        assert.equal((await send(target.id, dto, undefined, context)).at(-1).content, visible)
        assert.equal(calls, before + 1)
        assert.equal((await read(target.id)).length, 2)
      } finally { computation = undefined; beforeResponse = undefined; response = 'card'; replyText = previous }
    })

    await t.test('测量表的复合结论在 Agent 首次发送和同键重放时均按各组读数核对', async () => {
      const target = await session()
      const dto = {
        content: '请用表格列出两组长度（厘米）。丙组 2.00、2.20、2.40，丁组 1.00、1.30、1.60。列出最小值、最大值和平均值，保留两位小数，并列出两条发现。',
        agentUiVersion: 2,
      }
      const context = { idempotencyKey: 'compound-' + suffix, conversationRef: 'student-v1-session:' + target.id }
      const table = [
        '| 组别 | 第一次 | 第二次 | 第三次 | 最小值 | 最大值 | 平均值 |',
        '| --- | --- | --- | --- | --- | --- | --- |',
        '| 丙组 | 2.00 | 2.20 | 2.40 | 2.00 | 2.40 | 2.20 |',
        '| 丁组 | 1.00 | 1.30 | 1.60 | 1.00 | 1.60 | 1.30 |',
      ].join('\n')
      const previous = replyText, before = calls
      response = 'text'
      computation = {
        series: [{ name: '丙组', values: [2, 2.2, 2.4] }, { name: '丁组', values: [1, 1.3, 1.6] }],
        columns: ['min', 'max', 'mean'], unit: '厘米', places: 2, table: true, findings: true,
      }
      replyText = table + '\n\n1. 两组都是**三次测量依次增大**，每次相差 **0.20 厘米**，最小值都是第一次。\n2. 两组数据**波动幅度相同**（都是 0.40 厘米），但丁组整体比丙组**小 0.90 厘米**。'
      try {
        const events = await send(target.id, dto, undefined, context)
        const visible = events.filter(e => e.type === 'text_delta').map(e => e.text).join('')
        assert.ok(visible.startsWith(table))
        assert.match(visible, /^1\. .*丙组.*0\.20.*丁组.*0\.30.*极差.*0\.40.*0\.60/m)
        assert.match(visible, /^2\. .*丙组减丁组.*1\.00、0\.90、0\.80.*平均值.*0\.90/m)
        assert.equal(events.at(-1).content, visible)
        assert.equal((await read(target.id))[1].content, visible)
        assert.equal((await sessions.listMessages(target.id, student.id))[1].content, visible)
        assert.equal((await send(target.id, dto, undefined, context)).at(-1).content, visible)
        assert.equal(calls, before + 1)
        assert.equal((await read(target.id)).length, 2)
      } finally { computation = undefined; response = 'card'; replyText = previous }
    })

    await t.test('测量表中逐次差和同极差的组合误判在 Agent 输出、落库和重放前纠正', async () => {
      const target = await session()
      const dto = { content: '用表格对比两组长度，丙组为 3.00、3.10、3.20 厘米，丁组为 2.00、2.30、2.60 厘米。列出最小值、最大值、平均值，保留两位小数，写两条发现。', agentUiVersion: 2 }
      const context = { idempotencyKey: 'paired-' + suffix, conversationRef: 'student-v1-session:' + target.id }
      const table = [
        '| 组别 | 第一次 | 第二次 | 第三次 | 最小值 | 最大值 | 平均值 |',
        '| --- | --- | --- | --- | --- | --- | --- |',
        '| 丙组 | 3.00 | 3.10 | 3.20 | 3.00 | 3.20 | 3.10 |',
        '| 丁组 | 2.00 | 2.30 | 2.60 | 2.00 | 2.60 | 2.30 |',
      ].join('\n')
      const previous = replyText, before = calls
      response = 'text'
      computation = {
        series: [{ name: '丙组', values: [3, 3.1, 3.2] }, { name: '丁组', values: [2, 2.3, 2.6] }],
        columns: ['min', 'max', 'mean'], unit: '厘米', places: 2, table: true, findings: true,
      }
      replyText = table + '\n\n1. **丙组**每次测量值都比丁组对应值大 **1.00 厘米**，两组**平均值**也相差 0.80 厘米。\n2. 两组数据都**逐次递增**，且**极差**相同，均为 0.20 厘米，说明变化幅度一致。'
      try {
        const events = await send(target.id, dto, undefined, context)
        const visible = events.filter(e => e.type === 'text_delta').map(e => e.text).join('')
        assert.ok(visible.startsWith(table))
        assert.doesNotMatch(visible, /每次测量值都比|极差\**相同|变化幅度一致/)
        assert.match(visible, /^2\. .*丙组减丁组.*1\.00、0\.80、0\.60.*平均值.*0\.80/m)
        assert.match(visible, /^1\. .*丙组 0\.10.*丁组 0\.30.*极差.*0\.20、0\.60/m)
        assert.equal(events.at(-1).content, visible)
        assert.equal((await read(target.id))[1].content, visible)
        assert.equal((await sessions.listMessages(target.id, student.id))[1].content, visible)
        assert.equal((await send(target.id, dto, undefined, context)).at(-1).content, visible)
        assert.equal(calls, before + 1)
        assert.equal((await read(target.id)).length, 2)
      } finally { computation = undefined; response = 'card'; replyText = previous }
    })

    await t.test('普通追问已保存但客户端丢失响应时重放原请求不重复生成', async () => {
      const target = await session(), content = '可以紧接着讲第二题'
      const context = { idempotencyKey: `lost-response-${suffix}`, conversationRef: `student-v1-session:${target.id}` }
      response = 'text'; replyText = '第二题应先移项。'
      const first = await send(target.id, { content, agentUiVersion: 1 }, undefined, context)
      const before = calls, repeated = await send(target.id, { content, agentUiVersion: 1 }, undefined, context)
      assert.equal(calls, before, '已保存的请求只重放，不重复调用模型')
      assert.equal(repeated.at(-1).content, first.at(-1).content)
      assert.equal((await read(target.id)).length, 2)
      response = 'card'; replyText = '一起检查符号。'
    })

    await t.test('普通教练连续两段仍只保存一条完整回答，同键重放不重新生成', async () => {
      const target = await session()
      const dto = { content: '请完整讲解原始合成例题', agentUiVersion: 1 }
      const context = { idempotencyKey: `length-then-stop-${suffix}`, conversationRef: `student-v1-session:${target.id}` }
      response = 'length-then-stop'
      try {
        const before = calls
        const first = await send(target.id, dto, undefined, context)
        assert.equal(calls, before + 2)
        assert.equal(first.filter(event => event.type === 'completed').length, 1)
        assert.equal(first.at(-1).content, '先把两边同时加上 2。')
        const saved = await read(target.id)
        assert.equal(saved.length, 2)
        assert.equal(saved[0].content, dto.content)
        assert.equal(saved[1].content, first.at(-1).content)
        assert.equal(saved[1].contentType, null)
        const repeated = await send(target.id, dto, undefined, context)
        assert.equal(calls, before + 2)
        assert.equal(repeated.at(-1).content, saved[1].content)
        assert.deepEqual((await read(target.id)).map(row => row.id), saved.map(row => row.id))
      } finally { response = 'card' }
    })

    await t.test('普通追问流中断后以同一请求恢复，保留前文且不重复消息', async () => {
      const target = await session(), content = '可以紧接着讲第二题'
      const context = { idempotencyKey: `second-question-${suffix}`, conversationRef: `student-v1-session:${target.id}` }
      response = 'partial-fail'
      await assert.rejects(send(target.id, { content, agentUiVersion: 1 }, undefined, context), /partial interruption/)
      const interrupted = await read(target.id)
      assert.equal(interrupted.length, 2)
      assert.equal(interrupted[1].contentType, 'process_failed')
      assert.equal(interrupted[1].content, '先检查条件。')
      response = 'text'; replyText = '继续讲第二题。'
      const recovered = await send(target.id, { content, agentUiVersion: 1 }, undefined, context)
      const saved = await read(target.id)
      assert.deepEqual(saved.map(row => row.id), interrupted.map(row => row.id))
      assert.equal(saved.length, 2)
      assert.equal(recovered.at(-1).content, '先检查条件。继续讲第二题。')
      assert.equal(saved[1].content, recovered.at(-1).content)
      response = 'card'; replyText = '一起检查符号。'
    })

    const material = await db.knowledgeBase.create({ data: { name: `引用隔离-${suffix}`, createdById: student.id } })
    const originals = Object.fromEntries(['conversation', 'filterAccessibleKbIds', 'retrieval', 'sourceCitations', 'aiRouter', 'prepareTeachingInstruction', 'embedder'].map(key => [key, (service as any)[key]]))
    try {
      const chunks: any[] = []
      for (let index = 0; index < 3; index++) {
        const document = await db.knowledgeDocument.create({ data: { knowledgeBaseId: material.id, fileName: `合成教材${index}.pdf`, fileType: 'pdf', fileSizeBytes: 1, filePath: 'synthetic-unused', fileHash: String(index).repeat(64), uploadedById: student.id, qualityStatus: 1 } })
        const chunk = await db.knowledgeChunk.create({ data: { documentId: document.id, chunkIndex: 0, content: `授权教材片段${index}`, contentHash: String(index).repeat(64), metadata: { page: index + 1 } } })
        chunks.push({ chunkId: chunk.id, documentId: document.id, knowledgeBaseId: document.knowledgeBaseId, content: chunk.content, score: 1 })
      }
      await t.test('旧通用指令 Agent 只保存与正文物理页一致的同版来源', async test => {
        const originalSessions = (service as any).chatSessions
        try {
          const legacyMaterial = await db.knowledgeBase.create({ data: { name: `合成旧通用教材-${suffix}`, createdById: student.id } })
          const fileHash = 'a'.repeat(64)
          const document = await db.knowledgeDocument.create({ data: { knowledgeBaseId: legacyMaterial.id, fileName: '合成等式教材.pdf',
            fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'synthetic-unused', fileHash, uploadedById: student.id, qualityStatus: 1 } })
          const version = await db.knowledgeDocumentVersion.create({ data: {
            documentId: document.id, generation: 1, versionRef: `document-version:${document.id}:1`, idempotencyKey: suffix,
            canonicalInputFingerprint: fileHash, attemptTokenHash: fileHash, versionPolicyFingerprint: fileHash,
            documentKind: 'generic', retrievalMode: 'lexical', status: 'building', sourceFileNameSnapshot: document.fileName,
            sourceFileType: 'application/pdf', sourceFileSizeBytes: 1, sourceFileHash: fileHash, createdById: student.id,
            source: { create: { sourceRef: `source-${suffix}`, storageObjectRef: `synthetic/${suffix}`,
              fileNameSnapshot: document.fileName, mediaType: 'application/pdf', sizeBytes: 1, sha256: fileHash } },
          } })
          const chunk = await db.documentVersionChunk.create({ data: {
            documentVersionId: version.id, chunkIndex: 0, chunkRef: `equality-${suffix}`, tokenCount: 16, contentHash: fileHash,
            content: '等式两边同时加上同一个数，等式仍成立。', metadata: { pageStart: 17, pageEnd: 17 },
          } })
          await db.knowledgeDocumentVersion.update({ where: { id: version.id }, data: { status: 'ready', readyAt: new Date() } })
          await db.knowledgeDocument.update({ where: { id: document.id }, data: {
            currentReadyVersionId: version.id, currentReadyVersionDocumentId: document.id,
          } })

          const selector = { complete: async () => ({ content: '{"action":"keep"}' }) }
          const prompts = new PromptAdminService(db, selector as any)
          const prompt = await prompts.create({ name: `合成历史通用指令-${suffix}`, description: '只供本地历史会话验收',
            status: 1, coachEnabled: true, requiresKnowledgeBase: false, systemPrompt: '旧后台指令。' }, student.id, 'admin_super')
          const published = await db.knowledgePromptVersion.findFirstOrThrow({ where: { currentForPrompt: { id: prompt.id } } })
          ;(service as any).chatSessions = new StudentChatSessionService(db, {} as any, undefined, prompts)
          const retrieval = {
            readConversationContext: async (_question: string, kbIds: number[]) => {
              assert.deepEqual(kbIds, [legacyMaterial.id])
              return { background: '已授权的合成数学教材。', chunks: [{
                documentId: document.id, documentVersionId: version.id, chunkId: chunk.id,
                knowledgeBaseId: legacyMaterial.id, fileName: document.fileName, content: chunk.content, score: 0,
              }] }
            },
          }
          ;(service as any).retrieval = retrieval
          ;(service as any).conversation = new ConversationContext(db, retrieval as any)
          ;(service as any).sourceCitations = new SourceCitationService(db)

          for (const [page, resumed] of [[99, false], [17, false], [99, true]] as const) {
            await test.test(`正文物理页 ${page}，中断恢复=${resumed}`, async probe => {
              const target = await db.chatSession.create({ data: {
                userId: student.id, selectedKbIds: JSON.stringify([legacyMaterial.id]), selectedModelId: model.id,
                title: '旧版通用教练来源复验', instructionVersionId: published.id,
              } })
              const dto = { content: '等式两边同时加一后怎么核对？', agentUiVersion: 2 }
              const context = { idempotencyKey: `citation-${target.id}`, conversationRef: `student-v1-session:${target.id}` }
              let snapshot: unknown
              if (resumed) {
                response = 'partial-fail'
                await assert.rejects(send(target.id, dto, undefined, context), /partial interruption/)
                snapshot = ((await read(target.id)).at(-1)!.agentState as any).materialContext
              }
              response = 'text'
              replyText = `两边应同时加一，见 PDF 物理第${page}页[S1]。`
              const completed = (await send(target.id, dto, undefined, context)).at(-1)
              const stored = (await read(target.id)).at(-1)!
              const refreshed = (await controller.getMessages(target.id, req, { agentUiVersion: '2' }) as any[]).at(-1)!
              const expectedCount = page === 17 ? 1 : 0
              assert.deepEqual(stored.textbookRetrievalTrace, {
                version: 1, kbIds: [legacyMaterial.id], mode: 'versioned', attempts: 1, candidateCount: 1,
                lastCandidates: [{ kbId: legacyMaterial.id, documentId: document.id, versionId: version.id, chunkId: chunk.id, pageStart: null, pageEnd: null }],
                resolvedSourceCount: 1, verifiedPageCount: null, topScore: 0, sourceCount: expectedCount,
                reason: expectedCount ? null : 'sources_filtered',
              })
              assert.equal('textbookRetrievalTrace' in refreshed, false)
              const pages = (sources: any) => Array.isArray(sources)
                ? sources.map(source => [source.documentVersionId, source.pageStart]) : []
              const actual = { completed: pages(completed.sources), stored: pages(stored.sources), refreshed: pages(refreshed.sources) }
              probe.diagnostic(`模型正文第${page}页，实际材料第17页，${JSON.stringify(actual)}`)
              assert.match(requests.at(-1).messages[0].content, /"pdfPhysicalPageStart":17/)
              assert.match(requests.at(-1).messages[0].content, /一、知识学习闭环/)
              assert.ok(stored.content.includes(replyText))
              assert.equal(refreshed.content, stored.content)
              if (resumed) assert.deepEqual((stored.agentState as any).materialContext, snapshot)
              const expected = page === 17 ? [[version.id, 17]] : []
              assert.deepEqual(actual, { completed: expected, stored: expected, refreshed: expected })
            })
          }
        } finally {
          ;(service as any).chatSessions = originalSessions
          Object.assign(service as any, originals)
          response = 'text'
          replyText = '一起检查符号。'
        }
      })
      for (const configured of [false, true]) await t.test(`同版教材追问只用本轮完整正文，固定指令=${configured}`, async () => {
        const doc = await db.knowledgeDocument.findUniqueOrThrow({ where: { id: chunks[0].documentId } })
        const metadata = { contentType: 'body', chapterPath: 'Unit 4 Stories', sectionPath: '4-B Section B', sectionCode: '4-B', pageStart: 44, pageEnd: 45 }
        const later = 'At the bridge, the duckling found a paper lantern.'
        const ending = 'At the pond, it returned a silver bell.'
        const story = 'Once upon a time a duckling set off alone. ' + 'It followed the road past the hills and the silent trees. '.repeat(7) + later + ' ' + ending
        const versionId = 73
        const embedder = { areKnowledgeBasesReady: async () => true } as any
        const retrieval = new RetrievalService({
          knowledgeDocument: db.knowledgeDocument,
          documentVersionChunk: { findMany: async () => [{ id: chunks[0].chunkId, metadata,
            content: `1a Read the captions. 1b The Ugly Duckling ${story} 1c Answer the questions.` }] },
        } as any, embedder, {} as any)
        let indexUnavailable = false
        ;(retrieval as any).captureSnapshot = async () => {
          if (indexUnavailable) throw new Error('synthetic textbook index outage')
          return new Map([[doc.id, { versionId, fileName: doc.fileName, fileHash: doc.fileHash, knowledgeBaseId: material.id }]])
        }
        // Any generic fallback is deliberately less useful than the same-version RAG.
        let fallbackCount = 0
        retrieval.readConversationBackground = async () => '同版第107页的无关通用背景'
        retrieval.retrieve = async () => { fallbackCount++; return [chunks[1]] }
        ;(service as any).filterAccessibleKbIds = async (_userId: number, ids: number[]) => ids.filter(id => id === material.id)
        ;(service as any).conversation = new ConversationContext(db, retrieval)
        ;(service as any).retrieval = retrieval
        ;(service as any).embedder = embedder
        const citations = new SourceCitationService(db)
        const resolve = citations.resolve.bind(citations)
        citations.resolve = async results => {
          const source = await resolve(results.map(chunk => ({ ...chunk, documentVersionId: undefined })))
          return source.map(citation => citation.documentId === doc.id ? { ...citation, documentVersionId: versionId } : citation)
        }
        ;(service as any).sourceCitations = citations
        ;(service as any).prepareTeachingInstruction = configured ? async () => ({
          resolution: { kind: 'selected', instruction: { requiresKnowledgeBase: true, systemPrompt: '合成指令：用中文教学。' } },
          model: { id: model.id, modelAlias: modelCode, maxTokens: 2000 }, kbIds: [material.id],
        }) : originals.prepareTeachingInstruction
        const target = await session()
        await db.chatSession.update({ where: { id: target.id }, data: { selectedKbIds: JSON.stringify([material.id]) } })
        response = 'text'; replyText = '这是课文概括。[S1]'
        await send(target.id, { content: '请根据已选教材，用中文概括 Unit 4 Once upon a Time，Section B 活动 1b 的英文课文《丑小鸭》。请标出教材章节，不用抄原文。', agentUiVersion: 2 })
        const first = requests.at(-1)
        assert.ok(first.messages[0].content.includes(ending), '首轮须把正文结尾送入模型')
        assert.match(first.messages[0].content, /一、知识学习闭环/)
        assert.doesNotMatch(first.messages[0].content, /合成指令/)
        const oldReply = (await read(target.id)).at(-1)!
        const previous = { ...(oldReply.agentState as any), receipts: [{ callId: 'old-material-search', name: 'search_learning_material',
          fingerprint: 'synthetic', input: { query: '课文' }, output: { sources: [{ citationLabel: 'S7', snippet: '旧检索只找到开头，后面就断了。' }] },
          afterTextOffset: 0 }] }
        await db.chatMessage.update({ where: { id: oldReply.id }, data: { agentState: previous, content: '旧回答误判：后面的教材正文没有命中。[S7]' } })
        replyText = '桥边和池塘两处情节的讲解。[S1]'
        const next = await send(target.id, { content: '一段一段地讲解这篇课文。用自己的话说明每段的重要词组、语法和关键句的意思，不用抄课文。先讲开头两段。', agentUiVersion: 2 })
        const followup = requests.at(-1)
        const modelInput = JSON.stringify(followup.messages)
        assert.doesNotMatch(modelInput, /旧检索只找到开头|旧回答误判|old-material-search/, '旧轮检索回执不能成为本轮教材依据')
        assert.ok(modelInput.includes(later) && modelInput.includes(ending), '追问的模型请求必须包含开头以后的两处')
        assert.ok(!followup.tools.some((tool: any) => tool.function.name === 'search_learning_material'))
        assert.equal(next.at(-1).sources[0].documentVersionId, versionId)
        const stored = (await read(target.id)).at(-1)!
        assert.equal(stored.content, replyText)
        assert.equal((stored.sources as any)[0].documentVersionId, versionId)

        replyText = '从上轮讲过的部分接着讲池塘结尾。[S1]'
        const continued = await send(target.id, { content: '然后呢？继续讲后面的内容。', agentUiVersion: 2 })
        const finalInput = JSON.stringify(requests.at(-1).messages)
        assert.equal(fallbackCount, 0, '自然续讲不能回退到整本教材检索')
        assert.ok(finalInput.includes(later) && finalInput.includes(ending), '第三轮必须把同课 RAG 正文送入模型')
        assert.doesNotMatch(finalInput, /同版第107页的无关通用背景/)
        assert.equal(continued.at(-1).sources[0].documentVersionId, versionId)
        assert.equal(continued.at(-1).sources[0].chunkId, chunks[0].chunkId)
        const reloaded = (await read(target.id)).at(-1)!
        assert.equal(reloaded.content, replyText)
        assert.equal((reloaded.sources as any)[0].documentVersionId, versionId)
        assert.equal((reloaded.sources as any)[0].chunkId, chunks[0].chunkId)

        const naturalQuestion = '接着讲开头之后的两处情节，每处说明词组、语法和自拟例句。'
        replyText = '从同一篇课文继续讲桥边和池塘的情节。[S1]'
        const natural = await send(target.id, { content: naturalQuestion, agentUiVersion: 2 })
        const naturalInput = JSON.stringify(requests.at(-1).messages)
        assert.equal(fallbackCount, 0, '这条学生原话不能回到整册检索')
        assert.ok(naturalInput.includes(later) && naturalInput.includes(ending), '须将同一篇课文的后续正文交给模型')
        assert.equal(natural.at(-1).sources[0].documentVersionId, versionId)
        assert.equal((await read(target.id)).at(-1)?.content, replyText)

        const modelRequestsBeforeOutage = calls
        indexUnavailable = true
        const unavailable = await send(target.id, { content: naturalQuestion, agentUiVersion: 2 })
        assert.equal(unavailable.at(-1).type, 'completed')
        assert.match(unavailable.at(-1).content, /暂时读不到所选教材的索引/)
        assert.deepEqual(unavailable.at(-1).sources, [])
        assert.equal(calls, modelRequestsBeforeOutage)
        const unavailableReply = (await read(target.id)).at(-1)!
        assert.equal(unavailableReply.content, unavailable.at(-1).content)
        assert.equal((unavailableReply.textbookRetrievalTrace as any).reason, 'retrieval_failed')
        assert.equal((unavailableReply.textbookRetrievalTrace as any).candidateCount, null)
        indexUnavailable = false
        const recovered = await send(target.id, { content: naturalQuestion, agentUiVersion: 2 })
        assert.equal(recovered.at(-1).sources[0].documentVersionId, versionId)
        assert.equal(recovered.at(-1).sources[0].chunkId, chunks[0].chunkId)
        assert.equal(calls, modelRequestsBeforeOutage + 1)
        assert.equal(fallbackCount, 0, '索引故障和恢复均不应切到整册检索')

        const history = (await read(target.id)).map(row => ({ role: row.role, content: row.content || '', sources: row.sources }))
        assert.equal(await retrieval.readConversationArticleContext('然后呢？', [material.id], [
          ...history, { role: 'user', content: '请举一个圆周长的例子。' },
        ]), undefined, '换题后普通续问不能被更早的课文锁定')
        assert.equal(await retrieval.readConversationArticleContext('接着讲开头之后的两处计算，每处说明步骤。', [material.id], history),
          undefined, '类似的数学追问仍走普通聊天')
        ;(retrieval as any).captureSnapshot = async () => new Map([[doc.id, {
          versionId: versionId + 1, fileName: doc.fileName, fileHash: doc.fileHash, knowledgeBaseId: material.id,
        }]])
        const changedVersion = await retrieval.readConversationArticleContext('然后呢？', [material.id], history)
        assert.equal(changedVersion?.articleFocused, true)
        assert.ok(changedVersion?.articleNotice, '已保存版本不再可用时要说明缺少同版正文')
        assert.deepEqual(changedVersion?.chunks, [])
        const olderVersionFollowup = await send(target.id, { content: naturalQuestion, agentUiVersion: 2 })
        assert.equal(olderVersionFollowup.at(-1).type, 'completed')
        assert.match(olderVersionFollowup.at(-1).content, /没有找到能核对的教材正文/)
        assert.deepEqual(olderVersionFollowup.at(-1).sources, [])
        assert.equal(calls, modelRequestsBeforeOutage + 1)
      })
      ;(service as any).prepareTeachingInstruction = originals.prepareTeachingInstruction
      await t.test('撤销合成教材后后续问答不复用旧教材内容，原会话仍可回读', async () => {
        const target = await session()
        await db.chatSession.update({ where: { id: target.id }, data: { selectedKbIds: JSON.stringify([material.id]) } })
        const oldContext = 'SYNTHETIC_PRIVATE_MATERIAL_1203'
        const oldToolOutput = 'SYNTHETIC_PRIVATE_SEARCH_1203'
        const userQuestion = '我希望用中文练习理解。'
        const prior = newCoachAgentState(randomUUID(), 2)
        prior.status = 'completed'
        prior.materialContext = { system: '', selectedKbIds: JSON.stringify([material.id]), knowledgeBaseIds: [material.id] }
        prior.receipts.push({
          callId: 'earlier-material-search', name: 'search_learning_material', fingerprint: 'fixture',
          input: { query: '合成教科书' }, output: { sources: [{ snippet: oldToolOutput }] }, afterTextOffset: 0,
        })
        await db.chatMessage.create({ data: { sessionId: target.id, sequence: 1, role: 'user', content: userQuestion } })
        const old = await db.chatMessage.create({ data: {
          sessionId: target.id, sequence: 2, role: 'assistant', content: oldContext, agentState: prior as any,
        } })
        assert.equal(old.textbookRetrievalTrace, null, 'historical replies without observations stay unknown')
        ;(service as any).filterAccessibleKbIds = originals.filterAccessibleKbIds
        ;(service as any).conversation = new ConversationContext(db, (service as any).retrieval)
        response = 'text'
        replyText = '我们可以继续使用普通例子练习。'
        await db.knowledgeBase.update({ where: { id: material.id }, data: { isActive: 0 } })
        try {
          const before = calls
          const after = await send(target.id, { content: '然后呢？继续讲后面的内容。', agentUiVersion: 2 })
          assert.equal(after.at(-1).type, 'completed')
          assert.equal(calls, before + 1, '普通追问仍进入模型')
          const request = JSON.stringify(requests.at(-1).messages)
          assert.ok(request.includes(userQuestion), '保留正常的学生历史')
          assert.ok(!request.includes(oldContext) && !request.includes(oldToolOutput), '模型输入排除已撤权历史正文与工具结果')
          assert.deepEqual(after.at(-1).sources, [])
          const history = await read(target.id)
          assert.equal(history.find(message => message.id === old.id)?.content, oldContext, '存档正文仍可回读')
          assert.equal(history.at(-1)?.content, replyText)
        } finally {
          await db.knowledgeBase.update({ where: { id: material.id }, data: { isActive: 1 } })
        }
      })
      await t.test('同一教材请求重试须重新核验来源，沿用一问一答', async () => {
        ;(service as any).filterAccessibleKbIds = async (_userId: number, ids: number[]) => ids.filter(id => id === material.id)
        ;(service as any).conversation = new ConversationContext(db, { readConversationContext: async () => ({ chunks: [], background: '本轮索引未就绪，背景不可作为原文依据。' }) } as any)
        let sourceAvailable = false
        ;(service as any).retrieval = { retrieve: async () => sourceAvailable ? [chunks[0]] : [] }
        ;(service as any).sourceCitations = new SourceCitationService(db)
        const target = await session()
        await db.chatSession.update({ where: { id: target.id }, data: { selectedKbIds: JSON.stringify([material.id]) } })
        response = 'text'; replyText = '教材原文说：这是一个未经核验的说法。'
        let recorded = 0
        const evidence = { idempotencyKey: `no-source-${suffix}`, conversationRef: `student-v1-session:${target.id}`,
          requestId: randomUUID(), correlationId: randomUUID(), occurredAt: new Date().toISOString(),
          record: async () => { recorded++; return { results: [{ status: 'recorded', evidenceRef: 'synthetic-evidence' }] } } }
        const question = { content: '教材第九页写了什么', agentUiVersion: 1 }
        const before = calls
        await assert.rejects(send(target.id, question, undefined, evidence), /无法核验/)
        const saved = await read(target.id)
        assert.equal(saved.at(-1)?.contentType, 'process_failed')
        assert.match(saved.at(-1)?.content || '', /无法核验/)
        assert.equal(calls, before)
        await assert.rejects(send(target.id, question, undefined, evidence), /无法核验/,
          '仍缺来源时，重试应保留原来的无法核验提示')
        assert.equal(calls, before)
        assert.equal(recorded, 0, '不可用提示不得记录为 tutor_answered completed')
        const failedAgain = await read(target.id)
        assert.deepEqual(failedAgain.map(row => row.id), saved.map(row => row.id))
        assert.equal(failedAgain.at(-1)?.content, saved.at(-1)?.content)
        assert.deepEqual(failedAgain.at(-1)?.textbookRetrievalTrace, saved.at(-1)?.textbookRetrievalTrace)
        assert.equal((failedAgain.at(-1)?.textbookRetrievalTrace as any).reason, 'no_relevant_content')

        sourceAvailable = true
        replyText = '参考这次找到的教材片段[S1]。'
        const finished = await send(target.id, question, undefined, evidence)
        assert.equal(calls, before + 1)
        assert.equal(recorded, 1)
        assert.equal(finished.at(-1)?.content, replyText)
        assert.equal(finished.at(-1)?.sources[0].documentId, chunks[0].documentId)
        assert.doesNotMatch(JSON.stringify(requests.at(-1).messages), /当前无法核验所选教材/)
        const persisted = await read(target.id)
        assert.deepEqual(persisted.map(row => row.id), saved.map(row => row.id))
        assert.equal(persisted.at(-1)?.content, replyText)
        assert.equal((persisted.at(-1)?.textbookRetrievalTrace as any).sourceCount, 1)
        assert.equal((persisted.at(-1)?.textbookRetrievalTrace as any).reason, null)
      })
      for (const question of ['我要学三角形', '书上是怎么讲的', '请依据我选择的教材说明三角形定义，并标明原文来源。']) await t.test(`自然教材提问可恢复来源：${question}`, async () => {
        ;(service as any).filterAccessibleKbIds = async (_userId: number, ids: number[]) => ids.filter(id => id === material.id)
        ;(service as any).conversation = new ConversationContext(db, { readConversationContext: async () => ({ chunks: [], background: '本轮索引未就绪。' }) } as any)
        let searches = 0
        ;(service as any).retrieval = { retrieve: async () => { searches++; return [chunks[0]] } }
        ;(service as any).sourceCitations = new SourceCitationService(db)
        const target = await session()
        await db.chatSession.update({ where: { id: target.id }, data: { selectedKbIds: JSON.stringify([material.id]) } })
        response = 'text'; replyText = '参考已找到的教材片段[S1]。'
        const events = await send(target.id, { content: question, agentUiVersion: 1 })
        const done = events.at(-1)
        assert.equal(searches, 1)
        assert.match(done.content, /教材片段/)
        assert.equal(done.sources.length, 1)
        assert.equal(done.sources[0].documentId, chunks[0].documentId)
        assert.doesNotMatch(requests.at(-1).messages[0].content, /本轮索引未就绪/, '重查后的来源不能与旧版本背景混用')
      })
      await t.test('选择教材后的感谢等普通闲聊不被强制检索拦截', async () => {
        ;(service as any).filterAccessibleKbIds = async (_userId: number, ids: number[]) => ids.filter(id => id === material.id)
        ;(service as any).conversation = new ConversationContext(db, { readConversationContext: async () => ({ chunks: [], background: '暂未读取背景。' }) } as any)
        ;(service as any).retrieval = { retrieve: async () => assert.fail('普通感谢不应强制补充检索') }
        ;(service as any).sourceCitations = new SourceCitationService(db)
        const target = await session()
        await db.chatSession.update({ where: { id: target.id }, data: { selectedKbIds: JSON.stringify([material.id]) } })
        response = 'text'; replyText = '不客气。'
        const events = await send(target.id, { content: '谢谢', agentUiVersion: 1 })
        assert.equal(events.at(-1).content, '不客气。')
      })
      await t.test('带图的教材首问也须检索且无来源不写完成证据', async () => {
        ;(service as any).filterAccessibleKbIds = async (_userId: number, ids: number[]) => ids.filter(id => id === material.id)
        ;(service as any).conversation = new ConversationContext(db, { readConversationContext: async () => ({ chunks: [], background: '索引未就绪。' }) } as any)
        let query = ''
        ;(service as any).retrieval = { retrieve: async (value: string) => { query = value; return [] } }
        ;(service as any).sourceCitations = new SourceCitationService(db)
        ;(service as any).aiRouter = { parseAttachments: async () => ({ parsed: [{ type: 'image', content: '合成三角形题图' }], textSections: [] }),
          buildEnrichedQuestion: (text: string, parsed: any[]) => `${text}\n${parsed[0].content}` }
        const target = await session()
        await db.chatSession.update({ where: { id: target.id }, data: { selectedKbIds: JSON.stringify([material.id]) } })
        let recorded = 0
        const evidence = { idempotencyKey: `image-no-source-${suffix}`, conversationRef: `student-v1-session:${target.id}`,
          requestId: randomUUID(), correlationId: randomUUID(), occurredAt: new Date().toISOString(),
          record: async () => { recorded++; return { results: [{ status: 'recorded', evidenceRef: 'synthetic-evidence' }] } } }
        try {
          await assert.rejects(send(target.id, { content: '请依据教材解释这道题', agentUiVersion: 1,
            attachments: [{ type: 'image', url: 'synthetic-unused.png', name: '合成题图' }] }, undefined, evidence), /无法核验/)
          assert.match(query, /合成三角形题图/)
          assert.equal(recorded, 0)
        } finally { (service as any).aiRouter = originals.aiRouter }
      })
      const figureContext = '【教材图号定位】图1-2，PDF物理第2页。本轮未传递图像像素，不能声称看过原图。学生可以点击教材来源卡查看同版原页及配图。教材整理正文节选：A与E是对应点。'
      Object.assign(chunks[1], { retrievalKind: 'figure_location', content: figureContext })
      for (const configured of [false, true]) {
        let searches = 0, searchAttempts = 0, initialReads = 0, initialDown = false, accessible = true
        const initialContext = async () => {
          initialReads++
          if (initialDown) throw new Error('synthetic initial retrieval unavailable')
          return [chunks[0]]
        }
        ;(service as any).filterAccessibleKbIds = async (_userId: number, ids: number[]) => accessible ? ids.filter(id => id === material.id) : []
        ;(service as any).conversation = new ConversationContext(db, { readConversationContext: async () => ({ chunks: await initialContext(), background: chunks[0].content }) } as any)
        const retrieve = async (query: string) => {
          if (!query.startsWith('检索')) return initialContext()
          searchAttempts++
          if (initialDown) throw new Error('synthetic tool retrieval unavailable')
          return [chunks[++searches]]
        }
        ;(service as any).retrieval = {
          retrieve,
          readConversationContext: async (query, ids, _history, _articles, _allowPages, access) => {
            assert.deepEqual(ids, [material.id])
            assert.deepEqual(access, { mode: 'lookup' })
            return { chunks: await retrieve(query), background: '' }
          },
        } satisfies Pick<RetrievalService, 'retrieve' | 'readConversationContext'>
        ;(service as any).embedder = { areKnowledgeBasesReady: async () => true }
        ;(service as any).sourceCitations = new SourceCitationService(db)
        ;(service as any).prepareTeachingInstruction = configured ? async () => ({ resolution: { kind: 'selected', instruction: { requiresKnowledgeBase: true, systemPrompt: '自然讨论' } }, model: { id: model.id, modelAlias: modelCode, maxTokens: 2000 }, kbIds: [material.id] }) : originals.prepareTeachingInstruction
        const cited = await session()
        await db.chatSession.update({ where: { id: cited.id }, data: { selectedKbIds: JSON.stringify([material.id]) } })
        response = 'card'; await send(cited.id, { content: '先保存卡片', agentUiVersion: 1 })
        const initialSourceContext = requests.at(-1).messages[0].content
        assert.match(initialSourceContext, /"pdfPhysicalPageStart":1/, 'initial model context keeps the resolved PDF physical page')
        assert.match(initialSourceContext, /"pdfPhysicalPageEnd":1/, 'initial model context keeps the bounded page range')
        const answer = { ...submission, presentationId: ((await read(cited.id))[1].agentState as any).ui.presentations[0].id, requestId: randomUUID() }
        const retry = { content: '', agentUiVersion: 1, agentSubmission: answer }
        // Only the instruction requiring a textbook preloads a source on diagnostic submission.
        const expectedSources = configured ? chunks : chunks.slice(1)
        const toolLabels = configured ? ['S2', 'S3'] : ['S1', 'S2']
        replyText = `先检查图示资料[${toolLabels[0]}]。`
        response = 'search-fail'; await assert.rejects(send(cited.id, retry), /search interruption/)
        const failed = (await read(cited.id))[3], state: any = failed.agentState
        const figureTool = requests.at(-1).messages.find((message: any) => message.role === 'tool' && message.tool_call_id === 'citation-search-0')
        assert.equal(JSON.parse(figureTool.content).figureContext, figureContext, 'the actual model request keeps figure context even when only the tool found the figure')
        assert.equal(JSON.parse(figureTool.content).sources[0].pdfPhysicalPageStart, 2, 'tool result keeps the resolved PDF physical page for the model')
        assert.equal(state.receipts[0].output.figureContext, figureContext, 'the final owner saves the same bounded tool context')
        assert.equal(state.sourceCitations.at(-2).snippet, '授权教材片段1', 'public citation snippets retain canonical textbook text')
        assert.deepEqual(state.sourceCitations.map((source: any) => [source.citationLabel, source.documentId]), expectedSources.map((chunk, index) => [`S${index + 1}`, chunk.documentId]))
        assert.deepEqual(state.receipts.flatMap((receipt: any) => receipt.output.sources.map((source: any) => source.citationLabel)), toolLabels)
        assert.equal(searches, 2)
        response = 'text'; replyText = `再看另一份资料[${toolLabels[1]}]。`
        const beforeResume = calls, readsBeforeResume = initialReads
        assert.equal(initialReads, configured ? 2 : 1, 'ordinary diagnostic submission must not trigger a second initial read')
        initialDown = true
        accessible = false; await assert.rejects(send(cited.id, retry), /教材范围已变化/); accessible = true
        for (const receipts of [state.receipts, []]) {
          const legacy = { ...state, receipts }; delete legacy.sourceCitations
          await db.chatMessage.update({ where: { id: failed.id }, data: { agentState: legacy } })
          await assert.rejects(send(cited.id, retry), /缺少可核验的教材来源/)
          assert.equal(calls, beforeResume)
        }
        const missingContext = { ...state }; delete missingContext.materialContext
        await db.chatMessage.update({ where: { id: failed.id }, data: { agentState: missingContext } })
        await assert.rejects(send(cited.id, retry), /缺少可核验的教材来源或原上下文/)
        assert.equal(calls, beforeResume)
        await db.chatMessage.update({ where: { id: failed.id }, data: { agentState: state } })
        response = 'search-conflict'
        await assert.rejects(send(cited.id, retry), /工具调用身份冲突/)
        assert.equal(searchAttempts, 2, 'conflicting saved identity rejects before querying')
        await db.chatMessage.update({ where: { id: failed.id }, data: { agentState: state } })
        response = 'search-replay'
        const complete = (await send(cited.id, retry)).at(-1)
        assert.equal(searches, 2, 'resumption reuses saved receipts instead of searching again')
        assert.equal(searchAttempts, 2, 'replayed model call uses its receipt despite unavailable search')
        const recovered = (await read(cited.id))[3]
        assert.equal((recovered.agentState as any).receipts.length, 2)
        assert.deepEqual(recovered.textbookRetrievalTrace, {
          version: 1, kbIds: [material.id], mode: 'legacy', attempts: expectedSources.length, candidateCount: expectedSources.length,
          lastCandidates: [{ kbId: material.id, documentId: chunks[2].documentId, versionId: null, chunkId: chunks[2].chunkId, pageStart: chunks[2].pageStart ?? null, pageEnd: chunks[2].pageEnd ?? null }],
          resolvedSourceCount: expectedSources.length, verifiedPageCount: null, topScore: 1, sourceCount: 2, reason: null,
        })
        assert.equal((failed.textbookRetrievalTrace as any).reason, 'answer_failed')
        assert.equal((failed.textbookRetrievalTrace as any).attempts, expectedSources.length)
        assert.equal((recovered.agentState as any).receipts.every((receipt: any) => !('retrieval' in receipt.output)), true)
        assert.equal(initialReads, readsBeforeResume, `configured=${configured}: resume skips unavailable initial retrieval`)
        const replayedFigureTools = requests.at(-1).messages.filter((message: any) => message.role === 'tool' && message.tool_call_id === 'citation-search-0')
        assert.equal(replayedFigureTools.length, 2)
        assert.ok(replayedFigureTools.every((message: any) => JSON.parse(message.content).figureContext === figureContext), 'receipt replay keeps figure context at the model boundary without another search')
        assert.ok(requests.at(-1).messages[0].content.startsWith(coachMaterialRules + '\n\n' + state.materialContext.system), 'resume retains the exact saved initial material context after the shared coach rules')
        assert.deepEqual(complete.sources.map((source: any) => [source.citationLabel, source.documentId, source.chunkId, source.fileHash, source.pageStart]), [1, 2].map(index => [toolLabels[index - 1], chunks[index].documentId, chunks[index].chunkId, String(index).repeat(64), index + 1]))
        assert.equal((await read(cited.id))[3].id, failed.id)
        assertPublicProjection(complete)
        assert.doesNotMatch(JSON.stringify(complete.sources), /figureContext|图像像素/, 'private figure context must not leak into source cards')
        t.diagnostic(`verified: configured=${configured} real PG initial reads=${initialReads}, independent searches ${toolLabels.join('/')}, full metadata and initial context survive failure with unavailable initial retrieval, replayed tool call and conflicting identity cause no initial/tool searches, revoked and unidentified legacy sources rejected`)
      }
      ;(service as any).prepareTeachingInstruction = originals.prepareTeachingInstruction
      ;(service as any).conversation = { prepare: async () => ({ chunks: [], options: {} }) }
      ;(service as any).aiRouter = { parseAttachments: async () => ({ parsed: [], textSections: [] }), buildEnrichedQuestion: (question: string) => question }
      const proof = model.agentCapability as any
      for (const configured of [false, true]) {
        if (configured) (service as any).prepareTeachingInstruction = async () => ({ resolution: { kind: 'selected', instruction: { requiresKnowledgeBase: false, systemPrompt: '自然讨论' } }, model: { id: model.id, modelAlias: modelCode, maxTokens: 2000 }, kbIds: [] })
        for (const vision of [false, true]) {
          await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: { ...proof, vision } } })
          const image = await session()
          const imageDto = { content: '看图讨论', agentUiVersion: 1, attachments: [{ type: 'image', url: 'synthetic-unused.png', name: '合成图片' }] }
          if (configured) {
            const beforeImage = calls
            await assert.rejects(send(image.id, imageDto), /先用文字描述/)
            assert.equal(calls, beforeImage, 'configured teaching retains its text-only contract')
          } else {
            await send(image.id, imageDto)
            assert.equal(!!(await read(image.id))[1].agentState, vision, 'text-only proof must use compatible path for ordinary images')
            assert.equal(!!requests.at(-1).tools, vision)
          }
        }
      }
      await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: proof } })
      t.diagnostic('verified: ordinary image Agent requests require vision evidence, text-only proofs retain non-Agent compatibility, configured teaching rejects attachments without model calls')
    } finally {
      for (const [key, value] of Object.entries(originals)) (service as any)[key] = value
      await db.knowledgeBase.delete({ where: { id: material.id } })
      response = 'text'; replyText = '一起检查符号。'
    }

    const pending = await session()
    const assistant = await db.chatMessage.create({ data: { sessionId: pending.id, role: 'assistant', sequence: 1, content: '', contentType: 'process_pending', agentState: newCoachAgentState('pg-run') as any } })
    const owner = new StudentCoachAgentOwner(db, student.id, pending.id, assistant.id, 'pg-run', '[]')
    const invocation = (input: CoachUiInput = card): CoachAgentExecution => {
      const call = { id: 'pg-call', type: 'function' as const, function: { name: 'present_learning_ui', arguments: JSON.stringify(input) } }
      const assistantMessage = { role: 'assistant' as const, content: '', tool_calls: [call] }
      return { runId: 'pg-run', callId: call.id, name: call.function.name, input, inputFingerprint: coachToolFingerprint(call.function.name, input), call, assistantMessage, transcript: [assistantMessage], afterTextOffset: 0, signal: new AbortController().signal }
    }
    const failedDb: any = { $transaction: (work: any) => db.$transaction(async tx => {
      const result = await work(tx)
      const state = (await tx.chatMessage.findUniqueOrThrow({ where: { id: assistant.id } })).agentState as any
      if (state.receipts.length) throw new Error('synthetic transaction rollback')
      return result
    }) }
    await assert.rejects(new StudentCoachAgentOwner(failedDb, student.id, pending.id, assistant.id, 'pg-run', '[]').execute(invocation(), async () => null), /rollback/)
    assert.equal(((await read(pending.id))[0].agentState as any).receipts.length, 0)
    const firstReceipt = await owner.execute(invocation(), async () => null)
    const replayReceipt = await owner.execute(invocation(), async () => null)
    assert.deepEqual(replayReceipt, firstReceipt)
    const persisted = (await read(pending.id))[0].agentState as any
    assert.equal(persisted.receipts.length, 1)
    assert.equal(coachAgentHistory('', persisted)[1].tool_call_id, 'pg-call')
    const abort = new AbortController()
    await assert.rejects(owner.execute({ ...invocation(), callId: 'cancelled-search', name: 'search_learning_material', input: { query: '合成检索' }, signal: abort.signal }, async () => { abort.abort(); return { sources: [] } }))
    assert.equal(((await read(pending.id))[0].agentState as any).receipts.length, 1)
    await db.chatMessage.update({ where: { id: assistant.id }, data: { contentType: 'process_stopped' } })
    await assert.rejects(owner.execute({ ...invocation(), callId: 'late-call' }, async () => null), /已结束/)
    assert.equal(((await read(pending.id))[0].agentState as any).ui.presentations.length, 1)

    for (const reason of ['delete', 'timeout']) {
      const lateSession = await session()
      const lateMessage = await db.chatMessage.create({ data: { sessionId: lateSession.id, role: 'assistant', sequence: 1, content: '', contentType: 'process_pending', agentState: newCoachAgentState('pg-run') as any } })
      const lateOwner = new StudentCoachAgentOwner(db, student.id, lateSession.id, lateMessage.id, 'pg-run', '[]')
      const deadline = new AbortController()
      let searchReady!: () => void, searchRelease!: () => void
      const searchEntered = new Promise<void>(r => { searchReady = r }), searchGate = new Promise<void>(r => { searchRelease = r })
      const late = lateOwner.execute({ ...invocation(), name: 'search_learning_material', input: { query: '合成迟到检索' }, signal: deadline.signal }, async () => { searchReady(); await searchGate; return { sources: [] } })
      const rejected = assert.rejects(late)
      await searchEntered
      if (reason === 'delete') await new StudentChatSessionService(db, new PrismaLearningRoundStreamParticipant(), new TutorQualityFeedbackDeletionParticipant()).delete(lateSession.id, student.id)
      else deadline.abort(new Error('synthetic execution deadline'))
      searchRelease(); await rejected
      assert.equal(((await read(lateSession.id))[0].agentState as any).receipts.length, 0)
      assert.equal(((await read(lateSession.id))[0].agentState as any).ui.presentations.length, 0)
    }
    t.diagnostic('verified: deleting the real PG session or expiring the tool deadline before a blocked search returns prevents late receipts/UI')

    const bank = await db.questionBank.create({ data: { name: `Agent ${suffix}`, createdById: student.id } })
    const question = await db.question.create({ data: { questionBankId: bank.id, type: 'fill', title: '合成题 1+1', content: {}, correctAnswer: '2', createdById: student.id } })
    const wrong = await db.wrongQuestion.create({ data: { userId: student.id, questionId: question.id, sourceType: 'manual', userAnswer: '3', correctAnswer: '2' } })
    const ai = new StudentWrongQuestionAiAnalysisService(db, {} as any, port, routing)
    const practiceAgent = await ai.prepareConversationAgent({ mode: 'practice', messages: [{ role: 'user', content: '出一道变式练习' }] })
    assert.ok(practiceAgent)
    assert.match(String(practiceAgent.messages[0].content), /multiple_choice/)
    assert.match(String(practiceAgent.messages[0].content), /true_false/)
    assert.match(String(practiceAgent.messages[0].content), /"type":"open"/)
    const conversation = new WrongQuestionConversationSession(db, ai)
    const wrongController = new StudentUploadedWrongQuestionController(new StudentUploadedWrongQuestionService(db, ai))
    const groupQuestion = await db.question.create({ data: { questionBankId: bank.id, type: 'fill', title: '组合卡合成题', content: {}, correctAnswer: '2', createdById: student.id } })
    const groupWrong = await db.wrongQuestion.create({ data: { userId: student.id, questionId: groupQuestion.id, sourceType: 'manual', userAnswer: '3', correctAnswer: '2' } })
    const wrongGroupRequest = { action: 'conversation_send', stage: 'guide', message: '两个问题一起看看', requestId: randomUUID(), agentUiVersion: 2 }
    toolCard = groupedCard; response = 'card'
    await conversation.action(student.id, groupWrong.id, wrongGroupRequest)
    const wrongGroupRead = async () => ((await observer.wrongQuestion.findUniqueOrThrow({ where: { id: groupWrong.id } })).coachingState as any).conversation
    const wrongGroupSource = await wrongGroupRead(), wrongGroupAnswer = groupedAnswer(wrongGroupSource.messages[1].agentState.ui.presentations[0].id)
    const wrongGroupBody = { ...wrongGroupRequest, requestId: wrongGroupAnswer.requestId, message: '', agentSubmission: wrongGroupAnswer }
    await assert.rejects(conversation.action(student.id, groupWrong.id, { ...wrongGroupBody, agentSubmission: { ...wrongGroupAnswer, answers: wrongGroupAnswer.answers.slice(0, 1) } }))
    assert.deepEqual(await wrongGroupRead(), wrongGroupSource)
    response = 'partial-fail'; await assert.rejects(conversation.action(student.id, groupWrong.id, wrongGroupBody), /partial interruption/)
    const wrongGroupFailed = await wrongGroupRead()
    assert.equal(wrongGroupFailed.messages.length, 4); assert.equal(wrongGroupFailed.messages[1].agentState.ui.presentations[0].submissions.length, 1)
    response = 'text'; await conversation.action(student.id, groupWrong.id, wrongGroupBody)
    await conversation.action(student.id, groupWrong.id, { ...wrongGroupBody, agentSubmission: { ...wrongGroupAnswer, answers: [...wrongGroupAnswer.answers].reverse() } })
    const wrongGroupSaved = await wrongGroupRead()
    assert.equal(wrongGroupSaved.messages.length, 4); assert.equal(wrongGroupSaved.messages[3].id, wrongGroupFailed.messages[3].id)
    assert.match(wrongGroupSaved.messages[2].content, /逐步代入核对/); assert.match(JSON.stringify(requests.at(-1)), /完整原话补充/)
    for (const query of [undefined, { agentUiVersion: '1' }]) {
      const legacy: any = await wrongController.coaching(groupWrong.id, { ...req, query })
      assert.equal(legacy.conversation.messages.some((message: any) => message.agentUi || message.agentSubmission), false)
      assert.match(legacy.conversation.messages[1].content, /逐步代入核对/)
    }
    const wrongModern: any = await wrongController.coaching(groupWrong.id, { ...req, query: { agentUiVersion: '2' } })
    assert.equal(wrongModern.conversation.messages[1].agentUi.version, 2)
    await assert.rejects(conversation.action(other.id, groupWrong.id, wrongGroupBody), /不存在/)
    assert.equal((await observer.wrongQuestion.findUniqueOrThrow({ where: { id: groupWrong.id } })).isMastered, 0)
    assert.equal(wrongGroupSaved.practiceSubmissions, undefined)
    toolCard = card; response = 'text'
    const nativeCard = { id: 'native-repaired', type: 'single_choice', stem: '2+3等于多少？', options: [{ label: 'A', text: '4' }, { label: 'B', text: '5' }] }
    const malformedCard = '先试一题。\n[AI_COACH_QUESTION]{broken}[/AI_COACH_QUESTION]'
    const previousReply = replyText, previousSolver = solverReply
    try {
      for (const useAgent of [true, false]) for (const outcome of ['repaired', 'fallback', 'valid', 'cancelled']) {
        const q = await db.question.create({ data: { questionBankId: bank.id, type: 'fill', title: '合成题卡修复题', content: {}, correctAnswer: '5', createdById: student.id } })
        const item = await db.wrongQuestion.create({ data: { userId: student.id, questionId: q.id, sourceType: 'manual', userAnswer: '4', correctAnswer: '5' } })
        await conversation.action(student.id, item.id, { action: 'conversation_stage', stage: 'guide', targetStage: 'practice', requestId: randomUUID(), message: '' })
        const cancel = new AbortController(), beforeRepair = solverRequests.length, beforeVerification = nativeVerificationRequests.length
        response = 'text'
        replyText = outcome === 'valid' ? '先试一题。\n[AI_COACH_QUESTION]' + JSON.stringify(nativeCard) + '[/AI_COACH_QUESTION]' : malformedCard
        solverReply = outcome === 'fallback' ? 'fail' : JSON.stringify(nativeCard)
        beforeComplete = outcome === 'cancelled' ? () => cancel.abort() : undefined
        const body = { action: 'conversation_send', stage: 'practice', message: '出一道变式练习', requestId: randomUUID(), ...(useAgent ? { agentUiVersion: 1 } : {}) }
        const generating = conversation.action(student.id, item.id, body, { onDelta() {}, signal: cancel.signal })
        if (outcome === 'cancelled') await assert.rejects(generating)
        else await generating
        const refreshed = await new WrongQuestionConversationSession(observer, ai).read(student.id, item.id)
        const saved = refreshed.messages.at(-1)!
        assert.equal(saved.status, outcome === 'cancelled' ? 'stopped' : 'complete', `Agent=${useAgent} ${outcome}`)
        const hasVerifiedCard = outcome === 'repaired' || outcome === 'valid'
        if (hasVerifiedCard) assert.deepEqual(taskFromMessage(saved.content), nativeCard)
        if (outcome === 'fallback') {
          assert.match(saved.content, /先试一题。/)
          assert.match(saved.content, /这道练习暂时没准备好/)
          assert.doesNotMatch(saved.content, /AI_COACH_QUESTION|broken/)
        }
        assert.equal(solverRequests.length - beforeRepair, outcome === 'valid' ? 0 : 1, 'repair runs only for a malformed native card')
        assert.equal(nativeVerificationRequests.length - beforeVerification, hasVerifiedCard ? 1 : 0)
        const stored = await observer.wrongQuestion.findUniqueOrThrow({ where: { id: item.id } })
        const privateConversation = (stored.coachingState as any).conversation
        assert.equal(privateConversation.messages.at(-1).agentState?.status, useAgent ? outcome === 'cancelled' ? 'stopped' : 'completed' : undefined)
        assert.equal(privateConversation.messages.at(-1).objectiveVerification?.answer, hasVerifiedCard ? 'B' : undefined)
        assert.equal('objectiveVerification' in saved, false)
        assert.equal(privateConversation.practiceSubmissions, undefined)
        assert.equal(stored.isMastered, 0)
        if (outcome !== 'cancelled') {
          const beforeReplay = [calls, solverRequests.length, nativeVerificationRequests.length]
          await conversation.action(student.id, item.id, body)
          const replay = await new WrongQuestionConversationSession(observer, ai).read(student.id, item.id)
          assert.deepEqual(replay.messages.at(-1), saved)
          assert.deepEqual([calls, solverRequests.length, nativeVerificationRequests.length], beforeReplay)
        }
        t.diagnostic(`verified: Agent=${useAgent} native card ${outcome} persisted through fresh PG owner read, no formal practice facts`)
      }
    } finally { replyText = previousReply; solverReply = previousSolver; beforeComplete = undefined }
    response = 'card'
    const request = { action: 'conversation_send', stage: 'guide', requestId: `wrong-${suffix}`, message: '帮我理解', agentUiVersion: 1 }
    await conversation.action(student.id, wrong.id, request)
    const first = await new WrongQuestionConversationSession(observer, ai).read(student.id, wrong.id)
    assert.equal(first.messages[1].status, 'complete'); assert.equal(first.messages[1].content, '')
    assert.equal('agentState' in first.messages[1], false)
    const legacyWrong = await wrongController.coaching(wrong.id, req)
    assert.equal(legacyWrong.conversation.messages.length, 2)
    assertLegacyCard(legacyWrong.conversation.messages[1]); assertPublicProjection(legacyWrong)
    const uiWrong = await wrongController.coaching(wrong.id, { ...req, query: { agentUiVersion: '1' } })
    assert.equal(uiWrong.conversation.messages[1].content, '')
    assert.deepEqual(uiWrong.conversation.messages[1].agentUi, first.messages[1].agentUi); assertPublicProjection(uiWrong)
    const answer = { ...submission, presentationId: first.messages[1].agentUi!.presentations[0].id, requestId: `wrong-submit-${suffix}` }
    response = 'text'
    await Promise.all([1, 2].map(() => conversation.action(student.id, wrong.id, { ...request, requestId: answer.requestId, agentSubmission: answer })))
    const restored = await new WrongQuestionConversationSession(observer, ai).read(student.id, wrong.id)
    assert.equal(restored.messages.length, 4); assert.equal(restored.messages[1].agentUi!.presentations[0].submissions.length, 1)
    assert.match(restored.messages[2].content, /我的回答：计算/)
    assertSubmittedContext(requests.at(-1), ((await observer.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState as any).conversation.messages[1], answer)
    const storedWrong = await observer.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })
    assert.equal((storedWrong.coachingState as any).conversation.practiceSubmissions, undefined)
    assert.equal(storedWrong.isMastered, 0)
    await assert.rejects(conversation.action(other.id, wrong.id, request), /不存在/)

    const wrongFixture = async () => {
      const q = await db.question.create({ data: { questionBankId: bank.id, type: 'fill', title: '合成恢复题', content: {}, correctAnswer: '2', createdById: student.id } })
      const item = await db.wrongQuestion.create({ data: { userId: student.id, questionId: q.id, sourceType: 'manual', userAnswer: '3', correctAnswer: '2' } })
      const sendWrong = (body: any) => conversation.action(student.id, item.id, { action: 'conversation_send', stage: 'guide', agentUiVersion: 1, message: '继续', ...body })
      const stored = async () => ((await observer.wrongQuestion.findUniqueOrThrow({ where: { id: item.id } })).coachingState as any).conversation
      response = 'card'; await sendWrong({ requestId: randomUUID(), message: '恢复卡片' })
      const source = await stored()
      const submission = { ...answer, presentationId: source.messages[1].agentState.ui.presentations[0].id, requestId: randomUUID() }
      return { id: item.id, send: sendWrong, stored, submission, body: { requestId: submission.requestId, agentSubmission: submission } }
    }
    await t.test('optional presentation on Agent recovery requires both the original run and the current client', async () => {
      const version = '03c-components-v1'
      const config = {
        STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true', WRONG_COACH_PRESENTATION_V1_ENABLED: 'true',
        STUDENT_COACH_COMPONENTS_V1_ENABLED: 'true', WRONG_COACH_COMPONENTS_V1_ENABLED: 'true',
        COACH_COMPONENTS_V1_VERIFIED_ROUTES: 'agent:' + modelCode + ':' + modelCode + ':' + 'a'.repeat(64),
      }
      const original = Object.keys(config).map(key => [key,process.env[key]] as const)
      Object.assign(process.env, config)
      const hits = () => String(requests.at(-1).messages[0].content).split(version).length - 1
      const actual: number[][] = []
      try {
        for (const [initial, current] of [[version, version], [version, undefined], [undefined, version]]) {
          const ordinary = await session()
          response = 'card'
          await send(ordinary.id, { content: '恢复测试卡', agentUiVersion: 1 })
          const ui = ((await read(ordinary.id))[1].agentState as any).ui
          const agentSubmission = { ...submission, presentationId: ui.presentations[0].id, requestId: randomUUID() }
          const retry = (componentVersion?: string) => send(ordinary.id, { content: '', agentUiVersion: 1, agentSubmission, componentVersion })
          response = 'partial-fail'
          await assert.rejects(retry(initial), /partial interruption/)
          const first = hits()
          const saved = (await read(ordinary.id))[3]
          response = 'text'
          await retry(current)
          const next = hits()
          const restored = (await read(ordinary.id))[3]
          assert.equal(restored.id, saved.id)
          assert.deepEqual((restored.agentState as any).materialContext, (saved.agentState as any).materialContext)
          const wrong = await wrongFixture()
          const again = (componentVersion?: string) => conversation.action(student.id, wrong.id, {
            action: 'conversation_send', stage: 'guide', agentUiVersion: 1, message: '继续', ...wrong.body,
          }, { componentVersion, signal: new AbortController().signal, onDelta: () => {} })
          response = 'partial-fail'
          await assert.rejects(again(initial), /partial interruption/)
          const before = hits()
          const id = (await wrong.stored()).messages[3].id
          response = 'text'
          await again(current)
          actual.push([first, next, before, hits()])
          const messages = (await wrong.stored()).messages
          assert.equal(messages.length, 4)
          assert.equal(messages[3].id, id)
        }
        assert.deepEqual(actual, [[1,1,1,1],[1,0,1,0],[0,0,0,0]])
      } finally {
        for (const [key, value] of original) {
          if (value === undefined) delete process.env[key]
          else process.env[key] = value
        }
      }
    })

    toolCard = geometry; response = 'card'
    const geometrySession = await session(), ordinaryStart = requests.length
    await send(geometrySession.id, { content: '画一个直角三角形', agentUiVersion: 1 })
    assert.ok(requests.slice(ordinaryStart).some(request => request.messages.some((message: any) => message.role === 'tool' && String(message.content).includes('invalid_diagram'))))
    const geometryOrdinary = await new StudentChatSessionService(observer, {} as any).listMessages(geometrySession.id, student.id)
    assert.deepEqual(geometryOrdinary[1].agentUi!.presentations.map(item => item.blocks), [geometry.blocks])
    const ordinaryState = (await read(geometrySession.id))[1].agentState as any
    assert.equal(ordinaryState.ui.presentations.length, 1); assert.equal(ordinaryState.receipts.length, 1)
    const wrongStart = requests.length, geometryWrong = await wrongFixture()
    assert.ok(requests.slice(wrongStart).some(request => request.messages.some((message: any) => message.role === 'tool' && String(message.content).includes('invalid_diagram'))))
    const geometryWrongRead = await new WrongQuestionConversationSession(observer, ai).read(student.id, geometryWrong.id)
    assert.deepEqual(geometryWrongRead.messages[1].agentUi!.presentations.map(item => item.blocks), [geometry.blocks])
    const wrongState = (await geometryWrong.stored()).messages[1].agentState
    assert.equal(wrongState.ui.presentations.length, 1); assert.equal(wrongState.receipts.length, 1)
    t.diagnostic('verified: both real PG owners reject invalid geometry, send feedback and persist only the corrected presentation on fresh read')
    // Exercise the new diagram through each real persistence owner, not just the shared decoder.
    toolCard = boxPlot; response = 'card'
    const plotSession = await session()
    await send(plotSession.id, { content: '比较两班成绩', agentUiVersion: 1 })
    const plotOrdinary = await new StudentChatSessionService(observer, {} as any).listMessages(plotSession.id, student.id)
    assert.deepEqual(plotOrdinary[1].agentUi!.presentations[0].blocks, boxPlot.blocks)
    const plotOrdinaryLegacy = await controller.getMessages(plotSession.id, req, undefined) as any[]
    assert.match(plotOrdinaryLegacy[1].content, /甲班.*50.*65.*75.*85.*100/)
    assertPublicProjection(plotOrdinaryLegacy)
    const plotWrong = await wrongFixture()
    const plotWrongRead = await new WrongQuestionConversationSession(observer, ai).read(student.id, plotWrong.id)
    assert.deepEqual(plotWrongRead.messages[1].agentUi!.presentations[0].blocks, boxPlot.blocks)
    const plotWrongLegacy = await wrongController.coaching(plotWrong.id, req)
    assert.match(plotWrongLegacy.conversation.messages[1].content, /乙班.*55.*70.*80.*90.*100/)
    assertPublicProjection(plotWrongLegacy)
    await assert.rejects(new WrongQuestionConversationSession(observer, ai).read(other.id, plotWrong.id), /不存在/)
    const legacyRoot = mkdtempSync(join(tmpdir(), 'coach-legacy-reader-'))
    try {
      const archive = execFileSync('git', ['archive', '1fc043c0', 'backend'], { cwd: resolve(__dirname, '../..'), maxBuffer: 100 * 1024 * 1024 })
      execFileSync('tar', ['-xf', '-', '-C', legacyRoot], { input: archive })
      const legacyBackend = join(legacyRoot, 'backend')
      symlinkSync(realpathSync(resolve(__dirname, '../node_modules')), join(legacyBackend, 'node_modules'))
      copyFileSync(resolve(__dirname, 'fixtures/coach-legacy-reader.ts'), join(legacyBackend, 'test/fixtures/coach-legacy-reader.ts'))
      const output = execFileSync(process.execPath, ['--require', 'ts-node/register', 'test/fixtures/coach-legacy-reader.ts'], {
        cwd: legacyBackend, env: { ...process.env, COACH_LEGACY_USER: String(student.id), COACH_LEGACY_SESSION: String(plotSession.id) }, encoding: 'utf8', timeout: 30000,
      })
      assert.match(output, /OLD_SERVICE_READ/)
      t.diagnostic(output.trim())
    } finally { rmSync(legacyRoot, { recursive: true, force: true }) }
    t.diagnostic(`synthetic persisted box plot: ${JSON.stringify(plotOrdinary[1].agentUi!.presentations[0].blocks[0])}`)
    toolCard = card
    t.diagnostic('verified: synthetic tool box plot persists and projects through both real PostgreSQL owners with fresh readers')
    const wrongMultiple = await wrongFixture()
    await wrongMultiple.send({ requestId: randomUUID(), message: '再问我另一个问题' })
    const wrongActive = (await wrongMultiple.stored()).messages.filter((m: any) => m.role === 'assistant').map((m: any) => m.agentState.ui.presentations[0])
    assert.equal(wrongActive.length, 2); assert.notEqual(wrongActive[0].id, wrongActive[1].id)
    assert.ok(wrongActive.every((card: any) => card.status === 'active'))
    response = 'text'
    const wrongAnswers = wrongActive.map((card: any, index: number) => ({ ...answer, presentationId: card.id, requestId: randomUUID(), optionId: `o${index}`, notes: `错题第${index + 1}张的补充` }))
    for (const agentSubmission of wrongAnswers) await wrongMultiple.send({ requestId: agentSubmission.requestId, agentSubmission })
    const wrongMultiSaved = await wrongMultiple.stored(), beforeWrongMultiReplay = calls
    for (const agentSubmission of wrongAnswers) await wrongMultiple.send({ requestId: agentSubmission.requestId, agentSubmission })
    assert.equal(calls, beforeWrongMultiReplay)
    const wrongMultiHistory = await new WrongQuestionConversationSession(observer, ai).read(student.id, wrongMultiple.id)
    assert.deepEqual(wrongMultiHistory.messages.map(m => m.id), wrongMultiSaved.messages.map((m: any) => m.id))
    assert.equal(wrongMultiSaved.messages.length, 8)
    for (const [index, card] of wrongActive.entries()) {
      const source = wrongMultiSaved.messages.find((m: any) => m.agentState?.ui.presentations.some((p: any) => p.id === card.id))
      assert.deepEqual(source.agentState.ui.presentations[0].submissions.map((item: any) => [item.requestId, item.optionId, item.notes]), [[wrongAnswers[index].requestId, `o${index}`, `错题第${index + 1}张的补充`]])
      assert.deepEqual(wrongMultiHistory.messages.find(m => m.id === source.id)!.agentUi!.presentations[0].submissions, source.agentState.ui.presentations[0].submissions)
    }
    assert.equal(wrongMultiSaved.practiceSubmissions, undefined)
    t.diagnostic('verified: wrong-question two simultaneously active cards retain independent original PG receipts across submission, fresh owner read and no-call replay without formal practice facts')

    toolCard = contextCard
    const oldCardWrong = await wrongFixture()
    toolCard = card; response = 'text'
    const oldCardWrongSource = (await oldCardWrong.stored()).messages[1]
    for (let turn = 0; turn < 9; turn++) await oldCardWrong.send({ requestId: randomUUID(), message: `错题自由追问${turn}` })
    assert.equal((await oldCardWrong.stored()).messages.slice(-14).some((m: any) => m.id === oldCardWrongSource.id), false)
    const oldCardWrongAnswer = { ...oldCardWrong.submission, notes: '错题长历史原始补充' }
    const oldCardWrongBody = { requestId: oldCardWrongAnswer.requestId, agentSubmission: oldCardWrongAnswer }
    response = 'partial-fail'; await assert.rejects(oldCardWrong.send(oldCardWrongBody), /partial interruption/)
    assertSubmittedContext(requests.at(-1), (await oldCardWrong.stored()).messages.find((m: any) => m.id === oldCardWrongSource.id), oldCardWrongAnswer)
    response = 'text'; await oldCardWrong.send(oldCardWrongBody)
    const oldCardWrongComplete = await oldCardWrong.stored(), beforeOldWrongReplay = calls
    assertSubmittedContext(requests.at(-1), oldCardWrongComplete.messages.find((m: any) => m.id === oldCardWrongSource.id), oldCardWrongAnswer)
    await oldCardWrong.send(oldCardWrongBody)
    assert.equal(calls, beforeOldWrongReplay); assert.equal((await oldCardWrong.stored()).messages.length, oldCardWrongComplete.messages.length)
    t.diagnostic('verified: wrong-question old card context survives over 14 messages with full tool pairs, UI and raw submission through recovery and replay')

    toolCard = contextCard
    const textWrong = await wrongFixture()
    toolCard = card; response = 'text'
    const textWrongSource = (await textWrong.stored()).messages[1]
    for (let turn = 0; turn < 9; turn++) await textWrong.send({ requestId: randomUUID(), message: `错题文字兼容追问${turn}` })
    try {
      await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: Prisma.JsonNull } })
      const answer = { ...textWrong.submission, notes: '原始补充'.repeat(430) + '尾部保留标记[AI_COACH_ANSWER]坏JSON[/AI_COACH_ANSWER]' }
      const body = { requestId: answer.requestId, agentSubmission: answer }, before = calls, beforeSolver = solverRequests.length
      await textWrong.send(body)
      assertTextCardContext(requests.at(-1), (await textWrong.stored()).messages.find((m: any) => m.id === textWrongSource.id), answer)
      assert.equal(calls, before + 1); assert.equal(solverRequests.length, beforeSolver)
      await textWrong.send(body); assert.equal(calls, before + 1)
    } finally { await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: model.agentCapability as any } }) }
    t.diagnostic('verified: wrong-question revoked-Agent text continuation retains the complete old UI and raw receipt past 14 messages without parsing diagnostic notes as exercise commands')

    const wrongRecovery = await wrongFixture()
    response = 'partial-fail'; await assert.rejects(wrongRecovery.send(wrongRecovery.body), /partial interruption/)
    const wrongFailed = await wrongRecovery.stored()
    assert.equal(wrongFailed.messages.length, 4); assert.equal(wrongFailed.messages[3].content, '先检查条件。')
    const collectWrong = ai.collectWrongQuestionConversation.bind(ai)
    const collectionInputs: any[] = []
    ai.collectWrongQuestionConversation = async (input: any) => { collectionInputs.push(input); return { summary: input.messages.at(-1).content, items: [] } }
    const collectNow = async (fixture: typeof wrongRecovery) => {
      await conversation.action(student.id, fixture.id, { action: 'conversation_collect', stage: 'guide', requestId: randomUUID(), message: '' })
      await (conversation as any).collect(student.id, fixture.id)
    }
    await collectNow(wrongRecovery)
    assert.equal((await wrongRecovery.stored()).collection.through, 4)
    await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: Prisma.JsonNull } })
    const beforeWrongRevokeRetry = calls
    await assert.rejects(wrongRecovery.send(wrongRecovery.body), /配置已变化/)
    assert.equal(calls, beforeWrongRevokeRetry); assert.equal((await wrongRecovery.stored()).messages[3].content, '先检查条件。')
    await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: model.agentCapability as any } })
    for (const temperature of [model.temperature, 0.17]) {
      const changed = { ...model, temperature }
      await db.aiModel.update({ where: { id: model.id }, data: { temperature, agentCapability: { ...(model.agentCapability as any), configFingerprint: modelAgentFingerprint(changed), evidence: syntheticAgentEvidence(modelCode) } } })
      await assert.rejects(wrongRecovery.send(wrongRecovery.body), /配置已变化/)
      const rejected = await wrongRecovery.stored()
      assert.equal(calls, beforeWrongRevokeRetry); assert.equal(rejected.messages[3].content, wrongFailed.messages[3].content)
      assert.deepEqual(rejected.messages[3].agentState.binding, wrongFailed.messages[3].agentState.binding)
    }
    await db.aiModel.update({ where: { id: model.id }, data: { temperature: model.temperature, agentCapability: model.agentCapability as any } })
    const a0LegacyWrong = await db.wrongQuestion.findUniqueOrThrow({ where: { id: wrongRecovery.id } })
    const legacyWrongState = structuredClone(a0LegacyWrong.coachingState) as any
    delete legacyWrongState.conversation.messages[3].agentState.binding
    await db.wrongQuestion.update({ where: { id: wrongRecovery.id }, data: { coachingState: legacyWrongState } })
    await assert.rejects(wrongRecovery.send(wrongRecovery.body), /配置已变化/)
    assert.equal((await new WrongQuestionConversationSession(observer, ai).read(student.id, wrongRecovery.id)).messages[3].content, '先检查条件。')
    assert.equal(calls, beforeWrongRevokeRetry)
    await db.wrongQuestion.update({ where: { id: wrongRecovery.id }, data: { coachingState: a0LegacyWrong.coachingState as any } })
    t.diagnostic('A0 verified: wrong-question PG recovery rejects reverified config/proof and missing legacy binding without model calls or history loss')
    response = 'text'; await wrongRecovery.send(wrongRecovery.body)
    const wrongRecovered = await wrongRecovery.stored()
    assert.deepEqual(wrongRecovered.messages.map((m: any) => m.id), wrongFailed.messages.map((m: any) => m.id))
    assert.equal(wrongRecovered.messages[3].content, '先检查条件。一起检查符号。')
    assert.equal(wrongRecovered.messages[1].agentState.ui.presentations[0].submissions.length, 1)
    assert.notEqual(wrongRecovered.messages[3].agentState.runId, wrongFailed.messages[3].agentState.runId)
    assert.ok(requests.at(-1).messages.some((m: any) => m.role === 'assistant' && m.content === '先检查条件。'))
    assert.equal(wrongRecovered.collection.through, 0)
    assert.equal(wrongRecovered.collection.summary, undefined)
    await collectNow(wrongRecovery)
    assert.equal(collectionInputs.at(-1).previousSummary, '')
    assert.equal((await wrongRecovery.stored()).collection.summary, '先检查条件。一起检查符号。')
    const beforeWrongReplay = calls; await wrongRecovery.send(wrongRecovery.body); assert.equal(calls, beforeWrongReplay)

    const wrongCollectRace = await wrongFixture()
    response = 'partial-fail'; await assert.rejects(wrongCollectRace.send(wrongCollectRace.body))
    let collectorReady!: () => void, collectorRelease!: () => void
    const collectorEntered = new Promise<void>(r => { collectorReady = r }), collectorGate = new Promise<void>(r => { collectorRelease = r })
    ai.collectWrongQuestionConversation = async () => { collectorReady(); await collectorGate; return { summary: 'stale collection', items: [] } }
    const oldCollection = collectNow(wrongCollectRace); await collectorEntered
    response = 'text'; await wrongCollectRace.send(wrongCollectRace.body)
    const beforeOldCollection = await wrongCollectRace.stored()
    collectorRelease(); await oldCollection
    const afterOldCollection = await wrongCollectRace.stored()
    assert.deepEqual(afterOldCollection.collection, beforeOldCollection.collection)
    assert.equal(afterOldCollection.collection.through, 0)
    ai.collectWrongQuestionConversation = collectWrong

    const wrongFinal = await wrongFixture()
    const updateWrong = db.wrongQuestion.updateMany.bind(db.wrongQuestion)
    let failWrongFinal = true
    ;(db.wrongQuestion as any).updateMany = async (args: any) => {
      if (failWrongFinal && args.where.id === wrongFinal.id && args.data.coachingState?.conversation?.messages.at(-1)?.status === 'complete') { failWrongFinal = false; throw new Error('synthetic wrong final failure') }
      return updateWrong(args)
    }
    try { await assert.rejects(wrongFinal.send(wrongFinal.body), /wrong final failure/) }
    finally { db.wrongQuestion.updateMany = updateWrong }
    await conversation.action(student.id, wrongFinal.id, { action: 'conversation_stop', stage: 'guide', requestId: randomUUID(), message: '' })
    const wrongSavedTool = await wrongFinal.stored(), beforeWrongFinalRetry = calls
    await wrongFinal.send(wrongFinal.body)
    const wrongFinalRestored = await wrongFinal.stored()
    assert.equal(calls, beforeWrongFinalRetry)
    assert.deepEqual(wrongFinalRestored.messages.map((m: any) => m.id), wrongSavedTool.messages.map((m: any) => m.id))
    assert.deepEqual(wrongFinalRestored.messages[3].agentState.ui, wrongSavedTool.messages[3].agentState.ui)
    assert.equal(wrongFinalRestored.messages[3].agentState.status, 'waiting')

    const wrongRace = await wrongFixture()
    let oldReady!: () => void, oldRelease!: () => void, newReady!: () => void, newRelease!: () => void
    const oldEntered = new Promise<void>(r => { oldReady = r }), oldGate = new Promise<void>(r => { oldRelease = r })
    const newEntered = new Promise<void>(r => { newReady = r }), newGate = new Promise<void>(r => { newRelease = r })
    let raceCalls = 0
    beforeResponse = async () => { if (raceCalls++ === 0) { oldReady(); await oldGate } else { newReady(); await newGate } }
    response = 'text'
    const oldWrong = wrongRace.send(wrongRace.body), oldWrongRejected = assert.rejects(oldWrong, /已结束/)
    await oldEntered
    await conversation.action(student.id, wrongRace.id, { action: 'conversation_stop', stage: 'guide', requestId: randomUUID(), message: '' })
    const newWrong = wrongRace.send(wrongRace.body); await newEntered
    await wrongRace.send(wrongRace.body)
    const beforeOldWrongFinal = await wrongRace.stored()
    oldRelease(); await oldWrongRejected
    assert.deepEqual(await wrongRace.stored(), beforeOldWrongFinal, 'late old finally cannot write the new run or its collection state')
    assert.equal((await wrongRace.stored()).messages.at(-1).status, 'streaming', 'old finally cannot fail the resumed run')
    newRelease(); await newWrong; beforeResponse = undefined
    assert.equal((await wrongRace.stored()).messages.length, 4)
    const wrongFollowed = await wrongFixture()
    response = 'fail'; await assert.rejects(wrongFollowed.send(wrongFollowed.body))
    response = 'text'; await wrongFollowed.send({ requestId: randomUUID(), message: '后续追问' })
    await assert.rejects(wrongFollowed.send(wrongFollowed.body), /已有后续回复/)
    t.diagnostic('verified: wrong-question saved-answer resume retains message IDs/prefix/receipts, revocation fails closed, final UI is not regenerated, and stopped old runs cannot overwrite concurrent recovery')

    // Revoke through the actual model admin service. Neither owner nor preparation is mocked.
    const ordinaryBeforeRevoke = await read(ordinary.id)
    const wrongBeforeRevoke = await observer.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })
    assert.ok(readVerifiedCoachAgentCapability(await observer.aiModel.findUniqueOrThrow({ where: { id: model.id } }), modelCode))
    await new AiModelsService(db, registry, port, routing).revokeAgentCapability(model.id, student.id, '127.0.0.1')
    const revokedModel = await observer.aiModel.findUniqueOrThrow({ where: { id: model.id } })
    assert.equal(revokedModel.agentCapability, null); assert.equal(readVerifiedCoachAgentCapability(revokedModel, modelCode), null)
    assert.equal(await observer.auditLog.count({ where: { userId: student.id, targetId: model.id, action: 'revoke_agent' } }), 1)
    assert.deepEqual(await read(ordinary.id), ordinaryBeforeRevoke)
    assert.deepEqual((await observer.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState, wrongBeforeRevoke.coachingState)
    const retainedOrdinary = await controller.getMessages(ordinary.id, req, { agentUiVersion: '1' }) as any[]
    const retainedWrong = await wrongController.coaching(wrong.id, { ...req, query: { agentUiVersion: '1' } })
    assert.deepEqual(retainedOrdinary[1].agentUi, (ordinaryBeforeRevoke[1].agentState as any).ui)
    assert.deepEqual(retainedWrong.conversation.messages[1].agentUi, restored.messages[1].agentUi)
    assertPublicProjection(retainedOrdinary); assertPublicProjection(retainedWrong)

    const callsBeforeRevokedReplay = calls
    const replayedOrdinary = await send(ordinary.id, { content: '', agentUiVersion: 1, agentSubmission: submission })
    await conversation.action(student.id, wrong.id, { ...request, requestId: answer.requestId, agentSubmission: answer })
    assert.equal(replayedOrdinary.at(-1).type, 'completed'); assert.equal(replayedOrdinary.at(-1).content, after[3].content)
    assert.equal(calls, callsBeforeRevokedReplay)
    assert.deepEqual(await read(ordinary.id), ordinaryBeforeRevoke)
    const replayedWrong = await new WrongQuestionConversationSession(observer, ai).read(student.id, wrong.id)
    assert.deepEqual(replayedWrong.messages, restored.messages)

    response = 'text'
    const downgraded = await send(ordinary.id, { content: '继续解释刚才选的计算', agentUiVersion: 1 })
    assert.equal(downgraded.at(-1).type, 'completed'); assert.equal(downgraded.at(-1).content, '一起检查符号。')
    assert.equal(downgraded.some(event => event.type === 'agent_ui'), false)
    assert.equal(calls, callsBeforeRevokedReplay + 1)
    const plainOrdinaryRequest = requests.at(-1)
    assert.equal(plainOrdinaryRequest.tools, undefined)
    assert.equal(plainOrdinaryRequest.messages.some((message: any) => message.role === 'tool' || message.tool_calls), false)
    assert.ok(plainOrdinaryRequest.messages.some((message: any) => message.role === 'assistant' && message.content.includes('卡在哪一步？')))
    const plainOrdinaryRows = await read(ordinary.id)
    assert.equal(plainOrdinaryRows.length, 6); assert.equal(plainOrdinaryRows[5].agentState, null)
    assert.deepEqual(plainOrdinaryRows[1].agentState, ordinaryBeforeRevoke[1].agentState)

    await conversation.action(student.id, wrong.id, { ...request, requestId: `wrong-revoked-${suffix}`, message: '继续解释刚才选的计算' })
    assert.equal(calls, callsBeforeRevokedReplay + 2)
    const plainWrongRequest = requests.at(-1)
    assert.equal(plainWrongRequest.tools, undefined)
    assert.equal(plainWrongRequest.messages.some((message: any) => message.role === 'tool' || message.tool_calls), false)
    assert.ok(plainWrongRequest.messages.some((message: any) => message.role === 'assistant' && message.content.includes('卡在哪一步？')))
    const plainWrongStored = (await observer.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState as any
    assert.equal(plainWrongStored.conversation.messages.length, 6)
    assert.equal(plainWrongStored.conversation.messages[5].status, 'complete')
    assert.equal(plainWrongStored.conversation.messages[5].content, '一起检查符号。')
    assert.equal(plainWrongStored.conversation.messages[5].agentState, undefined)
    assert.deepEqual(plainWrongStored.conversation.messages[1].agentState, (wrongBeforeRevoke.coachingState as any).conversation.messages[1].agentState)
  } finally { await observer.$disconnect(); await db.$disconnect() }
})


test('A0 model owner atomically verifies independent primary/backup and rejects concurrent config edits', { skip: !url, timeout: 60_000 }, async t => {
  const db = new PrismaClient({ datasources: { db: { url } } })
  const suffix = randomUUID()
  const operator = await db.user.create({ data: { username: `a0-${suffix}`, password: 'synthetic-unused', name: 'A0 合成核验员' } })
  const backup = await db.aiModel.create({ data: { name: `backup-${suffix}`, provider: 'ollama', modelCode: `backup-${suffix}`, encryptedApiKey: 'synthetic-unused', maxTokensLimit: 2000 } })
  const primary = await db.aiModel.create({ data: { name: `primary-${suffix}`, provider: 'ollama', modelCode: `primary-${suffix}`, encryptedApiKey: 'synthetic-unused', maxTokensLimit: 2000, fallbackModelId: backup.id } })
  const aliases = { [`ollama:${primary.modelCode}`]: 'a0-primary', [`ollama:${backup.modelCode}`]: 'a0-backup' }
  let failure = '', changeDuringProbe: (() => Promise<void>) | undefined
  const requests: string[] = []
  const port: any = { complete: async () => { throw new Error('unexpected') }, async *stream(request: any) {
    requests.push(request.modelAlias)
    if (failure === request.modelAlias) throw new Error('synthetic capability failure')
    yield { content: '', routeRevision: 'c'.repeat(64), model: `${request.modelAlias}-reported` }
    if (request.toolChoice === 'required') {
      const value = request.tools[0].function.parameters.properties.value.enum[0]
      yield { content: '', toolCallDeltas: [{ index: 0, id: randomUUID(), function: { name: 'agent_probe_echo', arguments: JSON.stringify({ value, color: 'RED' }) } }], finishReason: 'tool_calls' }
    } else {
      if (request.modelAlias === 'a0-backup' && changeDuringProbe) await changeDuringProbe()
      yield { content: JSON.parse(request.messages.at(-1).content).proof, finishReason: 'stop' }
    }
  } }
  const owner = new AiModelsService(db, new AdapterRegistry(), port, new ChatGatewayRouting(true, aliases))
  const rows = () => Promise.all([db.aiModel.findUniqueOrThrow({ where: { id: primary.id } }), db.aiModel.findUniqueOrThrow({ where: { id: backup.id } })])
  const binding = async () => { const [p, b] = await rows(); return readVerifiedCoachAgentBinding(p, 'a0-primary', b, 'a0-backup', true) }
  try {
    failure = 'a0-primary'; assert.equal((await owner.testAgentCapability(primary.id, true, operator.id, '127.0.0.1')).success, false)
    assert.deepEqual(requests, ['a0-primary']); requests.length = 0
    failure = 'a0-backup'; assert.equal((await owner.testAgentCapability(primary.id, true, operator.id, '127.0.0.1')).success, false)
    assert.equal(await binding(), null); assert.ok((await rows()).every(row => row.agentCapability === null)); requests.length = 0
    failure = ''; assert.equal((await owner.testAgentCapability(primary.id, true, operator.id, '127.0.0.1')).success, true)
    assert.deepEqual(requests, ['a0-primary', 'a0-primary', 'a0-backup', 'a0-backup'])
    const saved = (await binding())!
    assert.ok(saved); assert.notEqual(saved.primary.capability.evidence.id, saved.backup!.capability.evidence.id)
    assert.equal(saved.primary.capability.evidence.configuredModel, primary.modelCode)
    assert.deepEqual(saved.backup!.capability.evidence.modelVersion, { source: 'response.model', assurance: 'reported-identifier-only', value: 'a0-backup-reported' })
    const oldBackupProof = (await rows())[1].agentCapability
    await owner.update(backup.id, { capability: 'transcription' } as any, operator.id, '127.0.0.1')
    assert.equal((await rows())[1].agentCapability, null)
    assert.equal(await binding(), null)
    // Even restoring the old JSON cannot admit a non-chat model.
    await db.aiModel.update({ where: { id: backup.id }, data: { agentCapability: oldBackupProof as any } })
    assert.equal(await binding(), null)
    await owner.update(backup.id, { capability: 'chat' } as any, operator.id, '127.0.0.1')
    assert.equal((await owner.testAgentCapability(primary.id, true, operator.id, '127.0.0.1')).success, true)
    assert.ok(await binding())
    await owner.revokeAgentCapability(backup.id, operator.id, '127.0.0.1'); assert.equal(await binding(), null)
    assert.equal((await owner.testAgentCapability(backup.id, true, operator.id, '127.0.0.1')).success, true)
    assert.equal(await binding(), null) // A new independent proof does not silently rebind primary.
    assert.equal((await owner.testAgentCapability(primary.id, true, operator.id, '127.0.0.1')).success, true)
    assert.ok(await binding())
    // Diagnostics remain usable before activation; runtime admission still rejects an inactive backup.
    await db.aiModel.update({ where: { id: backup.id }, data: { isActive: 0 } })
    assert.equal((await owner.testAgentCapability(primary.id, true, operator.id, '127.0.0.1')).success, true)
    assert.equal(await binding(), null)
    await db.aiModel.update({ where: { id: backup.id }, data: { isActive: 1 } })
    assert.ok(await binding())
    changeDuringProbe = async () => { await db.aiModel.update({ where: { id: backup.id }, data: { temperature: 0.19 } }) }
    assert.equal((await owner.testAgentCapability(primary.id, true, operator.id, '127.0.0.1')).success, false)
    assert.equal(await binding(), null)
    changeDuringProbe = undefined
    assert.equal((await owner.testAgentCapability(primary.id, true, operator.id, '127.0.0.1')).success, true)
    assert.ok(await binding())
    const backupBeforeRelationChange = (await rows())[1].agentCapability
    changeDuringProbe = async () => { await db.aiModel.update({ where: { id: primary.id }, data: { fallbackModelId: null } }) }
    assert.equal((await owner.testAgentCapability(primary.id, true, operator.id, '127.0.0.1')).success, false)
    assert.equal(await binding(), null)
    assert.deepEqual((await rows())[1].agentCapability, backupBeforeRelationChange) // A primary CAS conflict must not revoke an independently valid backup.
    t.diagnostic('A0 verified: independent main/backup failures, atomic pair persistence, provenance, backup revoke/reprobe and concurrent config/relationship invalidation in isolated PG')
  } finally {
    await db.aiModel.delete({ where: { id: primary.id } }); await db.aiModel.delete({ where: { id: backup.id } })
    await db.auditLog.deleteMany({ where: { userId: operator.id } }); await db.user.delete({ where: { id: operator.id } }); await db.$disconnect()
  }
})
