import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Controller, Get, Module, Req } from '@nestjs/common'
import { spawn } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from '../src/student/student-wrong-question-legacy-book'
import { STUDENT_WRONG_QUESTION_LEGACY_MASTERY, PrismaStudentWrongQuestionLegacyMastery, createPrismaLegacyMasteryStore } from '../src/student/student-wrong-question-legacy-mastery'

const database = process.env.NOTEBOOK_TEST_DATABASE_URL
test('legacy upload saves its original notebook atomically and replay never reverses a later move', { skip: !database, timeout: 180000 }, async () => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  process.env.JWT_SECRET ||= 'synthetic-upload-target-secret'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  const coach = new StudentWrongQuestionAiAnalysisService(prisma, {} as any, { complete: () => { throw new Error('upload must not call model') } } as any, { enabled: false } as any)
  @Controller('auth') class TestAuthController {
    @Get('me') me(@Req() req: any) { return { id: req.user.id, activeRole: 'student', availableRoles: ['student'], permissions: [] } }
  }
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [TestAuthController, StudentUploadedWrongQuestionController, StudentNotebooksController, StudentWrongQuestionBookController], providers: [
    JwtStrategy, { provide: 'PRISMA', useValue: prisma },
    { provide: StudentUploadedWrongQuestionService, useValue: new StudentUploadedWrongQuestionService(prisma, coach) },
    { provide: StudentNotebooksService, useValue: new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma)) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore(prisma)) },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
  ] }) class TestModule {}
  const app = await NestFactory.create(TestModule, { logger: false })
  try {
    const role = await prisma.role.upsert({ where: { name: 'student' }, create: { name: 'student', displayName: '学生' }, update: {} })
    const jwt = new JwtService({ secret: process.env.JWT_SECRET })
    const tokens = [] as string[]
    for (const name of ['owner', 'stranger']) {
      const user = await prisma.user.create({ data: { username: `upload-${name}-${Date.now()}`, name, password: 'unused', roles: { create: { roleId: role.id } } } })
      tokens.push(jwt.sign({ sub: user.id, username: user.username, type: 'access', activeRole: 'student', tver: user.tokenVersion }))
    }
    app.setGlobalPrefix('api'); await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    const call = async (path: string, body?: any, method = body === undefined ? 'GET' : 'POST', token = tokens[0]) => {
      const response = await fetch(`${base}/api/student/${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body instanceof FormData || body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) })
      return { status: response.status, data: await response.json() as any }
    }
    const books = (await call('wrong-question-notebooks')).data
    const a = books[0].id, b = books[1].id
    const foreign = (await call('wrong-question-notebooks', undefined, 'GET', tokens[1])).data[0].id
    const image = await sharp({ create: { width: 80, height: 60, channels: 3, background: 'white' } }).png().toBuffer()
    const upload = (requestId: string, notebookId?: unknown) => {
      const form = new FormData()
      form.set('file', new Blob([Uint8Array.from(image)], { type: 'image/png' }), 'synthetic.png')
      form.set('mode', 'conversation'); form.set('requestId', requestId); form.set('userAnswer', '')
      if (notebookId !== undefined) form.set('notebookId', String(notebookId))
      return call('wrong-question-uploads', form)
    }
    const counts = async () => (await call('wrong-question-notebooks')).data
    const questionIds = async () => (await call('wrong-questions')).data.map((item: any) => item.id).sort((x: number, y: number) => x - y)
    const first = await upload('notebook-upload-original', a)
    assert.equal(first.status, 201, JSON.stringify(first.data))
    assert.equal((await counts()).find((book: any) => book.id === a).count, 1, 'new upload belongs to the selected notebook')
    const id = first.data.wrongQuestionId
    for (const result of await Promise.all([upload('notebook-upload-original', a), upload('notebook-upload-original', a)])) {
      assert.equal(result.status, 201); assert.equal(result.data.wrongQuestionId, id)
    }
    assert.equal((await upload('notebook-upload-original', b)).status, 409)
    assert.equal((await upload('notebook-upload-original')).status, 409)
    assert.equal((await call(`wrong-question-notebooks/${b}/questions`, { wrongQuestionIds: [id] }, 'PATCH')).status, 200)
    // A coaching state write and a legitimate move must not rewrite upload identity.
    assert.equal((await call(`wrong-questions/${id}/coaching/action`, { action: 'conversation_stop', stage: 'guide', message: '稍后继续', requestId: 'upload-coach-draft' })).status, 201)
    const replay = await upload('notebook-upload-original', a)
    assert.equal(replay.status, 201); assert.equal(replay.data.wrongQuestionId, id)
    assert.equal((await counts()).find((book: any) => book.id === a).count, 0)
    assert.equal((await counts()).find((book: any) => book.id === b).count, 1)
    assert.equal((await upload('notebook-upload-original', b)).status, 409)
    for (const [index, invalid] of ['', 'abc', '1.2', '0', '-1', '9007199254740991', foreign, 2147483647].entries()) {
      const result = await upload(`invalid-notebook-${index}`, invalid)
      assert.equal(result.status, index < 6 ? 400 : 404, JSON.stringify(result.data))
    }
    assert.deepEqual(await questionIds(), [id], 'rejected destinations must not create unfiled questions')
    // A source-image failure occurs after the question/notebook write. The
    // upload transaction must roll both back, as observed by the public list.
    await prisma.$executeRawUnsafe(`CREATE FUNCTION upload_notebook_test_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic image insert failure'; END $$`)
    await prisma.$executeRawUnsafe(`CREATE TRIGGER upload_notebook_test_fail BEFORE INSERT ON student_wrong_question_source_images FOR EACH ROW EXECUTE FUNCTION upload_notebook_test_fail()`)
    try {
      assert.equal((await upload('rollback-notebook-upload', a)).status, 500)
      assert.deepEqual(await questionIds(), [id])
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER upload_notebook_test_fail ON student_wrong_question_source_images')
      await prisma.$executeRawUnsafe('DROP FUNCTION upload_notebook_test_fail()')
    }
    assert.equal((await counts()).reduce((sum: number, book: any) => sum + book.count, 0), 1)
    const unfiled = await upload('legacy-without-notebook')
    assert.equal(unfiled.status, 201)
    assert.equal((await upload('legacy-without-notebook')).data.wrongQuestionId, unfiled.data.wrongQuestionId)
    assert.equal((await upload('legacy-without-notebook', a)).status, 409)
    if (process.env.UPLOAD_TARGET_REAL_BROWSER === '1') {
      const output = await mkdtemp('/private/tmp/issue927-browser-')
      const imagePath = `${output}/synthetic.png`
      await writeFile(imagePath, image)
      const vite = spawn('./node_modules/.bin/vite', ['--host', '127.0.0.1', '--port', '5193', '--strictPort'], { cwd: '../frontend', env: { ...process.env, VITE_API_PROXY_TARGET: base }, stdio: 'ignore' })
      let browser: any
      try {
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
        await page.setViewport({ width: 1440, height: 900 })
        await page.evaluateOnNewDocument((token: string) => { localStorage.setItem('xy-token', token); localStorage.setItem('xy-role', 'student') }, tokens[0])
        for (const [index, scenario] of ['file', 'paste', 'drop', 'lost-response'].entries()) {
          const returnTo = `/student/wrong-book?notebook=${a}`
          await page.goto(`http://127.0.0.1:5193${returnTo}`)
          await page.waitForFunction((id: number) => document.querySelector<HTMLSelectElement>('.desktop-notebooks select')?.value === String(id), {}, a)
          await page.click('.header-actions .upload')
          await page.waitForSelector('[role=dialog][aria-label="上传错题"]')
          let cdp: any
          if (scenario === 'lost-response') {
            cdp = await page.createCDPSession()
            await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*wrong-question-uploads', requestStage: 'Response' }] })
            let lost = false
            cdp.on('Fetch.requestPaused', async (event: any) => {
              if (!lost) { lost = true; await cdp.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'Failed' }) }
              else await cdp.send('Fetch.continueRequest', { requestId: event.requestId })
            })
          }
          if (scenario === 'file') await (await page.$('input[aria-label="选择错题图片"]')).uploadFile(imagePath)
          else await page.evaluate((scenario: string, png: string) => {
            const transfer = new DataTransfer()
            transfer.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], 'synthetic.png', { type: 'image/png' }))
            if (scenario === 'drop') document.querySelector('.image-picker')!.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }))
            else document.querySelector('.dialog')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true }))
          }, scenario, image.toString('base64'))
          if (scenario === 'lost-response') {
            await page.waitForSelector('.dialog [role=alert]')
            assert.ok(await page.$('.image-picker img'))
            // The request has already committed to A. A route edit must not
            // mutate its original target when the same upload is retried.
            await page.evaluate(async (other: number) => {
              const router = (document.querySelector('#app') as any).__vue_app__.config.globalProperties.$router
              await router.replace({ query: { ...router.currentRoute.value.query, notebook: String(other) } })
            }, b)
            await page.click('.dialog .primary')
          }
          await page.waitForFunction(() => location.pathname.includes('/student/ai-teacher/wrong-question/'))
          assert.equal(new URL(page.url()).searchParams.get('returnTo'), returnTo)
          assert.equal((await counts()).find((book: any) => book.id === a).count, index + 1)
          if (cdp) await cdp.detach()
          await page.waitForSelector('.coach-header button')
          await page.click('.coach-header button')
          await page.waitForFunction(() => location.pathname === '/student/wrong-book')
          assert.equal(new URL(page.url()).searchParams.get('notebook'), String(a))
        }
        console.log(`Browser evidence: ${output}`)
      } finally { if (browser) await browser.close(); vite.kill('SIGTERM'); await new Promise(resolve => vite.once('exit', resolve)) }
    }
  } finally { await app.close(); await prisma.$disconnect() }
})
