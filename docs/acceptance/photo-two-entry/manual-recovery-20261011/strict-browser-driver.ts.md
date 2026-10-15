import 'reflect-metadata'
import { test, type TestContext } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { encrypt } from '../src/common/crypto.util'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoReferenceService } from '../src/student/photo-study/photo-reference.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import type { BatchView, QuestionVerification } from '../src/student/photo-study/photo-study.types'

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
const reference = { solvable: true, correctAnswer: 'x=3，y=1', analysis: '第二式得 x=y+2，代入第一式得 3y=3，因此 y=1，x=3。' }
const verification: QuestionVerification = { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'image' }
const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done }); return { promise, resolve } }
async function within<T>(promise: Promise<T>, message: string, ms = 2000): Promise<T> {
  let timer!: ReturnType<typeof setTimeout>
  try { return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms) })]) }
  finally { clearTimeout(timer) }
}
async function eventually(check: () => Promise<boolean>, message: string) {
  const deadline = Date.now() + 4000
  do { if (await check()) return; await delay(20) } while (Date.now() < deadline)
  assert.fail(message)
}
const receiptWhere = (userId: number, candidateId: string) => ({ userId_operation_requestId: { userId, operation: `candidate:reference:${candidateId}`, requestId: 'current' } })
const observe = <T>(promise: Promise<T>) => promise.then(value => ({ value, error: undefined }), error => ({ value: undefined, error }))

/** Barriers surround real Prisma operations; business methods and database locks stay intact. */
function transactionBarrier(prisma: PrismaClient, hook: (phase: 'before' | 'after', operation: string, args: any[]) => Promise<void>): PrismaClient {
  return new Proxy(prisma, {
    get(client, key) {
      if (key !== '$transaction') { const value = Reflect.get(client, key); return typeof value === 'function' ? value.bind(client) : value }
      return (action: (tx: any) => Promise<unknown>, options?: any) => client.$transaction(tx => action(new Proxy(tx, {
        get(target, property) {
          const value = Reflect.get(target, property)
          if (typeof value === 'function') return async (...args: any[]) => {
            await hook('before', String(property), args)
            const result = await value.apply(target, args)
            await hook('after', String(property), args)
            return result
          }
          if (!['photoStudyCandidate', 'photoStudyBatch', 'photoStudyReceipt'].includes(String(property))) return value
          return new Proxy(value, { get(delegate, method) {
            const operation = `${String(property)}.${String(method)}`, call = Reflect.get(delegate, method)
            if (typeof call !== 'function') return call
            return async (...args: any[]) => {
              await hook('before', operation, args)
              const result = await call.apply(delegate, args)
              await hook('after', operation, args)
              return result
            }
          } })
        },
      })), options)
    },
  })
}

