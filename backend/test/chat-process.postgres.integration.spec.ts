import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { fork } from 'node:child_process'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { StudentService } from '../src/student/student.service'
import { StudentController } from '../src/student/student.controller'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { LlmService } from '../src/rag/llm.service'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { TutorAnswerIdentityTransactionParticipant } from '../src/learning-core/implementation/tutor-answer-identity-transaction-participant'
import { LegacyTutorLearningUnit } from '../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { RoutedLearningUnit } from '../src/learning-core/implementation/routed-learning-unit'
import { TutorConversationHandler } from '../src/learning-core/implementation/tutor-conversation-handler'

const url = process.env.CHAT_PROCESS_DATABASE_URL
const listen = (server: any, port = 0) => new Promise<number>(resolve => server.listen(port, '127.0.0.1', () => resolve(server.address().port)))
const close = (server: any) => new Promise<void>(resolve => { server.closeAllConnections(); server.close(() => resolve()) })
const until = async (predicate: () => Promise<boolean>) => { for (let i = 0; i < 100; i++) { if (await predicate()) return; await new Promise(r => setTimeout(r, 40)) }; assert.fail('condition did not settle') }

test('ordinary chat: real PostgreSQL + HTTP model + controller + browser process recovery', { skip: !url, timeout: 120000 }, async () => {
  assert.match(url!, /^postgresql:\/\/codex@127\.0\.0\.1:\d+\/chat_process_test$/)
  const db = new PrismaClient({ datasources: { db: { url } } })
  let mode: 'normal' | 'before' | 'partial' | 'hold' = 'normal', calls = 0, upstreamClosed = 0
  let modelBarrier: (() => Promise<void>) | undefined
  const modelRequests: Array<Array<{ role: string; content: string }>> = []
  const modelServer = createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk
    modelRequests.push(JSON.parse(body).messages)
    await modelBarrier?.()
    if (req.url === '/v1/chat/completions') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.end('data: ' + JSON.stringify({ choices: [{ delta: { content: '教练完整回答。' } }] }) + '\n\ndata: [DONE]\n\n')
      return
    }
    calls++
    res.on('close', () => upstreamClosed++)
    if (mode === 'before') { res.writeHead(503); res.end('synthetic-private-error'); return }
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
    res.write(JSON.stringify({ message: { content: '已生成的第一段。' }, done: false }) + '\n')
    if (mode === 'hold') return
    if (mode === 'partial') { res.end(); return }
    res.end(JSON.stringify({ message: { content: '完整结尾。' }, done: false }) + '\n' + JSON.stringify({ done: true }) + '\n')
  })
  const modelPort = await listen(modelServer)
  const student = await db.user.create({ data: { username: 'process-student', password: 'synthetic', name: '合成学生' } })
  const other = await db.user.create({ data: { username: 'process-other', password: 'synthetic', name: '其他学生' } })
  const model = await db.aiModel.create({ data: { name: '本地验收模型', provider: 'ollama', modelCode: 'synthetic', encryptedApiKey: '', apiEndpoint: `http://127.0.0.1:${modelPort}/api/chat`, maxTokensLimit: 100, timeoutMs: 30000, connectionStatus: 1, allowStudentSelect: 1, isDefault: 1 } })
  const sessions = new StudentChatSessionService(db, {} as any)
  const evidence = new PrismaLearningEvidenceAdapter(db as any)
  const identity = new TutorAnswerIdentityTransactionParticipant()
  const service = new StudentService(db, {} as any, new LlmService(db, new AdapterRegistry(), new HttpChatCompletionAdapter({ baseUrl: `http://127.0.0.1:${modelPort}`, accessSecret: 'synthetic-local-only' })), {} as any, {} as any, { selectForAnswer: () => [] } as any, undefined, undefined, sessions, undefined, identity)
  const routed = new RoutedLearningUnit(new LegacyTutorLearningUnit(service, {} as any, evidence, tx => evidence.inTransaction(tx)), {} as any)
  const conversation = new TutorConversationHandler(db as any, undefined, 'synthetic-cursor-secret-474-with-enough-length')
  const unit: any = { stream: routed.stream.bind(routed), read: (q: any) => q.view === 'tutor_conversation_messages' ? conversation.listMessages({ ...q, direction: q.direction || 'older' }) : q.view === 'tutor_conversations' ? conversation.list(q) : conversation.listModels(q) }
  const controller = new StudentController(service, {} as any, {} as any, {} as any, unit, {} as any)
  const api = createServer(async (req: any, res: any) => {
    const path = new URL(req.url, 'http://localhost')
    if (path.pathname === '/api/health') { res.end('ok'); return }
    req.user = { id: req.headers.authorization === 'Bearer other' ? other.id : student.id, name: '合成学生' }
    if (!['Bearer fixture', 'Bearer other'].includes(req.headers.authorization)) { res.writeHead(401); res.end(); return }
    try {
      let data: any = []
      const match = path.pathname.match(/^\/api\/student\/chat-sessions\/(\d+)\/messages(\/stream)?$/)
      if (match) {
        if (match[2]) { let body = ''; for await (const chunk of req) body += chunk; await controller.sendMessageStream(Number(match[1]), JSON.parse(body), req, res); return }
        data = await controller.getMessages(Number(match[1]), req, Object.fromEntries(path.searchParams))
      } else if (path.pathname === '/api/student/chat-sessions') data = await controller.getSessions(req)
      else if (path.pathname === '/api/student/available-ai-models') data = await controller.getAvailableModels(req)
      else if (path.pathname === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
      else if (path.pathname === '/api/student/account') data = { username: 'process-student', name: '合成学生', maskedPhone: null, createdAt: new Date().toISOString(), accountStateVersion: 'A'.repeat(43), capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false }, enrollment: { status: 'unavailable' } }
      else if (path.pathname === '/api/student/learning-materials') data = { materials: [] }
      res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ code: 0, data }))
    } catch (error: any) { res.writeHead(error.getStatus?.() || 500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ message: 'fixture request failed' })) }
  })
  const port = await listen(api, Number(process.env.CHAT_PROCESS_API_PORT || 55474))
  const session = () => db.chatSession.create({ data: { userId: student.id, subject: '数学', title: '过程保存验收', selectedKbIds: '[]', selectedModelId: model.id } })
  const post = (id: number, key: string, signal?: AbortSignal, content = '合成问题') => fetch(`http://127.0.0.1:${port}/api/student/chat-sessions/${id}/messages/stream`, { method: 'POST', signal, headers: { Authorization: 'Bearer fixture', 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify({ content, kbIds: [] }) })
  const rows = (id: number) => db.chatMessage.findMany({ where: { sessionId: id }, orderBy: { sequence: 'asc' } })
  let browser: any
  try {
    const good = await session()
    assert.match(await (await post(good.id, 'good')).text(), /event: done/)
    const goodRows = await rows(good.id)
    assert.equal(goodRows.length, 2); assert.equal(goodRows[1].contentType, null)
    assert.equal(await db.tutorAnswerIdentity.count(), 1); assert.equal(await db.learningEvidenceRecord.count(), 1)
    const beforeReplay = calls
    assert.match(await (await post(good.id, 'good')).text(), /event: done/)
    assert.equal(calls, beforeReplay); assert.equal((await rows(good.id)).length, 2)
    const failedSessions: number[] = []
    for (const failure of ['before', 'partial'] as const) {
      mode = failure
      const s = await session()
      failedSessions.push(s.id)
      const response = await (await post(s.id, failure)).text()
      assert.match(response, /event: error/); assert.doesNotMatch(response, /synthetic-private-error|event: done/)
      const saved = await rows(s.id)
      assert.equal(saved[0].content, '合成问题'); assert.equal(saved[1].contentType, 'process_failed')
      assert.equal(saved[1].content, failure === 'partial' ? '已生成的第一段。' : '')
      const count = calls
      await (await post(s.id, failure)).text(); assert.equal(calls, count)
      mode = 'normal'; await (await post(s.id, `${failure}-retry`)).text()
      assert.equal((await rows(s.id)).length, 4)
    }
    mode = 'hold'
    const stopped = await session(), abort = new AbortController()
    const response = await post(stopped.id, 'stop', abort.signal), reader = response.body!.getReader()
    while (true) { const chunk = await reader.read(); if (new TextDecoder().decode(chunk.value).includes('已生成')) break }
    const closedBefore = upstreamClosed
    abort.abort()
    await until(async () => (await rows(stopped.id))[1]?.contentType === 'process_stopped')
    await until(async () => upstreamClosed > closedBefore)
    assert.equal((await rows(stopped.id))[1].content, '已生成的第一段。')
    assert.equal(await db.tutorAnswerIdentity.count(), 3); assert.equal(await db.learningEvidenceRecord.count(), 3)
    const forbidden = await fetch(`http://127.0.0.1:${port}/api/student/chat-sessions/${stopped.id}/messages`, { headers: { Authorization: 'Bearer other' } })
    assert.equal(forbidden.status, 404)
    // Production context assembly must retain student input, excluding unfinished answers.
    const context = await (service as any).conversation.prepare({ sessionId: stopped.id, knowledgeBaseIds: [], question: '继续', ordinary: true })
    assert.deepEqual(context.options.historyMessages, [{ role: 'user', content: '合成问题' }])
    // Consumer cancellation after the successful transaction cannot downgrade it.
    mode = 'normal'; const raced = await session(), ac = new AbortController()
    for await (const event of service.streamMessage(raced.id, student.id, '合成学生', { content: '交错' }, undefined, ac.signal)) if (event.type === 'completed') ac.abort()
    assert.equal((await rows(raced.id))[1].contentType, null)
    // Failure within the actual success transaction rolls back identity and status,
    // while the separately committed process content remains recoverable.
    const brokenSave = await session(), identitiesBefore = await db.tutorAnswerIdentity.count()
    const recordIdentity = identity.recordV1.bind(identity)
    identity.recordV1 = async () => { throw new Error('synthetic save failure') }
    try { await assert.rejects(async () => { for await (const _ of service.streamMessage(brokenSave.id, student.id, '合成学生', { content: '保存失败' })) {} }) }
    finally { identity.recordV1 = recordIdentity }
    assert.equal((await rows(brokenSave.id))[1].contentType, 'process_failed')
    assert.equal((await rows(brokenSave.id))[1].content, '已生成的第一段。完整结尾。')
    assert.equal(await db.tutorAnswerIdentity.count(), identitiesBefore)
    const concurrent = await session(), beforeConcurrent = calls
    const duplicated = await Promise.all([post(concurrent.id, 'concurrent'), post(concurrent.id, 'concurrent')])
    const duplicateBodies = await Promise.all(duplicated.map(r => r.text()))
    assert.ok(duplicateBodies.some(body => body.includes('event: done')))
    assert.equal(calls, beforeConcurrent + 1); assert.equal((await rows(concurrent.id)).length, 2)
    // Delay both turns after process claims but before either history query. The
    // production queries, LLM request assembly, HTTP adapters and writes stay real.
    for (const path of ['ordinary', 'configured'] as const) {
      const overlapping = await session()
      const prepare = (service as any).prepareTeachingInstruction
      let entered = 0, release!: () => void
      const gate = new Promise<void>(resolve => { release = resolve })
      ;(service as any).prepareTeachingInstruction = async () => {
        entered++
        await gate
        return path === 'ordinary' ? null : {
          resolution: { kind: 'selected', instruction: { name: '合成教练', systemPrompt: '按当前问题回答', requiresKnowledgeBase: false } },
          model: { modelAlias: 'synthetic', maxTokens: 100 }, kbIds: [],
        }
      }
      const firstRequest = modelRequests.length
      let finishModels!: () => void
      const bothModels = new Promise<void>(resolve => { finishModels = resolve })
      modelBarrier = async () => {
        if (modelRequests.length === firstRequest + 2) finishModels()
        await bothModels
      }
      const first = post(overlapping.id, `${path}-A`, undefined, `${path}问题A`).then(r => r.text())
      let second: Promise<string> | undefined
      try {
        await until(async () => entered === 1)
        second = post(overlapping.id, `${path}-B`, undefined, `${path}问题B`).then(r => r.text())
        await until(async () => entered === 2)
        const claimed = await rows(overlapping.id)
        assert.deepEqual(claimed.map(r => [r.role, r.sequence]), [['user', 1], ['assistant', 2], ['user', 3], ['assistant', 4]])
        assert.equal(claimed[1].contentType, 'process_pending')
        release()
        const replies = await Promise.all([first, second])
        replies.forEach(body => assert.match(body, /event: done/))
        const requests = modelRequests.slice(firstRequest).map(messages => messages.filter(m => m.role !== 'system'))
        assert.equal(requests.length, 2)
        const a = requests.find(messages => messages.at(-1)?.content === `${path}问题A`)
        const b = requests.find(messages => messages.at(-1)?.content === `${path}问题B`)
        assert.deepEqual(a, [{ role: 'user', content: `${path}问题A` }], `${path}: A must not read later B`)
        assert.deepEqual(b, [{ role: 'user', content: `${path}问题A` }, { role: 'user', content: `${path}问题B` }], `${path}: B must not read pending assistant`)
        const saved = await rows(overlapping.id)
        for (const offset of [0, 2]) {
          assert.equal(saved[offset + 1].contentType, null)
          assert.ok(saved[offset + 1].content.length > 0)
          const answer = await db.tutorAnswerIdentity.findUniqueOrThrow({ where: { v1MessageId: saved[offset + 1].id } })
          assert.equal(answer.v1SessionId, overlapping.id)
          assert.equal(answer.learnerId, student.id)
          const facts = await db.learningEvidenceRecord.findMany({ where: { sourceRef: `student-v1:${overlapping.id}` } })
          assert.equal(facts.length, 2)
          assert.ok(facts.some(fact => JSON.stringify((fact.evidence as any)?.refs) === JSON.stringify([`student-v1-message:${saved[offset].id}`, `student-v1-message:${saved[offset + 1].id}`]) && (fact.result as any).stateVersion === saved[offset + 1].sequence))
        }
      } finally {
        release()
        finishModels()
        modelBarrier = undefined
        await Promise.allSettled([first, ...(second ? [second] : [])])
        ;(service as any).prepareTeachingInstruction = prepare
      }
    }
    mode = 'hold'
    const crashed = await session()
    const child = fork(join(__dirname, 'fixtures/chat-process-crash.ts'), [String(crashed.id), String(student.id)], { execArgv: ['--require', 'ts-node/register'], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] })
    try {
      await new Promise<void>((resolve, reject) => {
        child.once('error', reject)
        child.once('exit', () => reject(new Error('child exited before persisting')))
        child.once('message', message => message === 'persisted' ? resolve() : reject(new Error('child generation failed')))
      })
    } finally {
      const exited = new Promise(resolve => child.once('exit', resolve))
      child.kill('SIGKILL'); await exited
    }
    assert.equal((await rows(crashed.id))[1].contentType, 'process_pending')
    assert.equal((await rows(crashed.id))[1].content, '已生成的第一段。')
    if (process.env.CHAT_PROCESS_BROWSER_URL) {
      const puppeteer = require('../../frontend/node_modules/puppeteer-core')
      browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
      const page = await browser.newPage()
      page.on('pageerror', (e: any) => console.error('browser pageerror', e.message))
      page.on('response', (r: any) => { if (r.status() >= 400) console.error('browser HTTP', r.status(), new URL(r.url()).pathname) })
      await page.setViewport({ width: 1280, height: 900 })
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'fixture'))
      const callsBeforeRecovery = calls
      await page.goto(`${process.env.CHAT_PROCESS_BROWSER_URL}/student/ai-teacher?session=${crashed.id}`)
      await page.waitForFunction(() => document.body.innerText.includes('回答未完成 · 已保存现有内容'))
      await page.reload()
      await page.waitForFunction(() => document.body.innerText.includes('回答未完成 · 已保存现有内容'))
      assert.equal(await page.$('.stop-btn'), null); assert.equal(calls, callsBeforeRecovery)
      for (const id of failedSessions) {
        await page.goto(`${process.env.CHAT_PROCESS_BROWSER_URL}/student/ai-teacher?session=${id}`)
        await page.waitForFunction(() => document.body.innerText.includes('回答失败 · 已保存现有内容'))
        await page.reload()
        await page.waitForFunction(() => document.body.innerText.includes('回答失败 · 已保存现有内容'))
      }
      await page.goto(`${process.env.CHAT_PROCESS_BROWSER_URL}/student/ai-teacher?session=${stopped.id}`)
      await page.waitForFunction(() => document.body.innerText.includes('已停止 · 已保存现有内容'))
      assert.match(await page.$eval('.messages-container, .messages', (el: any) => el.innerText).catch(() => page.evaluate(() => document.body.innerText)), /已生成的第一段/)
      mode = 'hold'
      await page.type('textarea.chat-input', '浏览器停止测试'); await page.click('button[aria-label="发送"]')
      await until(async () => (await rows(stopped.id)).length === 4 && (await rows(stopped.id))[3].content.length > 0)
      await page.click('button[aria-label="停止回复"]')
      await until(async () => (await rows(stopped.id))[3].contentType === 'process_stopped')
      await page.reload(); await page.waitForFunction(() => document.querySelectorAll('.process-status').length === 2)
      mode = 'normal'
      await page.type('textarea.chat-input', '显式重试'); await page.click('button[aria-label="发送"]')
      await until(async () => (await rows(stopped.id))[5]?.contentType === null)
      await page.reload(); await page.waitForFunction(() => document.body.innerText.includes('完整结尾'))
      assert.equal((await rows(stopped.id)).length, 6)
      await page.evaluate(() => document.querySelectorAll('.msg-text').item(document.querySelectorAll('.msg-text').length - 1)?.scrollIntoView())
      await page.screenshot({ path: '/private/tmp/474-browser.png', fullPage: true })
    }
  } catch (error) {
    if (browser) { const page = (await browser.pages()).at(-1); console.error('browser state', await page.evaluate(() => document.body.innerText)); await page.screenshot({ path: '/private/tmp/474-browser-failure.png' }) }
    throw error
  } finally { if (browser) await browser.close(); await close(api); await close(modelServer); await db.$disconnect() }
})
