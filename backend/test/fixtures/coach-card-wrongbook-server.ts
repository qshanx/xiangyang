import { syntheticAgentEvidence } from './coach-agent-evidence'
// Runs actual compiled Nest controllers and AuthModule against an isolated database.
import 'reflect-metadata'
import { PrismaClient } from '@prisma/client'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { resolve, join } from 'node:path'
import { Global, Module, ValidationPipe } from '@nestjs/common'
import { NestFactory, Reflector } from '@nestjs/core'
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host'
import { ExpressAdapter } from '@nestjs/platform-express'
import { hashSync } from 'bcryptjs'
import { AuthModule } from '../../dist/auth/auth.module'
import { JwtAuthGuard } from '../../dist/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../../dist/auth/guards/active-role.guard'
import { CommonModule } from '../../dist/common/common.module'
import { LEARNING_PROJECTS, LEARNING_UNIT, INTERVENTION, CONTENT_CATALOG, LEARNING_PROJECTION, TUTOR_QUALITY_FEEDBACK } from '../../dist/learning-core/public/v1'
import { IDENTITY_SELF_ACCOUNT } from '../../dist/identity-self-account/identity-self-account'
import { LEGACY_STUDENT_PROFILE_COMPATIBILITY } from '../../dist/identity-self-account/legacy-student-profile-compatibility'
import { AiRouterService } from '../../dist/ai/ai-router.service'
import { SourceFileTicketService } from '../../dist/student/source-file-ticket.service'
import { StudentReadAloudService } from '../../dist/student/student-read-aloud.service'
import { AppController } from '../../dist/app.controller'
import { StudentController } from '../../dist/student/student.controller'
import { StudentService } from '../../dist/student/student.service'
import { LlmService } from '../../dist/rag/llm.service'
import { SourceCitationService } from '../../dist/rag/source-citation.service'
import { StudentChatSessionService } from '../../dist/student/student-chat-session.service'
import { StudentUploadedWrongQuestionController } from '../../dist/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../../dist/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../../dist/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../../dist/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { HttpChatCompletionAdapter } from '../../dist/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { modelAgentFingerprint } from '../../dist/learning-core/coach-agent/coach-agent-capability'
import { PrismaLearningEvidenceAdapter } from '../../dist/learning-core/evidence/adapters/prisma-learning-evidence'
import { TutorAnswerIdentityTransactionParticipant } from '../../dist/learning-core/implementation/tutor-answer-identity-transaction-participant'
import { TutorAnswerIdentityOwner } from '../../dist/learning-core/implementation/tutor-answer-identity-owner'
import { PrismaTutorAnswerIdentityOwner } from '../../dist/learning-core/adapters/prisma-tutor-answer-identity-owner'
import { TutorQualityFeedbackHandler } from '../../dist/learning-core/tutor-quality/implementation/tutor-quality-feedback-handler'
import { PrismaTutorQualityFeedbackStore } from '../../dist/learning-core/tutor-quality/adapters/prisma-tutor-quality-feedback-store'
import { TutorConversationHandler } from '../../dist/learning-core/implementation/tutor-conversation-handler'
import { LegacyTutorLearningUnit } from '../../dist/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { RoutedLearningUnit } from '../../dist/learning-core/implementation/routed-learning-unit'
import { createPrismaCoachCardWrongQuestionOwner } from '../../dist/learning-core/correction/adapters/prisma/coach-card-wrong-questions'
import { createPrismaWrongQuestionLifecycleStore, PrismaWrongQuestionLifecycleProcessor } from '../../dist/learning-core/correction/adapters/prisma-wrong-question-lifecycle-processor'
import { PrismaCorrectionAttemptProcessor } from '../../dist/learning-core/adapters/prisma/prisma-correction-attempt-processor'
import { CorrectionHandler } from '../../dist/learning-core/implementation/correction-handler'
import { StudentWrongQuestionBookController } from '../../dist/student/student-wrong-question-book.controller'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from '../../dist/student/student-wrong-question-legacy-book'
import { STUDENT_WRONG_QUESTION_LEGACY_MASTERY, createPrismaLegacyMasteryStore, PrismaStudentWrongQuestionLegacyMastery } from '../../dist/student/student-wrong-question-legacy-mastery'
import { PrismaQuestionSupply } from '../../dist/learning-core/content/adapters/prisma-question-supply'

import { StudentLearningProjectsController } from '../../dist/student/student-learning-projects.controller'
import { PrismaLearningProjects } from '../../dist/learning-core/implementation/learning-projects'

