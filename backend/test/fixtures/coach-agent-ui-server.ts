import { syntheticAgentEvidence } from './coach-agent-evidence'
// Isolated local acceptance: real controllers, owners and PostgreSQL; synthetic identity/model only.
import 'reflect-metadata'
import { PrismaClient } from '@prisma/client'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { resolve, join } from 'node:path'
import { ValidationPipe } from '@nestjs/common'
import { SendMessageDto } from '../../src/student/dto/chat-session.dto'
import { AppController } from '../../src/app.controller'
import { StudentController } from '../../src/student/student.controller'
import { StudentService } from '../../src/student/student.service'
import { newCoachAgentState } from '../../src/student/coach-agent-state'
import { LlmService } from '../../src/rag/llm.service'
import { SourceCitationService } from '../../src/rag/source-citation.service'
import { StudentChatSessionService } from '../../src/student/student-chat-session.service'
import { StudentUploadedWrongQuestionController } from '../../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../../src/student/student-wrong-question-ai-analysis.service'
import { WrongQuestionConversationSession } from '../../src/student/wrong-question-conversation'
import { ChatGatewayRouting } from '../../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { HttpChatCompletionAdapter } from '../../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { modelAgentFingerprint } from '../../src/learning-core/coach-agent/coach-agent-capability'
import { PrismaLearningEvidenceAdapter } from '../../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { TutorAnswerIdentityTransactionParticipant } from '../../src/learning-core/implementation/tutor-answer-identity-transaction-participant'
import { TutorAnswerIdentityOwner } from '../../src/learning-core/implementation/tutor-answer-identity-owner'
import { PrismaTutorAnswerIdentityOwner } from '../../src/learning-core/adapters/prisma-tutor-answer-identity-owner'
import { TutorQualityFeedbackHandler } from '../../src/learning-core/tutor-quality/implementation/tutor-quality-feedback-handler'
import { PrismaTutorQualityFeedbackStore } from '../../src/learning-core/tutor-quality/adapters/prisma-tutor-quality-feedback-store'
import { TutorConversationHandler } from '../../src/learning-core/implementation/tutor-conversation-handler'
import { LegacyTutorLearningUnit } from '../../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { RoutedLearningUnit } from '../../src/learning-core/implementation/routed-learning-unit'
import type { CoachUiInput } from '../../src/learning-core/public/v1/coach-agent-ui'