/** All business services and Prisma writes are real; only the external provider fetch is controlled. */
async function fixture(provider: 'deepseek' | 'zhipu' = 'deepseek') {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  process.env.ENCRYPTION_KEY ||= 'photo-source-first-synthetic-encryption-key'
  const user = await prisma.user.create({ data: { username: `source-${randomUUID()}`, password: 'synthetic', name: 'source-first' } })
  const other = await prisma.user.create({ data: { username: `foreign-${randomUUID()}`, password: 'synthetic', name: 'other' } })
  const endpoint = provider === 'deepseek' ? 'https://api.deepseek.com/v1/chat/completions' : 'https://open.bigmodel.cn/api/paas/v4/chat/completions'
  const model = await prisma.aiModel.create({ data: { name: `source-first-${user.id}`, provider, modelCode: provider === 'deepseek' ? 'deepseek-flash' : 'glm-5.3-flash', apiEndpoint: endpoint, encryptedApiKey: encrypt('source-first-synthetic-provider-key'), maxTokensLimit: 8192, isActive: 1, isDefault: 1, sortOrder: -2_000_000_000, connectionStatus: 1, allowStudentSelect: 1 } })
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const book = await notebooks.create(user.id, { name: '参考任务测试' })
  const sourceRequests: any[] = [], referenceRequests: Array<{ body: any; signal: AbortSignal }> = []
  const responses = new Map<string, Array<ReturnType<typeof deferred<unknown>>>>()
  const unexpectedReferenceRequests: string[] = []
  let nextSource: any, sourceHold: Promise<void> | undefined, sequence = 0, sourceFailure = false
  const ai = new StudentWrongQuestionAiAnalysisService(prisma, new AdapterRegistry(), {} as any, ChatGatewayRouting.disabled(), async (destination, options) => {
    assert.equal(destination, endpoint)
    assert.ok(options?.signal)
    const body = JSON.parse(options!.body as string)
    let result: unknown
    if (body.messages.some((message: any) => Array.isArray(message.content))) {
      if (sourceFailure) { sourceFailure = false; throw new Error('synthetic provider connection interrupted') }
      const card = structuredClone(nextSource), hold = sourceHold
      sourceRequests.push(body)
      if (hold) await hold
      result = body.messages[0].content.includes('整页首次判读协议') ? { kind: 'single', questionCount: 1, question: card } : card
    } else {
      const input = JSON.parse(body.messages[1].content)
      referenceRequests.push({ body, signal: options!.signal! })
      const response = responses.get(input.title)?.shift()
      if (!response) unexpectedReferenceRequests.push(input.title)
      assert.ok(response, 'every reference dispatch must correspond to an explicitly released provider response')
      result = await response.promise
    }
    return Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] })
  })
  const refs = new PhotoReferenceService(prisma, ai), workers = [refs]
  const owner = createPrismaPhotoCollectionOwner(prisma)
  const photos = new PhotoStudyService(prisma, notebooks, owner, undefined, refs)
  const recognition = new PhotoRecognitionService(prisma, ai, photos, refs)
  const collection = new PhotoCollectionService(prisma, ai, owner, refs)
  const image = await sharp({ create: { width: 80, height: 60, channels: 3, background: '#fff' } }).png().toBuffer()
  const task = async (candidateId: string) => (await prisma.photoStudyReceipt.findUniqueOrThrow({ where: receiptWhere(user.id, candidateId) })).result as any
  const budget = async (batchId: string) => (await prisma.photoStudyReceipt.findUniqueOrThrow({ where: { userId_operation_requestId: { userId: user.id, operation: `batch:model:${batchId}`, requestId: 'budget' } } })).result as any
  const stage = async (path: 'crop' | 'page' = 'crop', stopBeforeSourceCommit = false, sourcePatch: Record<string, unknown> = {}) => {
    const key = `source-${++sequence}`
    nextSource = { title: `${key}：解方程组 \\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}`, type: 'short_answer', options: [], subject: '数学', userAnswer: '原作答', correctAnswer: '不可信图片答案', analysis: '不可信图片解析', stepHints: ['不可信提示'], difficulty: 1, knowledgePoints: [], pitfalls: [], variants: [], diagramDescription: '两个方程须同时成立。', recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }
    Object.assign(nextSource, sourcePatch)
    const rawTitle = nextSource.title, response = deferred<unknown>()
    responses.set(rawTitle, [response])
    let batch = await photos.createBatch(user.id, 'collect', `${key}-batch`, book.id)
    batch = await photos.savePage(user.id, batch.id, { mimetype: 'image/png', buffer: image } as Express.Multer.File, `${key}-page`)
    batch = await photos.acquisition(user.id, batch.id, 'end', batch.revision, `${key}-end`)
    const regions = [{ pageId: batch.pages[0].id, rect: { x: 0, y: 0, width: 80, height: 60 } }]
    if (path === 'crop') batch = await photos.createCandidate(user.id, batch.id, regions, batch.revision, `${key}-candidate`)
    const heldSource = deferred<void>(), callsBefore = sourceRequests.length
    sourceHold = stopBeforeSourceCommit ? heldSource.promise : undefined
    const pending = path === 'page' ? recognition.locate(user.id, batch.pages[0].id, batch.revision) : recognition.recognize(user.id, batch.candidates[0].id, batch.candidates[0].revision)
    if (stopBeforeSourceCommit) {
      await eventually(async () => sourceRequests.length === callsBefore + 1, 'source provider was not dispatched')
      await refs.onModuleDestroy()
      heldSource.resolve()
    }
    await within<unknown>(pending, 'source response waited for the blocked reference')
    sourceHold = undefined
    batch = await photos.readBatch(user.id, batch.id)
    const candidate = batch.candidates[0]
    assert.equal(candidate.status, 'source_ready')
    return { batch, candidate, response, regions, rawTitle }
  }
  const verify = async (batch: BatchView) => photos.verifyCandidate(user.id, batch.candidates[0].id, verification, batch.candidates[0].revision, batch.revision, `verify-${randomUUID()}`)
  const command = (batch: BatchView) => ({ expectedBatchRevision: batch.revision, targetNotebookId: book.id, candidates: batch.candidates.map(candidate => ({ id: candidate.id, expectedRevision: candidate.revision })) })
  const restart = () => { const worker = new PhotoReferenceService(prisma, ai); workers.push(worker); return worker }
  return { prisma, user, other, book, ai, refs, photos, recognition, collection, sourceRequests, referenceRequests, responses, unexpectedReferenceRequests, stage, task, budget, verify, command, restart, failSource: () => { sourceFailure = true },
    async close() {
      await Promise.all(workers.map(worker => worker.onModuleDestroy()))
      await prisma.photoStudyReceipt.deleteMany({ where: { userId: user.id } })
      await prisma.aiModel.update({ where: { id: model.id }, data: { isActive: 0 } })
      await prisma.$disconnect()
    },
  }
}
type Fixture = Awaited<ReturnType<typeof fixture>>
async function scenario(t: TestContext, name: string, run: (f: Fixture) => Promise<void>, provider: 'deepseek' | 'zhipu' = 'deepseek') {
  await t.test(name, async () => { const f = await fixture(provider); try { await run(f) } finally { await f.close() } })
}