const url = process.env.COACH_AGENT_BROWSER_DATABASE_URL
if (!url || !/^postgresql:\/\/conversation_test@127\.0\.0\.1:\d+\/coach_agent_browser$/.test(url)) throw new Error('A dedicated local Agent browser database is required')
if (!process.env.CORE_CI_FRONTEND_DIST) throw new Error('Built frontend is required')
process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = 'synthetic-agent-browser-only-source-version-secret'
const db = new PrismaClient({ datasources: { db: { url } } })
const express = require('express')
const revision = 'b'.repeat(64), modelCode = 'synthetic-browser-agent'
const modelRequests: Array<{ purpose: 'grade'; sample: number }> = []
let failInitialFinal = false
const reviewAcceptance = process.env.CORE_CI_WRONG_QUESTION_REVIEW === '1'
const reflectionAcceptance = process.env.CORE_CI_WRONG_QUESTION_REFLECTION === '1'
const RealDate = Date
let acceptanceTime: number
if (reviewAcceptance) {
  // Only the app's wall calendar moves. JWT validation and elapsed timers use Date.now().
  globalThis.Date = new Proxy(RealDate, {
    construct(target, args, newTarget) {
      const dateArgs = args.length || acceptanceTime === undefined ? args : [acceptanceTime]
      return Reflect.construct(target, dateArgs, newTarget)
    },
  })
}
const modelServer = createServer(async (request, response) => {
  let raw = ''; for await (const chunk of request) raw += chunk
  const input = JSON.parse(raw)
  if (input.stream === false && String(input.messages[0]?.content).includes('独立求解以下单选题')) {
    const { stem } = JSON.parse(input.messages[1].content)
    const sample = Number(stem.match(/样本(\d+)/)?.[1])
    modelRequests.push({ purpose: 'grade', sample })
    const answer = sample === 12 ? null : 'C'
    const hint = sample === 14 ? '已加入错题本。' : sample === 1 ? '先找顶点 B，再排除两条经过 B 的边。' : '把两个加数按个位对齐后相加。'
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ answer, hint }) } }] }))
    return
  }
  if (request.headers['x-ai-expected-route-revision'] !== revision) { response.writeHead(409); response.end(); return }
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-AI-Route-Revision': revision })
  const write = (delta: unknown, finish_reason: string | null = null) => response.write(`data: ${JSON.stringify({ model: modelCode, choices: [{ index: 0, delta, finish_reason }] })}\n\n`)
  const last = input.messages.at(-1)
  if (last.role === 'user' && String(last.content).includes('生成一道三角形合成单选题')) {
    const n = Number(String(last.content).match(/样本(\d+)/)?.[1])
    const stem = n === 1 ? '在 △ABC 中，∠B 的对边是哪一条边？' : `计算 ${n * 3} + ${n + 1} 的结果是多少？`
    const answers = n === 1 ? ['AB', 'BC', 'AC'] : [n * 4, n * 4 + 2, n * 4 + 1].map(String)
    const question = { id: 'issue475-tri-' + n, type: 'single_choice', stem: `合成样本${n}：${stem}`, options: answers.map((text, i) => ({ label: 'ABC'[i], text })) }
    write({ content: '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]' }); write({}, 'stop')
  } else {
    write({ content: '收到你的回答。' }); write({}, 'stop')
  }
  response.end('data: [DONE]\n\n')
})

