import 'reflect-metadata'
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from '../src/student/student-wrong-question-legacy-book'
import { STUDENT_WRONG_QUESTION_LEGACY_MASTERY } from '../src/student/student-wrong-question-legacy-mastery'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Controller, Get, Module, Req } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import { spawn } from 'node:child_process'
import sharp = require('sharp')
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { encrypt } from '../src/common/crypto.util'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { createPrismaWrongQuestionNotebookOwner, createPrismaPhotoCollectionOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'

const database = process.env.NOTEBOOK_TEST_DATABASE_URL
test('desktop resumes existing partially collected candidates without reuploading their page', { skip: !database || process.env.PHOTO_BATCH_RESUME_BROWSER !== '1', timeout: 120000 }, async () => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  process.env.JWT_SECRET ||= 'synthetic-batch-secret'
  process.env.ENCRYPTION_KEY ||= 'synthetic-local-batch-encryption-key'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  let modelFails = true
  const coach = new StudentWrongQuestionAiAnalysisService(prisma, new AdapterRegistry(), {} as any, { enabled: false, resolve: () => null } as any,
    async () => {
      if (modelFails) return new Response('', { status: 503 })
      return Response.json({ choices: [{ message: { content: JSON.stringify({ solvable: true, correctAnswer: '5', analysis: '2+3=5' }) } }] })
    })
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const photos = new PhotoStudyService(prisma, notebooks, createPrismaPhotoCollectionOwner(prisma))
  @Controller('auth') class TestAuthController {
    @Get('me') me(@Req() req: any) { return { id: req.user.id, activeRole: 'student', availableRoles: ['student'], permissions: [] } }
  }
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [TestAuthController, PhotoStudyController, StudentNotebooksController, StudentWrongQuestionBookController], providers: [
    JwtStrategy, { provide: 'PRISMA', useValue: prisma }, { provide: PhotoStudyService, useValue: photos }, { provide: StudentNotebooksService, useValue: notebooks },
    { provide: PhotoRecognitionService, useValue: new PhotoRecognitionService(prisma, coach, photos) },
    { provide: PhotoCollectionService, useValue: new PhotoCollectionService(prisma, coach, createPrismaPhotoCollectionOwner(prisma)) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: { list: async () => new Map() } },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
  ] }) class TestModule {}
  const app = await NestFactory.create(TestModule, { logger: false })
  let vite: ReturnType<typeof spawn> | undefined, browser: any
  try {
    await prisma.aiModel.create({ data: { name: 'synthetic-batch-resume', provider: 'deepseek', modelCode: 'deepseek-flash', encryptedApiKey: encrypt('synthetic-unused-key'), maxTokensLimit: 8192, allowStudentSelect: 1, connectionStatus: 1 } })
    await prisma.role.createMany({ data: [{ name: 'student', displayName: '学生' }], skipDuplicates: true })
    const role = await prisma.role.findUniqueOrThrow({ where: { name: 'student' } })
    const user = await prisma.user.create({ data: { username: `batch-resume-${Date.now()}`, name: '合成学生', password: 'unused', roles: { create: { roleId: role.id } } } })
    const token = new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: user.id, username: user.username, type: 'access', activeRole: 'student', tver: user.tokenVersion })
    app.setGlobalPrefix('api'); await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    const call = async (path: string, body?: any) => {
      const response = await fetch(`${base}/api/student/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${token}`, ...(body instanceof FormData || body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) })
      assert.ok(response.ok, `${path}: ${response.status}`)
      return response.json() as Promise<any>
    }
    const book = (await call('wrong-question-notebooks'))[0]
    const image = await sharp({ create: { width: 80, height: 90, channels: 3, background: 'white' } }).png().toBuffer()
    vite = spawn('./node_modules/.bin/vite', ['--host', '127.0.0.1', '--port', '5193', '--strictPort'], { cwd: '../frontend', env: { ...process.env, VITE_API_PROXY_TARGET: base }, stdio: 'ignore' })
    let ready = false
    for (let attempt = 0; attempt < 100; attempt++) {
      if (vite.exitCode !== null) throw new Error('Vite failed to start')
      try { if ((await fetch('http://127.0.0.1:5193/')).ok) { ready = true; break } } catch {}
      await new Promise(resolve => setTimeout(resolve, 200))
    }
    assert.equal(ready, true)
    const puppeteer = require('../../frontend/node_modules/puppeteer-core')
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    await page.evaluateOnNewDocument((value: string) => { localStorage.setItem('xy-token', value); localStorage.setItem('xy-role', 'student') }, token)
    const reuploads: string[] = [], candidatePatches: string[] = []
    page.on('request', (request: any) => { if (request.method() === 'PATCH') candidatePatches.push(new URL(request.url()).pathname) })
    page.on('request', (request: any) => { if (request.method() === 'POST' && /wrong-question-uploads|\/pages$/.test(new URL(request.url()).pathname)) reuploads.push(request.url()) })
    for (const total of [2, 3]) {
      const batch = await call('photo-study/batches', { mode: 'collect', targetNotebookId: book.id, requestId: `batch-resume-${total}` })
      const form = new FormData(); form.set('file', new Blob([Uint8Array.from(image)], { type: 'image/png' }), 'synthetic.png'); form.set('requestId', `batch-page-${total}`)
      const uploaded = await call(`photo-study/batches/${batch.id}/pages`, form)
      const card = { title: '2+3=?', type: 'short_answer', subject: '数学', options: [], userAnswer: '4', correctAnswer: '5', analysis: '2+3=5', difficulty: 1, knowledgePoints: [], stepHints: [], pitfalls: [], variants: [], errorReason: '待核对', remediation: '' }
      // Seed a historical recognized batch. All collection/recovery operations
      // below use the actual authenticated HTTP endpoints and persisted owner.
      for (let index = 0; index < total; index++) await prisma.photoStudyCandidate.create({ data: { id: `00000000-0000-4000-8000-${String(total * 10 + index).padStart(12, '0')}`, batchId: batch.id, status: 'ready', recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' }, card: { ...card, ...(index === 1 ? { correctAnswer: '', analysis: '' } : {}), title: `合成题 ${total}-${index + 1}：${card.title}` }, regions: [{ pageId: uploaded.pages[0].id, rect: { x: 0, y: index * 30, width: 80, height: 30 } }], ...(index === 1 ? {} : { solution: { answer: '5', explanation: '2+3=5' } }) } })
      let initial = await call(`photo-study/batches/${batch.id}/acquisition`, { action: 'end', expectedRevision: uploaded.revision, requestId: `end-${total}` })
      const unchecked = await call(`photo-study/batches/${batch.id}/collect`, {
        requestId: `unchecked-${total}`, expectedBatchRevision: initial.revision, targetNotebookId: book.id,
        candidates: [{ id: initial.candidates[0].id, expectedRevision: initial.candidates[0].revision }],
      })
      assert.equal(unchecked[0].wrongQuestionId, null)
      assert.match(unchecked[0].error, /核对完整题面和结构/)
      for (const { id } of initial.candidates) {
        const candidate = initial.candidates.find((item: any) => item.id === id)
        initial = await call(`photo-study/candidates/${id}/verify`, { expectedRevision: candidate.revision, expectedBatchRevision: initial.revision, requestId: `verify-${id}`,
          verification: { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'image' } })
      }
      const command = { requestId: `partial-resume-${total}`, expectedBatchRevision: initial.revision, targetNotebookId: book.id, candidates: initial.candidates.slice(0, 2).map((item: any) => ({ id: item.id, expectedRevision: item.revision })) }
      modelFails = true
      const partial = await call(`photo-study/batches/${batch.id}/collect`, command)
      assert.equal(partial.filter((item: any) => item.wrongQuestionId).length, 1)
      const successful = partial.filter((item: any) => item.wrongQuestionId)
      await page.setViewport({ width: 390, height: 844 })
      const url = `http://127.0.0.1:5193/student/photo-study?mode=collect&batch=${batch.id}`
      async function resumeReview() {
        await page.waitForSelector('.collection-continue:not(:disabled)')
        assert.equal(await page.$eval('.collection-continue', (b: Element) => b.textContent), `继续核对剩余${total - 1}题`)
        await page.click('.collection-continue')
        await page.waitForSelector('.batch-review')
      }
      await page.goto(url)
      const viewSaved = page.waitForResponse((r: any) => r.url().endsWith('/presentation') && r.ok())
      await resumeReview()
      await viewSaved
      // Wait for persisted view state before refreshing, including the beforeunload guard.
      await page.waitForNetworkIdle({ idleTime: 200 })
      await page.setViewport({ width: 1440, height: 900 }); await page.reload()
      await resumeReview()
      assert.equal(await page.$('.desktop-photo-study'), null)
      // Collected cards are omitted from the work list. Their regions remain locked.
      assert.equal(await page.$$eval('.candidate-card', (items: Element[]) => items.length), total - 1)
      assert.equal(await page.$eval('.review-footer .primary', (b: HTMLButtonElement) => b.disabled), false)
      assert.match(await page.$eval('.review-footer .primary', (b: Element) => b.textContent), new RegExp(`${total - 1}道`))
      await page.waitForSelector('.region-box')
      await page.click('.region-box')
      assert.equal(await page.$eval('.region-box', (el: Element) => el.getAttribute('aria-pressed')), 'true')
      await page.waitForSelector('[aria-label="调整题框大小"]:disabled')
      await page.keyboard.press('ArrowRight'); await page.keyboard.down('Shift'); await page.keyboard.press('ArrowDown'); await page.keyboard.up('Shift')
      await page.evaluate(() => {
        for (const control of document.querySelectorAll('.gesture-handle')) control.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 99 }))
        const stage = document.querySelector('.region-stage')!
        stage.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 99, clientX: 60, clientY: 60 }))
        stage.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 99 }))
      })
      await page.click('.candidate-card .candidate-title')
      await page.waitForSelector('[aria-label="调整题框大小"]:not(:disabled)')
      modelFails = false
      const cdp = await page.createCDPSession()
      await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*batches/*/collect', requestStage: 'Response' }] })
      let lostResponse = false
      cdp.once('Fetch.requestPaused', async (event: any) => { lostResponse = event.responseStatusCode >= 200 && event.responseStatusCode < 300; await cdp.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'Failed' }); await cdp.send('Fetch.disable') })
      await page.click('.review-footer .primary')
      // Lost response: the persisted receipt is recovered by the automatic batch read.
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      assert.equal(lostResponse, true, '模拟丢失的是成功的收录回执')
      await cdp.detach()
      await page.waitForSelector('.question-row')
      const completed = await call(`photo-study/batches/${batch.id}`)
      assert.equal(completed.status, 'completed')
      assert.equal(completed.pages.length, 1)
      assert.ok(completed.candidates.every((item: any) => item.status === 'collected' && item.wrongQuestionId))
      assert.equal(new Set(completed.candidates.map((item: any) => item.wrongQuestionId)).size, total)
      assert.equal(candidatePatches.some(path => path.endsWith(`/${initial.candidates[0].id}`)), false, 'all collected-region edit entry points remain read-only')
      assert.deepEqual(completed.candidates[0].regions, initial.candidates[0].regions)
      for (const previous of successful) assert.equal(completed.candidates.find((item: any) => item.id === previous.candidateId).wrongQuestionId, previous.wrongQuestionId)
      await page.goto(url)
      await page.waitForSelector('.collection-result')
      assert.equal(await page.$eval('.collection-result h2', (el: Element) => el.textContent), `已加入${total}题`)
      assert.equal(await page.$('.review-footer .primary'), null)
      await page.click('.collection-result-actions button:first-child')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      assert.equal(new URL(page.url()).searchParams.get('notebook'), String(book.id))
    }
    assert.deepEqual(reuploads, [])
  } finally {
    if (browser) await browser.close()
    if (vite && vite.exitCode === null) { vite.kill('SIGTERM'); await new Promise(resolve => vite!.once('exit', resolve)) }
    await app.close(); await prisma.$disconnect()
  }
})