import { Controller, Get, Module, Req } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
const puppeteer = require('../../frontend/node_modules/puppeteer-core')
const freePort = () => new Promise<number>(resolve => { const socket = createServer(); socket.listen(0, '127.0.0.1', () => { const port = (socket.address() as any).port; socket.close(() => resolve(port)) }) })
async function clickControl(page: any, selector: string) {
  await page.waitForSelector(selector)
  for (let attempt = 0; attempt < 10; attempt++) {
    const reachable = await page.$eval(selector, (element: any) => { const r = element.getBoundingClientRect(), hit = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return !element.disabled && r.y>=0 && r.bottom<innerHeight && (hit===element || element.contains(hit)) })
    if (reachable) return page.locator(selector).click()
    await page.mouse.move(200, 450); await page.mouse.wheel({ deltaY: 250 }); await delay(100)
  }
  assert.fail(`unreachable ${selector}`)
}
for (const width of [390, 1440]) for (const failure of ['unsolvable', 'connection']) for (const edit of ['question', 'answer', 'subject']) test(`actual Vue + HTTP + PostgreSQL ${edit}-${failure} recovery at ${width}px`, { skip: !url, timeout: 60_000 }, async () => {
  const f = await fixture()
  let app: any, vite: any, browser: any
  try {
    const staged = await f.stage('crop', false, { title: '源题：解方程组 2x+y=7，x-y=2。' })
    staged.response.resolve({ solvable: false })
    await eventually(async () => (await f.task(staged.candidate.id)).status === 'unsolvable', 'initial failure missing')
    @Controller('auth') class SyntheticSession {
      @Get('me') me(@Req() req: any) { return { id: req.user.id, username: 'synthetic', activeRole: 'student', roles: ['student'], availableRoles: ['student'] } }
    }
    @Module({ controllers: [SyntheticSession, PhotoStudyController, StudentNotebooksController], providers: [
      { provide: PhotoStudyService, useValue: f.photos }, { provide: PhotoRecognitionService, useValue: f.recognition },
      { provide: PhotoCollectionService, useValue: f.collection }, { provide: StudentNotebooksService, useValue: new StudentNotebooksService(f.prisma, createPrismaWrongQuestionNotebookOwner(f.prisma)) },
    ] }) class RecoveryFixture {}
    app = await NestFactory.create(RecoveryFixture, { logger: ['error'] })
    app.use((req: any, _res: any, next: any) => { req.user = { id: f.user.id, roles: ['student'] }; next() })
    app.useGlobalInterceptors(new TransformInterceptor())
    app.setGlobalPrefix('api'); await app.listen(0, '127.0.0.1')
    const api = await app.getUrl(), port = await freePort(), base = `http://127.0.0.1:${port}`
    vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: '../frontend', env: { ...process.env, VITE_API_PROXY_TARGET: api }, stdio: 'ignore' })
    await eventually(async () => { try { return (await fetch(base)).ok } catch { return false } }, 'Vite not ready')
    browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(); page.setDefaultTimeout(15000)
    await page.setViewport({ width, height: 900 })
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'synthetic-session'); localStorage.setItem('xy-role', 'student') })
    const failures: string[] = []
    page.on('pageerror', (error: Error) => failures.push(error.message))
    page.on('dialog', async (dialog: any) => { console.log('browser dialog accepted:', dialog.type()); await dialog.accept() })
    await page.goto(`${base}/student/photo-study?mode=collect&batch=${staged.batch.id}&candidate=${staged.candidate.id}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.collection-primary')
    assert.equal(await page.$eval('.collection-primary', (el: any) => el.disabled), true)
    await clickControl(page, '.correction-toggle:not(:disabled)')
    await page.waitForSelector('.card-fields textarea')
    const title = edit === 'question' ? '人工补录完整条件：解方程组 2x+y=7，x-y=2。' : staged.rawTitle
    const answer = edit === 'subject' ? '原作答' : '人工补录原作答：x=1，y=3'
    const subject = edit === 'subject' ? '英语' : '数学'
    if (edit !== 'question') await clickControl(page, '.advanced-toggle:not(:disabled)')
    const saved = edit === 'question' ? null : page.waitForResponse((response: any) => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
    await page.evaluate(({ edit, title, answer, subject }: any) => {
      const label = edit === 'question' ? '题干' : edit === 'answer' ? '原作答' : '学科'
      const element = [...document.querySelectorAll('.card-fields label')].find(item => item.childNodes[0]?.textContent?.trim() === label)?.querySelector('input,textarea') as HTMLInputElement
      element.value = edit === 'question' ? title : edit === 'answer' ? answer : subject
      element.dispatchEvent(new Event('input', { bubbles: true }))
      if (edit !== 'question') element.dispatchEvent(new Event('change', { bubbles: true }))
      else {
        const originalAnswer = [...document.querySelectorAll('.card-fields label')].find(item => item.childNodes[0]?.textContent?.trim() === '原作答')?.querySelector('input') as HTMLInputElement
        originalAnswer.value = answer; originalAnswer.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }, { edit, title, answer, subject })
    if (saved) { await saved; await page.waitForNetworkIdle({ idleTime: 1200 }) }
    const respond = (key: string, result: unknown, count = 1) => { f.responses.set(key, Array.from({ length: count }, () => { const item = deferred<unknown>(); item.resolve(result); return item })) }
    if (failure === 'connection') f.failSource()
    else { respond(staged.rawTitle, { solvable: false }, title === staged.rawTitle ? 2 : 1); if (title !== staged.rawTitle) respond(title, { solvable: false }) }
    const firstAttempt = page.waitForResponse((response: any) => response.url().endsWith('/recognize'))
    await clickControl(page, edit === 'question' ? '.collection-primary:not(:disabled)' : '.candidate-card.active .card-actions button:not(:disabled)'); await firstAttempt
    await eventually(async () => ['failed', 'needs_review'].includes((await f.photos.readBatch(f.user.id, staged.batch.id)).candidates[0].status), 'supplement failure missing')
    assert.deepEqual(f.unexpectedReferenceRequests, [])
    if (edit !== 'question') await clickControl(page, '.advanced-toggle:not(:disabled)')
    await page.waitForFunction(() => document.querySelector<HTMLButtonElement>('.collection-primary')?.disabled === true && !!document.querySelector('.candidate-card.active .item-error') && [...document.querySelectorAll<HTMLButtonElement>('.candidate-card.active .card-actions button')].some(button => !button.disabled && button.textContent?.includes('识别')))
    await page.waitForNetworkIdle({ idleTime: 1200 })
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('.candidate-card.active')
    assert.equal((await f.photos.readBatch(f.user.id, staged.batch.id)).candidates[0].card!.title, title)
    assert.ok((await page.$eval('.manual-question', (el: any) => el.textContent)).includes(title))
    const persisted = (await f.photos.readBatch(f.user.id, staged.batch.id)).candidates[0].card!
    assert.equal(persisted.userAnswer, answer); assert.equal(persisted.subject, subject)
    assert.equal(await page.$eval('.collection-primary', (el: any) => el.disabled), true)
    await page.screenshot({ path: `/private/tmp/photo-recovery-strict-${edit}-${failure}-${width}-failed.png`, fullPage: true })
    f.responses.clear(); respond(staged.rawTitle, reference); if (title !== staged.rawTitle) respond(title, reference)
    const retry = page.waitForResponse((response: any) => response.url().endsWith('/recognize'))
    await clickControl(page, '.candidate-card.active .card-actions button:not(:disabled)'); await retry
    await page.waitForSelector('.collection-primary:not(:disabled)')
    await clickControl(page, '.collection-primary:not(:disabled)')
    await page.waitForSelector('.collection-result')
    assert.match(await page.$eval('.collection-result h2', (el: any) => el.textContent), /已加入1题/)
    const wrong = await f.prisma.wrongQuestion.findMany({ where: { userId: f.user.id } })
    assert.equal(wrong.length, 1)
    assert.equal((wrong[0].uploadCoachCard as any).title, title)
    assert.deepEqual(f.unexpectedReferenceRequests, [])
    assert.equal(wrong[0].userAnswer, answer)
    assert.equal((wrong[0].uploadCoachCard as any).subject, subject)
    assert.equal(wrong[0].correctAnswer, reference.correctAnswer)
    assert.equal((wrong[0].uploadCoachCard as any).analysis, reference.analysis)
    assert.equal(wrong[0].notebookId, f.book.id)
    assert.deepEqual(failures, [])
    await page.screenshot({ path: `/private/tmp/photo-recovery-strict-${edit}-${failure}-${width}-collected.png`, fullPage: true })
  } finally {
    await browser?.close(); if (vite) { vite.kill(); await new Promise(resolve => vite.once('exit', resolve)) }; await app?.close(); await f.close()
  }
})
