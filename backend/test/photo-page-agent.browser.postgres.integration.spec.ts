import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, writeFile, rm, access } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { Controller, Get, Module, Req } from '@nestjs/common'
import { APP_GUARD, APP_INTERCEPTOR, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import express = require('express')
import sharp = require('sharp')
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { AiModelsService } from '../src/ai-models/ai-models.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from '../src/student/student-wrong-question-legacy-book'
import { STUDENT_WRONG_QUESTION_LEGACY_MASTERY, PrismaStudentWrongQuestionLegacyMastery, createPrismaLegacyMasteryStore } from '../src/student/student-wrong-question-legacy-mastery'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoReferenceService } from '../src/student/photo-study/photo-reference.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { PhotoPageAgentService } from '../src/student/photo-study/photo-page-agent.service'
import { photoSse, syntheticPhotoModel, syntheticPhotoProbeFetcher } from './fixtures/photo-agent-official'

const database = process.env.PHOTO_AGENT_BROWSER_DATABASE_URL

test('whole-page intake on five widths: real browser upload, verified model tools, correction, reload, review, collect and original image', { skip: !database, timeout: 240_000 }, async t => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  assert.match(new URL(database!).pathname, /test/)
  process.env.JWT_SECRET ||= 'synthetic-photo-agent-browser-secret'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  const temporary = await mkdtemp(join(tmpdir(), 'photo-page-agent-browser-'))
  const evidence = process.env.CORE_CI_ARTIFACTS ? join(process.env.CORE_CI_ARTIFACTS, 'photo-page-agent') : temporary
  await mkdir(evidence, { recursive: true })
  const synthetic = syntheticPhotoModel(), adapters = new AdapterRegistry(), probe = syntheticPhotoProbeFetcher()
  let pageCalls = 0, sample = ''
  // The only synthetic dependency is the remote model HTTP response. Its official
  // adapter, administrator capability probe and Agent Runner remain real.
  const fetcher: typeof probe.fetcher = async (destination, options) => {
    const body = JSON.parse(String(options?.body))
    if (body.tools?.some((tool: any) => tool.function.name === 'agent_probe_echo')) return probe.fetcher(destination, options)
    if (!body.tools?.some((tool: any) => tool.function.name === 'propose_page_questions')) {
      // The existing coach opens its guide automatically. Keep that external
      // model reply synthetic while exercising its real controller and store.
      const content = '请先对照左侧原题图片核对题目和原作答。计算 1 加 1 得 2，再比较原作答。'
      return body.stream ? photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }] }]) : Response.json({ model: 'deepseek-flash-reported', choices: [{ message: { content }, finish_reason: 'stop' }] })
    }
    pageCalls++
    assert.equal(body.stream, true)
    assert.ok(body.messages.some((message: any) => Array.isArray(message.content) && message.content.some((part: any) => part.type === 'image_url')))
    const questions = ['wrong', 'correct', 'pending'].map((verdict, index) => ({ questionKey: `q${index + 1}`, questionNo: String(index + 1), card: { title: `${sample} 第 ${index + 1} 题：计算 $1+1$。`, type: 'fill_blank', subject: '数学', options: [], userAnswer: verdict === 'pending' ? '' : verdict === 'correct' ? '2' : '3' }, assessment: { verdict, correctAnswer: '2', analysis: '1 加 1 得 2。' }, answerStatus: verdict === 'pending' ? 'blank' : 'readable', complete: true, missing: [] }))
    return photoSse([{ model: 'deepseek-flash-reported', choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `page-call-${pageCalls}`, type: 'function', function: { name: 'propose_page_questions', arguments: JSON.stringify({ questions }) } }] }, finish_reason: 'tool_calls' }] }])
  }
  const ai = new StudentWrongQuestionAiAnalysisService(prisma, adapters, {} as any, ChatGatewayRouting.disabled(), fetcher)
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const owner = createPrismaPhotoCollectionOwner(prisma), refs = new PhotoReferenceService(prisma, ai)
  const uploads = new StudentUploadedWrongQuestionService(prisma, ai)
  const photos = new PhotoStudyService(prisma, notebooks, owner, uploads, refs)
  @Controller('auth') class FixtureAuth {
    @Get('me') me(@Req() req: any) { return { id: req.user.id, activeRole: req.user.activeRole, availableRoles: req.user.roles, roles: req.user.roles, permissions: [] } }
  }
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [FixtureAuth, PhotoStudyController, StudentNotebooksController, StudentWrongQuestionBookController, StudentUploadedWrongQuestionController], providers: [
    JwtStrategy, { provide: 'PRISMA', useValue: prisma }, { provide: PhotoStudyService, useValue: photos }, { provide: StudentNotebooksService, useValue: notebooks },
    { provide: PhotoRecognitionService, useValue: new PhotoRecognitionService(prisma, ai, photos, refs) },
    { provide: PhotoCollectionService, useValue: new PhotoCollectionService(prisma, ai, owner, refs) },
    { provide: PhotoPageAgentService, useValue: new PhotoPageAgentService(prisma, ai, photos, refs) },
    { provide: StudentUploadedWrongQuestionService, useValue: uploads },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore(prisma)) },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard }, { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ] }) class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: ['error'] })
  let browser: any, page: any, currentWidth: number | undefined
  const transport: Array<Record<string, unknown>> = [], responseReads: Promise<void>[] = []
  const errors: string[] = []
  try {
    const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
    const user = await prisma.user.create({ data: { username: `photo-browser-${randomUUID()}`, password: 'synthetic-unused', name: '拍题合成学生', roles: { create: { roleId: role.id } } } })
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
    const request = (path: string, method = 'GET', body?: unknown) => fetch(`${base}/api/student/${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
    const call = async (path: string, method = 'GET', body?: unknown) => { const response = await request(path, method, body); assert.ok(response.ok, `${path}: ${response.status} ${await response.clone().text()}`); return (await response.json() as any).data }
    const image = await sharp({ create: { width: 100, height: 140, channels: 3, background: 'white' } }).png().toBuffer()
    const imageFile = join(temporary, 'synthetic-page.png'); await writeFile(imageFile, image)
    const puppeteer = require('../../frontend/node_modules/puppeteer-core')
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    page = await browser.newPage(); page.setDefaultTimeout(12_000)
    await page.evaluateOnNewDocument((value: string, origin: string) => {
      if (window !== window.top || location.origin !== origin) return
      localStorage.setItem('xy-token', value); localStorage.setItem('xy-role', 'student')
      ;(window as any).__photoTestClicks = []
      document.addEventListener('click', event => { const element = event.target as Element; (window as any).__photoTestClicks.push({ tag: element.tagName, button: element.closest('button')?.textContent?.trim().slice(0, 100) || null }) }, true)
    }, token, new URL(base).origin)
    const writes: Array<{ path: string; body: any }> = []
    page.on('pageerror', (error: Error) => errors.push(error.message))
    page.on('request', (request: any) => { const path = new URL(request.url()).pathname; if (request.method() === 'POST' && /\/(collect|review|transcribe|locate|recognize|verify)$/.test(path)) writes.push({ path, body: JSON.parse(request.postData() || '{}') }) })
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
        if (position.top >= position.min && position.bottom <= position.max && position.hit) { await page.mouse.click(position.x, position.y); return }
        await page.mouse.move(200, 250); await page.mouse.wheel({ deltaY: position.bottom > position.max ? 160 : -160 }); await new Promise(resolve => setTimeout(resolve, 30))
      }
      assert.fail(`button unreachable: ${label || selector}`)
    }
    for (const width of [320, 390, 430, 1024, 1440]) {
      currentWidth = width
      sample = `整页真实链路 ${width}`
      const beforeCalls = pageCalls, beforeWrites = writes.length
      await page.setViewport({ width, height: 900, hasTouch: width < 769 })
      await page.goto(`${base}/student/photo-study?mode=collect`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await (await page.$('input[aria-label="选择题图"]'))!.uploadFile(imageFile)
      await click('识别全部题目')
      await page.waitForSelector('.whole-page-review')
      await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 3)
      const batchId = new URL(page.url()).searchParams.get('batch')!
      assert.ok(batchId)
      const photoUrl = `${base}/student/photo-study?mode=collect&batch=${batchId}`
      const initial = await call(`photo-study/batches/${batchId}`)
      assert.equal(initial.pages[0].agent.status, 'ready'); assert.equal(pageCalls - beforeCalls, 1)
      assert.deepEqual(initial.candidates.map((candidate: any) => candidate.selected), [true, false, false])
      assert.equal(await page.$eval('.collection-primary', (button: HTMLButtonElement) => button.disabled), true)
      await page.waitForSelector('.whole-page-original img')
      assert.equal(await page.$('.original-panel .region-stage'), null)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body')!.scrollWidth > document.querySelector('.content-body')!.clientWidth + 1), false)
      await reload(batchId); await page.waitForSelector('.whole-page-review')
      assert.equal(pageCalls - beforeCalls, 1, 'reload cannot retranscribe the page')
      {
        await click('修改题目与判定')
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
        await field('核对判定'); assert.equal(await page.$eval('[data-photo-test-field]', (input: HTMLSelectElement) => input.value), 'pending')
        await field('参考答案'); assert.equal(await page.$eval('[data-photo-test-field]', (input: HTMLTextAreaElement) => input.value), '')
        await field('核对判定'); await page.select('[data-photo-test-field]', 'wrong')
        await type('参考答案', '2'); await type('解题说明', '人工对照整页原图核对，1 加 1 得 2。')
      }
      await click('确认错题，准备收录')
      await page.waitForFunction(() => document.querySelector('.review-decision')?.textContent === '已确认，待提交收录')
      await reload(batchId); await page.waitForSelector('.whole-page-review')
      assert.equal(await page.$eval('.review-decision', (node: Element) => node.textContent), '已确认，待提交收录')
      {
        const corrected = await call(`photo-study/batches/${batchId}`)
        assert.equal(corrected.candidates[0].card.userAnswer, '4')
        assert.match(corrected.candidates[0].card.title, /人工核对题面/)
        assert.equal(corrected.candidates[0].review.current.analysis, '人工对照整页原图核对，1 加 1 得 2。')
        assert.equal(corrected.candidates[0].review.model.analysis, '1 加 1 得 2。')
      }
      await page.screenshot({ path: join(evidence, `review-${width}.png`), fullPage: true })
      await click(null, '.candidate-card:nth-child(2) .candidate-summary'); await click('确认判对')
      await page.waitForFunction(() => document.querySelector('.review-decision')?.textContent === '已确认判对')
      await click(null, '.candidate-card:nth-child(3) .candidate-summary'); await click('本次不收录')
      await page.waitForFunction(() => document.querySelector('.review-decision')?.textContent === '已确认本次不收录')
      await click('加入错题本（1道）')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      const completed = await call(`photo-study/batches/${batchId}`)
      assert.equal(completed.status, 'completed')
      const wrongId = completed.candidates[0].wrongQuestionId
      assert.ok(wrongId)
      const list = await call('wrong-questions')
      assert.equal(list.find((item: any) => item.id === wrongId).hasSourceImage, true)
      const source = await request(`wrong-questions/${wrongId}/source-image`), original = await request(`photo-study/pages/${completed.pages[0].id}/image`)
      assert.equal(source.status, 200); assert.equal(source.headers.get('cache-control'), 'private, no-store')
      const originalBytes = Buffer.from(await original.arrayBuffer())
      assert.deepEqual(Buffer.from(await source.arrayBuffer()), originalBytes)
      await page.goto(`${base}/student/wrong-book?book=list&status=all&detail=${wrongId}`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.source-image-fold summary')
      await click(null, '.source-image-fold summary')
      await page.waitForFunction(() => { const image = document.querySelector<HTMLImageElement>('.source-image-fold .original-image .preview img'); return image?.complete && image.naturalWidth > 0 })
      await page.screenshot({ path: join(evidence, `wrongbook-source-${width}.png`), fullPage: true })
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
        await page.screenshot({ path: join(evidence, `coach-source-${width}.png`), fullPage: true })
        if (width < 769) await click(null, '.wrong-coach .mobile-source-close')
      }
      const requests = writes.slice(beforeWrites), collection = requests.find(item => item.path.endsWith('/collect'))!
      assert.equal(requests.filter(item => item.path.endsWith('/transcribe')).length, 1)
      assert.ok(!requests.some(item => /\/(locate|recognize|verify)$/.test(item.path)))
      assert.equal((await call(`photo-study/batches/${batchId}/collect`, 'POST', collection.body))[0].wrongQuestionId, wrongId)
      await page.goto(photoUrl, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('[aria-label="整理已完成"]')
      await reload(batchId); await page.waitForSelector('[aria-label="整理已完成"]')
      assert.equal(writes.slice(beforeWrites).filter(item => item.path.endsWith('/collect')).length, 1)
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id, id: wrongId } }), 1)
      t.diagnostic(`${width}px: real upload/Agent tool/keyboard correction/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence ${evidence}`)
    }
    assert.deepEqual(errors, [])
  } catch (error) {
    // This dedicated local database and browser contain synthetic test material.
    // Keep only endpoint/status/projection evidence: never headers, cookies or tokens.
    await Promise.allSettled(responseReads)
    const failure: Record<string, unknown> = { width: currentWidth, pageCalls, errors, transport }
    if (page && !page.isClosed()) {
      try {
        failure.path = new URL(page.url()).pathname
        failure.pageText = await page.evaluate(() => document.body.innerText.slice(0, 12_000))
        failure.clicks = await page.evaluate(() => (window as any).__photoTestClicks)
        await page.screenshot({ path: join(evidence, `failed-${currentWidth ?? 'setup'}.png`), fullPage: true })
      } catch { failure.pageEvidence = 'unavailable' }
    }
    await writeFile(join(evidence, 'failure.json'), JSON.stringify(failure, null, 2))
    t.diagnostic(JSON.stringify(failure))
    throw error
  } finally {
    if (browser) await browser.close()
    await refs.onModuleDestroy(); await app.close(); await prisma.$disconnect(); await rm(temporary, { recursive: true, force: true })
  }
})
