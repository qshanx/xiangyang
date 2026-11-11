import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { Controller, Get, Module, Req } from '@nestjs/common'
import { spawn } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { APP_GUARD, APP_INTERCEPTOR, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from '../src/student/student-wrong-question-legacy-book'
import { STUDENT_WRONG_QUESTION_LEGACY_MASTERY } from '../src/student/student-wrong-question-legacy-mastery'
import { QuestionCoachingService } from '../src/student/question-coaching/question-coaching.service'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { WrongQuestionConversationSession } from '../src/student/wrong-question-conversation'
import { createPrismaWrongQuestionNotebookOwner, createPrismaWrongQuestionCoachingOwner, createPrismaPhotoCollectionOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
test('manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute', { skip: !url, timeout: 120_000 }, async () => {
  // Ordinary CI discovers this opt-in test without dedicated database/auth configuration.
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const target = new URL(url!)
  assert.equal(target.hostname, '127.0.0.1')
  assert.equal(target.pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const cropped: Array<{ width: number; height: number; digest: string }> = []
  let recognized = 0
  const tutorImages: string[] = []
  const ai: any = {
    recognizePhotoStudyQuestionImage: async (image: { data: Buffer }) => {
      const metadata = await sharp(image.data).metadata()
      cropped.push({ width: metadata.width!, height: metadata.height!, digest: createHash('sha256').update(image.data).digest('hex') })
      recognized++
      return { title: `合成题 ${recognized}`, type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: String(recognized), analysis: `合成解析 ${recognized}`, difficulty: 1, knowledgePoints: [], stepHints: [], pitfalls: [], variants: [] }
    },
    reviewUploadedQuestion: async (card: any, official: boolean) => {
      assert.equal(official, true)
      return { correctAnswer: card.correctAnswer || '1', analysis: card.analysis || '合成解析' }
    },
    discussLearningStream: async function* (input: any, _signal: AbortSignal, official: boolean) {
      assert.equal(official, true)
      for (const message of input.messages) for (const part of Array.isArray(message.content) ? message.content : []) {
        if (part.type === 'image_url') tutorImages.push(createHash('sha256').update(Buffer.from(part.image_url.url.split(',')[1], 'base64')).digest('hex'))
      }
      yield '请先说明这道题的已知条件，再说说你的计算理由。'
    },
  }
  let app: Awaited<ReturnType<typeof NestFactory.create>> | undefined
  try {
    const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
    const seed = Date.now().toString(36)
    const students = await Promise.all(['manual-owner', 'manual-other'].map(name => prisma.user.create({ data: { username: `${name}-${seed}`, name, password: 'test' } })))
    await prisma.userRole.createMany({ data: students.map(user => ({ userId: user.id, roleId: role.id })) })
    const owner = students[0].id, foreign = students[1].id
    const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
    const photos = new PhotoStudyService(prisma, notebooks, createPrismaPhotoCollectionOwner(prisma))
    const recognition = new PhotoRecognitionService(prisma, ai, photos)
    const collection = new PhotoCollectionService(prisma, ai, createPrismaPhotoCollectionOwner(prisma))
    const coaching = new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma), new WrongQuestionConversationSession(prisma, ai)), ai)
    const uploads = new StudentUploadedWrongQuestionService(prisma, ai, coaching)
    @Controller('auth') class TestAuthController {
      @Get('me') me(@Req() req: any) { return { id: req.user.id, username: req.user.username, name: req.user.name, status: 1, activeRole: 'student', availableRoles: ['student'], roles: ['student'], permissions: [] } }
    }
    @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [TestAuthController, PhotoStudyController, StudentNotebooksController, StudentUploadedWrongQuestionController, StudentWrongQuestionBookController], providers: [JwtStrategy,
      { provide: 'PRISMA', useValue: prisma }, { provide: PhotoStudyService, useValue: photos }, { provide: PhotoRecognitionService, useValue: recognition },
      { provide: PhotoCollectionService, useValue: collection }, { provide: StudentNotebooksService, useValue: notebooks },
      { provide: StudentUploadedWrongQuestionService, useValue: uploads }, { provide: QuestionCoachingService, useValue: coaching },
      { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
      { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: { list: async () => new Map() } },
      { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard }, { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    ] }) class FixtureModule {}
    app = await NestFactory.create(FixtureModule, { logger: ['error'] })
    app.setGlobalPrefix('api')
    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    const token = (id: number) => new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: id, username: `student-${id}`, type: 'access', activeRole: 'student', tver: 1 })
    const call = async (path: string, method = 'GET', body?: unknown, actor = owner) => {
      const response = await fetch(`${base}/api${path}`, { method, headers: { Authorization: `Bearer ${token(actor)}`, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) })
      const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : Buffer.from(await response.arrayBuffer())
      return { status: response.status, headers: response.headers, data: data as any }
    }
    const notebook = (await call('/student/wrong-question-notebooks', 'POST', { name: '本次合成题' })).data.data
    const image = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900">
      <rect width="600" height="900" fill="#ffffff"/>
      <path d="M0 300H600 M0 600H600" stroke="#777" stroke-width="2"/>
      <text x="45" y="105" font-size="42" fill="#17251f">1. 2 + 3 = ?</text>
      <text x="45" y="405" font-size="42" fill="#17251f">2. 7 - 4 = ?</text>
      <text x="45" y="705" font-size="42" fill="#17251f">3. 6 x 2 = ?</text>
    </svg>`)).png().toBuffer()
    const run = async (total: number) => {
      const batch = (await call('/student/photo-study/batches', 'POST', { mode: 'collect', collectionStyle: 'manual_single', targetNotebookId: notebook.id, requestId: `batch-${total}` })).data.data
      assert.equal(batch.collectionStyle, 'manual_single')
      const form = new FormData()
      form.set('file', new Blob([Uint8Array.from(image)], { type: 'image/png' }), 'synthetic.png')
      form.set('requestId', `page-${total}`)
      let current = (await call(`/student/photo-study/batches/${batch.id}/pages`, 'POST', form)).data.data
      assert.equal(current.pages.length, 1)
      const pageId = current.pages[0].id
      const wrongIds: number[] = []
      for (let i = 0; i < total; i++) {
        const rect = { x: 0, y: i * 300, width: 600, height: 300 }
        const created = await call(`/student/photo-study/batches/${batch.id}/candidates`, 'POST', { regions: [{ pageId, rect }], expectedRevision: current.revision, requestId: `candidate-${total}-${i}` })
        assert.equal(created.status, 201)
        current = created.data.data
        const candidate = current.candidates.find((item: any) => item.status === 'located' && !wrongIds.includes(item.wrongQuestionId))
        assert.ok(candidate)
        const read = await call(`/student/photo-study/candidates/${candidate.id}/recognize`, 'POST', { expectedRevision: candidate.revision })
        assert.equal(read.status, 200)
        assert.equal(read.data.data.status, 'ready')
        current = (await call(`/student/photo-study/batches/${batch.id}`)).data.data
        const ready = current.candidates.find((item: any) => item.id === candidate.id)
        const collected = await call(`/student/photo-study/batches/${batch.id}/collect`, 'POST', { expectedBatchRevision: current.revision, targetNotebookId: notebook.id, candidates: [{ id: candidate.id, expectedRevision: ready.revision }], requestId: `collect-${total}-${i}` })
        assert.equal(collected.status, 200)
        const wrongId = collected.data.data[0].wrongQuestionId
        assert.ok(wrongId)
        wrongIds.push(wrongId)
        current = (await call(`/student/photo-study/batches/${batch.id}`)).data.data
        assert.equal(current.status, 'draft')
      }
      assert.equal((await call(`/student/photo-study/batches/${batch.id}`, 'GET', undefined, foreign)).status, 404)
      assert.equal((await call(`/student/photo-study/batches/${batch.id}/complete`, 'POST', { expectedRevision: current.revision, requestId: `foreign-${total}` }, foreign)).status, 404)
      const finish = await call(`/student/photo-study/batches/${batch.id}/complete`, 'POST', { expectedRevision: current.revision, requestId: `finish-${total}` })
      assert.equal(finish.status, 200)
      assert.equal(finish.data.data.status, 'completed')
      assert.equal(finish.headers.get('cache-control'), 'private, no-store')
      assert.equal((await prisma.photoStudyPage.count({ where: { batchId: batch.id } })), 1)
      assert.equal((await prisma.wrongQuestion.count({ where: { id: { in: wrongIds }, userId: owner, notebookId: notebook.id } })), total)
      for (const wrongId of wrongIds) {
        const source = await call(`/student/wrong-questions/${wrongId}/source-image`)
        assert.equal(source.status, 200)
        assert.ok(source.data.length > 0)
        assert.equal((await call(`/student/wrong-questions/${wrongId}/source-image`, 'GET', undefined, foreign)).status, 404)
      }
      return { batchId: batch.id, wrongIds }
    }
    const three = await run(3)
    const one = await run(1)
    // Reuse an existing owner's image to prepare an independent whole-page review;
    // retries must not duplicate the page or rewrite the original question/history.
    const originalId = three.wrongIds[0]
    const before = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: originalId } })
    const sourceImage = await call(`/student/wrong-questions/${originalId}/source-image`)
    assert.equal(sourceImage.status, 200)
    const repairRequest = { mode: 'collect', targetNotebookId: notebook.id, requestId: `split-old-${originalId}-${notebook.id}` }
    const repair = await call('/student/photo-study/batches', 'POST', repairRequest)
    const retry = await call('/student/photo-study/batches', 'POST', repairRequest)
    assert.equal(repair.status, 201); assert.equal(retry.data.data.id, repair.data.data.id)
    const upload = () => { const form = new FormData(); form.set('file', new Blob([Uint8Array.from(sourceImage.data)], { type: sourceImage.headers.get('content-type')! }), 'original.png'); form.set('requestId', `${repairRequest.requestId}-page`); return form }
    const firstPage = await call(`/student/photo-study/batches/${repair.data.data.id}/pages`, 'POST', upload())
    const secondPage = await call(`/student/photo-study/batches/${repair.data.data.id}/pages`, 'POST', upload())
    assert.equal(firstPage.status, 201); assert.equal(secondPage.data.data.pages.length, 1)
    assert.equal((await call(`/student/photo-study/batches/${repair.data.data.id}`, 'GET', undefined, foreign)).status, 404)
    assert.deepEqual(await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: originalId } }), before)
    assert.deepEqual(cropped.map(item => [item.width, item.height]), Array.from({ length: 4 }, () => [600, 300]))
    assert.equal(new Set(cropped.slice(0, 3).map(item => item.digest)).size, 3)
    assert.equal((await prisma.wrongQuestion.count({ where: { id: { in: one.wrongIds } } })), 1)
    const list = await call('/student/wrong-questions')
    assert.equal(list.status, 200)
    assert.equal(list.data.data.filter((item: any) => three.wrongIds.includes(item.id)).length, 3)
    assert.equal(list.data.data.find((item: any) => item.id === three.wrongIds[1]).notebookId, notebook.id)
    if (process.env.PHOTO_STUDY_REAL_BROWSER === '1') {
      const output = await mkdtemp('/private/tmp/issue905-real-browser-')
      const imagePath = `${output}/synthetic-three-question-page.png`
      await writeFile(imagePath, image)
      const vite = spawn('./node_modules/.bin/vite', ['--host', '127.0.0.1', '--port', '5193', '--strictPort'], {
        cwd: '../frontend', env: { ...process.env, VITE_API_PROXY_TARGET: base }, stdio: 'ignore',
      })
      let browser: any
      try {
        let ready = false
        for (let attempt = 0; attempt < 100; attempt++) {
          if (vite.exitCode !== null) throw new Error('Vite failed to start')
          try { const response = await fetch('http://127.0.0.1:5193/'); if (response.ok) { ready = true; break } } catch {}
          await new Promise(resolve => setTimeout(resolve, 200))
        }
        assert.equal(ready, true, 'Vite ready')
        const puppeteer = require('../../frontend/node_modules/puppeteer-core')
        browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
        const page = await browser.newPage()
        await page.evaluateOnNewDocument((value: string) => { localStorage.setItem('xy-token', value); localStorage.setItem('xy-role', 'student') }, token(owner))
        await page.setViewport({ width: 1440, height: 900 })
        await page.goto(`http://127.0.0.1:5193/student/photo-study?mode=collect&collectionStyle=manual_single&notebook=${notebook.id}`, { waitUntil: 'domcontentloaded' })
        await page.waitForSelector('.desktop-upload .upload-target button', { timeout: 20_000 })
        const chooser = page.waitForFileChooser()
        await page.click('.desktop-upload .upload-target button')
        await (await chooser).accept([imagePath])
        for (let i = 1; i <= 3; i++) {
          await page.waitForSelector('.manual-crop .manual-primary:not(:disabled)', { timeout: 20_000 })
          const setField = async (index: number, value: number) => {
            await page.evaluate((field: number, next: number) => {
              const input = document.querySelectorAll<HTMLInputElement>('.region-fields input')[field]
              input.value = String(next)
              input.dispatchEvent(new Event('change', { bubbles: true }))
            }, index, value)
            await page.waitForFunction(() => document.querySelector('.region-heading span')?.textContent === '已保存', { timeout: 20_000 })
          }
          if (i > 1) await setField(1, (i - 1) * 300)
          await setField(3, 300)
          await page.click('.manual-crop .manual-primary')
          await page.waitForSelector('.review-footer .primary:not(:disabled)', { timeout: 20_000 })
          if (i === 1) {
            for (const [selector, value] of [['.card-fields textarea', '学生校正后的题干：2 + 3 = ?'], ['.card-fields > label input', '我原先写了 4']]) {
              await page.$eval(selector, (input: HTMLInputElement, text: string) => {
                input.value = text
                input.dispatchEvent(new Event('input', { bubbles: true }))
                input.dispatchEvent(new Event('change', { bubbles: true }))
              }, value)
              await page.waitForFunction(() => !document.querySelector('.review-heading [role=status]') && document.querySelector('.candidate-title')?.textContent?.includes('待识别'), { timeout: 20_000 })
            }
            assert.equal(await page.$eval('.review-footer .primary', (button: HTMLButtonElement) => button.disabled), true)
            await page.waitForSelector('.card-actions button:not(:disabled)', { visible: true, timeout: 5_000 })
            assert.equal(await page.$eval('.card-actions button', (button: HTMLButtonElement) => button.textContent), '重新核验题目')
            await page.click('.card-actions button')
            await page.waitForSelector('.review-footer .primary:not(:disabled)', { timeout: 20_000 })
            assert.equal(await page.$eval('.card-fields textarea', (input: HTMLTextAreaElement) => input.value), '学生校正后的题干：2 + 3 = ?')
            assert.equal(await page.$eval('.card-fields > label input', (input: HTMLInputElement) => input.value), '我原先写了 4')
          }
          await page.click('.review-footer .primary')
          await page.waitForFunction((count: number) => document.querySelector('.manual-result [role=status]')?.textContent?.includes(`已收录 ${count} 道`), { timeout: 20_000 }, i)
          if (i < 3) await page.click('.manual-actions button:first-child')
        }
        await page.screenshot({ path: `${output}/desktop-collected.png`, fullPage: true })
        await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
        await page.waitForFunction(() => document.querySelector('.manual-result [role=status]')?.textContent?.includes('已收录 3 道'), { timeout: 20_000 })
        await page.waitForSelector('.manual-actions button:last-child:not(:disabled)', { visible: true })
        assert.equal(await page.$$eval('.manual-actions button', (buttons: HTMLButtonElement[]) => buttons.every(button => !button.disabled && button.getBoundingClientRect().width > 0)), true)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
        await page.screenshot({ path: `${output}/mobile-collected.png`, fullPage: true })
        await page.click('.manual-actions button:last-child')
        await page.waitForFunction(() => location.pathname === '/student/wrong-book', { timeout: 20_000 })
        assert.equal(new URL(page.url()).searchParams.get('notebook'), String(notebook.id))
        const browserBatches = await prisma.photoStudyBatch.findMany({ where: { userId: owner, collectionStyle: 'manual_single' }, orderBy: { createdAt: 'desc' }, take: 1, include: { pages: true, candidates: true } })
        assert.equal(browserBatches[0].pages.length, 1)
        assert.equal(browserBatches[0].candidates.filter(candidate => candidate.wrongQuestionId).length, 3)
        assert.equal(browserBatches[0].status, 'completed')
        const ordered = browserBatches[0].candidates.sort((a, b) => (a.regions as any)[0].rect.y - (b.regions as any)[0].rect.y)
        const edited = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: ordered[0].wrongQuestionId! }, include: { question: true } })
        assert.equal(edited.question.title, '学生校正后的题干：2 + 3 = ?')
        assert.equal(edited.userAnswer, '我原先写了 4')
        assert.equal(ordered[0].status, 'collected')
        assert.deepEqual(ordered.map(candidate => (candidate.regions as any)[0].rect), [0, 300, 600].map(y => ({ x: 0, y, width: 600, height: 300 })))
        assert.equal(new Set(cropped.slice(-3).map(item => item.digest)).size, 3)
        const secondId = ordered[1].wrongQuestionId!
        await page.setViewport({ width: 1440, height: 900 })
        await page.goto(`http://127.0.0.1:5193/student/wrong-book?book=list&status=pending&notebook=${notebook.id}&detail=${secondId}`, { waitUntil: 'domcontentloaded' })
        await page.waitForSelector('.notebook-question-detail [data-testid="learn-question"]', { timeout: 20_000 })
        assert.match(await page.$eval('.notebook-question-detail', (node: Element) => node.textContent || ''), /合成题/)
        const coachApi = await call(`/student/wrong-questions/${secondId}/coaching`)
        assert.equal(coachApi.status, 200, JSON.stringify(coachApi.data))
        assert.equal(coachApi.data.data.wrongQuestionId, secondId, `coach keys=${Object.keys(coachApi.data.data)}`)
        await page.screenshot({ path: `${output}/second-question-detail.png`, fullPage: true })
        await page.click('.notebook-question-detail [data-testid="learn-question"]')
        await page.waitForFunction((id: number) => location.pathname === `/student/ai-teacher/wrong-question/${id}`, { timeout: 20_000 }, secondId)
        try { await page.waitForSelector('.phase-steps button', { timeout: 5_000 }) }
        catch { await page.screenshot({ path: `${output}/coach-failed.png`, fullPage: true }); throw new Error(`Coach page failed: ${await page.$eval('body', (node: Element) => node.textContent?.slice(-500) || '')}`) }
        assert.equal(await page.$$eval('.phase-steps button', (nodes: Element[]) => nodes.length), 4)
        await page.screenshot({ path: `${output}/second-question-coach.png`, fullPage: true })
        await page.click('.phase-steps button:nth-child(2)')
        try { await page.waitForFunction(() => document.querySelector('.phase-steps button:nth-child(2)')?.classList.contains('active'), { timeout: 5_000 }) }
        catch { await page.screenshot({ path: `${output}/coach-action-failed.png`, fullPage: true }); throw new Error(`Coach action failed: ${await page.$eval('body', (node: Element) => node.textContent?.slice(-500) || '')}`) }
        await page.type('.composer textarea', '我先找已知条件，再列式计算。')
        await page.$eval('.composer', (form: HTMLFormElement) => form.requestSubmit())
        await page.waitForFunction(() => document.querySelector('.messages .assistant[data-status="complete"]')?.textContent?.includes('计算理由'), { timeout: 20_000 })
        assert.deepEqual(tutorImages, [cropped.at(-2)!.digest])
        const saved = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: secondId } })
        assert.equal((saved.coachingState as any).conversation.stage, 'explain')
        const savedMessages = (saved.coachingState as any).conversation.messages
        assert.equal(savedMessages.length, 4, 'initial learning map and explicit explanation each persist one exchange')
        assert.equal(savedMessages.at(-2).content, '我先找已知条件，再列式计算。')
        assert.equal(savedMessages.at(-1).status, 'complete')
        assert.equal(saved.correctionStatus, 'pending')
        assert.equal(saved.isMastered, 0)
        assert.equal((await call(`/student/wrong-questions/${secondId}/coaching/action`, 'POST', { action: 'conversation_send', requestId: 'foreign-tutor', stage: 'explain', message: 'foreign' }, foreign)).status, 404)
        await page.reload({ waitUntil: 'domcontentloaded' })
        await page.waitForFunction(() => document.querySelector('.phase-steps button:nth-child(2)')?.classList.contains('active') && document.querySelector('.messages .assistant[data-status="complete"]')?.textContent?.includes('计算理由'), { timeout: 20_000 })
        await page.screenshot({ path: `${output}/coach-saved-reloaded.png`, fullPage: true })
        await page.click('.coach-header button')
        await page.waitForFunction(() => location.pathname === '/student/wrong-book', { timeout: 20_000 })
        assert.equal(new URL(page.url()).searchParams.get('notebook'), String(notebook.id))
        console.log(`Browser evidence: ${output}`)
      } finally {
        if (browser) await browser.close()
        vite.kill('SIGTERM')
      }
    }
  } finally {
    if (app) await app.close()
    await prisma.$disconnect()
  }
})
