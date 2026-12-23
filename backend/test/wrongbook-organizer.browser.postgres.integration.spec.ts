import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Controller, Get, Module, Req } from '@nestjs/common'
import { APP_GUARD, APP_INTERCEPTOR, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createServer } from 'node:net'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp = require('sharp')
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from '../src/student/student-wrong-question-legacy-book'
import { STUDENT_WRONG_QUESTION_LEGACY_MASTERY } from '../src/student/student-wrong-question-legacy-mastery'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'

const database = process.env.NOTEBOOK_TEST_DATABASE_URL
test('organizer: actual Vue/Nest/PostgreSQL collection return and existing/new notebook persistence on both viewports', { skip: !database || process.env.WRONGBOOK_ORGANIZER_BROWSER !== '1', timeout: 120000 }, async () => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  process.env.JWT_SECRET ||= 'synthetic-organizer-secret'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const photos = new PhotoStudyService(prisma, notebooks, createPrismaPhotoCollectionOwner(prisma))
  let sample = ''
  // Only the AI supplier is deterministic. Browser HTTP, guards, controllers,
  // ownership, subject classification and persistence are the real application.
  const ai: any = {
    recognizePhotoStudyQuestionImage: async () => ({ title: sample, type: 'short_answer', subject: '数学', options: [], userAnswer: '4', correctAnswer: '5', analysis: '2+3=5', difficulty: 1, knowledgePoints: [], stepHints: [], pitfalls: [], variants: [] }),
    reviewUploadedQuestion: async () => ({ correctAnswer: '5', analysis: '2+3=5' }),
  }
  @Controller('auth') class FixtureAuth {
    @Get('me') me(@Req() req: any) { return { id: req.user.id, activeRole: 'student', availableRoles: ['student'], roles: ['student'], permissions: [] } }
  }
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [FixtureAuth, PhotoStudyController, StudentNotebooksController, StudentWrongQuestionBookController], providers: [
    JwtStrategy, { provide: 'PRISMA', useValue: prisma }, { provide: PhotoStudyService, useValue: photos }, { provide: StudentNotebooksService, useValue: notebooks },
    { provide: PhotoRecognitionService, useValue: new PhotoRecognitionService(prisma, ai, photos) },
    { provide: PhotoCollectionService, useValue: new PhotoCollectionService(prisma, ai, createPrismaPhotoCollectionOwner(prisma)) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: { list: async () => new Map() } },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard }, { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ] }) class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: ['error'] })
  let vite: ReturnType<typeof spawn> | undefined, browser: any
  try {
    const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
    const user = await prisma.user.create({ data: { username: `organizer-${Date.now()}`, name: '合成归本学生', password: 'unused', roles: { create: { roleId: role.id } } } })
    await prisma.subject.upsert({ where: { code: 'math' }, update: {}, create: { code: 'math', name: '数学' } })
    const token = new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: user.id, type: 'access', activeRole: 'student', tver: user.tokenVersion })
    app.setGlobalPrefix('api'); await app.listen(0, '127.0.0.1')
    const api = await app.getUrl()
    const call = async (path: string, method = 'GET', body?: any) => {
      const response = await fetch(`${api}/api/student/${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) })
      assert.ok(response.ok, `${method} ${path}: ${response.status}`)
      return (await response.json() as any).data
    }
    const port = await new Promise<number>(resolve => { const server = createServer(); server.listen(0, '127.0.0.1', () => { const port = (server.address() as any).port; server.close(() => resolve(port)) }) })
    const base = `http://127.0.0.1:${port}`
    vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: '../frontend', env: { ...process.env, VITE_API_PROXY_TARGET: api }, stdio: 'ignore' })
    let ready = false
    for (let i = 0; i < 100 && !ready; i++) { if (vite.exitCode !== null) throw new Error('Vite exited'); try { ready = (await fetch(base)).ok } catch {} if (!ready) await new Promise(resolve => setTimeout(resolve, 100)) }
    assert.ok(ready)
    const puppeteer = require('../../frontend/node_modules/puppeteer-core')
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(); page.setDefaultTimeout(8000)
    const counts = { collections: 0, assignments: 0, notebookCreates: 0 }
    const records: any[] = []
    page.on('request', (request: any) => {
      const path = new URL(request.url()).pathname
      if (request.method() === 'POST' && path.endsWith('/collect')) counts.collections++
      if (request.method() === 'PATCH' && /wrong-question-notebooks\/\d+\/questions$/.test(path)) counts.assignments++
      if (request.method() === 'POST' && path.endsWith('/wrong-question-notebooks')) counts.notebookCreates++
    })
    await page.evaluateOnNewDocument((value: string) => { localStorage.setItem('xy-token', value); localStorage.setItem('xy-role', 'student') }, token)
    const evidence = await mkdtemp(join(tmpdir(), 'issue1066-real-organizer-'))
    const image = await sharp({ create: { width: 80, height: 60, channels: 3, background: 'white' } }).png().toBuffer()
    for (const width of [1440, 390]) {
      const beforeCounts = { ...counts }
      sample = `合成归本题-${width}：2+3=?`
      const batch = await call('photo-study/batches', 'POST', { mode: 'collect', collectionStyle: 'manual_single', requestId: `batch-${width}` })
      const form = new FormData(); form.set('file', new Blob([Uint8Array.from(image)], { type: 'image/png' }), 'synthetic.png'); form.set('requestId', `page-${width}`)
      const uploaded = await call(`photo-study/batches/${batch.id}/pages`, 'POST', form)
      await call(`photo-study/batches/${batch.id}/candidates`, 'POST', { regions: [{ pageId: uploaded.pages[0].id, rect: { x: 0, y: 0, width: 80, height: 60 } }], expectedRevision: uploaded.revision, requestId: `candidate-${width}` })
      await page.setViewport({ width, height: 900 })
      await page.goto(`${base}/student/photo-study?mode=collect&collectionStyle=manual_single&batch=${batch.id}`)
      await page.waitForSelector('.manual-crop .manual-primary:not(:disabled)'); await page.click('.manual-crop .manual-primary')
      await page.waitForSelector('.manual-review .review-footer .primary:not(:disabled)')
      await page.click('.manual-review .review-footer .primary')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      await page.waitForSelector('.question-row')
      assert.equal(await page.$('.collection-archive'), null)
      const saved = await prisma.photoStudyCandidate.findFirstOrThrow({ where: { batchId: batch.id } })
      assert.ok(saved.wrongQuestionId)
      const id = saved.wrongQuestionId!
      assert.equal(new URL(page.url()).searchParams.get('collected'), String(id))
      const original = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id } })
      const facts = (row: typeof original) => ({ questionId: row.questionId, userAnswer: row.userAnswer, correctionStatus: row.correctionStatus, coachingState: row.coachingState, isMastered: row.isMastered, errorOccurrenceCount: row.errorOccurrenceCount })
      assert.match(await page.$eval('.question-list', (e: Element) => e.textContent), /数学/)
      const existing = await call('wrong-question-notebooks', 'POST', { name: `已有月考-${width}` })
      await page.reload(); await page.waitForSelector('.question-row')
      const organize = async () => {
        if (width > 768) await page.click('.filter-toggle')
        await page.click('.notebook-picker input[role=combobox]')
        // During the dropdown zoom the button is visible but its old center can hit a subject filter.
        const start = '[data-testid=list-archive-start]:not(:disabled)'
        await page.locator(start).setWaitForStableBoundingBox(true).filter((button: Element) => {
          const menu = button.closest('.wrongbook-picker-menu')
          if (!menu || menu.getAnimations().some(animation => animation.playState === 'running')) return false
          const rect = button.getBoundingClientRect()
          return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        }).click()
        await page.waitForSelector('.list-archive', { visible: true })
        const rows = await page.$$('.question-row')
        for (const row of rows) if ((await row.evaluate((e: Element) => e.textContent)).includes(sample)) { await row.click(); return }
        assert.fail('刚收录题目必须出现在本人列表')
      }
      await organize()
      await page.click('.list-archive input[role=combobox]')
      await page.waitForSelector('.list-archive .el-select-dropdown__item', { visible: true })
      const options = await page.$$('.list-archive .el-select-dropdown__item')
      let targetSelected = false
      for (const option of options) if ((await option.evaluate((e: Element) => e.textContent)).trim() === existing.name) { await option.click(); targetSelected = true; break }
      assert.ok(targetSelected)
      await page.waitForSelector('.list-archive .el-select-dropdown__item', { hidden: true })
      await page.waitForSelector('[data-testid=list-archive-submit]:not(:disabled)')
      const assignedResponse = page.waitForResponse((response: any) => response.request().method() === 'PATCH' && response.url().includes('wrong-question-notebooks/'))
      await page.click('[data-testid=list-archive-submit]')
      const assigned = await assignedResponse
      assert.equal(assigned.status(), 200, await assigned.text())
      await page.waitForSelector('.book-toolbar .command-bar')
      assert.equal((await prisma.wrongQuestion.findUniqueOrThrow({ where: { id } })).notebookId, existing.id)
      await page.reload(); await page.waitForSelector('.question-row')
      assert.equal((await call('wrong-questions')).find((row: any) => row.id === id).notebookId, existing.id)
      await organize(); await page.click('[data-testid=list-archive-create]')
      await page.waitForSelector('[aria-label="错题本名称"]', { visible: true }); await page.type('[aria-label="错题本名称"]', `新建月考-${width}`)
      await page.click('[data-testid=create-notebook-submit]'); await page.waitForSelector('.book-toolbar .command-bar')
      const created = await prisma.studentWrongQuestionNotebook.findFirstOrThrow({ where: { userId: user.id, name: `新建月考-${width}` } })
      const final = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id } })
      assert.equal(final.notebookId, created.id); assert.deepEqual(facts(final), facts(original))
      await page.reload(); await page.waitForSelector('.question-row')
      const projected = (await call('wrong-questions')).find((row: any) => row.id === id)
      assert.equal(projected.notebookId, created.id); assert.equal(projected.subject, '数学')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      await page.screenshot({ path: join(evidence, `organizer-${width}.png`), fullPage: true })
      assert.equal(await prisma.photoStudyCandidate.count({ where: { batchId: batch.id, wrongQuestionId: id } }), 1, '刷新不重复收录')
      const delta = { collections: counts.collections - beforeCounts.collections, assignments: counts.assignments - beforeCounts.assignments, notebookCreates: counts.notebookCreates - beforeCounts.notebookCreates }
      assert.deepEqual(delta, { collections: 1, assignments: 2, notebookCreates: 1 }, '真实请求计数包含刷新保护')
      records.push({ width, wrongQuestionId: id, existingNotebookId: existing.id, createdNotebookId: created.id, returnedNotebookId: projected.notebookId, subject: projected.subject, before: facts(original), after: facts(final), requests: delta })
    }
    const paths = ['frontend/src/views/student/WrongBook.vue', 'frontend/src/views/student/PhotoStudy.vue', 'frontend/src/components/photo-study/PhotoBatchReview.vue', 'backend/test/wrongbook-organizer.browser.postgres.integration.spec.ts']
    const fingerprints = Object.fromEntries(await Promise.all(paths.map(async path => [path, createHash('sha256').update(await readFile(join('..', path))).digest('hex')])))
    const result = { commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), fingerprints, records }
    await writeFile(join(evidence, 'result.json'), JSON.stringify(result, null, 2))
    console.log(`REAL_ORGANIZER_RESULT ${JSON.stringify(result)}`)
    console.log(`REAL_ORGANIZER_EVIDENCE ${evidence}`)
  } finally {
    if (browser) await browser.close()
    if (vite) { vite.kill('SIGTERM'); await new Promise<void>(resolve => vite!.exitCode !== null ? resolve() : vite!.once('exit', () => resolve())) }
    await app.close(); await prisma.$disconnect()
  }
})
