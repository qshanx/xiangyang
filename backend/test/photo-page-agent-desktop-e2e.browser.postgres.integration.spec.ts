import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, readFile, writeFile, rm, access } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { Controller, Get, Module, Req } from '@nestjs/common'
import { APP_GUARD, APP_INTERCEPTOR, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import express = require('express')
import sharp = require('sharp')
import Ajv from 'ajv'
import { PHOTO_SAVED_LIST_SCHEMA, PHOTO_SAVED_RESULT_SCHEMA } from '../src/student/photo-study/photo-agent-contract'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { AiModelsService } from '../src/ai-models/ai-models.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner, createPrismaWrongQuestionCoachingOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from '../src/student/student-wrong-question-legacy-book'
import { STUDENT_WRONG_QUESTION_LEGACY_MASTERY, PrismaStudentWrongQuestionLegacyMastery, createPrismaLegacyMasteryStore } from '../src/student/student-wrong-question-legacy-mastery'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoCoachingController } from '../src/student/photo-study/photo-coaching.controller'
import { QuestionCoachingService } from '../src/student/question-coaching/question-coaching.service'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { WrongQuestionConversationSession } from '../src/student/wrong-question-conversation'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoReferenceService } from '../src/student/photo-study/photo-reference.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { PhotoPageAgentService } from '../src/student/photo-study/photo-page-agent.service'
import { photoSse, syntheticPhotoModel, syntheticPhotoProbeFetcher } from './fixtures/photo-agent-official'

const database = process.env.PHOTO_AGENT_BROWSER_DATABASE_URL