const url = process.env.COACH_AGENT_BROWSER_DATABASE_URL
if (!url || !/^postgresql:\/\/conversation_test@127\.0\.0\.1:\d+\/coach_agent_browser$/.test(url)) throw new Error('A dedicated local Agent browser database is required')
if (!process.env.CORE_CI_FRONTEND_DIST) throw new Error('Built frontend is required')
process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = 'synthetic-agent-browser-only-source-version-secret'
const db = new PrismaClient({ datasources: { db: { url } } })
const express = require('express')
const revision = 'b'.repeat(64), modelCode = 'synthetic-browser-agent'
const card: CoachUiInput = { layout: 'stack', blocks: [
  { id: 'flow', type: 'flow', title: '从条件走向结论', nodes: [{ id: 'a', label: '读出已知条件' }, { id: 'b', label: '找出需要证明的关系' }], edges: [{ from: 'a', to: 'b' }] },
  { id: 'steps', type: 'steps', title: '先观察，再检查', items: [{ title: '观察', description: '把已知条件标记出来。' }, { title: '检查', description: '逐条验证推理。' }] },
  { id: 'toString', type: 'choice', purpose: 'diagnostic', prompt: '现在最想先理解哪一处？', options: ['条件', '公式', '计算', '图形', '其他'].map((label, i) => ({ id: `option-${i}`, label })), allowNotes: true },
] }
const groupCard: CoachUiInput = { ...card, blocks: [...card.blocks,
  { id: 'next-step', type: 'fill_blank', purpose: 'diagnostic', prompt: '下一步准备怎么检查？', fields: [{ id: 'plan', label: '我的检查方法' }], allowNotes: true },
] }
const messageValidation = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true })
const boxPlot: CoachUiInput = { layout: 'stack', blocks: [{ id: 'box-plot', type: 'math', title: '两班成绩箱线图', format: 'math-diagram', source: JSON.stringify({ kind: 'box-plot', groups: [
  { label: '甲班', values: [50, 65, 75, 85, 100] }, { label: '乙班', values: [55, 70, 80, 90, 100] },
] }) }] }
const modelRequests: any[] = [], apiRequests: any[] = [], apiResponses: any[] = []
let failContinuation = false, failPreparation = false, failInitialFinal = false
let nextCard: CoachUiInput | undefined
const modelServer = createServer(async (request, response) => {
  let raw = ''; for await (const chunk of request) raw += chunk
  const input = JSON.parse(raw); modelRequests.push({ ...input, expectedRouteRevision: request.headers['x-ai-expected-route-revision'] })
  if (input.stream === false && String(input.messages[0]?.content).includes('独立求解以下单选题')) {
    const { stem } = JSON.parse(input.messages[1].content)
    const answer = stem.includes('∠B') ? 'C' : 'B'
    const hint = stem.includes('∠B') ? '先找顶点 B，再排除两条经过 B 的边。' : '先看三个点是否在同一条直线上。'
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ answer, hint }) } }] }))
    return
  }
  if (request.headers['x-ai-expected-route-revision'] !== revision) { response.writeHead(409); response.end(); return }
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-AI-Route-Revision': revision })
  const write = (delta: unknown, finish_reason: string | null = null) => response.write(`data: ${JSON.stringify({ model: modelCode, choices: [{ index: 0, delta, finish_reason }] })}\n\n`)
  const last = input.messages.at(-1)
  if (failContinuation) {
    failContinuation = false
    write({ content: '先核对已知条件。' })
    await new Promise(resolve => setTimeout(resolve, 80))
    response.destroy(); return
  } else if (last.role === 'user' && String(input.messages[0]?.content).includes('03c-components-v1')) {
    const text = [
      '## 比较两组长度', '', '[xy1-length]: #xy \'{"type":"table","style":"striped"}\'', '',
      '| 组别 | 第一次 | 第二次 | 第三次 |', '| --- | --- | --- | --- |',
      '| 甲组 | 12.30 | 12.45 | 12.60 |', '| 乙组 | 10.20 | 10.50 | 10.80 |', '', '[xy1-length-end]: #xy',
      '', '先核对单位，再按列比较。每一列中，**甲组**的测量值都更大。',
    ].join('\n')
    // The desktop chooser returns text as a terminal tool. A guide turn
    // still accepts ordinary content and must not gain a text tool.
    if (input.tool_choice === 'required' && input.tools?.some((t: { function: { name: string } }) => t.function.name === 'reply_in_text')) {
      write({ tool_calls: [{ index: 0, id: 'call-' + modelRequests.length, type: 'function',
        function: { name: 'reply_in_text', arguments: JSON.stringify({ text }) } }] })
      write({}, 'tool_calls')
    } else {
      write({ content: text }); write({}, 'stop')
    }
  } else if (last.role === 'user' && /生成多选练习|生成判断练习/.test(String(last.content))) {
    const multiple = String(last.content).includes('多选')
    const question = multiple
      ? { id: 'native-multiple', type: 'multiple_choice', stem: '选出所有偶数', options: [{ label: 'A', text: '2' }, { label: 'B', text: '4' }, { label: 'C', text: '3' }] }
      : { id: 'native-judgment', type: 'true_false', stem: '2是偶数' }
    write({ content: `[AI_COACH_QUESTION]${JSON.stringify(question)}[/AI_COACH_QUESTION]` }); write({}, 'stop')
  } else if (last.role === 'user' && String(last.content).includes('画箱线图')) {
    const plot = String(last.content).includes('单组') ? { ...boxPlot, blocks: [{ ...boxPlot.blocks[0], source: JSON.stringify({ kind: 'box-plot', groups: [{ label: '甲班', values: [50, 65, 75, 85, 100] }] }) }] } : boxPlot
    write({ tool_calls: [{ index: 0, id: `call-${modelRequests.length}`, type: 'function', function: { name: 'present_learning_ui', arguments: JSON.stringify(plot) } }] })
    write({}, 'tool_calls')
  } else if (nextCard || last.role === 'user' && String(last.content).includes('生成互动卡')) {
    const presented = nextCard || (apiRequests.filter(item => item.method === 'POST').at(-1)?.body?.agentUiVersion === 2 ? groupCard : card)
    nextCard = undefined
    write({ content: '先观察题目条件。\n' })
    await new Promise(resolve => setTimeout(resolve, 80))
    write({ tool_calls: [{ index: 0, id: `call-${modelRequests.length}`, type: 'function', function: { name: 'present_learning_ui', arguments: JSON.stringify(presented) } }] })
    write({}, 'tool_calls')
  } else if (last.role === 'user' && String(last.content).includes('接着学三角形')) {
    write({ content: '第一题需要订正对边，第二题选择正确。接着看一个例子：三个点不共线，首尾连接可围成三角形。[S1]' }); write({}, 'stop')
  } else { write({ content: '收到你的回答，我们继续检查条件与结论的关系。' }); write({}, 'stop') }
  response.end('data: [DONE]\n\n')
})

