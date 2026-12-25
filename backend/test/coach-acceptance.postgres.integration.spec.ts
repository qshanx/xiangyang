import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { PrismaClient } from '@prisma/client'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { TutorAnswerIdentityTransactionParticipant } from '../src/learning-core/implementation/tutor-answer-identity-transaction-participant'
import { AiRouterService } from '../src/ai/ai-router.service'
import { IDENTITY_SELF_ACCOUNT } from '../src/identity-self-account/identity-self-account'
import { LEGACY_STUDENT_PROFILE_COMPATIBILITY } from '../src/identity-self-account/legacy-student-profile-compatibility'
import { CONTENT_CATALOG, INTERVENTION, LEARNING_PROJECTION, LEARNING_UNIT, TUTOR_QUALITY_FEEDBACK } from '../src/learning-core/public/v1'
import { SourceFileTicketService } from '../src/student/source-file-ticket.service'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { StudentCoachImageController } from '../src/student/student-coach-image.controller'
import { StudentCoachImageService } from '../src/student/student-coach-image.service'
import { StudentReadAloudService } from '../src/student/student-read-aloud.service'
import { StudentController } from '../src/student/student.controller'
import { StudentService } from '../src/student/student.service'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { ChatGatewayRouting, STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING, STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { CHAT_COMPLETION_PORT, type ChatCompletionPort } from '../src/learning-core/ports/chat-completion.port'
import { modelAgentFingerprint } from '../src/learning-core/coach-agent/coach-agent-capability'
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'
import { WrongQuestionConversationSession } from '../src/student/wrong-question-conversation'
import { coachComponentRequest } from '../src/student/coach-component-request'
import { COACH_COMPONENT_VERSION, COACH_SCENE_VERSION } from '../src/learning-core/public/v1/coach-agent-ui'
import { LlmService } from '../src/rag/llm.service'
import { COACH_CHECK_RELEASE, CoachAcceptanceController } from '../src/student/coach-acceptance.controller'
import { prepareIllustration, readIllustration } from '../src/student/coach-illustration'
import { imageTrialCampaign, imageTrialCutoff } from '../src/student/coach-illustration-trial'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'

const url = process.env.COACH_AGENT_TEST_DATABASE_URL
test('03C acceptance | authenticated one-time slots, verified credit, atomic CAS, live wire and rollback isolation', { skip: !url, timeout: 45000 }, async t => {
  assert.match(url!, /^postgresql:\/\/codex@127\.0\.0\.1:\d+\/coach_agent_test$/)
  process.env.JWT_SECRET ||= 'synthetic-only-jwt-for-coach-check'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const db = new PrismaClient({ datasources: { db: { url } } })
  const routing = new ChatGatewayRouting(true, { 'deepseek:deepseek-flash': 'coach-deepseek' })
  const release = { campaign: 'check-' + Date.now(), commitment: '', cutoff: Date.now() + 3600000, illustrationCommitment: '' }
  let funded = false, revision = 'a'.repeat(64), interrupt = false
  let onDispatch: (() => Promise<void>) | undefined
  let beforeCredit: (() => Promise<void>) | undefined
  const preflights: number[] = [], calls: any[] = []
  const adapter = new HttpChatCompletionAdapter({ baseUrl: 'http://127.0.0.1:3107', accessSecret: 'synthetic' },
    async (target, init) => {
      const body = JSON.parse(String(init!.body))
      assert.equal(body.model, 'coach-deepseek')
      assert.equal(init!.redirect, 'error')
      if (target.endsWith('/v1/coach-presentation/preflight')) {
        preflights.push(body.remaining)
        await beforeCredit?.()
        return funded ? Response.json({ routeRevision: revision, reserveFen: 212 }) : new Response('no', { status: 503 })
      }
      assert.equal(target, 'http://127.0.0.1:3107/v1/coach-presentation/chat/completions')
      const headers = new Headers(init!.headers as any)
      assert.equal(headers.get('x-ai-expected-route-revision'), revision)
      assert.ok(Number(headers.get('x-coach-check-until')) > Date.now())
      const receipt = await db.coachPresentationCheck.findUniqueOrThrow({ where: { campaign: release.campaign } })
      assert.ok(body.messages.at(-1).content.includes('甲组') ? receipt.learningAt : receipt.wrongAt)
      calls.push(body)
      await onDispatch?.()
      const event = { model: 'deepseek-flash', choices: [{ delta: { content: '合成测试结果' }, finish_reason: 'stop' }] }
      return new Response('data: ' + JSON.stringify(event) + '\n\n' + (interrupt ? '' : 'data: [DONE]\n\n'), {
        headers: { 'Content-Type': 'text/event-stream', 'X-AI-Route-Revision': revision, 'X-AI-Route-Result': 'primary' },
      })
    })
  @Module({
    controllers: [CoachAcceptanceController, StudentController, StudentCoachImageController], imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
    providers: [JwtStrategy, StudentCoachImageService, { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
      ...[AiRouterService, CONTENT_CATALOG, IDENTITY_SELF_ACCOUNT, INTERVENTION, LEARNING_PROJECTION, LEARNING_UNIT,
        LEGACY_STUDENT_PROFILE_COMPATIBILITY, TUTOR_QUALITY_FEEDBACK, SourceFileTicketService, StudentChatSessionService,
        StudentReadAloudService, StudentService].map(provide => ({ provide, useValue: {} })),
      { provide: 'PRISMA', useValue: db }, { provide: COACH_CHECK_RELEASE, useValue: release },
      { provide: CHAT_COMPLETION_PORT, useValue: adapter }, { provide: STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING, useValue: routing },
      { provide: STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING, useValue: routing },
      { provide: LlmService, useValue: new LlmService(db, {} as any, adapter) },
      { provide: StudentWrongQuestionAiAnalysisService, useValue: new StudentWrongQuestionAiAnalysisService(db, {} as any, adapter, routing) }],
  }) class Harness {}
  const app = await NestFactory.create(Harness, { logger: false, abortOnError: false })
  try {
    const jwt = new JwtService({ secret: process.env.JWT_SECRET })
    const createUser = async (roleName: string, label: string) => {
      const role = await db.role.upsert({ where: { name: roleName }, create: { name: roleName, displayName: roleName }, update: {} })
      const user = await db.user.create({ data: { username: release.campaign + label, password: 'unused', name: '同名模拟用户', roles: { create: { roleId: role.id } } } })
      return { ...user, token: jwt.sign({ sub: user.id, username: user.username, type: 'access', activeRole: roleName, tver: user.tokenVersion }) }
    }
    const a = await createUser('student', '-a'), b = await createUser('student', '-b'), otherRole = await createUser('teacher', '-t')
    const bank = await db.questionBank.create({ data: { name: release.campaign, createdById: a.id } })
    const q = await db.question.create({ data: { questionBankId: bank.id, type: 'fill', title: 'not-in-wire', content: {}, correctAnswer: '2', createdById: a.id } })
    const w = await db.wrongQuestion.create({ data: { userId: a.id, questionId: q.id, sourceType: 'manual', userAnswer: '3', correctAnswer: '2' } })
    const model = await db.aiModel.create({ data: { name: 'deepseek-direct', provider: 'deepseek', modelCode: 'deepseek-flash', isDefault: 1,
      apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', encryptedApiKey: 'unused', maxTokensLimit: 4096, allowStudentSelect: 1 } })
    const ticket = String(w.id) + '.' + randomBytes(32).toString('hex')
    const bind = () => { release.commitment = createHash('sha256').update(JSON.stringify([release.campaign, a.username, ticket])).digest('hex') }
    bind()
    app.setGlobalPrefix('api')
    await app.listen(0, '127.0.0.1')
    const root = await app.getUrl() + '/api/student/coach-acceptance'
    async function call(path = '', data?: any, token = a.token, version: string = COACH_COMPONENT_VERSION) {
      const response = await fetch(root + path, { method: data === undefined ? 'GET' : 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-Coach-Components': version },
        body: data === undefined ? undefined : JSON.stringify(data) })
      if (response.ok) assert.match(response.headers.get('cache-control') || '', /no-store/)
      const json = await response.json()
      assert.doesNotMatch(JSON.stringify(json), new RegExp(ticket + '|' + a.username + '|routeRevision|reserveFen'))
      return { status: response.status, json }
    }
    await t.test('普通入口资格仅绑定当前学生，不承认自报账号、不缓存、不消耗验收次数', async () => {
      const flags = {
        STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true', WRONG_COACH_PRESENTATION_V1_ENABLED: 'true',
        STUDENT_COACH_COMPONENTS_V1_ENABLED: 'true', WRONG_COACH_COMPONENTS_V1_ENABLED: 'true',
        COACH_COMPONENTS_V1_VERIFIED_ROUTES: 'gateway:coach-deepseek', COACH_COMPONENTS_V1_PILOT_USER_ID: String(a.id),
        COACH_COMPONENTS_V1_PILOT_UNTIL: String(Math.floor(Date.now() / 1000) + 300),
      }
      const saved = Object.keys(flags).map(key => [key,process.env[key]] as const)
      Object.assign(process.env, flags)
      try {
        const get = async (token: string) => fetch(await app.getUrl() + '/api/student/coach-components?userId=' + a.id,
          { headers: { Authorization: 'Bearer ' + token, 'X-User-Id': String(a.id) } })
        assert.equal((await get('not-signed')).status, 401)
        assert.equal((await get(otherRole.token)).status, 403)
        const response = await get(a.token)
        assert.equal(response.status, 200)
        assert.match(response.headers.get('cache-control') ?? '', /private, no-store/)
        const access = await response.json()
        assert.deepEqual(access, { learning: true, wrong: true, version: COACH_COMPONENT_VERSION, serverTime: access.serverTime,
          expiresAt: Number(flags.COACH_COMPONENTS_V1_PILOT_UNTIL) * 1000 })
        const off = { learning: false, wrong: false }
        assert.deepEqual(await (await get(b.token)).json(), off)
        delete process.env.COACH_COMPONENTS_V1_PILOT_USER_ID
        assert.deepEqual(await (await get(a.token)).json(), off)
        assert.deepEqual(calls, [])
        assert.deepEqual(preflights, [])
      } finally {
        for (const [key,value] of saved) { if (value === undefined) delete process.env[key]; else process.env[key] = value }
      }
    })
    const open = () => call('/open', { ticket })
    const ask = (coach: string) => call('/ask', { coach })
    assert.equal((await call('', undefined, 'absent')).status, 401)
    assert.equal((await call('/open', { ticket }, otherRole.token)).status, 403)
    assert.equal((await call('/open', { ticket }, b.token)).status, 403)
    assert.equal((await call('/open', { ticket: ticket + '0' })).status, 403)
    assert.equal((await call('/open', { ticket, ttl: 86400 })).status, 400)
    assert.equal((await ask('learning')).status, 403)
    assert.deepEqual(preflights, [])
    assert.equal((await open()).status, 503)
    assert.deepEqual(preflights, [2])
    funded = true
    await db.aiModel.update({ where: { id: model.id }, data: { apiEndpoint: null } })
    assert.equal((await open()).status, 503)
    assert.deepEqual(preflights, [2])
    assert.deepEqual((await call()).json, { state: 'inactive' })
    await db.aiModel.update({ where: { id: model.id }, data: { apiEndpoint: model.apiEndpoint } })
    const windows = await Promise.all([open(), open()])
    assert.deepEqual(windows.map(v => v.status).sort(), [200, 409])
    const window = windows.find(v => v.status === 200)!.json
    assert.equal(window.state, 'active')
    assert.equal(window.wrongQuestionId, w.id)
    assert.ok(Date.parse(window.expiresAt) <= Date.now() + 1800000)
    assert.deepEqual((await call('', undefined, b.token)).json, { state: 'inactive' })
    assert.equal((await call('/ask', { coach: 'wrong' }, b.token)).status, 403)
    await call('/revoke', {}, b.token)
    assert.equal((await call()).json.state, 'active')
    assert.equal((await call('/ask', { coach: 'learning', content: 'other' })).status, 400)
    assert.equal((await call('/ask', { coach: 'learning' }, a.token, 'old')).status, 400)
    assert.equal((await ask('photo')).status, 400)
    revision = 'b'.repeat(64)
    assert.equal((await ask('learning')).status, 503)
    revision = 'a'.repeat(64)
    funded = false
    assert.equal((await ask('learning')).status, 503)
    funded = true
    await db.aiModel.update({ where: { id: model.id }, data: { isActive: 0 } })
    assert.equal((await ask('wrong')).status, 503)
    await db.aiModel.update({ where: { id: model.id }, data: { isActive: 1 } })
    const checked = preflights.length
    for (const apiEndpoint of [null, '', 'https://wrong.invalid/v1/chat/completions', model.apiEndpoint + '/']) {
      await db.aiModel.update({ where: { id: model.id }, data: { apiEndpoint } })
      assert.equal((await ask('learning')).status, 503)
      assert.equal((await ask('wrong')).status, 503)
    }
    const unused = await db.coachPresentationCheck.findUniqueOrThrow({ where: { campaign: release.campaign } })
    assert.equal(unused.learningAt, null)
    assert.equal(unused.wrongAt, null)
    assert.equal(preflights.length, checked)
    assert.equal(calls.length, 0)
    await db.aiModel.update({ where: { id: model.id }, data: { apiEndpoint: model.apiEndpoint } })
    t.diagnostic('missing or non-exact official endpoint blocks activation and both turns before credit checks and claims')
    t.diagnostic('role, identity, one-time window, model availability, funding and route drift failed closed')
    const results = await Promise.all([ask('learning'), ask('learning'), ask('learning')])
    assert.deepEqual(results.map(v => v.status).sort(), [200, 409, 409])
    assert.equal((await ask('wrong')).status, 200)
    assert.equal(preflights.at(-1), 1)
    assert.equal(calls.length, 2)
    for (const [i, turn] of ['learning', 'wrong'].entries()) {
      const wire = calls[i]
      assert.equal(wire.stream, true)
      assert.ok(wire.max_tokens > 0 && wire.max_tokens <= 2048)
      assert.ok(Buffer.byteLength(JSON.stringify(wire)) <= 65536)
      assert.equal(wire.tools, undefined)
      assert.equal(wire.messages.at(-1).role, 'user')
      assert.equal(wire.messages.at(-1).content, window[turn].question)
      assert.ok([2, 3].includes(wire.messages.length) && wire.messages.slice(0, -1).every((m: any) => m.role === 'system'))
      const body = JSON.stringify(wire)
      assert.equal(body.split(COACH_COMPONENT_VERSION).length, 2)
      assert.doesNotMatch(body, /not-in-wire|同名模拟用户/)
      assert.equal(body.includes(ticket), false)
      assert.equal(body.includes(a.username), false)
      assert.equal((await ask(turn)).status, 409)
      const answer = (await call()).json[turn].answer
      if (turn === 'learning') {
        assert.match(wire.messages[0].content, /测量计算工具已核算/)
        assert.match(answer, /full_border/)
        assert.match(answer, /2\.10、1\.95、1\.80.*相差 1\.95/)
        assert.equal((await call()).json[turn].answer, answer)
      } else assert.equal(answer, '合成测试结果')
    }
    assert.equal(calls.length, 2)
    assert.equal(await db.chatSession.count({ where: { userId: a.id } }), 0)
    assert.deepEqual(await db.wrongQuestion.findUnique({ where: { id: w.id } }), w)
    assert.deepEqual((await call('/revoke', {})).json, { state: 'revoked' })
    assert.equal((await ask('wrong')).status, 403)
    assert.equal((await open()).status, 409)
    const spent = await db.coachPresentationCheck.findUniqueOrThrow({ where: { campaign: release.campaign } })
    assert.ok(spent.wrongAt && spent.learningAt && !spent.learningAnswer && !spent.wrongAnswer)
    t.diagnostic('two real serialized synthetic requests, no retries after refresh, no chat or wrong-question mutation')
    release.campaign += '-failure'
    bind()
    assert.equal((await open()).status, 200)
    interrupt = true
    assert.equal((await ask('learning')).status, 503)
    assert.equal((await ask('learning')).status, 409)
    assert.equal((await call()).json.learning.claimed, true)
    await db.coachPresentationCheck.update({ where: { campaign: release.campaign }, data: { expiresAt: new Date(Date.now() - 1) } })
    assert.deepEqual((await call()).json, { state: 'expired' })
    assert.equal((await ask('wrong')).status, 403)
    assert.equal((await open()).status, 409)
    release.campaign += '-race'
    bind()
    assert.equal((await open()).status, 200)
    interrupt = false
    let releaseReply!: () => void
    const wait = new Promise<void>(resolve => { releaseReply = resolve })
    const sent = new Promise<void>(resolve => { onDispatch = async () => { resolve(); await wait } })
    const late = ask('wrong')
    await sent
    try {
      assert.equal((await call('/revoke', {})).json.state, 'revoked')
    } finally { releaseReply() }
    assert.equal((await late).status, 403)
    assert.equal((await db.coachPresentationCheck.findUniqueOrThrow({ where: { campaign: release.campaign } })).wrongAnswer, null)
    assert.equal((await ask('learning')).status, 403)
    release.campaign += '-cutoff'
    bind()
    release.cutoff = Date.now() - 1
    assert.equal((await open()).status, 403)
    assert.equal(calls.length, 4)
    await t.test('情境插图仅允许已绑定的双角色本人限时开通，双端各一次，读回、撤回与迟到结果隔离', async t => {
      // Opening five minutes before cutoff must not admit sessions from
      // the previous 25 minutes, even with a nominal 30 minute window.
      const clock = imageTrialCutoff - 5 * 60000
      let now = clock
      t.mock.method(Date, 'now', () => now)
      const route = 'agent:coach-deepseek:deepseek-flash:' + revision
      const admin = await db.role.upsert({ where: { name: 'admin_super' },
        create: { name: 'admin_super', displayName: 'admin_super' }, update: {} })
      const token = (user: typeof a) => jwt.sign({ sub: user.id, username: user.username, activeRole: 'admin_super', type: 'access', tver: user.tokenVersion })
      const adminRole = { userId: a.id, roleId: admin.id }
      await db.userRole.createMany({ data: [adminRole, { userId: b.id, roleId: admin.id }] })
      const directory = await mkdtemp(join(tmpdir(), 'coach-trial-'))
      const png: Buffer = await require('sharp')({ create: { width: 1024, height: 1024, channels: 3, background: '#def' } }).png().toBuffer()
      let late = false, rejectImage = false, releaseImage!: () => void, received!: () => void
      let pause = new Promise<void>(resolve => { releaseImage = resolve })
      const started = new Promise<void>(resolve => { received = resolve })
      const requests: any[] = []
      const server = createServer(async (req, res) => {
        let body = ''
        for await (const chunk of req) body += chunk
        requests.push([req.method, req.url, req.headers.authorization, JSON.parse(body)])
        if (late) { received(); await pause }
        if (rejectImage) { res.writeHead(503).end(); return }
        res.writeHead(200, { 'Content-Type': 'image/png' }).end(png)
      })
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
      const addr = server.address()
      assert.ok(addr && typeof addr !== 'string')
      const flags = {
        STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true', WRONG_COACH_PRESENTATION_V1_ENABLED: 'true',
        STUDENT_COACH_COMPONENTS_V1_ENABLED: 'true', WRONG_COACH_COMPONENTS_V1_ENABLED: 'true',
        COACH_COMPONENTS_V1_AUDIENCE: 'all', COACH_COMPONENTS_V1_VERIFIED_ROUTES: route,
        COACH_IMAGE_GATEWAY_URL: 'http://127.0.0.1:' + addr.port, COACH_IMAGE_GATEWAY_SECRET: 'fake', COACH_IMAGE_STORAGE_DIR: directory,
      }
      const keys = [...Object.keys(flags), 'COACH_ILLUSTRATION_GRANT', 'COACH_IMAGE_VERIFIED_ROUTE']
      const original = keys.map(k => [k, process.env[k]] as const)
      t.after(async () => {
        releaseImage()
        server.close()
        for (const [key, value] of original) if (value === undefined) delete process.env[key]; else process.env[key] = value
        await rm(directory, { recursive: true, force: true })
      })
      Object.assign(process.env, flags)
      delete process.env.COACH_ILLUSTRATION_GRANT
      delete process.env.COACH_IMAGE_VERIFIED_ROUTE
      release.illustrationCommitment = createHash('sha256').update(JSON.stringify([imageTrialCampaign, a.id, a.username, ticket])).digest('hex')
      const activate = () => call('/illustration/open', { ticket }, token(a))
      const inspect = () => call('/illustration')
      const stop = () => call('/illustration/revoke', {})
      assert.equal((await call('/illustration/open', { ticket })).status, 403)
      assert.equal((await call('/illustration/open', { ticket }, token(b))).status, 403)
      assert.equal((await call('/illustration/open', { ticket, userId: b.id }, token(a))).status, 400)
      assert.equal((await call('/illustration/open', { ticket: ticket + '1' }, token(a))).status, 403)
      now = imageTrialCutoff
      assert.equal((await activate()).status, 403)
      now = clock
      process.env.COACH_IMAGE_VERIFIED_ROUTE = 'not-a-verified-route'
      assert.equal((await activate()).status, 503)
      delete process.env.COACH_IMAGE_VERIFIED_ROUTE
      process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES = 'gateway:coach-deepseek'
      assert.equal((await activate()).status, 503)
      process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES = route
      const windows = await Promise.all([activate(), activate()])
      assert.deepEqual(windows.map(x => x.status).sort(), [200, 409])
      assert.deepEqual((await inspect()).json, { state: 'active', ready: true,
        expiresAt: new Date(imageTrialCutoff).toISOString(), learningClaimed: false, wrongClaimed: false })
      assert.equal((await db.coachPresentationCheck.findUniqueOrThrow({ where: { campaign: imageTrialCampaign } })).expiresAt.getTime(), clock + 1800000)
      assert.deepEqual((await call('/illustration/revoke', {}, b.token)).json, { state: 'inactive' })
      const session = await db.chatSession.create({ data: { userId: a.id, createdAt: new Date(clock + 10) } })
      const old = await db.chatSession.create({ data: { userId: a.id, createdAt: new Date(clock - 60000) } })
      const owner = { userId: a.id, coach: 'learning' as const, target: session.id, turn: 1, modelId: model.id, routes: [route] }
      const wrongOwner = { ...owner, coach: 'wrong' as const, target: w.id }
      for (const other of [{ ...owner, userId: b.id }, { ...owner, target: old.id }, { ...wrongOwner, target: w.id + 1 },
        { ...owner, routes: [route, route] }, { ...owner, modelId: model.id + 1 }]) {
        assert.equal(await prepareIllustration(db, other), undefined)
      }
      now = imageTrialCutoff
      assert.equal((await inspect()).json.state, 'expired')
      assert.equal(await prepareIllustration(db, owner), undefined)
      now = clock + 100
      const reply = (reference: string) => ({ version: 1, status: 'completed', runId: 'trial', receipts: [],
        ui: { version: 2, presentations: [], illustration: reference },
        binding: { version: 1, primary: { modelId: model.id, capability: { alias: 'coach-deepseek', actualModel: 'deepseek-flash', routeRevision: revision } }, backup: null } })
      const first = await prepareIllustration(db, owner), second = await prepareIllustration(db, { ...owner, turn: 2 })
      assert.ok(first && second)
      const subject = { subject: 'clock' as const, style: 'simple' as const }
      await first.start(subject)
      assert.equal(requests.length, 0)
      await db.chatMessage.createMany({ data: [first, second].map((job, index) => ({ role: 'assistant', content: 'private synthetic',
        sessionId: session.id, sequence: index + 1, agentState: reply(job.reference) })) })
      await Promise.all([first.start(subject), second.start(subject)])
      assert.equal(requests.length, 1)
      const checked = await db.coachPresentationCheck.findUniqueOrThrow({ where: { campaign: imageTrialCampaign } })
      const reference = checked.learningAnswer!
      assert.ok(reference === first.reference || reference === second.reference)
      assert.equal((await inspect()).json.learningClaimed, true)
      assert.equal(await prepareIllustration(db, { ...owner, turn: 3 }), undefined)
      for (let i = 0; i < 2; i++) assert.ok(Buffer.isBuffer(await readIllustration(db, a.id, reference)))
      assert.equal(await readIllustration(db, b.id, reference), undefined)
      await db.userRole.deleteMany({ where: adminRole })
      assert.equal(await readIllustration(db, a.id, reference), undefined)
      assert.equal(await prepareIllustration(db, wrongOwner), undefined)
      await db.userRole.create({ data: adminRole })
      const wrong = await prepareIllustration(db, wrongOwner)
      assert.ok(wrong)
      await db.wrongQuestion.update({ where: { id: w.id }, data: { coachingState: { conversation: { messages: [
        { role: 'assistant', status: 'complete', agentState: reply(wrong.reference) },
      ] } } } })
      late = true
      const transfer = wrong.start(subject)
      await Promise.race([started, transfer.then(() => { throw Error('no dispatch') })])
      try {
        assert.equal((await inspect()).json.wrongClaimed, true)
        assert.equal(await readIllustration(db, a.id, wrong.reference), 'pending')
        assert.equal((await stop()).json.state, 'revoked')
      } finally { releaseImage() }
      await transfer
      await wrong.start(subject)
      assert.equal(await readIllustration(db, a.id, wrong.reference), undefined)
      assert.equal(await readIllustration(db, a.id, reference), undefined)
      assert.equal((await activate()).status, 409)
      assert.equal(requests.length, 2)
      for (const [method, path, auth, json] of requests) {
        assert.deepEqual([method, path, auth, Object.keys(json)], ['POST', '/v1/images/generations', 'Bearer fake', ['prompt']])
        assert.match(json.prompt, /时钟/)
        assert.doesNotMatch(json.prompt, /private|synthetic/)
      }
      assert.equal(calls.length, 4)
      await t.test('已收录且无独立拍题会话的本人错题可以在普通讲解中选择插图，重进不再次生成', async collected => {
        // Reset only this isolated test's already revoked fixture. Reuse its authenticated HTTP boundary.
        await db.coachPresentationCheck.delete({ where: { campaign: imageTrialCampaign, revokedAt: { not: null } } })
        const batch = await db.photoStudyBatch.create({ data: { userId: a.id, mode: 'collect' } })
        const candidate = await db.photoStudyCandidate.create({ data: { batchId: batch.id, wrongQuestionId: w.id, regions: [], status: 'ready' } })
        const where = { id: candidate.id }
        assert.equal((await activate()).status, 403)
        await db.photoStudyCandidate.update({ where, data: { status: 'collected' } })
        await db.photoStudyBatch.update({ where: { id: batch.id }, data: { userId: b.id } })
        assert.equal((await activate()).status, 403)
        await db.photoStudyBatch.update({ where: { id: batch.id }, data: { userId: a.id } })
        const photo = await db.photoStudySession.create({ data: { userId: a.id, candidateId: candidate.id, coachingState: {} } })
        assert.equal((await activate()).status, 403)
        await db.photoStudySession.delete({ where: { id: photo.id } })
        await db.wrongQuestion.update({ where: { id: w.id }, data: { photoSupersededAt: new Date(clock) } })
        assert.equal((await activate()).status, 403)
        await db.wrongQuestion.update({ where: { id: w.id }, data: { photoSupersededAt: null, sourceContextRef: 'photo-study:' + candidate.id,
          coachingState: { version: 0, phase: 'explain', messages: [], conversation: {
            sessionId: 'wrong-question:' + w.id, stage: 'explain', revision: 1, drafts: {}, controls: [],
            collection: { status: 'complete', dueAt: 0, through: 2, attempts: 0 }, messages: [
              { id: 'map-request', role: 'user', stage: 'guide', content: '请生成学习地图。', status: 'complete', updatedAt: now },
              { id: 'map', role: 'assistant', stage: 'guide', content: '先看指针的位置。', replyTo: 'map-request', status: 'complete', updatedAt: now },
            ],
          } } } })
        assert.equal((await inspect()).json.state, 'inactive')
        assert.equal((await activate()).status, 200, 'collected question without a photo session')
        assert.equal((await inspect()).json.ready, true)
        await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: {
          protocolVersion: 1, alias: 'coach-deepseek', routeRevision: revision, configFingerprint: modelAgentFingerprint(model),
          verifiedAt: new Date(now).toISOString(), tools: true, streaming: true, vision: false, actualModel: model.modelCode,
          evidence: syntheticAgentEvidence(model.modelCode),
        } } })
        const offered: boolean[] = []
        const port: ChatCompletionPort = {
          async complete() { throw Error('unexpected completion') },
          async *stream(request) {
            assert.equal(request.expectedRouteRevision, revision)
            assert.ok(request.messages.every(m => typeof m.content === 'string'))
            const available = !!request.tools?.some(tool => tool.function.name === 'illustrate_context')
            offered.push(available)
            if (!available) {
              assert.equal(request.tools?.some(tool => tool.function.name === 'reply_in_text'), false)
              yield { model: model.modelCode, content: '请先看短针。', finishReason: 'stop' }
              return
            }
            assert.equal(request.toolChoice, 'required')
            const answer = { subject: 'clock', style: 'simple', explanation: '观察时针。' }
            yield { model: model.modelCode, content: '', toolCallDeltas: [{ index: 0, id: 'turn-1',
              function: { name: 'illustrate_context', arguments: JSON.stringify(answer) } }] }
            yield { model: model.modelCode, content: '', finishReason: 'tool_calls' }
          },
        }
        const conversation = new WrongQuestionConversationSession(db, new StudentWrongQuestionAiAnalysisService(db, {} as any, port, routing))
        const send = (figures: boolean) => conversation.action(a.id, w.id,
          { action: 'conversation_send', requestId: figures ? 'collected-explain' : 'collected-plain', stage: 'explain',
            agentUiVersion: 2, message: figures ? '时针为什么转得慢？' : '哪一根是时针？' },
          { ...coachComponentRequest(a.id, COACH_COMPONENT_VERSION, figures ? COACH_SCENE_VERSION : undefined),
            signal: new AbortController().signal, onDelta() {} })
        late = false
        const before = requests.length
        await send(false)
        assert.deepEqual(offered, [false])
        assert.equal((await inspect()).json.wrongClaimed, false)
        assert.equal(requests.length, before)
        await send(true)
        assert.deepEqual(offered, [false, true])
        const saved = await conversation.read(a.id, w.id)
        const ref = saved.messages.at(-1)?.agentUi?.illustration
        assert.equal(saved.stage, 'explain')
        assert.ok(ref)
        await send(true)
        for (let i = 0; i < 100 && !Buffer.isBuffer(await readIllustration(db, a.id, ref)); i++) await new Promise(resolve => setTimeout(resolve, 20))
        assert.ok(Buffer.isBuffer(await readIllustration(db, a.id, ref)))
        assert.equal((await conversation.read(a.id, w.id)).messages.at(-1)?.agentUi?.illustration, ref)
        assert.equal((await inspect()).json.wrongClaimed, true)
        assert.equal(await readIllustration(db, b.id, ref), undefined)
        assert.deepEqual(offered, [false, true])
        assert.equal(requests.length, before + 1)
        assert.deepEqual(Object.keys(requests.at(-1)[3]), ['prompt'])
        assert.match(requests.at(-1)[3].prompt, /时钟/)
        assert.doesNotMatch(requests.at(-1)[3].prompt, /报告|时针为什么|not-in-wire|photo-study/)
        await db.photoStudyCandidate.update({ where, data: { status: 'ready' } })
        assert.equal((await inspect()).json.ready, false)
        assert.equal(await readIllustration(db, a.id, ref), undefined)
        assert.equal((await stop()).json.state, 'revoked')
        await collected.test('全员配图超过原个人和全站日限额仍可用，双教练跨日、防重和撤回有效', async () => {
          now++ // The previous trial was revoked before this policy was enabled.
          const endpoint = '/illustration/daily'
          const enable = (enabled: boolean) => call(endpoint, { enabled }, token(a))
          const status = async (student = a) => (await call(endpoint, undefined, student.token)).json
          const plainStudent = await createUser('student', '-ordinary')
          const active = { enabled: true, learning: true, wrong: true, perStudent: null, perSite: null, available: true }
          const off = { ...active, learning: false, wrong: false, enabled: false, available: false }
          assert.deepEqual(await status(), off)
          assert.equal((await call(endpoint, { enabled: true })).status, 403)
          assert.equal((await call(endpoint, { enabled: true }, otherRole.token)).status, 403)
          assert.equal((await call(endpoint, { enabled: true, perStudent: 20 }, token(a))).status, 400)
          assert.equal((await call(endpoint, { enabled: 'true' }, token(a))).status, 400)
          funded = false
          assert.equal((await enable(true)).status, 503)
          funded = true
          process.env.COACH_ILLUSTRATION_GRANT = '{'
          assert.equal((await enable(true)).status, 503)
          delete process.env.COACH_ILLUSTRATION_GRANT
          const closeDuringPreflight = async () => {
            let reached!: () => void, resume!: () => void
            const started = new Promise<void>(resolve => { reached = resolve })
            const pause = new Promise<void>(resolve => { resume = resolve })
            beforeCredit = async () => { reached(); await pause }
            const pending = enable(true)
            try {
              await Promise.race([started, pending.then(() => { throw Error('preflight not reached') })])
              assert.deepEqual((await enable(false)).json, off)
            } finally { beforeCredit = undefined; resume() }
            assert.equal((await pending).status, 409)
            assert.deepEqual(await status(), off)
          }
          await closeDuringPreflight()
          // Restore the empty fixture to exercise a first successful activation, too.
          assert.equal((await db.coachIllustrationPolicy.deleteMany({ where: { enabled: false } })).count, 1)
          assert.deepEqual((await enable(true)).json, active)
          assert.deepEqual(await status(plainStudent), active)
          assert.equal((await inspect()).json.state, 'revoked')
          assert.equal(await readIllustration(db, a.id, ref), undefined)
          assert.equal(await readIllustration(db, a.id, reference), undefined)
          assert.equal(await prepareIllustration(db, { ...wrongOwner, photoStudyOrigin: true }), undefined)
          await db.photoStudyCandidate.update({ where, data: { status: 'collected' } })
          await db.photoStudyBatch.update({ where: { id: batch.id }, data: { userId: b.id } })
          assert.equal(await prepareIllustration(db, { ...wrongOwner, photoStudyOrigin: true }), undefined)
          await db.photoStudyBatch.update({ where: { id: batch.id }, data: { userId: a.id } })
          const standalone = await db.photoStudySession.create({ data: { userId: a.id, candidateId: candidate.id, coachingState: {} } })
          assert.equal(await prepareIllustration(db, { ...wrongOwner, photoStudyOrigin: true }), undefined)
          await db.photoStudySession.delete({ where: { id: standalone.id } })
          assert.equal(await readIllustration(db, a.id, ref), undefined, 'restoring collection must not restart a revoked trial')
          assert.equal(await prepareIllustration(db, { ...owner, userId: b.id }), undefined)
          assert.equal(await prepareIllustration(db, { ...owner, modelId: model.id + 1 }), undefined)
          assert.equal(await prepareIllustration(db, { ...owner, routes: [route, route] }), undefined)
          // Existing records from the capped release fill both limits before either coach is used.
          const day = new Date('2026-12-22T00:00:00Z')
          await db.coachIllustrationRequest.createMany({ data: Array.from({ length: 64 }, (_, i) => ({
            reference: 'synthetic-' + i, userId: i < 2 ? a.id : 1_000_000 + i, usageDate: day,
            siteSlot: i + 1, userSlot: i === 1 ? 2 : 1,
          })) })
          assert.deepEqual(await status(), active)
          const start = requests.length
          const getImage = async (user: typeof a, key: string) => fetch(await app.getUrl() + '/api/student/coach-illustrations/' + key,
            { headers: { Authorization: 'Bearer ' + user.token } })
          const image = async (user: typeof a, key: string) => {
            for (let i = 0; i < 100; i++) {
              const response = await getImage(user, key)
              if (response.status === 200) {
                assert.match(response.headers.get('content-type') ?? '', /^image\/png/)
                assert.match(response.headers.get('cache-control') ?? '', /private, no-store/)
                assert.equal(Buffer.from(await response.arrayBuffer()).toString('hex', 0, 8), '89504e470d0a1a0a')
                return
              }
              assert.equal(response.status, 202)
              await new Promise(resolve => setTimeout(resolve, 20))
            }
            assert.fail('saved image did not become readable')
          }
          const askWrong = async () => conversation.action(a.id, w.id, {
            action: 'conversation_send', requestId: 'daily-collected', stage: 'explain',
            agentUiVersion: 2, message: '短针和长针怎么走？',
          }, { ...coachComponentRequest(a.id, COACH_COMPONENT_VERSION, COACH_SCENE_VERSION),
            signal: new AbortController().signal, onDelta() {} })
          await askWrong()
          const wrongRef = (await conversation.read(a.id, w.id)).messages.at(-1)?.agentUi?.illustration
          assert.ok(wrongRef && wrongRef !== ref)
          await image(a, wrongRef)
          await askWrong()
          assert.equal((await conversation.read(a.id, w.id)).messages.at(-1)?.agentUi?.illustration, wrongRef)
          assert.equal(requests.length, start + 1)
          await db.wrongQuestion.update({ where: { id: w.id }, data: { photoSupersededAt: new Date(now) } })
          assert.equal(await readIllustration(db, a.id, wrongRef), undefined)
          await db.wrongQuestion.update({ where: { id: w.id }, data: { photoSupersededAt: null } })

          // Exercise the V1 owner as well, with the actual saved Agent state.
          await db.aiModel.update({ where: { id: model.id }, data: { connectionStatus: 1 } })
          const service = new StudentService(db, {} as any, new LlmService(db, new AdapterRegistry(), port), {} as any, {} as any,
            { selectForAnswer: () => [], resolve: async () => [] } as any, routing, undefined,
            new StudentChatSessionService(db, {} as any), undefined, new TutorAnswerIdentityTransactionParticipant(), undefined, undefined, port)
          const lesson = await db.chatSession.create({ data: { userId: a.id, selectedKbIds: '[]', selectedModelId: model.id } })
          for await (const _ of service.streamMessage(lesson.id, a.id, a.name || undefined, {
            content: '钟面上短针和长针怎么走？', agentUiVersion: 2,
            ...coachComponentRequest(a.id, COACH_COMPONENT_VERSION, COACH_SCENE_VERSION),
          })) { /* consume the complete stream */ }
          const message = await db.chatMessage.findFirstOrThrow({ where: { sessionId: lesson.id, role: 'assistant' } })
          const learningRef = (message.agentState as any)?.ui?.illustration
          assert.ok(learningRef)
          assert.equal((message.agentState as any).illustrationRequestedAt, now)
          assert.equal((message.agentState as any).ui.illustrationRequestedAt, undefined)
          await image(a, learningRef)
          assert.equal(requests.length, start + 2)
          assert.equal((await getImage(b, learningRef)).status, 404)
          assert.equal(await db.coachIllustrationRequest.count({ where: { usageDate: day, userId: a.id } }), 4)
          assert.equal(await db.coachIllustrationRequest.count({ where: { usageDate: day } }), 66)
          assert.deepEqual(await status(), active)
          assert.deepEqual(await status(plainStudent), active)
          await image(a, learningRef)
          await image(a, wrongRef)
          assert.equal(requests.length, start + 2)
          const prepare = async (user: typeof a, turn: number) => {
            const session = await db.chatSession.create({ data: { userId: user.id } })
            const job = await prepareIllustration(db, { ...owner, userId: user.id, target: session.id, turn })
            assert.ok(job)
            await db.chatMessage.create({ data: { role: 'assistant', content: '合成讲解', sessionId: session.id,
              createdAt: new Date(now - 150_000), sequence: 1,
              agentState: { ...reply(job.reference), illustrationRequestedAt: now } } })
            return job
          }
          // The placeholder predates completion by 150 seconds. Read before
          // dispatch to reproduce the first GET racing the reservation.
          const stale = await prepare(plainStudent, 60)
          assert.equal(await readIllustration(db, plainStudent.id, stale.reference), 'pending')
          assert.equal(requests.length, start + 2)
          now += 120_001
          assert.equal(await readIllustration(db, plainStudent.id, stale.reference), undefined)
          await closeDuringPreflight()
          funded = false
          assert.deepEqual((await enable(false)).json, off)
          assert.equal((await getImage(a, learningRef)).status, 404)
          funded = true
          await enable(true)
          await stale.start(subject)
          assert.equal(await readIllustration(db, plainStudent.id, stale.reference), undefined)
          assert.equal(requests.length, start + 2)
          assert.deepEqual(await status(), active)
          const concurrent = await Promise.all([61, 62, 63, 64].map(i => prepare(plainStudent, i)))
          await Promise.all(concurrent.flatMap(job => [job.start(subject), job.start(subject)]))
          assert.equal(requests.length, start + 6)
          for (const job of concurrent) await image(plainStudent, job.reference)
          assert.deepEqual(await status(plainStudent), active)
          assert.equal(await db.coachIllustrationRequest.count({ where: { usageDate: day, userId: plainStudent.id } }), 4)
          const c = await createUser('student', '-last')
          const last = await Promise.all([prepare(b, 70), prepare(c, 71)])
          rejectImage = true
          await Promise.all(last.map(job => job.start(subject)))
          rejectImage = false
          await Promise.all(last.map(job => job.start(subject)))
          assert.equal(requests.length, start + 8)
          assert.equal(await db.coachIllustrationRequest.count({ where: { usageDate: day } }), 72)
          assert.deepEqual(await status(c), active)
          await image(a, learningRef)
          now = Date.parse('2026-12-22T15:59:59.999Z')
          const tomorrow = await prepare(a, 80)
          now++
          assert.deepEqual(await status(), active)
          assert.deepEqual(await status(c), active)
          now += 120_001 // A long answer must not consume the image transfer window.
          late = true
          pause = new Promise<void>(resolve => { releaseImage = resolve })
          const entered = new Promise<void>(resolve => { received = resolve })
          const dispatch = tomorrow.start(subject)
          try {
            await Promise.race([entered, dispatch.then(() => { throw Error('no daily dispatch') })])
            assert.equal(await readIllustration(db, a.id, tomorrow.reference), 'pending')
          } finally { releaseImage() }
          await dispatch
          assert.equal(requests.length, start + 9)
          const midnight = await db.coachIllustrationRequest.findUniqueOrThrow({ where: { reference: tomorrow.reference } })
          assert.equal(midnight.usageDate.toISOString(), '2026-12-23T00:00:00.000Z')
          assert.equal(midnight.siteSlot, null)
          assert.equal(midnight.userSlot, null)
          await image(a, learningRef)
          await image(a, tomorrow.reference)
          process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES = 'agent:coach-deepseek:deepseek-flash:' + 'c'.repeat(64)
          assert.deepEqual(await status(), { ...off, enabled: true })
          assert.equal(await prepareIllustration(db, { ...owner, turn: 81 }), undefined)
          assert.equal(await readIllustration(db, a.id, tomorrow.reference), undefined)
          assert.deepEqual((await enable(false)).json, off)
          assert.equal(requests.length, start + 9)
        })
      })
    })
  } finally {
    await app.close()
    await db.$disconnect()
  }
})