async function main() {
  const modelPort = await new Promise<number>(resolve => modelServer.listen(0, '127.0.0.1', () => resolve((modelServer.address() as any).port)))
  const role = await db.role.create({ data: { name: 'student', displayName: '学生' } })
  const seededPassword = hashSync('Local475SyntheticTest!', 10)
  const createStudent = (username: string, name: string) => db.user.create({
    data: { username, password: seededPassword, name, status: 1, roles: { create: { roleId: role.id } } },
  })
  const student = await createStudent('test475-owner', '本地合成学生')
  const otherStudent = await createStudent('test475-other', '另一名本地合成学生')
  let model = await db.aiModel.create({ data: { name: modelCode, provider: 'ollama', modelCode, apiEndpoint: `http://127.0.0.1:${modelPort}`, encryptedApiKey: 'synthetic-unused', maxTokensLimit: 2000, allowStudentSelect: 1, connectionStatus: 1, isDefault: 1 } })
  model = await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: { protocolVersion: 1, alias: modelCode, routeRevision: revision, configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: modelCode, evidence: syntheticAgentEvidence(modelCode) } } })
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
  const gradingSession = await db.chatSession.create({ data: {
    userId: student.id, selectedKbIds: JSON.stringify([textbook.id]), selectedModelId: model.id, title: '本地题卡判分验收', subject: '数学',
  } })
  const retrieval = { readConversationContext: async (question: string) => ({
    background: '合成教材检索', chunks: [question.includes('AI_COACH_ANSWER') ? unrelated : triangle],
  }) }
  const service = new StudentService(db, retrieval as any, new LlmService(db, {} as any, port), {} as any, {} as any, citationService,
    routing, undefined, sessions, undefined, identity, undefined, undefined, port, createPrismaCoachCardWrongQuestionOwner())
  const lifecycle = new PrismaWrongQuestionLifecycleProcessor(createPrismaWrongQuestionLifecycleStore(db))
  const corrections = new CorrectionHandler(new PrismaCorrectionAttemptProcessor(db as any, evidence, tx => evidence.inTransaction(tx), lifecycle))
  const routed = new RoutedLearningUnit(new LegacyTutorLearningUnit(service, {} as any, evidence, tx => evidence.inTransaction(tx)), {} as any, undefined, corrections)
  const conversations = new TutorConversationHandler(db as any, undefined, 'synthetic-browser-cursor-secret-with-enough-length')
  const unit: any = { execute: routed.execute.bind(routed), stream: routed.stream.bind(routed), read: (query: any) => query.view === 'tutor_conversation_messages' ? conversations.listMessages({ ...query, direction: query.direction || 'older' }) : query.view === 'tutor_conversations' ? conversations.list(query) : conversations.listModels(query) }
  const feedback = new TutorQualityFeedbackHandler(new PrismaTutorQualityFeedbackStore(db as any),
    new TutorAnswerIdentityOwner(new PrismaTutorAnswerIdentityOwner(db as any)))
  const coach = new StudentWrongQuestionAiAnalysisService(db, {} as any, port, routing)
  const uploads = new StudentUploadedWrongQuestionService(db, coach)
  const book = createStudentWrongQuestionLegacyBook(db)
  const legacyMastery = new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore(db))
  @Global()
  @Module({ providers: [{ provide: 'PRISMA', useValue: db }], exports: ['PRISMA'] })
  class TestDatabase {}
  @Module({
    imports: [TestDatabase, AuthModule, CommonModule],
    controllers: [AppController, StudentController, StudentWrongQuestionBookController, StudentUploadedWrongQuestionController, StudentLearningProjectsController],
    providers: [
      { provide: StudentService, useValue: service },
      { provide: StudentWrongQuestionAiAnalysisService, useValue: coach },
      { provide: StudentUploadedWrongQuestionService, useValue: uploads },
      { provide: StudentChatSessionService, useValue: sessions },
      { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: book },
      { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: legacyMastery },
      { provide: LEARNING_UNIT, useValue: unit },
      { provide: LEARNING_PROJECTS, useValue: new PrismaLearningProjects(db, {} as any) },
      { provide: TUTOR_QUALITY_FEEDBACK, useValue: feedback },
      { provide: LEARNING_PROJECTION, useValue: reviewAcceptance ? {
        read: async () => ({ view: 'learner_dashboard', dashboard: { today: { studyMinutes: 0 }, recentCourses: [] } }),
      } : Object.freeze({}) },
      ...[INTERVENTION, CONTENT_CATALOG, IDENTITY_SELF_ACCOUNT, LEGACY_STUDENT_PROFILE_COMPATIBILITY,
        AiRouterService, SourceFileTicketService, StudentReadAloudService].map(provide => ({ provide, useValue: Object.freeze({}) })),
    ],
  })
  class TestModule {}
  const reflector = new Reflector()
  const jwtGuard = new JwtAuthGuard(reflector)
  const roleGuard = new ActiveRoleGuard(reflector)
  const app = express()
  app.use(express.json())
  app.use('/api', async (request: any, response: any, next: any) => {
    const emptyToday = reviewAcceptance && request.method === 'GET' && request.path === '/student/today-learning'
    if (!request.path.startsWith('/acceptance/') && !emptyToday) return next()
    try {
      if (request.path === '/acceptance/fixture') return response.json({
        gradingSessionId: gradingSession.id, studentId: student.id, otherStudentId: otherStudent.id,
      })
      const guardContext = new ExecutionContextHost([request, response, next], StudentController, StudentController.prototype.getSessions)
      await jwtGuard.canActivate(guardContext)
      roleGuard.canActivate(guardContext)
      if (request.user.id !== student.id) return response.status(404).json({ message: 'Fixture-owner only' })
      if (emptyToday) return response.json({ code: 200, data: {
        planRef: 'learning-plan:1',
        localDate: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date()),
        timezone: 'Asia/Shanghai',
        version: 1,
        changeReason: 'initial',
        mainItem: null,
        optionalItems: [],
        coachAction: null,
      } })
      if (reviewAcceptance && request.method === 'POST' && request.path === '/acceptance/clock') {
        const timestamp = RealDate.parse(request.body?.iso)
        if (!Number.isFinite(timestamp)) return response.sendStatus(400)
        acceptanceTime = timestamp
        return response.json({ iso: new Date().toISOString() })
      }
      if (reviewAcceptance && request.method === 'POST' && request.path === '/acceptance/review-answer') {
        const row = await db.wrongQuestion.findFirstOrThrow({
          where: { id: Number(request.body.wrongQuestionId), userId: student.id, sourceType: 'private_coach_card' },
        })
        if (typeof request.body.available !== 'boolean') return response.sendStatus(400)
        await db.question.update({ where: { id: row.questionId }, data: { correctAnswer: request.body.available ? 'C' : '' } })
        return response.sendStatus(204)
      }
      if (reflectionAcceptance && request.method === 'POST' && request.path === '/acceptance/reflection-fixtures') {
        const aged = new RealDate('2026-12-07T16:00:00.000Z')
        const collected = new RealDate('2026-12-27T16:08:00.000Z')
        const controls = await db.$transaction(async transaction => {
          const updated = await transaction.wrongQuestion.updateMany({
            where: { userId: student.id, sourceType: 'private_coach_card' },
            data: { createdAt: aged, lastWrongAt: aged },
          })
          if (updated.count !== 3) throw Error('Expected three isolated baseline cards')
          const bank = await transaction.questionBank.create({ data: { createdById: student.id, name: '复盘测试题库' } })
          const createControl = async (title: string, correctAnswer: string, createdAt: Date) => {
            const question = await transaction.question.create({ data: {
              title, origin: 'manual', type: 'single_choice',
              questionBankId: bank.id, createdById: student.id, status: 1, reviewStatus: 'approved', reviewVersion: 1,
              content: {}, correctAnswer, options: { create: [
                { label: 'A', content: '1', sortOrder: 1 },
                { label: 'B', content: '3', sortOrder: 2 },
              ] },
            } })
            return transaction.wrongQuestion.create({ data: {
              userId: student.id, questionId: question.id, sourceType: 'exercise', userAnswer: 'A', correctAnswer,
              createdAt, lastWrongAt: createdAt,
            }, select: { id: true } })
          }
          const todayItem = await createControl('合成样本4：需要核对判分依据的算式', '', collected)
          const olderItem = await createControl('合成样本5：近30天收录但没有重做', 'B', aged)
          return { todayId: todayItem.id, olderOnlyId: olderItem.id }
        })
        return response.json(controls)
      }
    if (request.method === 'POST' && request.path === '/acceptance/formal-review') {
      const role = await db.role.create({ data: { name: 'admin_super', displayName: '本机隔离管理员' } })
      const admin = await db.user.create({ data: { username: 'isolated-synthetic-reviewer', password: 'unused', name: '隔离审核员', roles: { create: { roleId: role.id } } } })
      const supply = new PrismaQuestionSupply(db as any)
      const owned = await db.wrongQuestion.findFirstOrThrow({ where: { userId: student.id, sourceType: 'private_coach_card' }, include: { question: { include: { questionBank: true } } } })
      const command = { actorRef: `admin:${admin.id}`, questionRef: `question:${owned.questionId}`, expectedReviewVersion: 0, idempotencyKey: 'candidate-review' }
      const decisions: Record<string, string> = {}
      for (const decision of ['approve', 'reject', 'retire'] as const) {
        try {
          await supply.reviewInternal({ ...command, decision })
          decisions[decision] = 'unexpectedly_allowed'
        } catch (error: any) { decisions[decision] = error.code }
      }
      const oldBank = await db.questionBank.create({ data: { createdById: student.id, name: '隔离历史上传题库', status: 0 } })
      const oldQuestion = await db.question.create({ data: { createdById: student.id, questionBankId: oldBank.id, type: 'single_choice', title: '历史上传测试题', origin: 'student_uploaded', status: 0, reviewStatus: 'pending_review', reviewVersion: 1, content: {}, correctAnswer: 'A' } })
      const oldReview = await supply.reviewInternal({ ...command, questionRef: `question:${oldQuestion.id}`, expectedReviewVersion: 1, idempotencyKey: 'candidate-test-legacy', decision: 'reject' })
      const persisted = await db.question.findUniqueOrThrow({ where: { id: owned.questionId }, select: { status: true, reviewStatus: true, reviewVersion: true } })
      return response.json({ decisions, persisted, privateBank: { status: owned.question.questionBank.status, courseId: owned.question.questionBank.courseId }, oldQuestionId: oldQuestion.id, oldReview: oldReview.reviewStatus })
    }
    if (request.method === 'POST' && request.path === '/acceptance/fail-initial-final') {
      failInitialFinal = true; return response.json({ code: 200, data: true })
    }
      if (request.method === 'POST' && request.path === '/acceptance/seed-legacy-control') {
        const bank = await db.questionBank.create({ data: { name: '隔离普通题库', createdById: student.id } })
        const question = await db.question.create({ data: { title: '以前收录的普通练习题', origin: 'student_uploaded', type: 'single_choice',
          questionBankId: bank.id, createdById: student.id, status: 0, reviewStatus: 'pending_review', reviewVersion: 1, content: {}, correctAnswer: 'A' } })
        const row = await db.wrongQuestion.create({ data: { userId: student.id, questionId: question.id, sourceType: 'exercise', userAnswer: 'B', correctAnswer: 'A' } })
        return response.json({ questionId: question.id, wrongQuestionId: row.id })
      }
      if (request.path === '/acceptance/state') {
        const wrongRows = await db.wrongQuestion.findMany({ where: { userId: student.id }, orderBy: { id: 'asc' } })
        const wrongReviews = await db.wrongQuestionReview.findMany({ where: { userId: student.id }, orderBy: { id: 'asc' } })
        const gradingMessages = await db.chatMessage.findMany({ where: { sessionId: gradingSession.id }, orderBy: { sequence: 'asc' } })
        const loginLogs = await db.loginLog.findMany({ where: { userId: { in: [student.id, otherStudent.id] } }, orderBy: { id: 'asc' }, select: { userId: true, loginType: true, status: true } })
        return response.json({ code: 200, data: { gradingMessages, wrongRows, wrongReviews, loginLogs, modelRequests } })
      }
      return response.sendStatus(404)
    } catch (error: any) {
      return response.status(error.getStatus?.() || 500).json({ message: error.message || 'Fixture failed' })
    }
  })
  // Incidental, unrelated identity/navigation projection for the shell.
  app.get(['/api/student/wrong-question-notebooks', '/api/student/photo-study/saved-questions'], (_: any, response: any) => response.json({ code: 200, data: [] }))
  app.get('/api/student/voice-input/availability', (_: any, response: any) => response.json({ code: 200, data: { available: false } }))
  app.get('/api/student/learning-materials', (_: any, response: any) => response.json({ code: 200, data: [] }))
  app.post('/api/product-analytics/events', (_: any, response: any) => response.sendStatus(204))
  app.get('/api/student/account', (_: any, response: any) => response.json({ code: 200, data: { capabilities: {}, enrollment: { status: 'unavailable' } } }))
  const dist = resolve(process.env.CORE_CI_FRONTEND_DIST!)
  app.use(express.static(dist)); app.get(/^(?!\/api\/).*/, (_: any, response: any) => response.sendFile(join(dist, 'index.html')))
  const nest = await NestFactory.create(TestModule, new ExpressAdapter(app), { logger: ['error', 'warn'] })
  nest.setGlobalPrefix('api')
  nest.useGlobalPipes(new ValidationPipe({
    whitelist: true, forbidNonWhitelisted: true, transform: true,
    transformOptions: { enableImplicitConversion: true },
  }))
  await nest.listen(0, '127.0.0.1')
  process.stdout.write(`COACH_CARD_WRONGBOOK_READY ${nest.getHttpServer().address().port}\n`)
  const shutdown = async () => {
    nest.getHttpServer().closeAllConnections()
    await nest.close()
    modelServer.closeAllConnections()
    await new Promise<void>(resolveClosure => modelServer.close(() => resolveClosure()))
    await db.$disconnect()
    process.exit(0)
  }
  process.once('SIGTERM', () => { void shutdown() })
  process.once('SIGINT', () => { void shutdown() })
}
void main().catch(error => { console.error(error); void db.$disconnect(); modelServer.close(); process.exitCode = 1 })