test('desktop real HTTP and PostgreSQL: incremental blank-answer save, switching and readback', { skip: !database, timeout: 240_000 }, async t => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  assert.match(new URL(database!).pathname, /test/)
  process.env.JWT_SECRET ||= 'synthetic-photo-agent-browser-secret'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  const temporary = await mkdtemp(join(tmpdir(), 'photo-page-agent-browser-'))
  const evidence = process.env.CORE_CI_ARTIFACTS ? join(process.env.CORE_CI_ARTIFACTS, 'photo-page-agent') : temporary
  await mkdir(evidence, { recursive: true })
  const synthetic = syntheticPhotoModel(), adapters = new AdapterRegistry(), probe = syntheticPhotoProbeFetcher()
  let resumeModel: (() => void) | undefined, failModel: (() => void) | undefined
  let pageCalls = 0, sourceCalls = 0, sample = 'desktop', mixedPageCalls = 0, failFavoriteOnce = false, pendingContextSeen = false
  let pausePresentation: (() => void) | null = null, resumePresentation: (() => void) | null = null
  let reselectCalls = 0
  // The only synthetic dependency is the remote model HTTP response. Its official
  // adapter, administrator capability probe and Agent Runner remain real.
  const fetcher: typeof probe.fetcher = async (destination, options) => {
    const body = JSON.parse(String(options?.body))
    if (JSON.stringify(body.messages).includes('收藏辅导恢复验证')) {
      assert.match(JSON.stringify(body.messages), /originalVerdict/)
      assert.match(JSON.stringify(body.messages), /pending/)
      pendingContextSeen = true
    }
    if (body.tools?.some((tool: any) => tool.function.name === 'agent_probe_echo')) return probe.fetcher(destination, options)
    if (body.tools?.some((tool: any) => tool.function.name === 'propose_question_source')) {
      sourceCalls++
      assert.equal(body.stream, true)
      assert.ok(body.messages.some((message: any) => Array.isArray(message.content) && message.content.some((part: any) => part.type === 'image_url')))
      const input = { card: { title: '人工框选题：计算 1+1。', type: 'fill_blank', subject: '数学', options: [], userAnswer: '3' }, answerStatus: 'readable', complete: true, missing: [] }
      return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `source-call-${sourceCalls}`, type: 'function', function: { name: 'propose_question_source', arguments: JSON.stringify(input) } }] }, finish_reason: 'tool_calls' }] }])
    }
    if (!body.tools?.some((tool: any) => tool.function.name === 'propose_page_questions')) {
      // The existing coach opens its guide automatically. Keep that external
      // model reply synthetic while exercising its real controller and store.
      const content = sample === 'mixed-fallback' || sample.startsWith('single-fast') ? JSON.stringify({ solvable: true, title: '人工框选题：计算 1+1。', type: 'fill_blank', subject: '数学', options: [], userAnswer: '3', correctAnswer: '2', analysis: '1 加 1 得 2。', stepHints: [], recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }) : '请先对照左侧原题图片核对题目和原作答。计算 1 加 1 得 2，再比较原作答。'
      return body.stream ? photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }] }]) : Response.json({ model: 'deepseek-flash-reported', choices: [{ message: { content }, finish_reason: 'stop' }] })
    }
    pageCalls++
    if (sample === 'mixed-fallback' && ++mixedPageCalls > 1) return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `uncertain-page-${mixedPageCalls}`, type: 'function', function: { name: 'report_uncertain', arguments: JSON.stringify({ reason: '合成第二页无法可靠整页转录' }) } }] }, finish_reason: 'tool_calls' }] }])
    assert.equal(body.stream, true)
    assert.ok(body.messages.some((message: any) => Array.isArray(message.content) && message.content.some((part: any) => part.type === 'image_url')))
    const questions = (sample === 'mixed-fallback' ? ['correct', 'pending'] : ['pending', 'wrong']).map((verdict, index) => ({ questionKey: `q${index + 1}`, questionNo: String(index + 1), card: { title: `${sample} 第 ${index + 1} 题：计算 $1+1$。`, type: 'fill_blank', subject: '数学', options: [], userAnswer: verdict === 'pending' ? '' : verdict === 'correct' ? '2' : '3' }, assessment: { verdict, correctAnswer: '2', analysis: '1 加 1 得 2。' }, answerStatus: verdict === 'pending' ? 'blank' : 'readable', complete: true, missing: [] }))
    if (sample === 'compact-choice') {
      const options = ['A', 'B', 'C', 'D'].map((label, index) => ({ label, content: `合成结论 ${index + 1}` }))
      questions.splice(1)
      Object.assign(questions[0].card, { title: '第7题：下列结论正确的是（ ）\n' + options.map(item => `${item.label}. ${item.content}`).join('\n'), type: 'multiple_choice', options, userAnswer: 'AC' })
      questions[0].assessment.correctAnswer = 'ACD'
    }
    if (sample.startsWith('exit-flow-')) {
      questions[2].card = { ...questions[0].card }
      questions[2].assessment = { ...questions[0].assessment }
      questions[2].answerStatus = 'readable'
    }
    if (pageCalls > 1) return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `retry-page-${pageCalls}`, type: 'function', function: { name: 'propose_page_questions', arguments: JSON.stringify({ questions }) } }] }, finish_reason: 'tool_calls' }] }])
    const args = JSON.stringify({ questions }), split = args.lastIndexOf(']')
    assert.ok(split > 1)
    const first = { model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `page-call-${pageCalls}`, type: 'function', function: { name: 'propose_page_questions', arguments: args.slice(0, split) } }] } }] }
    const last = { model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: args.slice(split) } }] }, finish_reason: 'tool_calls' }] }
    return new Response(new ReadableStream({ start(controller) {
      const send = (value: unknown) => controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(value)}\n\n`))
      send(first)
      resumeModel = () => { send(last); controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n')); controller.close() }
      failModel = () => controller.error(new Error('合成模型连接中断'))
    } }), { headers: { 'content-type': 'text/event-stream' } })
  }
  const ai = new StudentWrongQuestionAiAnalysisService(prisma, adapters, {} as any, ChatGatewayRouting.disabled(), fetcher)
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const owner = createPrismaPhotoCollectionOwner(prisma), refs = new PhotoReferenceService(prisma, ai)
  const common = new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma), new WrongQuestionConversationSession(prisma, ai)), ai)
  const uploads = new StudentUploadedWrongQuestionService(prisma, ai, common)
  const photos = new PhotoStudyService(prisma, notebooks, owner, uploads, refs)
  @Controller('auth') class FixtureAuth {
    @Get('me') me(@Req() req: any) { return { id: req.user.id, activeRole: req.user.activeRole, availableRoles: req.user.roles, roles: req.user.roles, permissions: [] } }
  }
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [FixtureAuth, PhotoStudyController, PhotoCoachingController, StudentNotebooksController, StudentWrongQuestionBookController, StudentUploadedWrongQuestionController], providers: [
    JwtStrategy, { provide: 'PRISMA', useValue: prisma }, { provide: QuestionCoachingService, useValue: common }, { provide: PhotoStudyService, useValue: photos }, { provide: StudentNotebooksService, useValue: notebooks },
    { provide: PhotoRecognitionService, useValue: new PhotoRecognitionService(prisma, ai, photos, refs) },
    { provide: PhotoCollectionService, useValue: new PhotoCollectionService(prisma, ai, owner, refs) },
    { provide: PhotoPageAgentService, useValue: new PhotoPageAgentService(prisma, ai, photos, refs) },
    { provide: StudentUploadedWrongQuestionService, useValue: uploads },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore(prisma)) },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard }, { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ] }) class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: ['error'] })
  app.use((req: any, res: any, next: () => void) => {
    if (req.method === 'POST' && req.url.endsWith('/reselect')) reselectCalls++
    if (pausePresentation && req.method === 'POST' && req.url.endsWith('/presentation')) {
      resumePresentation = next
      const ready = pausePresentation; pausePresentation = null; ready()
      return
    }
    if (failFavoriteOnce && req.method === 'POST' && req.url.endsWith('/save-to-book')) {
      failFavoriteOnce = false
      res.status(503).json({ message: '合成收藏失败，请重试' })
    } else next()
  })
  let browser: any, page: any, currentWidth: number | undefined, currentTheme = 'garden'
  const transport: Array<Record<string, unknown>> = [], responseReads: Promise<void>[] = []
  const errors: string[] = []
  try {
    const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
    const user = await prisma.user.create({ data: { username: `photo-browser-${randomUUID()}`, password: 'synthetic-unused', name: '拍题合成学生', roles: { create: { roleId: role.id } } } })
    const outsider = await prisma.user.create({ data: { username: `outsider-${randomUUID()}`, password: 'synthetic-unused', name: '另一位合成学生', roles: { create: { roleId: role.id } } } })
    const outsiderToken = new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: outsider.id, username: outsider.username, type: 'access', activeRole: 'student', tver: outsider.tokenVersion })
    const model = await prisma.aiModel.create({ data: { name: `photo-browser-model-${randomUUID()}`, provider: synthetic.provider, modelCode: synthetic.modelCode, encryptedApiKey: synthetic.encryptedApiKey, maxTokensLimit: 8192, timeoutMs: 45000, connectionStatus: 1, isDefault: 1, allowStudentSelect: 1, sortOrder: -2_000_000_000 } })
    const modelOwner = new AiModelsService(prisma, adapters, undefined, undefined, fetcher)
    assert.equal((await modelOwner.testAgentCapability(model.id, true, user.id, '127.0.0.1', 'photo')).success, true)
    const token = new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: user.id, username: user.username, type: 'access', activeRole: 'student', tver: user.tokenVersion })
    const dist = resolve(__dirname, '../../frontend/dist')
    await access(join(dist, 'index.html'))
    app.use(express.static(dist))
    app.use((req: express.Request, res: express.Response, next: express.NextFunction) => req.path.startsWith('/api/') ? next() : res.sendFile(join(dist, 'index.html')))
    app.setGlobalPrefix('api'); await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    const request = (path: string, method = 'GET', body?: unknown, actor = token) => fetch(`${base}/api/student/${path}`, { method, headers: { Authorization: `Bearer ${actor}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000) })
    const call = async (path: string, method = 'GET', body?: unknown) => { const response = await request(path, method, body); assert.ok(response.ok, `${path}: ${response.status} ${await response.clone().text()}`); return (await response.json() as any).data }
    const image = await sharp({ create: { width: 100, height: 140, channels: 3, background: 'white' } }).png().toBuffer()
    const imageFile = join(temporary, 'synthetic-page.png'); await writeFile(imageFile, image)
    const secondImageFile = join(temporary, 'synthetic-second-page.png')
    await writeFile(secondImageFile, await sharp({ create: { width: 100, height: 140, channels: 3, background: '#fafafa' } }).png().toBuffer())
    const puppeteer = require('../../frontend/node_modules/puppeteer-core')
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    page = await browser.newPage(); page.setDefaultTimeout(12_000)
    await page.evaluateOnNewDocument((value: string, origin: string) => {
      if (window !== window.top || location.origin !== origin) return
      localStorage.setItem('xy-token', value); localStorage.setItem('xy-role', 'student')
      ;(window as any).__photoTestClicks = []
      document.addEventListener('click', event => { const element = event.target as Element; (window as any).__photoTestClicks.push({ tag: element.tagName, button: element.closest('button')?.textContent?.trim().slice(0, 100) || null }) }, true)
    }, token, new URL(base).origin)
    await page.setViewport({ width: 1440, height: 900 })
    const notebook = await call('wrong-question-notebooks', 'POST', { name: '桌面端验收错题本' })
    await page.goto(`${base}/student/photo-study?mode=collect&flow=incremental&notebook=${notebook.id}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('input[aria-label="选择题图"]')
    await (await page.$('input[aria-label="选择题图"]')).uploadFile(imageFile)
    await page.waitForSelector('[aria-label="识别结果"] .record:not(:disabled)')
    await page.waitForSelector('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    assert.equal(await page.$('[aria-label="识别结果"] .source-image'), null, 'a text-only question does not repeat the original page in its card')
    const batchId = new URL(page.url()).searchParams.get('batch')
    assert.ok(batchId, 'the real upload returns its batch id')
    let persisted = await call(`photo-study/batches/${batchId}`)
    assert.equal(persisted.pages[0].agent.status, 'running', 'first question is available before the model completes')
    assert.equal(persisted.candidates.length, 2)
    assert.equal(persisted.candidates[0].card.userAnswer, '')
    const firstId = persisted.candidates[0].id
    assert.equal((await request(`photo-study/candidates/${firstId}/record`, 'POST', { expectedRevision: persisted.candidates[0].revision, expectedBatchRevision: persisted.revision, requestId: randomUUID() }, outsiderToken)).status, 404)
    await page.click('[aria-label="识别结果"] .record')
    await page.waitForFunction(() => document.querySelector('[aria-label="识别结果"] .record')?.textContent?.trim() === '已录入')
    persisted = await call(`photo-study/batches/${batchId}`)
    assert.equal(persisted.pages[0].agent.status, 'running')
    assert.equal(persisted.candidates[0].savedQuestionId, firstId)
    const saved = await call('photo-study/saved-questions')
    assert.equal(saved.find((item: any) => item.id === firstId)?.card.userAnswer, '')
    assert.equal(saved.find((item: any) => item.id === firstId)?.notebookId, notebook.id)
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), 0)
    assert.equal((await request(`photo-study/batches/${batchId}`, 'GET', undefined, outsiderToken)).status, 404)
    const presentationBlocked = new Promise<void>(resolve => { pausePresentation = resolve })
    await page.click('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    await page.click('[aria-label="识别结果"] .edit')
    await page.$eval('.edit-form input', (input: HTMLInputElement) => { input.value = '7'; input.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.click('.edit-form button[type="submit"]')
    await page.waitForFunction(() => !document.querySelector('.edit-form') && document.querySelector('[aria-label="识别结果"] .answer')?.textContent?.includes('7'))
    persisted = await call(`photo-study/batches/${batchId}`)
    const edited = persisted.candidates.find((item: any) => item.source?.questionNo === '2')
    assert.equal(edited.card.userAnswer, '7')
    assert.equal(edited.savedQuestionId, null, 'the modified second question has not been recorded')
    assert.ok(failModel, 'controlled model is waiting for release')
    failModel!(); failModel = undefined; resumeModel = undefined
    await page.waitForSelector('[aria-label="整页识别未完成"] button', { visible: true })
    await presentationBlocked
    const retryResponse = page.waitForResponse((response: any) => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/transcribe/incremental-stream'), { timeout: 12000 })
    await page.click('[aria-label="整页识别未完成"] button')
    await new Promise(resolve => setTimeout(resolve, 900))
    assert.equal(reselectCalls, 0, 'retry waits for the in-flight view state save before reselecting')
    assert.ok(resumePresentation)
    ;(resumePresentation as unknown as () => void)(); resumePresentation = null
    const retry = await retryResponse.catch(async (error: Error) => { throw new Error(`${error.message}; modelCalls=${pageCalls}; batch=${JSON.stringify(await call(`photo-study/batches/${batchId}`))}; page=${(await page.$eval('main', (node: Element) => node.textContent || '')).slice(0, 1600)}`) })
    const retryId = JSON.parse(retry.request().postData() || '{}').requestId
    assert.ok(retryId, 'retry has its own request identity')
    await page.waitForFunction(async (id: string, jwt: string, requestId: string) => {
      const result = await fetch(`/api/student/photo-study/batches/${id}`, { headers: { Authorization: `Bearer ${jwt}` } })
      const agent = (await result.json()).data.pages[0].agent
      return agent?.requestId === requestId && agent.status === 'ready'
    }, {}, batchId, token, retryId).catch(async (error: Error) => { throw new Error(`${error.message}; modelCalls=${pageCalls}; retryId=${retryId}; batch=${JSON.stringify(await call(`photo-study/batches/${batchId}`))}; page=${(await page.$eval('main', (node: Element) => node.textContent || '')).slice(0, 1600)}`) })
    await page.waitForSelector('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    await page.click('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    assert.match(await page.$eval('[aria-label="识别结果"] .title', (node: Element) => node.textContent || ''), /第 2 题/)
    assert.match(await page.$eval('[aria-label="识别结果"] .answer', (node: Element) => node.textContent || ''), /原作答\s*7/)
    await page.click('[aria-label="切换题目"] button[aria-label="第 1 题"]')
    assert.equal(await page.$eval('[aria-label="识别结果"] .record', (node: Element) => node.textContent?.trim()), '已录入')
    assert.equal(await page.$$eval('[aria-label="识别范围"] .question-region', (items: Element[]) => items.length), 0, 'no per-question coordinates are fabricated')
    persisted = await call(`photo-study/batches/${batchId}`)
    assert.equal(persisted.candidates.length, 2)
    assert.equal(persisted.candidates.filter((item: any) => !!item.savedQuestionId).length, 1)
    assert.equal(persisted.candidates.find((item: any) => item.source?.questionNo === '2')?.id, edited.id, 'the edited question retains its authoritative identity after retry')
    assert.equal(persisted.candidates.find((item: any) => item.source?.questionNo === '2')?.card.userAnswer, '7', 'retry must preserve the user-edited answer in the authoritative record')
    await page.click('.photo-header button')
    await page.waitForFunction(() => location.pathname === '/student/wrong-book')
    await page.waitForSelector('[aria-label="收藏题"] .question-row', { visible: true })
    assert.match(await page.$eval('[aria-label="收藏题"] .question-row', (node: Element) => node.textContent || ''), /第 1 题/)
    assert.equal(new URL(page.url()).searchParams.get('notebook'), String(notebook.id))
    t.diagnostic('desktop: real upload, real Nest/JWT and isolated PostgreSQL, controlled model SSE fails after first question; retry preserves blank answer in selected notebook, real return navigation and account isolation verified; no per-question positioning claimed')
  } finally {
    resumeModel?.()
    if (browser) await browser.close()
    await refs.onModuleDestroy(); await app.close(); await prisma.$disconnect(); await rm(temporary, { recursive: true, force: true })
  }
})