async function main() {
  const modelPort = await new Promise<number>(resolve => modelServer.listen(0, '127.0.0.1', () => resolve((modelServer.address() as any).port)))
  const student = await db.user.create({ data: { username: `agent-browser-${randomUUID()}`, password: 'synthetic-unused', name: '本地合成学生' } })
  let model = await db.aiModel.create({ data: { name: modelCode, provider: 'ollama', modelCode, apiEndpoint: `http://127.0.0.1:${modelPort}`, encryptedApiKey: 'synthetic-unused', maxTokensLimit: 2000, allowStudentSelect: 1, connectionStatus: 1, isDefault: 1 } })
  model = await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: { protocolVersion: 1, alias: modelCode, routeRevision: revision, configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: modelCode, evidence: syntheticAgentEvidence(modelCode) } } })
  const session = await db.chatSession.create({ data: { userId: student.id, selectedKbIds: '[]', selectedModelId: model.id, title: 'Agent 本地页面验收', subject: '数学' } })
  const bank = await db.questionBank.create({ data: { name: 'Agent 本地页面题库', createdById: student.id } })
  const question = await db.question.create({ data: { questionBankId: bank.id, type: 'proof', title: '合成题：证明两个三角形全等', content: {}, correctAnswer: '利用对应条件', createdById: student.id } })
  const wrong = await db.wrongQuestion.create({ data: { userId: student.id, questionId: question.id, sourceType: 'manual', userAnswer: '不知道', correctAnswer: '利用对应条件' } })
  const routing = new ChatGatewayRouting(true, { [`ollama:${modelCode}`]: modelCode })
  const port = new HttpChatCompletionAdapter({ baseUrl: `http://127.0.0.1:${modelPort}`, accessSecret: 'synthetic-local-only' })
  const sessions = new StudentChatSessionService(db, {} as any), evidence = new PrismaLearningEvidenceAdapter(db as any)
  const identity = new TutorAnswerIdentityTransactionParticipant(), recordIdentity = identity.recordV1.bind(identity)
  identity.recordV1 = async (...args: Parameters<typeof identity.recordV1>) => {
    if (failInitialFinal) { failInitialFinal = false; throw new Error('synthetic initial final transaction failure') }
    return recordIdentity(...args)
  }
  const textbook = await db.knowledgeBase.create({ data: { name: '七上数学合成教材', status: 1, createdById: student.id } })
  const doc = await db.knowledgeDocument.create({ data: { knowledgeBaseId: textbook.id, fileName: '合成教材.pdf', filePath: 'synthetic-only', fileType: 'pdf', fileSizeBytes: 0, fileHash: '6'.repeat(64), uploadedById: student.id } })
  const makeChunk = async (chunkIndex: number, sectionPath: string, sectionCode: string, pageStart: number, content: string) => {
    const row = await db.knowledgeChunk.create({ data: { documentId: doc.id, chunkIndex, content, contentHash: String(chunkIndex).repeat(64), metadata: { sectionPath, sectionCode, pageStart, pageEnd: pageStart } } })
    return { chunkId: row.id, documentId: doc.id, fileName: doc.fileName, knowledgeBaseId: textbook.id, content, score: 1 }
  }
  const triangle = await makeChunk(1, '认识三角形', '1-1', 9, '三个点在同一直线上时不能围成三角形。三角形由不共线的三个点首尾相接围成，对边不经过对应顶点。')
  const unrelated = await makeChunk(2, '轴对称及其性质', '2-1', 51, '轴对称图形沿对称轴折叠后重合。')
  const citationService = new SourceCitationService(db)
  const rightTriangle = await makeChunk(3, '一定是直角三角形吗', '3-2', 89, '判断直角三角形可以验证勾股定理的逆定理。')
  const chapter = await makeChunk(4, '', '', 13, '三角形的内角和与外角。')
  const gradingSources = await Promise.all([
    citationService.resolve([triangle, chapter]),
    citationService.resolve([chapter, triangle, rightTriangle]),
  ])
  const gradingSession = await db.chatSession.create({ data: { userId: student.id, selectedKbIds: JSON.stringify([textbook.id]), selectedModelId: model.id, title: '三角形批改本地验收', subject: '数学' } })
  const privateTextbook = await db.knowledgeBase.create({ data: { name: '权限复验合成教材', status: 1, createdById: student.id } })
  const chosenBooks = JSON.stringify([privateTextbook.id])
  const revokeSession = await db.chatSession.create({ data: { userId: student.id, selectedKbIds: chosenBooks, selectedModelId: model.id, title: '教材权限复验', subject: '英语', totalMessages: 2 } })
  const savedMaterial = newCoachAgentState(randomUUID(), 2)
  savedMaterial.status = 'completed'
  savedMaterial.materialContext = { system: '', selectedKbIds: chosenBooks, knowledgeBaseIds: [privateTextbook.id] }
  savedMaterial.receipts.push({ callId: 'local-1203-book', name: 'search_learning_material', fingerprint: 'fixture',
    input: { query: '合成课文' }, output: { sources: [{ snippet: 'SYNTHETIC_1203_OLD_TOOL' }] }, afterTextOffset: 0 })
  await db.chatMessage.createMany({ data: [
    { sessionId: revokeSession.id, sequence: 1, role: 'user', content: '请用中文和我练习英语。' },
    { sessionId: revokeSession.id, sequence: 2, role: 'assistant', content: '这是之前已保存的合成教材讲解。', agentState: savedMaterial as any },
  ] })
  const gradingCards = [
    { id: 'tri-side', type: 'single_choice', stem: '在 △ABC 中，∠B 的对边是哪一条边？', options: ['AB', 'BC', 'AC'] },
    { id: 'tri-collinear', type: 'single_choice', stem: '已知平面上的三个点 A、B、C，下列判断正确的是（　）', options: [
      '只要 A、B、C 三点能两两连成线段，就一定能组成三角形',
      '若 A、B、C 三点在同一直线上，则连接它们得到的图形不是三角形',
      '只要 AB、BC、CA 三条线段都存在，△ABC 就一定存在',
    ] },
  ]
  for (const [index, card] of gradingCards.entries()) {
    const content = JSON.stringify({ ...card, options: card.options.map((text, i) => ({ label: 'ABC'[i], text })) })
    await db.chatMessage.create({ data: { sessionId: gradingSession.id, role: 'assistant', sequence: index + 1, content: `[AI_COACH_QUESTION]${content}[/AI_COACH_QUESTION]`, sources: JSON.parse(JSON.stringify(gradingSources[index])) } })
  }
  const retrieval = { readConversationContext: async (question: string) => ({
    background: '合成教材检索', chunks: [question.includes('AI_COACH_ANSWER') ? unrelated : triangle],
  }) }
  const service = new StudentService(db, retrieval as any, new LlmService(db, {} as any, port), {} as any, {} as any, citationService,
    routing, undefined, sessions, undefined, identity, undefined, undefined, port)
  const prepare = (service as any).prepareTeachingInstruction.bind(service)
  ;(service as any).prepareTeachingInstruction = async (...args: any[]) => {
    if (failPreparation) { failPreparation = false; throw new Error('synthetic early preparation failure') }
    return prepare(...args)
  }
  const routed = new RoutedLearningUnit(new LegacyTutorLearningUnit(service, {} as any, evidence, tx => evidence.inTransaction(tx)), {} as any)
  const conversations = new TutorConversationHandler(db as any, undefined, 'synthetic-browser-cursor-secret-with-enough-length')
  const unit: any = { stream: routed.stream.bind(routed), read: (query: any) => query.view === 'tutor_conversation_messages' ? conversations.listMessages({ ...query, direction: query.direction || 'older' }) : query.view === 'tutor_conversations' ? conversations.list(query) : conversations.listModels(query) }
  const feedback = new TutorQualityFeedbackHandler(new PrismaTutorQualityFeedbackStore(db as any),
    new TutorAnswerIdentityOwner(new PrismaTutorAnswerIdentityOwner(db as any)))
  const controller = new StudentController(service, {} as any, {} as any, {} as any, unit, {} as any,
    undefined, sessions, undefined, undefined, undefined, feedback)
  const coach = new StudentWrongQuestionAiAnalysisService(db, {} as any, port, routing)
  const uploads = new StudentUploadedWrongQuestionService(db, coach), wrongController = new StudentUploadedWrongQuestionController(uploads)
  await new WrongQuestionConversationSession(db, coach).action(student.id, wrong.id, { action: 'conversation_stage', requestId: randomUUID(), stage: 'guide', targetStage: 'explain', message: '' })
  const token = `synthetic.${Buffer.from(JSON.stringify({ sub: student.id, activeRole: 'student' })).toString('base64url')}.local`
  const health = new AppController(db)
  const app = express(); app.use(express.json())
  app.use('/api', async (request: any, response: any, next: any) => {
    if (request.path === '/acceptance/fixture') return response.json({ sessionId: session.id, wrongQuestionId: wrong.id, gradingSessionId: gradingSession.id, revokeSessionId: revokeSession.id, token })
    // Production health is public; exercise the real isolated database check.
    if (request.method === 'GET' && request.path === '/health') return response.json({ code: 200, data: await health.health() })
    if (request.headers.authorization !== `Bearer ${token}`) return response.status(401).json({ message: 'Local synthetic identity required' })
    request.user = { id: student.id, name: student.name, roles: ['student'] }
    if (request.method === 'GET' && request.path === '/student/coach-components') {
      return response.json({ code: 200, data: await controller.coachComponents(request) })
    }
    if (request.method === 'POST' && request.path === '/acceptance/components') {
      Object.assign(process.env, {
        STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true', WRONG_COACH_PRESENTATION_V1_ENABLED: 'true',
        STUDENT_COACH_COMPONENTS_V1_ENABLED: 'true', WRONG_COACH_COMPONENTS_V1_ENABLED: 'true',
        COACH_COMPONENTS_V1_PILOT_USER_ID: request.body.active === true ? String(student.id) : '',
        COACH_COMPONENTS_V1_PILOT_UNTIL: String(Math.floor(Date.now() / 1000) + 600),
        COACH_COMPONENTS_V1_VERIFIED_ROUTES: ['agent', modelCode, modelCode, revision].join(':'),
      })
      return response.json({ code: 200 })
    }
    if (request.method === 'POST' && request.path === '/acceptance/revoke-textbook') {
      await db.knowledgeBase.update({ where: { id: privateTextbook.id }, data: { isActive: 0 } })
      return response.json({ code: 200 })
    }
    if (request.method === 'POST' && request.path === '/acceptance/next-legacy-multi') {
      nextCard = groupCard; return response.json({ code: 200, data: true })
    }
    if (request.method === 'POST' && request.path === '/acceptance/fail-continuation') {
      failContinuation = true; return response.json({ code: 200, data: true })
    }
    if (request.method === 'POST' && request.path === '/acceptance/fail-preparation') {
      failPreparation = true; return response.json({ code: 200, data: true })
    }
    if (request.method === 'POST' && request.path === '/acceptance/fail-initial-final') {
      failInitialFinal = true; return response.json({ code: 200, data: true })
    }
    if (!request.path.startsWith('/acceptance/')) {
      // Capture only synthetic API responses, including SSE errors swallowed by controllers.
      let body = ''
      const capture = (chunk: unknown) => { if (chunk != null && body.length < 24000) body += String(chunk).slice(0, 24000 - body.length) }
      const write = response.write.bind(response), end = response.end.bind(response)
      response.write = (chunk: unknown, ...args: any[]) => { capture(chunk); return write(chunk, ...args) }
      response.end = (chunk: unknown, ...args: any[]) => { capture(chunk); return end(chunk, ...args) }
      response.once('finish', () => apiResponses.push({ path: request.path, method: request.method, status: response.statusCode, contentType: response.getHeader('content-type'), body }))
    }
    try {
      let data: any = []
      const path = request.path, match = path.match(/^\/student\/chat-sessions\/(\d+)\/messages(\/stream)?$/), wrongMatch = path.match(/^\/student\/wrong-questions\/(\d+)\/coaching(\/action(?:\/stream)?)?$/)
      if (match) {
        apiRequests.push({ path, method: request.method, body: request.body, query: request.query })
        if (match[2]) {
          const dto = await messageValidation.transform(request.body, { type: 'body', metatype: SendMessageDto })
          return await controller.sendMessageStream(Number(match[1]), dto, request, response)
        }
        data = await controller.getMessages(Number(match[1]), request, request.query)
      } else if (wrongMatch) {
        apiRequests.push({ path, method: request.method, body: request.body, query: request.query })
        if (wrongMatch[2] === '/action/stream') return await wrongController.actionStream(Number(wrongMatch[1]), request, request.body, response)
        data = wrongMatch[2] ? await wrongController.action(Number(wrongMatch[1]), request, request.body) : await wrongController.coaching(Number(wrongMatch[1]), request)
      } else if (path === '/student/chat-sessions') data = await controller.getSessions(request)
      else if (path === '/student/available-ai-models') data = await controller.getAvailableModels(request)
      else if (path === '/auth/me') data = { activeRole: 'student', availableRoles: ['student'], user: { id: student.id } }
      else if (path === '/student/account') data = { name: student.name, capabilities: {}, enrollment: { status: 'unavailable' } }
      else if (path === '/student/voice-input/availability') data = { available: false }
      else if (path === '/acceptance/state') {
        const saved = await db.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })
        data = { ordinaryMessages: await db.chatMessage.findMany({ where: { sessionId: session.id }, orderBy: { sequence: 'asc' },
          include: { tutorAnswerIdentity: { select: { publicId: true, availability: true, deletedAt: true } } } }),
          gradingMessages: await db.chatMessage.findMany({ where: { sessionId: gradingSession.id }, orderBy: { sequence: 'asc' } }),
          revokedMessages: await db.chatMessage.findMany({ where: { sessionId: revokeSession.id }, orderBy: { sequence: 'asc' } }),
          wrongConversation: (saved.coachingState as any)?.conversation, isMastered: saved.isMastered, apiRequests, apiResponses, modelRequests }
      }
      response.json({ code: 200, data })
    } catch (error: any) { response.status(error.getStatus?.() || 500).json({ message: error.message || 'Synthetic fixture failed' }) }
  })
  const dist = resolve(process.env.CORE_CI_FRONTEND_DIST!)
  app.use(express.static(dist)); app.get(/^(?!\/api\/).*/, (_: any, response: any) => response.sendFile(join(dist, 'index.html')))
  const server = app.listen(Number(process.env.COACH_AGENT_BROWSER_PORT || 0), '127.0.0.1', () => process.stdout.write(`COACH_AGENT_BROWSER_READY ${server.address().port}\n`))
  const shutdown = async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); modelServer.closeAllConnections(); await new Promise<void>(resolve => modelServer.close(() => resolve())); await db.$disconnect(); process.exit(0) }
  process.once('SIGTERM', () => { void shutdown() })
  process.once('SIGINT', () => { void shutdown() })
}
void main().catch(error => { console.error(error); void db.$disconnect(); modelServer.close(); process.exitCode = 1 })
