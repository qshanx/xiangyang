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
// Default remains the complete cross-viewport suite. The desktop release gate
// explicitly opts in and leaves all desktop and database checks in place.
const desktopOnly = process.env.PHOTO_AGENT_DESKTOP_ONLY === '1'

test('whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image', { skip: !database, timeout: 240_000 }, async t => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  assert.match(new URL(database!).pathname, /test/)
  process.env.JWT_SECRET ||= 'synthetic-photo-agent-browser-secret'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  const temporary = await mkdtemp(join(tmpdir(), 'photo-page-agent-browser-'))
  const evidence = process.env.CORE_CI_ARTIFACTS ? join(process.env.CORE_CI_ARTIFACTS, 'photo-page-agent') : temporary
  await mkdir(evidence, { recursive: true })
  const synthetic = syntheticPhotoModel(), adapters = new AdapterRegistry(), probe = syntheticPhotoProbeFetcher()
  let pageCalls = 0, sourceCalls = 0, sample = '', mixedPageCalls = 0, failFavoriteOnce = false, pendingContextSeen = false
  let pausePresentation: (() => void) | null = null, resumePresentation: (() => void) | null = null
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
    const questions = (sample === 'mixed-fallback' ? ['correct', 'pending'] : ['wrong', 'correct', 'pending']).map((verdict, index) => ({ questionKey: `q${index + 1}`, questionNo: String(index + 1), card: { title: `${sample} 第 ${index + 1} 题：计算 $1+1$。`, type: 'fill_blank', subject: '数学', options: [], userAnswer: verdict === 'pending' ? '' : verdict === 'correct' ? '2' : '3' }, assessment: { verdict, correctAnswer: '2', analysis: '1 加 1 得 2。' }, answerStatus: verdict === 'pending' ? 'blank' : 'readable', complete: true, missing: [] }))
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
    return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `page-call-${pageCalls}`, type: 'function', function: { name: 'propose_page_questions', arguments: JSON.stringify({ questions }) } }] }, finish_reason: 'tool_calls' }] }])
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
    let themeScript: { identifier: string } | undefined
    const setTheme = async (theme: string) => {
      currentTheme = theme
      if (themeScript) await page.removeScriptToEvaluateOnNewDocument(themeScript.identifier)
      themeScript = await page.evaluateOnNewDocument((value: string, origin: string) => {
        if (window === window.top && location.origin === origin) localStorage.setItem('xy-student-style-theme', value)
      }, theme, new URL(base).origin)
    }
    const writes: Array<{ path: string; body: any }> = []
    page.on('pageerror', (error: Error) => errors.push(error.message))
    page.on('request', (request: any) => { const path = new URL(request.url()).pathname; if (request.method() === 'POST' && /\/(collect|review|transcribe(?:\/stream)?|locate|recognize|verify|save-to-book|complete-selection)$/.test(path)) writes.push({ path, body: JSON.parse(request.postData() || '{}') }) })
    page.on('request', (request: any) => {
      const path = new URL(request.url()).pathname
      if (path.startsWith('/api/student/photo-study/')) transport.push({ event: 'request', method: request.method(), path })
    })
    page.on('response', (response: any) => {
      const path = new URL(response.url()).pathname
      if (!path.startsWith('/api/student/photo-study/') || path.endsWith('/image')) return
      responseReads.push((async () => {
        const event: Record<string, unknown> = { event: 'response', method: response.request().method(), path, status: response.status() }
        try {
          const body = await response.json(), data = body.data
          event.message = typeof body.message === 'string' ? body.message.slice(0, 800) : body.message
          if (data && !Array.isArray(data)) {
            event.batch = { id: data.id, revision: data.revision, acquisitionStatus: data.acquisitionStatus, status: data.status,
              pages: data.pages?.map((item: any) => ({ id: item.id, agent: item.agent })),
              candidates: data.candidates?.map((item: any) => ({ id: item.id, status: item.status, sourceKind: item.source?.kind, decision: item.review?.decision, error: item.error })) }
          }
        } catch { event.body = 'not-json-or-unavailable' }
        transport.push(event)
      })())
    })
    page.on('requestfailed', (request: any) => { const path = new URL(request.url()).pathname; if (path.startsWith('/api/')) transport.push({ event: 'requestfailed', method: request.method(), path, error: request.failure()?.errorText }) })
    const reload = async (id: string | number, kind: 'batch' | 'coaching' = 'batch') => {
      let navigated = false, unexpectedDialog: string | undefined
      const navigation = (frame: any) => { if (frame === page.mainFrame()) navigated = true }
      const dialog = async (value: any) => { if (value.type() === 'beforeunload') await value.accept(); else { unexpectedDialog = value.type(); await value.dismiss() } }
      page.on('framenavigated', navigation); page.on('dialog', dialog)
      const path = kind === 'batch' ? `/api/student/photo-study/batches/${id}` : `/api/student/wrong-questions/${id}/coaching`
      const freshRead = page.waitForResponse((response: any) => navigated && response.request().method() === 'GET' && new URL(response.url()).pathname === path && response.status() === 200)
      try {
        const [, response] = await Promise.all([page.reload({ waitUntil: 'domcontentloaded' }), freshRead])
        const snapshot = (await response.json()).data
        assert.equal(kind === 'batch' ? snapshot.id : snapshot.wrongQuestionId, id, 'refresh must read the same business target from the new document')
        assert.equal(unexpectedDialog, undefined)
        return snapshot
      } finally { page.off('framenavigated', navigation); page.off('dialog', dialog) }
    }
    const click = async (label: string | null, selector = '') => {
      await page.waitForFunction((label: string | null, selector: string) => label === null ? !!document.querySelector<HTMLButtonElement>(selector) && !document.querySelector<HTMLButtonElement>(selector)!.disabled : [...document.querySelectorAll<HTMLButtonElement>('button')].some(button => button.textContent?.trim() === label && !button.disabled), {}, label, selector)
      await page.evaluate((label: string | null, selector: string) => { document.querySelector('[data-photo-test-click]')?.removeAttribute('data-photo-test-click'); const target = label === null ? document.querySelector(selector) : [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim() === label && !button.disabled); target!.setAttribute('data-photo-test-click', '') }, label, selector)
      for (let attempt = 0; attempt < 40; attempt++) {
        const position = await page.$eval('[data-photo-test-click]', (node: Element) => { const rect = node.getBoundingClientRect(), footer = document.querySelector('.review-footer'), body = document.querySelector('.content-body')?.getBoundingClientRect(); const max = footer && getComputedStyle(footer).position === 'fixed' && !footer.contains(node) ? footer.getBoundingClientRect().top - 8 : innerHeight; return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, top: rect.top, bottom: rect.bottom, min: body?.top || 0, max, hit: node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)) } })
        if (position.top >= position.min && position.bottom <= position.max && position.hit) {
          // Re-resolve the live element after scrolling: uploading and decoding
          // the original can move this button between the bounds read and click.
          await page.locator('[data-photo-test-click]').setEnsureElementIsInTheViewport(false).setWaitForStableBoundingBox(true).filter((node: Element) => {
            const rect = node.getBoundingClientRect(), footer = document.querySelector('.review-footer'), body = document.querySelector('.content-body')?.getBoundingClientRect()
            const max = footer && getComputedStyle(footer).position === 'fixed' && !footer.contains(node) ? footer.getBoundingClientRect().top - 8 : innerHeight
            return !(node as HTMLButtonElement).disabled && rect.top >= (body?.top || 0) && rect.bottom <= max && node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2))
          }).click()
          return
        }
        await page.mouse.move(200, 250); await page.mouse.wheel({ deltaY: position.bottom > position.max ? 160 : -160 }); await new Promise(resolve => setTimeout(resolve, 30))
      }
      assert.fail(`button unreachable: ${label || selector}`)
    }
    const uploadPages = async (files: string[]) => {
      const saved = page.waitForResponse(async (response: any) => {
        if (response.request().method() !== 'POST' || !/\/api\/student\/photo-study\/batches\/[^/]+\/pages$/.test(new URL(response.url()).pathname) || response.status() !== 201) return false
        return (await response.json()).data?.pages?.length === files.length
      })
      await (await page.$('input[aria-label="选择题图"]'))!.uploadFile(...files)
      const snapshot = (await (await saved).json()).data
      assert.equal(snapshot.pages.length, files.length, 'all selected pages must be saved before starting recognition')
      await page.waitForFunction((count: number) => {
        const image = document.querySelector<HTMLImageElement>('.capture-pages .region-stage img'), button = document.querySelector<HTMLButtonElement>('.capture-recognize')
        return document.querySelector('.photo-header span')?.textContent?.trim() === `${count} 页` && image?.complete && image.naturalWidth > 0 && button && !button.disabled
      }, {}, files.length)
    }
    // New single-question capture still uses the actual V2 owner and database.
    if (desktopOnly) t.diagnostic('desktop-only: mobile 320/390/430 viewport, touch, mobile navigation and mobile source-drawer coverage not executed; default mode retains all')
    for (const [width, theme] of ([[390, 'garden'], [1440, 'smart-blue']] as const).filter(([width]) => !desktopOnly || width >= 769)) {
      currentWidth = width; sample = `single-fast-${width}`
      const beforeTransport = transport.length, beforeSourceCalls = sourceCalls
      await setTheme(theme); await page.setViewport({ width, height: 900, hasTouch: width < 769 })
      await page.goto(`${base}/student/photo-study?mode=collect`, { waitUntil: 'domcontentloaded' })
      // #1149 moved collect cropping after the acknowledged image preview.
      await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await uploadPages([imageFile])
      await click('框选单题')
      await page.waitForSelector('.single-crop .camera-crop-frame', { visible: true })
      await page.waitForFunction(() => document.querySelector('.single-crop-image')!.getBoundingClientRect().width > 100)
      await page.focus('.single-crop .camera-crop-move'); await page.keyboard.press('ArrowRight')
      await page.screenshot({ path: join(evidence, `single-crop-${theme}-${width}.png`), fullPage: true })
      const beforeWrites = writes.length
      await page.click('.single-crop-confirm')
      await page.waitForFunction(() => !document.querySelector('.single-crop') && document.body.textContent?.includes('人工框选题'))
      const batchId = new URL(page.url()).searchParams.get('batch')!
      const saved = await call(`photo-study/batches/${batchId}`)
      assert.equal(saved.contractVersion, 2); assert.equal(saved.collectionStyle, 'batch')
      assert.equal(saved.candidates.length, 1); assert.equal(saved.pages.length, 1)
      assert.deepEqual(saved.candidates[0].regions[0].rect, { x: 9, y: 17, width: 84, height: 67 })
      assert.match(saved.candidates[0].card.title, /人工框选题/)
      assert.equal(sourceCalls, beforeSourceCalls + 1, 'verified single-question intake executes one source Agent call without a legacy request')
      assert.equal(saved.candidates[0].wrongQuestionId, null)
      assert.deepEqual(writes.slice(beforeWrites).filter(item => /\/(recognize|locate|transcribe)$/.test(item.path)).map(item => item.path.split('/').at(-1)), ['recognize'])
      assert.equal(transport.slice(beforeTransport).filter(item => item.event === 'request' && String(item.path).endsWith('/image')).length, 0, 'decoded original upload is reused before refresh without a second full-image download')
      const persisted = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: saved.candidates[0].id } })
      assert.deepEqual(persisted.regions, saved.candidates[0].regions)
      const restored = await reload(batchId)
      assert.equal(restored.candidates[0].id, saved.candidates[0].id)
      await page.waitForFunction(() => document.body.textContent?.includes('人工框选题'))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
      await writeFile(join(evidence, `single-result-${theme}-${width}.json`), JSON.stringify({ saved, restored, writes: writes.slice(beforeWrites) }, null, 2))
      await page.screenshot({ path: join(evidence, `single-review-${theme}-${width}.png`), fullPage: true })
      t.diagnostic(`single-fast real HTTP/PostgreSQL ${width}px ${theme}: one persisted V2 candidate, source/card read back, no auto collection`)
    }
    {
      currentWidth = 1440; sample = 'duplicate-concurrent-page'
      await page.setViewport({ width: 1440, height: 900 })
      await page.evaluate(() => sessionStorage.setItem('xy-photo-timing', '1'))
      await page.goto(`${base}/student/photo-study?mode=collect`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await uploadPages([imageFile])
      const batchId = new URL(page.url()).searchParams.get('batch')!, original = await call(`photo-study/batches/${batchId}`)
      const form = new FormData(); form.append('file', new Blob([new Uint8Array(await readFile(secondImageFile))], { type: 'image/png' }), 'second.png'); form.append('requestId', randomUUID())
      const added = await fetch(`${base}/api/student/photo-study/batches/${batchId}/pages`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form })
      assert.equal(added.status, 201)
      const otherTab = (await added.json() as any).data
      assert.equal(otherTab.pages.length, 2); assert.notEqual(otherTab.uploadedPageId, original.pages[0].id)
      const response = page.waitForResponse((item: any) => item.request().method() === 'POST' && new URL(item.url()).pathname === `/api/student/photo-study/batches/${batchId}/pages` && item.status() === 201)
      await (await page.$('input[aria-label="选择题图"]'))!.uploadFile(imageFile)
      assert.equal((await (await response).json()).data.uploadedPageId, original.pages[0].id)
      await page.waitForFunction(() => ((window as any).__xiangyangPhotoTimings || []).filter((item: any) => item.operation === 'POST /student/photo-study/batches/:id/pages').length === 2)
      const metrics = await page.evaluate(() => (window as any).__xiangyangPhotoTimings || [])
      const prepared = metrics.filter((item: any) => item.operation === 'image_prepare').map((item: any) => item.traceId)
      const uploads = metrics.filter((item: any) => item.operation === 'POST /student/photo-study/batches/:id/pages').map((item: any) => item.traceId)
      assert.equal(new Set(prepared).size, 2)
      assert.deepEqual(uploads, prepared, 'each image preparation is correlated to its own actual upload request')
      await page.waitForFunction(() => document.querySelectorAll('.capture-thumbnails button').length === 2 && !!document.querySelector('.capture-thumbnails button[aria-pressed="true"][aria-label="查看第 1 张图片"]'))
      const positionSaved = page.waitForResponse((item: any) => item.request().method() === 'POST' && new URL(item.url()).pathname === `/api/student/photo-study/batches/${batchId}/presentation` && item.status() === 200 && JSON.parse(item.request().postData() || '{}').viewState?.pageId === otherTab.uploadedPageId)
      await page.click('.capture-thumbnails button[aria-label="查看第 2 张图片"]')
      await page.waitForFunction(() => { const img = document.querySelector<HTMLImageElement>('.capture-pages .region-stage img'), thumb = document.querySelector<HTMLImageElement>('.capture-thumbnails button[aria-label="查看第 2 张图片"] img'); return !!img?.complete && img.naturalWidth === 100 && !!thumb?.src && img.src === thumb.src })
      const pixel = await page.$eval('.capture-pages .region-stage img', (img: HTMLImageElement) => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1; const context = canvas.getContext('2d')!; context.drawImage(img, 0, 0, 1, 1); return context.getImageData(0, 0, 1, 1).data[0] })
      assert.equal(pixel, 250, 'the second page must show its own image, never the duplicate first page')
      await positionSaved
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)))
      t.diagnostic('concurrent same-size page and duplicate upload preserve the confirmed page identity and image bytes')
    }
    const scenarios = [...[320, 390, 430, 1024, 1440].map(width => ({ width, theme: 'garden' })), ...[390, 1440].map(width => ({ width, theme: 'smart-blue' }))].filter(({ width }) => !desktopOnly || width >= 769)
    for (const { width, theme } of scenarios) {
      currentWidth = width
      sample = `整页真实链路 ${theme} ${width}`
      const beforeCalls = pageCalls, beforeWrites = writes.length, beforeTransport = transport.length
      await setTheme(theme)
      const timingScenario = width === (desktopOnly ? 1440 : 390) && theme === 'garden'
      await page.evaluate((enabled: boolean) => { if (enabled) { sessionStorage.setItem('xy-photo-stream-preview', 'combined'); sessionStorage.setItem('xy-photo-timing', '1') } else { sessionStorage.removeItem('xy-photo-stream-preview'); sessionStorage.removeItem('xy-photo-timing') } }, timingScenario)
      await page.setViewport({ width, height: 900, hasTouch: width < 769 })
      await page.goto(`${base}/student/wrong-book`, { waitUntil: 'domcontentloaded' })
      await click(null, width < 769 ? '.mobile-capture-button' : '.header-actions .capture-action.upload')
      await page.waitForFunction(() => location.pathname === '/student/photo-study')
      assert.equal(new URL(page.url()).searchParams.get('mode'), width >= 769 ? 'teacher' : 'collect')
      if (width >= 769) {
        assert.equal(new URL(page.url()).searchParams.get('flow'), 'incremental', 'the actual WrongBook entry selects the current desktop flow')
      }
      assert.equal(new URL(page.url()).searchParams.get('collectionStyle'), null)
      assert.equal(new URL(page.url()).searchParams.get('returnTo'), '/student/wrong-book')
      // Keep the original batch review contract covered at every viewport.
      // The dedicated photo E2E covers both current wrong-book entries.
      await page.goto(`${base}/student/photo-study?mode=collect`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await uploadPages([imageFile])
      if (timingScenario) {
        const metrics = await page.evaluate(() => (window as any).__xiangyangPhotoTimings || [])
        const upload = metrics.find((item: any) => item.operation === 'POST /student/photo-study/batches/:id/pages')
        const preparation = metrics.find((item: any) => item.operation === 'image_prepare')
        assert.ok(upload?.traceId && preparation?.traceId === upload.traceId, 'local preparation and actual upload share a trace')
        assert.match(upload.serverTiming || '', /upload_database/, 'the HTTP response carries server-side upload timing')
      }
      await click('识别全部题目')
      await page.waitForSelector('.whole-page-review')
      assert.equal(await page.$eval('.app-main-layout', (node: HTMLElement) => node.dataset.studentStyle), theme, 'the real application must apply the requested theme')
      await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 3)
      const batchId = new URL(page.url()).searchParams.get('batch')!
      assert.ok(batchId)
      const photoUrl = `${base}/student/photo-study?mode=collect&batch=${batchId}`
      const initial = await call(`photo-study/batches/${batchId}`)
      assert.equal(initial.pages[0].agent.status, 'ready'); assert.equal(pageCalls - beforeCalls, 1)
      if (timingScenario) {
        const requests = transport.slice(beforeTransport).filter(item => item.event === 'request')
        assert.equal(requests.filter(item => String(item.path).endsWith('/transcribe/stream')).length, 1)
        assert.equal(requests.filter(item => String(item.path).endsWith('/acquisition')).length, 1)
        const receipt = await call(`photo-study/pages/${initial.pages[0].id}/transcribe/${initial.pages[0].agent.requestId}/outcome`)
        assert.deepEqual(receipt, { status: 'ready' }, 'the authenticated HTTP owner returns the original request outcome')
        t.diagnostic('SSE: actual authenticated HTTP and PostgreSQL, one model call after acquisition')
      }
      assert.deepEqual(initial.candidates.map((candidate: any) => candidate.selected), [true, false, false])
      assert.equal(await page.$eval('.collection-primary', (button: HTMLButtonElement) => button.disabled), false)
      await page.waitForSelector('.whole-page-original img')
      assert.equal(await page.$eval('.whole-page-original button', (node: Element) => node.classList.contains('el-button')), true)
      await click('放大查看整页原图')
      await page.waitForSelector('[aria-label=图片预览] img', { visible: true })
      await click('关闭预览，继续添加')
      assert.equal(await page.$('.original-panel .region-stage'), null)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body')!.scrollWidth > document.querySelector('.content-body')!.clientWidth + 1), false)
      await reload(batchId); await page.waitForSelector('.whole-page-review')
      assert.equal(pageCalls - beforeCalls, 1, 'reload cannot retranscribe the page')
      {
        await click('修改')
        const field = async (label: string) => {
          await page.evaluate((label: string) => {
            document.querySelector('[data-photo-test-field]')?.removeAttribute('data-photo-test-field')
            const element = [...document.querySelectorAll('.review-fields label')].find(node => node.firstChild?.textContent?.trim() === label)?.querySelector<HTMLInputElement>('input,textarea,select')
            if (!element) throw new Error(`field absent: ${label}`)
            element.setAttribute('data-photo-test-field', ''); element.focus()
          }, label)
        }
        const type = async (label: string, value: string) => {
          await field(label)
          await page.keyboard.press('A', { text: '', commands: ['selectAll'] })
          assert.equal(await page.$eval('[data-photo-test-field]', (input: HTMLTextAreaElement) => input.selectionStart === 0 && input.selectionEnd === input.value.length), true, `${label}: native select-all must replace the entire field`)
          await page.keyboard.type(value)
          assert.equal(await page.$eval('[data-photo-test-field]', (input: HTMLTextAreaElement) => input.value), value)
        }
        await type('题干', `${sample} 人工核对题面：计算 $1+1$。`)
        await type('原作答', '4')
        assert.equal(await page.$eval('[data-testid=photo-review-verdict]', (node: Element) => node.textContent?.trim()), '待判断')
        await field('参考答案'); assert.equal(await page.$eval('[data-photo-test-field]', (input: HTMLTextAreaElement) => input.value), '')
        await click(null, '[data-testid=photo-review-verdict] .el-select__wrapper'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForFunction(() => document.querySelector('[data-testid=photo-review-verdict]')?.textContent?.includes('答错'))
        await type('参考答案', '2'); await type('解题说明', '人工对照整页原图核对，1 加 1 得 2。')
        // Leave the actual textarea by keyboard, without assigning focus or Vue
        // state, and retain visual proof of the expanded form and focus ring.
        await page.keyboard.press('Tab')
        await page.waitForFunction(() => document.activeElement?.matches('.whole-page-review button:focus-visible'))
        await page.$eval('.whole-page-review button:focus-visible', (node: Element) => node.scrollIntoView({ block: 'center' }))
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        const focus = await page.evaluate(() => {
          const node = document.activeElement as HTMLElement, style = getComputedStyle(node), rect = node.getBoundingClientRect()
          return { tag: node.tagName, text: node.textContent?.trim(), keyboardVisible: node.matches(':focus-visible'), outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth, outlineColor: style.outlineColor, outlineOffset: style.outlineOffset,
            inViewport: rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth,
            unobscured: node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)) }
        })
        assert.equal(focus.tag, 'BUTTON'); assert.equal(focus.text, '保存修改'); assert.equal(focus.keyboardVisible, true)
        assert.equal(focus.outlineStyle, 'solid'); assert.ok(Number.parseFloat(focus.outlineWidth) >= 2, 'keyboard focus has a visible outline at least 2px wide')
        assert.notEqual(focus.outlineColor, 'transparent'); assert.doesNotMatch(focus.outlineColor, /rgba\([^)]*,\s*0\)$/)
        assert.equal(focus.inViewport, true); assert.equal(focus.unobscured, true)
        await writeFile(join(evidence, `edit-focus-${theme}-${width}.json`), JSON.stringify(focus, null, 2))
        await page.screenshot({ path: join(evidence, `edit-focus-${theme}-${width}.png`), fullPage: true })
      }
      await click('保存修改')
      await page.waitForFunction(() => !document.querySelector('.review-fields'))
      await reload(batchId); await page.waitForSelector('.whole-page-review')
      {
        const corrected = await call(`photo-study/batches/${batchId}`)
        assert.equal(corrected.candidates[0].card.userAnswer, '4')
        assert.match(corrected.candidates[0].card.title, /人工核对题面/)
        assert.equal(corrected.candidates[0].review.current.analysis, '人工对照整页原图核对，1 加 1 得 2。')
        assert.equal(corrected.candidates[0].review.model.analysis, '1 加 1 得 2。')
      }
      await page.screenshot({ path: join(evidence, `review-${theme}-${width}.png`), fullPage: true })
      const expectedSavedVerdict = width === 1440 && theme === 'garden' ? 'pending' : 'correct'
      if (expectedSavedVerdict === 'pending') {
        const current = await call(`photo-study/batches/${batchId}`), item = current.candidates[1]
        await call(`photo-study/candidates/${item.id}/review`, 'POST', { expectedRevision: item.revision, expectedBatchRevision: current.revision, requestId: randomUUID(), card: item.card, assessment: { ...item.review.current, verdict: 'pending' }, decision: 'pending' })
        await reload(batchId); await page.waitForSelector('.whole-page-review')
      }
      if (width >= 769) await click('下一题'); else await click(null, '.candidate-card:nth-child(2) .candidate-summary')
      await page.click('.candidate-card.active .candidate-top input[type=checkbox]')
      await page.waitForFunction(() => document.querySelector('.collection-primary')?.textContent?.includes('2道') && !(document.querySelector('.collection-primary') as HTMLButtonElement).disabled)
      failFavoriteOnce = expectedSavedVerdict === 'pending'
      await click('收录已选题目（2道）')
      if (expectedSavedVerdict === 'pending') {
        await page.waitForFunction(() => document.querySelector('[aria-label="收录结果"]')?.textContent?.includes('合成收藏失败'))
        const partial = await reload(batchId)
        assert.equal(partial.candidates[0].status, 'collected')
        assert.equal(partial.candidates[1].selected, true)
        assert.equal(partial.candidates[1].savedQuestionId, null)
        await click('继续核对剩余2题')
        await click('收录已选题目（1道）')
      }
      await page.waitForSelector('[aria-label="收录结果"]')
      const awaitingEnd = await call(`photo-study/batches/${batchId}`)
      assert.equal(awaitingEnd.status, 'draft', 'successful selected questions do not silently exclude the unselected remainder')
      assert.equal(awaitingEnd.candidates[2].review.decision, 'pending')
      await click(null, '[data-testid="photo-end-collection"]')
      await click(null, '[data-testid="photo-confirm-end-collection"]')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      const completed = await call(`photo-study/batches/${batchId}`)
      assert.equal(completed.status, 'completed')
      assert.equal(completed.candidates[1].review.current.verdict, expectedSavedVerdict)
      assert.equal(completed.candidates[1].wrongQuestionId, null)
      assert.equal(completed.candidates[1].savedQuestionId, completed.candidates[1].id)
      assert.equal(completed.candidates[2].review.decision, 'excluded')
      assert.equal(await prisma.photoSavedQuestion.count({ where: { userId: user.id, candidateId: completed.candidates[1].id } }), 1)
      const savedRequest = writes.slice(beforeWrites).find(item => item.path.endsWith('/save-to-book'))!
      const savedResponse = await call(savedRequest.path.replace('/api/student/', ''), 'POST', savedRequest.body)
      assert.equal(new Ajv({ strict: false }).validate(PHOTO_SAVED_RESULT_SCHEMA, savedResponse), true)
      assert.equal(savedResponse.savedQuestionId, completed.candidates[1].id)
      assert.equal(await prisma.photoSavedQuestion.count({ where: { userId: user.id, candidateId: completed.candidates[1].id } }), 1)
      const favorites = await call('photo-study/saved-questions')
      assert.equal(new Ajv({ strict: false }).validate(PHOTO_SAVED_LIST_SCHEMA, favorites), true)
      const saved = favorites.find((item: any) => item.id === completed.candidates[1].id)
      assert.equal(saved.assessment.verdict, expectedSavedVerdict)
      const beforeFavoriteCoach = await prisma.wrongQuestion.count({ where: { userId: user.id } })
      const teacherCommand = { expectedRevision: saved.revision, expectedBatchRevision: saved.batchRevision, requestId: randomUUID() }
      const coach = await call(`photo-study/candidates/${saved.id}/teacher`, 'POST', teacherCommand)
      assert.ok(coach.sessionId); assert.equal(coach.wrongQuestionId, null)
      const coachingState = (await prisma.photoStudySession.findUniqueOrThrow({ where: { id: coach.sessionId } })).coachingState as any
      assert.equal(JSON.parse(coachingState.modelMessages[0].content).originalVerdict, expectedSavedVerdict)
      const coachRow = await new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma), new WrongQuestionConversationSession(prisma, ai)).load(user.id, { kind: 'photo-session', id: coach.sessionId })
      assert.equal((common as any).learningReference(coachRow).originalVerdict, expectedSavedVerdict)
      assert.equal((await call(`photo-study/candidates/${saved.id}/teacher`, 'POST', teacherCommand)).sessionId, coach.sessionId)
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), beforeFavoriteCoach)
      const outsiderHeaders = { Authorization: `Bearer ${outsiderToken}`, 'Content-Type': 'application/json' }
      const otherList = await fetch(`${base}/api/student/photo-study/saved-questions`, { headers: outsiderHeaders })
      assert.deepEqual((await otherList.json() as any).data, [])
      const otherTeacher = await fetch(`${base}/api/student/photo-study/candidates/${saved.id}/teacher`, { method: 'POST', headers: outsiderHeaders, body: JSON.stringify({ ...teacherCommand, requestId: randomUUID() }) })
      assert.equal(otherTeacher.status, 404)
      const otherSession = await fetch(`${base}/api/student/photo-study/sessions/${coach.sessionId}/coaching`, { headers: outsiderHeaders })
      assert.equal(otherSession.status, 404)
      if (width === 1440 && theme === 'garden') {
        const savedTitlePrefix = saved.card.title.split('：')[0]
        await page.goto(`${base}/student/wrong-book?book=list&status=saved`, { waitUntil: 'domcontentloaded' })
        await page.waitForFunction((title: string) => [...document.querySelectorAll('[aria-label="收藏题"] .question-row')].some(node => node.textContent?.includes(title)), {}, savedTitlePrefix)
        assert.equal(await page.$('.start-correction'), null, 'saved questions must not be presented as pending corrections')
        const target = await page.evaluateHandle((title: string) => [...document.querySelectorAll('[aria-label="收藏题"] button.question-row')].find(node => node.textContent?.includes(title)), savedTitlePrefix)
        const savedRow = target.asElement()
        assert.ok(savedRow, 'the desktop saved question row opens its drawer')
        await savedRow.click()
        await click(null, '[data-testid="learn-question"]')
        await page.waitForFunction((id: string) => location.pathname === `/student/photo-study/sessions/${id}`, {}, coach.sessionId)
        await page.waitForSelector('[aria-label="原拍题会话"]')
        const resumed = await call(`photo-study/sessions/${coach.sessionId}/coaching`)
        assert.equal(resumed.wrongQuestionId, null); assert.equal(resumed.question.hasSourceImage, true)
        await page.waitForFunction(() => { const image = document.querySelector<HTMLImageElement>('.original-image .preview img'); return image?.complete && image.naturalWidth === 100 && image.naturalHeight === 140 })
        const favoriteSource = await request(`photo-study/sessions/${coach.sessionId}/source-image`)
        assert.equal(favoriteSource.status, 200)
        const pageSource = await request(`photo-study/pages/${completed.pages[0].id}/image`)
        assert.deepEqual(Buffer.from(await favoriteSource.arrayBuffer()), Buffer.from(await pageSource.arrayBuffer()))
        await page.type('textarea[aria-label="给教练的消息"]', '收藏辅导恢复验证')
        await click('问教练')
        await page.waitForFunction(() => document.querySelector('.conversation')?.textContent?.includes('请先对照左侧原题图片核对题目和原作答') && !(document.querySelector('textarea[aria-label="给教练的消息"]') as HTMLTextAreaElement)?.readOnly)
        assert.equal(pendingContextSeen, true, 'provider consumes the original pending verdict')
        await page.reload({ waitUntil: 'domcontentloaded' })
        await page.waitForSelector('[aria-label="原拍题会话"]')
        await page.waitForFunction(() => document.querySelector('.conversation')?.textContent?.includes('收藏辅导恢复验证'))
        assert.equal(new URL(page.url()).pathname, `/student/photo-study/sessions/${coach.sessionId}`)
        await page.screenshot({ path: join(evidence, 'pending-favorite-coach-restored.png'), fullPage: true })
      }
      const wrongId = completed.candidates[0].wrongQuestionId
      assert.ok(wrongId)
      const list = await call('wrong-questions')
      assert.equal(list.find((item: any) => item.id === wrongId).hasSourceImage, true)
      const source = await request(`wrong-questions/${wrongId}/source-image`), original = await request(`photo-study/pages/${completed.pages[0].id}/image`)
      assert.equal(source.status, 200); assert.equal(source.headers.get('cache-control'), 'private, no-store')
      const originalBytes = Buffer.from(await original.arrayBuffer())
      assert.deepEqual(Buffer.from(await source.arrayBuffer()), originalBytes)
      await page.goto(`${base}/student/wrong-book?book=list&status=all&detail=${wrongId}`, { waitUntil: 'domcontentloaded' })
      // #1207 keeps the desktop drawer to the stem and options; its original
      // image is checked in the coaching view below. The mobile drawer still shows it.
      await page.waitForSelector('[aria-label="查看错题"]')
      if (width < 769) {
        await page.waitForSelector('.source-image-fold summary')
        await click(null, '.source-image-fold summary')
        await page.waitForFunction(() => { const image = document.querySelector<HTMLImageElement>('.source-image-fold .original-image .preview img'); return image?.complete && image.naturalWidth > 0 })
        await page.screenshot({ path: join(evidence, `wrongbook-source-${theme}-${width}.png`), fullPage: true })
      }
      {
        await page.$eval('[data-testid="learn-question"]', (button: Element) => button.scrollIntoView({ block: 'center' }))
        const coachingRead = page.waitForResponse((response: any) => response.request().method() === 'GET' && new URL(response.url()).pathname === `/api/student/wrong-questions/${wrongId}/coaching` && response.status() === 200)
        const [, response] = await Promise.all([click(null, '[data-testid="learn-question"]'), coachingRead])
        const snapshot = (await response.json()).data
        assert.equal(snapshot.wrongQuestionId, wrongId); assert.equal(snapshot.question.hasSourceImage, true)
        await page.waitForFunction((id: number) => location.pathname === `/student/ai-teacher/wrong-question/${id}`, {}, wrongId)
        const showCoachingSource = async () => {
          if (width < 769) {
            await click(null, '.wrong-coach .mobile-source-button')
            await page.waitForSelector('.wrong-coach .source-panel.mobile-open[role="dialog"]', { visible: true })
          }
          await page.waitForFunction(() => {
            const image = document.querySelector<HTMLImageElement>('.wrong-coach .source-panel .original-image .preview img')
            return image?.complete && image.naturalWidth === 100 && image.naturalHeight === 140 && image.getBoundingClientRect().width > 0 && image.getBoundingClientRect().height > 0
          })
        }
        await showCoachingSource()
        const restored = await reload(wrongId, 'coaching')
        assert.equal(restored.question.hasSourceImage, true)
        await showCoachingSource()
        const restoredSource = await request(`wrong-questions/${wrongId}/source-image`)
        assert.equal(restoredSource.status, 200); assert.deepEqual(Buffer.from(await restoredSource.arrayBuffer()), originalBytes)
        await page.screenshot({ path: join(evidence, `coach-source-${theme}-${width}.png`), fullPage: true })
        if (width < 769) await click(null, '.wrong-coach .mobile-source-close')
      }
      const requests = writes.slice(beforeWrites), collection = requests.find(item => item.path.endsWith('/collect'))!
      assert.equal(requests.filter(item => /\/transcribe(?:\/stream)?$/.test(item.path)).length, 1)
      assert.ok(!requests.some(item => /\/(locate|recognize|verify)$/.test(item.path)))
      assert.equal((await call(`photo-study/batches/${batchId}/collect`, 'POST', collection.body))[0].wrongQuestionId, wrongId)
      await page.goto(photoUrl, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('[aria-label="整理已完成"]')
      await reload(batchId); await page.waitForSelector('[aria-label="整理已完成"]')
      assert.equal(writes.slice(beforeWrites).filter(item => item.path.endsWith('/collect')).length, 1)
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id, id: wrongId } }), 1)
      if (width === 1440 && theme === 'garden' && !desktopOnly) {
        // #1207 leaves the old-record repair action in the mobile drawer.
        // Preserve an existing answer and coaching history across the actual old-record entry.
        await prisma.wrongQuestion.update({ where: { id: wrongId }, data: { coachingState: { version: 0, phase: 'guide', messages: [{ role: 'user', content: '合成历史：我先算乘法。' }] } } })
        const old = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrongId } })
        const oldCount = await prisma.wrongQuestion.count({ where: { userId: user.id } })
        await page.setViewport({ width: 390, height: 900 })
        await page.goto(`${base}/student/wrong-book?book=list&status=all&detail=${wrongId}`, { waitUntil: 'domcontentloaded' })
        await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
        await click('按小题重新整理')
        await page.waitForFunction(() => location.pathname === '/student/photo-study' && !!new URL(location.href).searchParams.get('batch'))
        const repairId = new URL(page.url()).searchParams.get('batch')!
        assert.notEqual(repairId, batchId)
        const repairOrigin = new URL(new URL(page.url()).searchParams.get('returnTo')!, base)
        assert.equal(repairOrigin.searchParams.get('detail'), String(wrongId))
        await click('识别全部题目')
        await page.waitForSelector('.whole-page-review')
        await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 3)
        const repair = await call(`photo-study/batches/${repairId}`)
        assert.equal(repair.candidates.length, 3)
        assert.ok(repair.candidates.every((item: any) => item.review.decision === 'pending' && !item.wrongQuestionId))
        await click(null, '.candidate-card:nth-child(2) .candidate-summary')
        await page.click('.candidate-card.active .candidate-top input[type=checkbox]')
        await page.waitForFunction(() => !(document.querySelector('.collection-primary') as HTMLButtonElement)?.disabled)
        await reload(repairId); await page.waitForSelector('.whole-page-review')
        const recovered = await call(`photo-study/batches/${repairId}`)
        assert.equal(recovered.candidates[1].review.decision, 'pending'); assert.equal(recovered.candidates[1].selected, true)
        assert.deepEqual(await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrongId } }), old)
        assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), oldCount)
        t.diagnostic('old question: actual browser -> original image -> Agent -> review -> reload, original answer and coaching JSON retained; provider response synthetic')
      }
      t.diagnostic(`${theme} ${width}px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence ${evidence}`)
    }
    for (const [width, theme] of ([[390, 'garden'], [1440, 'smart-blue']] as const).filter(([width]) => !desktopOnly || width >= 769)) {
      currentWidth = width; sample = `exit-flow-${width}`
      await setTheme(theme); await page.setViewport({ width, height: 900, hasTouch: width < 769 })
      await page.goto(`${base}/student/photo-study?mode=collect`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await uploadPages([imageFile]); await click('识别全部题目')
      await page.waitForSelector('.question-preview')
      const batchId = new URL(page.url()).searchParams.get('batch')!
      const photoUrl = page.url()
      const recognized = await call(`photo-study/batches/${batchId}`)
      assert.equal(recognized.candidates.length, 3)
      if (width < 769) await click(null, '.candidate-card:nth-child(2) .candidate-title')
      else await click('下一题')
      await page.click('.candidate-card.active .candidate-top input[type=checkbox]')
      await page.waitForFunction(() => document.querySelector('.collection-primary')?.textContent?.includes('3道') && !(document.querySelector('.collection-primary') as HTMLButtonElement).disabled)
      await click('收录已选题目（3道）')
      await page.waitForSelector('[aria-label="收录结果"]')
      await page.waitForFunction(() => document.querySelector('.collection-result h2')?.textContent?.includes('2题'))
      const partial = await call(`photo-study/batches/${batchId}`)
      assert.equal(partial.status, 'draft')
      assert.equal(partial.candidates[0].status, 'collected')
      assert.equal(partial.candidates[1].status, 'collected')
      assert.notEqual(partial.candidates[2].status, 'collected')
      assert.equal(partial.candidates[2].selected, true)
      const wrong = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: partial.candidates[0].wrongQuestionId } })
      const saved = await prisma.photoSavedQuestion.findUniqueOrThrow({ where: { candidateId: partial.candidates[1].id } })
      const formalCandidates = await prisma.photoStudyCandidate.findMany({ where: { id: { in: partial.candidates.slice(0, 2).map((item: any) => item.id) } }, orderBy: { id: 'asc' } })
      assert.match(await page.$eval('[aria-label="收录结果"]', (node: Element) => node.textContent), /已有相同题目/)
      await page.screenshot({ path: join(evidence, `exit-partial-${width}.png`), fullPage: true })
      const skipped = page.waitForResponse((response: any) => response.request().method() === 'PATCH' && new URL(response.url()).pathname.endsWith(`/candidates/${partial.candidates[2].id}`) && response.status() === 200)
      await click('跳过此题'); await skipped
      await page.waitForSelector('[data-testid="photo-pause-collection"]:not(:disabled)')
      const pausedBatch = await call(`photo-study/batches/${batchId}`)
      assert.equal(pausedBatch.candidates[2].selected, false)
      // After explicitly skipping the duplicate, both result pages have the same
      // content. A short real viewport keeps the restored page scrollable.
      await page.setViewport({ width, height: 200, hasTouch: width < 769 })
      await page.$eval('[data-testid="photo-pause-collection"]', (node: HTMLElement) => node.scrollIntoView({ block: 'center' }))
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
      const pausedPosition = await page.$eval('.content-body', (node: HTMLElement) => Math.round(node.scrollTop))
      assert.ok(pausedPosition > 0, 'pause must exercise a real nonzero viewport position')
      const expectedPosition = { selectedCandidateId: partial.candidates[2].id, pageId: partial.pages[0].id, filter: 'all', scrollTop: pausedPosition }
      const assertRestoredPosition = async (phase: string, savedTop: number) => {
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
        await page.waitForFunction((top: number) => { const node = document.querySelector('.content-body')!; return node.scrollHeight > node.clientHeight && node.scrollHeight - node.clientHeight >= top && Math.abs(node.scrollTop - top) <= 1 }, {}, savedTop)
        const position = await page.$eval('.content-body', (node: HTMLElement) => ({ actualScroll: node.scrollTop, scrollHeight: node.scrollHeight, clientHeight: node.clientHeight, maxScroll: Math.max(0, node.scrollHeight - node.clientHeight) }))
        assert.ok(savedTop > 0 && position.maxScroll >= savedTop)
        assert.ok(Math.abs(position.actualScroll - savedTop) <= 1)
        t.diagnostic(`exit position ${width}px ${phase}: saved=${savedTop}, actual=${position.actualScroll}, max=${position.maxScroll}, height=${position.scrollHeight}/${position.clientHeight}; duplicate explicitly skipped before saving, restored page remains scrollable`)
      }
      const beforePause = writes.length
      await click(null, '[data-testid="photo-pause-collection"]')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      assert.equal(writes.slice(beforePause).some(item => /\/(collect|save-to-book|complete-selection)$/.test(item.path)), false)
      assert.deepEqual((await call(`photo-study/batches/${batchId}`)).viewState, expectedPosition)
      await page.goto(photoUrl, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('[aria-label="收录结果"]')
      await assertRestoredPosition('reopen', pausedPosition)
      const beforeRefresh = await call(`photo-study/batches/${batchId}`)
      assert.deepEqual(beforeRefresh.viewState, expectedPosition)
      t.diagnostic(`exit position ${width}px: authoritative saved view read; starting full document refresh`)
      const restored = await reload(batchId)
      await page.waitForSelector('[aria-label="收录结果"]')
      assert.equal(restored.status, 'draft')
      assert.deepEqual(restored.candidates.map((item: any) => [item.id, item.status, item.selected, item.card]), pausedBatch.candidates.map((item: any) => [item.id, item.status, item.selected, item.card]))
      assert.deepEqual(restored.viewState, expectedPosition)
      await assertRestoredPosition('full-refresh', pausedPosition)
      await page.screenshot({ path: join(evidence, `exit-restored-${width}.png`), fullPage: true })
      await page.setViewport({ width, height: 900, hasTouch: width < 769 })
      await click(null, '[data-testid="photo-end-collection"]')
      await page.waitForSelector('[aria-label="结束本次收录"]')
      await page.click('[aria-label="结束本次收录"] .el-dialog__footer button:first-of-type')
      await page.waitForSelector('[aria-label="结束本次收录"]', { hidden: true })
      assert.equal((await call(`photo-study/batches/${batchId}`)).status, 'draft')
      await click(null, '[data-testid="photo-end-collection"]')
      await click(null, '[data-testid="photo-confirm-end-collection"]')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      const completed = await call(`photo-study/batches/${batchId}`)
      assert.equal(completed.status, 'completed')
      assert.equal(completed.candidates[2].selected, false)
      assert.equal(completed.candidates[2].review.decision, 'excluded')
      assert.equal(completed.candidates[2].wrongQuestionId, null)
      assert.equal(completed.candidates[2].savedQuestionId, null)
      assert.deepEqual(await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } }), wrong)
      assert.deepEqual(await prisma.photoSavedQuestion.findUniqueOrThrow({ where: { candidateId: saved.candidateId } }), saved)
      assert.deepEqual(await prisma.photoStudyCandidate.findMany({ where: { id: { in: formalCandidates.map(item => item.id) } }, orderBy: { id: 'asc' } }), formalCandidates)
      const command = writes.find(item => item.path.endsWith(`/batches/${batchId}/complete-selection`) && item.body.discardRemaining === true)!
      assert.ok(command)
      assert.equal((await call(command.path.replace('/api/student/', ''), 'POST', command.body)).status, 'completed')
      const differentIntent = await request(command.path.replace('/api/student/', ''), 'POST', { ...command.body, discardRemaining: false })
      assert.equal(differentIntent.status, 409); assert.match(await differentIntent.text(), /请求编号已用于其他内容/)
      await page.goto(photoUrl, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('[aria-label="整理已完成"]')
      assert.equal((await reload(batchId)).status, 'completed')
      await page.screenshot({ path: join(evidence, `exit-ended-${width}.png`), fullPage: true })
      const wrongCoach = await call(`wrong-questions/${wrong.id}/coaching`)
      assert.equal(wrongCoach.wrongQuestionId, wrong.id)
      const favorite = completed.candidates[1]
      const coach = await call(`photo-study/candidates/${favorite.id}/teacher`, 'POST', { expectedRevision: favorite.revision, expectedBatchRevision: completed.revision, requestId: randomUUID() })
      assert.ok(coach.sessionId); assert.equal(coach.wrongQuestionId, null)
      assert.equal(await prisma.photoSavedQuestion.count({ where: { candidateId: saved.candidateId } }), 1)
      assert.equal(await prisma.wrongQuestion.count({ where: { id: wrong.id } }), 1)
      t.diagnostic(`exit flow ${width}px ${theme}: actual partial wrong/favorite collection and duplicate failure, pause/reopen/full refresh with exact candidate/page/filter/nonzero scroll ${pausedPosition}, cancel/confirm ending, replay and different-intent rejection, unchanged formal records and both coaching entries passed`)
    }
    {
      let unrecognized = await call('photo-study/batches', 'POST', { mode: 'collect', collectionStyle: 'batch', requestId: randomUUID() })
      const form = new FormData(); form.append('file', new Blob([new Uint8Array(image)], { type: 'image/png' }), 'unrecognized.png'); form.append('requestId', randomUUID())
      const uploaded = await fetch(`${base}/api/student/photo-study/batches/${unrecognized.id}/pages`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form })
      assert.equal(uploaded.status, 201); unrecognized = (await uploaded.json() as any).data
      unrecognized = await call(`photo-study/batches/${unrecognized.id}/acquisition`, 'POST', { action: 'end', expectedRevision: unrecognized.revision, requestId: randomUUID() })
      assert.equal(unrecognized.candidates.length, 0); assert.equal(unrecognized.pages.length, 1)
      const endpoint = `photo-study/batches/${unrecognized.id}/complete-selection`
      const command = { expectedRevision: unrecognized.revision, requestId: randomUUID(), discardRemaining: true }
      const foreign = await request(endpoint, 'POST', command, outsiderToken)
      assert.equal(foreign.status, 404); assert.match(await foreign.text(), /不存在/)
      const stale = await request(endpoint, 'POST', { ...command, expectedRevision: unrecognized.revision + 1, requestId: randomUUID() })
      assert.equal(stale.status, 409); assert.match(await stale.text(), /内容已更新/)
      const malformed = await request(endpoint, 'POST', { ...command, requestId: randomUUID(), discardRemaining: 'true' })
      assert.equal(malformed.status, 400); assert.match(await malformed.text(), /完成请求无效/)
      const running = { version: 1, runId: randomUUID(), requestId: randomUUID(), status: 'running', deadlineAt: new Date(Date.now() + 30_000).toISOString(), batchRevision: unrecognized.revision, message: null }
      await prisma.photoStudyPage.update({ where: { id: unrecognized.pages[0].id }, data: { agentState: running } })
      const active = await request(endpoint, 'POST', { ...command, requestId: randomUUID() })
      assert.equal(active.status, 409); assert.match(await active.text(), /逐题核对/)
      const refused = await call(`photo-study/batches/${unrecognized.id}`)
      assert.equal(refused.status, 'draft'); assert.equal(refused.revision, unrecognized.revision); assert.equal(refused.candidates.length, 0)
      await prisma.photoStudyPage.update({ where: { id: unrecognized.pages[0].id }, data: { agentState: { ...running, status: 'failed', message: '合成未识别页面' } } })
      const ended = await call(endpoint, 'POST', command)
      assert.equal(ended.status, 'completed'); assert.equal(ended.candidates.length, 0); assert.equal(ended.pages.length, 1)
      assert.deepEqual(await call(endpoint, 'POST', command), ended)
      t.diagnostic('explicit finish HTTP boundary: foreign actor 404, stale revision 409, malformed boolean 400, active page recognition 409, unrecognized page completion and exact replay passed')
    }
    {
      sample = 'compact-choice'; currentWidth = 1440
      await setTheme('garden'); await page.setViewport({ width: 1440, height: 650 })
      await page.goto(`${base}/student/photo-study?mode=collect`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await uploadPages([imageFile]); await click('识别全部题目')
      await page.waitForSelector('.question-preview')
      const batchId = new URL(page.url()).searchParams.get('batch')!
      const recognized = await reload(batchId)
      await page.waitForSelector('.collection-primary:not(:disabled)')
      const preview = await page.$eval('.question-preview', (node: Element) => node.textContent)
      for (const n of [1, 2, 3, 4]) assert.equal(preview.split(`合成结论 ${n}`).length - 1, 1)
      await page.setViewport({ width: 1440, height: 200 })
      await page.waitForFunction(() => { const node = document.querySelector('.content-body')!; return node.scrollHeight > node.clientHeight })
      const blocked = new Promise<void>((resolve, reject) => { const timer = setTimeout(() => reject(new Error('position save did not reach the actual HTTP middleware')), 12_000); pausePresentation = () => { clearTimeout(timer); resolve() } })
      const backgroundScrollTop = await page.$eval('.content-body', (node: Element) => { node.scrollTop = 100; node.dispatchEvent(new Event('scroll')); return node.scrollTop })
      assert.ok(backgroundScrollTop > 0, 'background save must capture a position different from the collection click')
      await blocked
      assert.equal(await page.$eval('.collection-primary', (node: HTMLButtonElement) => node.disabled), false)
      await page.screenshot({ path: join(evidence, 'compact-choice-background-save.png'), fullPage: true })
      const before = writes.length
      const beforeCollect = await prisma.wrongQuestion.count({ where: { userId: user.id } })
      const cdp = await page.createCDPSession()
      await cdp.send('Fetch.enable', { patterns: [{ urlPattern: `*/batches/${batchId}/presentation`, requestStage: 'Response' }] })
      const dropped = new Promise<number>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('collection did not save the latest position')), 12_000)
        cdp.on('Fetch.requestPaused', async (event: any) => {
          try {
            if (JSON.parse(event.request.postData || '{}').viewState?.scrollTop !== 0) {
              await cdp.send('Fetch.continueRequest', { requestId: event.requestId })
              return
            }
            await cdp.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'Failed' })
            clearTimeout(timer)
            resolve(event.responseStatusCode)
          } catch (error) { clearTimeout(timer); reject(error) }
        })
      })
      await page.$eval('.content-body', (node: Element) => {
        node.scrollTop = 0
        node.dispatchEvent(new Event('scroll'))
        node.querySelector<HTMLButtonElement>('.collection-primary')!.click()
      })
      assert.equal(writes.slice(before).some(item => /\/(collect|review)$/.test(item.path)), false)
      const firstWrite = page.waitForResponse((item: any) => /\/(review|collect)$/.test(new URL(item.url()).pathname))
      resumePresentation!(); resumePresentation = null
      assert.equal(await dropped, 200, 'the server saved the position before the browser lost the response')
      await cdp.detach()
      const persistedPosition = await call(`photo-study/batches/${batchId}`)
      assert.ok(persistedPosition.revision > recognized.revision)
      assert.equal(persistedPosition.viewState.scrollTop, 0)
      assert.equal((await firstWrite).status(), 200, 'the first collection click uses the latest position revision after response loss')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      const completed = await call(`photo-study/batches/${batchId}`)
      assert.equal(completed.status, 'completed')
      assert.equal(completed.candidates[0].card.title, recognized.candidates[0].card.title)
      assert.equal(completed.candidates[0].review.current.correctAnswer, 'ACD')
      const saved = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: completed.candidates[0].wrongQuestionId } })
      assert.equal(saved.correctAnswer, 'ACD')
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), beforeCollect + 1)
      const collection = writes.slice(before).find(item => item.path.endsWith('/collect'))!
      const replay = await call(collection.path.replace('/api/student/', ''), 'POST', collection.body)
      assert.equal(replay[0].wrongQuestionId, saved.id)
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), beforeCollect + 1)
      const collectionCount = writes.filter(item => item.path.endsWith('/collect')).length
      await page.goto(`${base}/student/photo-study?mode=collect&batch=${batchId}`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('[aria-label="整理已完成"]')
      const restored = await reload(batchId)
      await page.waitForSelector('[aria-label="整理已完成"]')
      assert.equal(restored.status, 'completed')
      assert.equal(restored.candidates[0].review.current.correctAnswer, 'ACD')
      assert.equal(restored.candidates[0].card.title, recognized.candidates[0].card.title)
      assert.equal(writes.filter(item => item.path.endsWith('/collect')).length, collectionCount)
      assert.deepEqual(await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: saved.id } }), saved)
      t.diagnostic('compact ACD: position save committed before its response was dropped; first collection click succeeded, exact replay kept one row, refresh read back the same record')
    }
    // Mixed pages exercise the real failed Agent -> manual rectangle -> legacy
    // recognition/collection path before resolving the remaining whole-page cards.
    {
      currentWidth = desktopOnly ? 1440 : 390; sample = 'mixed-fallback'; mixedPageCalls = 0
      await setTheme('garden')
      await page.setViewport({ width: currentWidth, height: 900, hasTouch: !desktopOnly })
      const beforeWrites = writes.length
      await page.goto(`${base}/student/photo-study?mode=collect`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await uploadPages([imageFile, secondImageFile])
      const batchId = new URL(page.url()).searchParams.get('batch')!
      const uploaded = await call(`photo-study/batches/${batchId}`)
      const secondPageFinished = page.waitForResponse((response: any) => response.request().method() === 'POST' && new URL(response.url()).pathname === `/api/student/photo-study/pages/${uploaded.pages[1].id}/transcribe` && response.status() === 200)
      await page.click('.capture-recognize')
      await secondPageFinished
      await page.waitForFunction(() => document.querySelectorAll('.page-switch button').length === 2 && !!document.querySelector('[aria-label="整页识别未完成"]'))
      const failed = await call(`photo-study/batches/${batchId}`)
      assert.equal(failed.pages[0].agent.status, 'ready'); assert.equal(failed.pages[1].agent.status, 'uncertain')
      assert.equal(failed.candidates.length, 2); assert.equal(failed.candidates.every((item: any) => item.source.kind === 'whole_page'), true)
      await click(null, '.page-switch button:last-child')
      await click('人工框选题目')
      await page.waitForSelector('.region-box.active:not(:disabled)')
      const handle = await page.$('.gesture-handle.resize'); await handle!.evaluate((node: Element) => node.scrollIntoView({ block: 'center' })); const bounds = await handle!.boundingBox()
      assert.ok(bounds)
      const savedRegion = page.waitForResponse((response: any) => response.request().method() === 'PATCH' && response.url().includes('/candidates/') && response.status() === 200)
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2); await page.mouse.down(); await page.mouse.move(bounds.x + bounds.width / 2 - 25, bounds.y + bounds.height / 2 - 25, { steps: 5 }); await page.mouse.up(); await savedRegion
      const framed = await call(`photo-study/batches/${batchId}`), manual = framed.candidates.find((item: any) => !item.source)
      assert.ok(manual); assert.equal(manual.regions[0].pageId, failed.pages[1].id)
      assert.ok(manual.regions[0].rect.width < failed.pages[1].width, 'real drag must save the chosen region')
      const beforeManualSource = sourceCalls
      await click(null, '.candidate-detail > .card-actions:last-child button')
      await page.waitForSelector('.collection-primary:not(:disabled)')
      const recognized = await call(`photo-study/batches/${batchId}`), readyManual = recognized.candidates.find((item: any) => item.id === manual.id)
      assert.equal(sourceCalls, beforeManualSource + 1, 'manual rectangle recovery uses the verified single-source Agent')
      const solved = await call(`photo-study/candidates/${manual.id}/solve`, 'POST', { expectedRevision: readyManual.revision, requestId: randomUUID() })
      assert.equal(solved.answer, '2'); assert.equal(solved.explanation, '1 加 1 得 2。')
      assert.equal((await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: manual.id } })).wrongQuestionId, null, 'legacy solve must not collect the manually selected question')
      await click('收录已选题目（1道）')
      await page.waitForSelector('[aria-label="收录结果"]')
      assert.equal((await call(`photo-study/batches/${batchId}`)).status, 'draft')
      await click(null, '[data-testid="photo-end-collection"]')
      await click(null, '[data-testid="photo-confirm-end-collection"]')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      const completed = await call(`photo-study/batches/${batchId}`)
      assert.equal(completed.status, 'completed'); assert.equal(completed.pages[1].agent.status, 'uncertain')
      assert.equal(completed.candidates.filter((item: any) => item.wrongQuestionId).length, 1)
      assert.deepEqual(completed.candidates.filter((item: any) => item.source).map((item: any) => item.review.decision), ['excluded', 'excluded'])
      assert.equal(writes.slice(beforeWrites).filter(item => item.path.endsWith('/collect')).length, 1)
      assert.equal(writes.slice(beforeWrites).some(item => item.path.endsWith('/locate')), false)
      t.diagnostic('mixed ready/uncertain pages: real manual rectangle, recognition, collection, final correct/excluded review, completion and refresh passed')
    }
    // Direct HTTP commands to the same real controllers demonstrate that the
    // browser controls are not the only protection against implicit collection.
    {
      sample = 'controller-review-guards'
      const beforeFormal = await prisma.wrongQuestion.count({ where: { userId: user.id } })
      let guarded = await call('photo-study/batches', 'POST', { mode: 'collect', targetNotebookId: null, requestId: randomUUID() })
      const form = new FormData(); form.append('requestId', randomUUID()); form.append('file', new Blob([Uint8Array.from(image)], { type: 'image/png' }), 'guard-page.png')
      const uploaded = await fetch(`${base}/api/student/photo-study/batches/${guarded.id}/pages`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form })
      assert.equal(uploaded.status, 201); guarded = (await uploaded.json() as any).data
      guarded = await call(`photo-study/batches/${guarded.id}/acquisition`, 'POST', { action: 'end', expectedRevision: guarded.revision, requestId: randomUUID() })
      guarded = await call(`photo-study/pages/${guarded.pages[0].id}/transcribe`, 'POST', { expectedBatchRevision: guarded.revision, requestId: randomUUID() })
      const collectUnconfirmed = async (view: any) => {
        const item = view.candidates[0]
        const result = await call(`photo-study/batches/${view.id}/collect`, 'POST', { expectedBatchRevision: view.revision, targetNotebookId: null, candidates: [{ id: item.id, expectedRevision: item.revision }], requestId: randomUUID() })
        assert.equal(result[0].wrongQuestionId, null); assert.equal(result[0].error, '请先核对完整题面和结构后再收录')
        assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), beforeFormal)
      }
      await collectUnconfirmed(guarded)
      let item = guarded.candidates[0]
      guarded = await call(`photo-study/candidates/${item.id}/review`, 'POST', { expectedRevision: item.revision, expectedBatchRevision: guarded.revision, requestId: randomUUID(), card: item.card, assessment: item.review.current, decision: 'collect' })
      item = guarded.candidates[0]; assert.equal(item.review.decision, 'collect')
      guarded = await call(`photo-study/batches/${guarded.id}/candidates/${item.id}`, 'PATCH', { expectedRevision: item.revision, requestId: randomUUID(), patch: { card: { ...item.card, userAnswer: '5' } } })
      assert.equal(guarded.candidates[0].review.decision, 'pending'); assert.equal(guarded.candidates[0].verification, null); assert.equal(guarded.candidates[0].selected, false)
      // Even an explicit selection cannot revive the invalidated human confirmation.
      guarded = await call(`photo-study/batches/${guarded.id}/candidates/${item.id}`, 'PATCH', { expectedRevision: guarded.candidates[0].revision, requestId: randomUUID(), patch: { selected: true } })
      await collectUnconfirmed(guarded)
      t.diagnostic('real Controller collection guards: unreviewed and edited-after-review commands rejected with no formal wrong-question writes')
    }
    // Exercise duplicate rejection at the authenticated HTTP boundary as well
    // as the transaction owner: different batches/books/answers cannot bypass it.
    {
      sample = 'http-duplicate-guards'
      const startCount = await prisma.wrongQuestion.count({ where: { userId: user.id } })
      const bookA = await call('wrong-question-notebooks', 'POST', { name: 'HTTP 原错题本' })
      const bookB = await call('wrong-question-notebooks', 'POST', { name: 'HTTP 新错题本' })
      const title = `HTTP 查重 ${randomUUID()}：选择 1+1 的结果`
      const options = [{ label: 'A', content: '2' }, { label: 'B', content: '3' }]
      const prepare = async (targetNotebookId: number, cardPatch: Record<string, unknown> = {}, correctAnswer = 'A') => {
        let view = await call('photo-study/batches', 'POST', { mode: 'collect', targetNotebookId, requestId: randomUUID() })
        const form = new FormData(); form.append('requestId', randomUUID()); form.append('file', new Blob([Uint8Array.from(image)], { type: 'image/png' }), 'duplicate-page.png')
        const uploaded = await fetch(`${base}/api/student/photo-study/batches/${view.id}/pages`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form })
        assert.equal(uploaded.status, 201); view = (await uploaded.json() as any).data
        view = await call(`photo-study/batches/${view.id}/acquisition`, 'POST', { action: 'end', expectedRevision: view.revision, requestId: randomUUID() })
        view = await call(`photo-study/pages/${view.pages[0].id}/transcribe`, 'POST', { expectedBatchRevision: view.revision, requestId: randomUUID() })
        const item = view.candidates[0]
        return call(`photo-study/candidates/${item.id}/review`, 'POST', { expectedRevision: item.revision, expectedBatchRevision: view.revision, requestId: randomUUID(), card: { ...item.card, title, type: 'single_choice', options, userAnswer: 'B', ...cardPatch }, assessment: { verdict: 'wrong', correctAnswer, analysis: '人工核对，保留当前作答和参考答案。' }, decision: 'collect' })
      }
      const collect = async (view: any) => {
        const item = view.candidates[0]
        const response = await request(`photo-study/batches/${view.id}/collect`, 'POST', { expectedBatchRevision: view.revision, targetNotebookId: view.targetNotebookId, candidates: [{ id: item.id, expectedRevision: item.revision }], requestId: randomUUID() })
        assert.equal(response.status, 200)
        const result = (await response.json() as any).data
        t.diagnostic(JSON.stringify({ boundary: 'real-http-duplicate', status: response.status, batchId: view.id, targetNotebookId: view.targetNotebookId, result }))
        return result[0]
      }
      const first = await prepare(bookA.id), accepted = await collect(first)
      assert.equal(accepted.error, null); assert.ok(accepted.wrongQuestionId)
      const original = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: accepted.wrongQuestionId } })
      let duplicate = await prepare(bookB.id, { userAnswer: 'A' }, 'B')
      const before = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: duplicate.candidates[0].id } })
      const rejected = await collect(duplicate)
      assert.equal(rejected.wrongQuestionId, null); assert.match(rejected.error, /已有相同题目/)
      assert.deepEqual(await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: original.id } }), original)
      assert.deepEqual(await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: before.id } }), before)
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), startCount + 1)
      const restored = await call(`photo-study/batches/${duplicate.id}`)
      assert.equal(restored.revision, duplicate.revision); assert.equal(restored.status, 'draft'); assert.equal(restored.candidates[0].review.decision, 'collect')
      const incomplete = await request(`photo-study/batches/${duplicate.id}/complete`, 'POST', { expectedRevision: duplicate.revision, requestId: randomUUID() })
      assert.equal(incomplete.status, 409); assert.match(await incomplete.text(), /逐题核对/)
      for (const id of duplicate.candidates.map((item: any) => item.id)) {
        const item = duplicate.candidates.find((item: any) => item.id === id)
        duplicate = await call(`photo-study/candidates/${id}/review`, 'POST', { expectedRevision: item.revision, expectedBatchRevision: duplicate.revision, requestId: randomUUID(), card: item.card, assessment: item.review.current, decision: 'excluded' })
      }
      await call(`photo-study/batches/${duplicate.id}/complete`, 'POST', { expectedRevision: duplicate.revision, requestId: randomUUID() })
      assert.equal((await call(`photo-study/batches/${duplicate.id}`)).status, 'completed')
      for (const patch of [{ title: title.replace('1+1', '1-1') }, { options: [{ label: 'A', content: '2' }, { label: 'B', content: '-3' }] }]) {
        assert.equal((await collect(await prepare(bookB.id, patch))).error, null, 'HTTP keeps distinct symbols and options separate')
      }
      const concurrentTitle = `${title} 并发样例`
      const concurrent = [await prepare(bookA.id, { title: concurrentTitle }), await prepare(bookB.id, { title: concurrentTitle })]
      const results = await Promise.all(concurrent.map(collect))
      assert.equal(results.filter(result => result.wrongQuestionId).length, 1)
      const failed = results.findIndex(result => result.error !== null)
      assert.match(results[failed].error, /已有相同题目/)
      assert.equal((await call(`photo-study/batches/${concurrent[failed].id}`)).candidates[0].wrongQuestionId, null)
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), startCount + 4)
      assert.deepEqual(await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: original.id } }), original)
      const asFavorite = async (view: any) => {
        const item = view.candidates[0]
        return call(`photo-study/candidates/${item.id}/review`, 'POST', { expectedRevision: item.revision, expectedBatchRevision: view.revision, requestId: randomUUID(), card: { ...item.card, userAnswer: 'A' }, assessment: { verdict: 'correct', correctAnswer: 'A', analysis: '核对后选择正确。' }, decision: 'pending' })
      }
      const existingWrong = await asFavorite(await prepare(bookB.id))
      const blockedFavorite = await request(`photo-study/candidates/${existingWrong.candidates[0].id}/save-to-book`, 'POST', { expectedRevision: existingWrong.candidates[0].revision, expectedBatchRevision: existingWrong.revision, requestId: randomUUID() })
      assert.equal(blockedFavorite.status, 409)
      const favoriteTitle = `${title} 收藏去重`
      const favorite = await asFavorite(await prepare(bookA.id, { title: favoriteTitle }))
      const favoriteItem = favorite.candidates[0]
      await call(`photo-study/candidates/${favoriteItem.id}/save-to-book`, 'POST', { expectedRevision: favoriteItem.revision, expectedBatchRevision: favorite.revision, requestId: randomUUID() })
      const duplicateWrong = await collect(await prepare(bookB.id, { title: favoriteTitle }))
      assert.equal(duplicateWrong.wrongQuestionId, null); assert.match(duplicateWrong.error, /已有相同题目/)
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), startCount + 4)
      const racingTitle = `${title} 收藏错题并发`
      const racingFavorite = await asFavorite(await prepare(bookA.id, { title: racingTitle }))
      const racingWrong = await prepare(bookB.id, { title: racingTitle })
      const racingItem = racingFavorite.candidates[0]
      const race = await Promise.all([request(`photo-study/candidates/${racingItem.id}/save-to-book`, 'POST', { expectedRevision: racingItem.revision, expectedBatchRevision: racingFavorite.revision, requestId: randomUUID() }), collect(racingWrong)])
      assert.equal(Number(race[0].status === 200) + Number(!!race[1].wrongQuestionId), 1)
      const raceSaved = await prisma.photoSavedQuestion.count({ where: { candidateId: racingItem.id } })
      assert.equal(raceSaved + Number(!!(await call(`photo-study/batches/${racingWrong.id}`)).candidates[0].wrongQuestionId), 1)
      t.diagnostic('real HTTP duplicate verification: cross-batch/book and changed answers rejected; original/candidate unchanged; explicit exclusion completes; changed symbols/options remain distinct; concurrent requests create exactly one record; PostgreSQL and GET projections read back')
    }
    assert.deepEqual(errors, [])
  } catch (error) {
    // This dedicated local database and browser contain synthetic test material.
    // Keep only endpoint/status/projection evidence: never headers, cookies or tokens.
    await Promise.race([Promise.allSettled(responseReads), new Promise(resolve => setTimeout(resolve, 1_000))])
    const failure: Record<string, unknown> = { width: currentWidth, theme: currentTheme, pageCalls, errors, transport }
    if (page && !page.isClosed()) {
      try {
        failure.path = new URL(page.url()).pathname
        failure.pageText = await page.evaluate(() => document.body.innerText.slice(0, 12_000))
        failure.clicks = await page.evaluate(() => (window as any).__photoTestClicks)
        await page.screenshot({ path: join(evidence, `failed-${currentTheme}-${currentWidth ?? 'setup'}.png`), fullPage: true })
      } catch { failure.pageEvidence = 'unavailable' }
    }
    await writeFile(join(evidence, 'failure.json'), JSON.stringify(failure, null, 2))
    t.diagnostic(JSON.stringify(failure))
    throw error
  } finally {
    ;(resumePresentation as (() => void) | null)?.(); resumePresentation = null
    if (browser) await browser.close()
    await refs.onModuleDestroy(); await app.close(); await prisma.$disconnect(); await rm(temporary, { recursive: true, force: true })
  }
})
