import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { Global, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { hashSync } from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import express = require('express')
import { AiRouterService } from '../src/ai/ai-router.service'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import type { ChatCompletionPort, ChatCompletionRequest } from '../src/learning-core/ports/chat-completion.port'
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor'
import { PrismaCorrectionAttemptProcessor } from '../src/learning-core/adapters/prisma/prisma-correction-attempt-processor'
import { createPrismaWrongQuestionLifecycleStore, PrismaWrongQuestionLifecycleProcessor } from '../src/learning-core/correction/adapters/prisma-wrong-question-lifecycle-processor'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { CorrectionHandler } from '../src/learning-core/implementation/correction-handler'
import { CONTENT_CATALOG, INTERVENTION, LEARNING_PROJECTION, LEARNING_UNIT, TUTOR_QUALITY_FEEDBACK } from '../src/learning-core/public/v1'
import { IDENTITY_SELF_ACCOUNT } from '../src/identity-self-account/identity-self-account'
import { LEGACY_STUDENT_PROFILE_COMPATIBILITY } from '../src/identity-self-account/legacy-student-profile-compatibility'
import { SourceFileTicketService } from '../src/student/source-file-ticket.service'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { StudentController } from '../src/student/student.controller'
import { StudentReadAloudService } from '../src/student/student-read-aloud.service'
import { StudentService } from '../src/student/student.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { TestCenterAi } from '../src/test-center/test-center.ai'
import { StudentTestCenterCoachController, StudentTestCenterController, TeacherTestCenterController } from '../src/test-center/test-center.controller'
import { TestCenterService } from '../src/test-center/test-center.service'

const database = process.env.TEST_CENTER_DATABASE_URL
const title = '派发订正确认卷'
const linkedProgress = { completed: 32, pendingCorrection: 8, unsubmitted: 10 }
const advancedProgress = { completed: 33, pendingCorrection: 7, unsubmitted: 10 }

test('test center explains and corrects exactly one frozen dispatch without changing published answers', { skip: !database, timeout: 80_000 }, async t => {
  const target = new URL(database!)
  assert.equal(target.hostname, '127.0.0.1')
  assert.equal(target.pathname, '/test_center_test')
  const db = new PrismaClient({ datasources: { db: { url: database } } })
  t.after(() => db.$disconnect())
  const secret = randomUUID()
  process.env.JWT_SECRET = secret
  process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = randomUUID()
  const { AuthModule } = await import('../src/auth/auth.module')
  const jwt = new JwtService({ secret })
  const evidence = new PrismaLearningEvidenceAdapter(db as any)
  const lifecycle = new PrismaWrongQuestionLifecycleProcessor(createPrismaWrongQuestionLifecycleStore(db))
  const correction = new CorrectionHandler(new PrismaCorrectionAttemptProcessor(db as any, evidence, tx => evidence.inTransaction(tx), lifecycle))
  const disabledModel = { json() { assert.fail('Correction must not call the recognition/grading model') } }
  const coachModel = await db.aiModel.create({ data: {
    name: '隔离测试教练', provider: 'deepseek', modelCode: 'deepseek-chat', encryptedApiKey: 'fixture-only',
    maxTokensLimit: 2048, allowStudentSelect: 1,
  } })
  const modelRequests: ChatCompletionRequest[] = []
  let failNextExplanation = false
  const gateway: ChatCompletionPort = {
    async *stream() { assert.fail('The published-question explanation is not a streaming request') },
    async complete(request) {
      modelRequests.push(request)
      if (failNextExplanation) {
        failNextExplanation = false
        throw new Error('controlled upstream failure')
      }
      return { content: '两个一相加等于 2。先数一个，再数一个。' }
    },
  }
  const coach = new StudentWrongQuestionAiAnalysisService(db, new AdapterRegistry(), gateway,
    ChatGatewayRouting.fromEnv({
      STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED: 'true',
      AI_GATEWAY_MODEL_ALIASES: JSON.stringify({ 'deepseek:deepseek-chat': '879-fixture-coach' }),
    }, 'STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED'))
  @Global()
  @Module({ providers: [{ provide: 'PRISMA', useValue: db }], exports: ['PRISMA'] })
  class FixtureDatabase {}
  @Module({
    imports: [FixtureDatabase, AuthModule],
    controllers: [StudentController, StudentTestCenterCoachController, StudentTestCenterController, TeacherTestCenterController],
    providers: [
      TestCenterService,
      { provide: TestCenterAi, useValue: disabledModel },
      { provide: StudentWrongQuestionAiAnalysisService, useValue: coach },
      { provide: LEARNING_UNIT, useValue: correction },
      ...[INTERVENTION, CONTENT_CATALOG, LEARNING_PROJECTION, IDENTITY_SELF_ACCOUNT, LEGACY_STUDENT_PROFILE_COMPATIBILITY,
        TUTOR_QUALITY_FEEDBACK, StudentService, AiRouterService, SourceFileTicketService,
        StudentChatSessionService, StudentReadAloudService].map(provide => ({ provide, useValue: {} })),
    ],
  })
  class FixtureModule {}

  const app = await NestFactory.create(FixtureModule, { logger: false, abortOnError: false })
  t.after(() => app.close())
  app.setGlobalPrefix('api')
  app.useGlobalInterceptors(new TransformInterceptor())
  const browserExecutable = process.env.TEST_CENTER_CORRECTION_CHROME
  if (browserExecutable) {
    const dist = resolve(__dirname, '../../frontend/dist')
    assert.ok(existsSync(join(dist, 'index.html')), 'Build the actual frontend before the browser run')
    app.use(express.static(dist))
    app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) res.sendFile(join(dist, 'index.html'))
      else next()
    })
  }
  await app.listen(0, '127.0.0.1')
  const base = await app.getUrl()
  const service = app.get(TestCenterService)
  const salt = randomUUID().slice(0, 8)
  const makeUser = async (role: 'student' | 'teacher', label: string) => {
    const assignment = await db.role.upsert({ where: { name: role }, create: { name: role, displayName: role }, update: {} })
    return db.user.create({ data: { username: `879-${salt}-${label}`, password: 'fixture-only', name: label, roles: { create: { roleId: assignment.id } } } })
  }
  const teacher = await makeUser('teacher', '验收教师')
  const outsider = await makeUser('teacher', '其他教师')
  const students: Array<Awaited<ReturnType<typeof makeUser>>> = []
  for (let i = 0; i < 50; ++i) students.push(await makeUser('student', `学生${i + 1}`))
  const learner = students[8]
  const password = randomUUID()
  if (browserExecutable) await db.user.update({ where: { id: learner.id }, data: { password: hashSync(password, 4) } })
  const grade = await db.grade.create({ data: { name: '隔离年级', code: `879-${salt}` } })
  const group = await db.class.create({ data: {
    name: '隔离派发班', gradeId: grade.id, teachers: { create: { teacherId: teacher.id } },
    students: { create: students.map(student => ({ studentId: student.id })) },
  } })
  const initial = await service.createPaper(teacher.id, { title, subject: '数学' })
  const questionId = randomUUID()
  const question = {
    id: questionId, number: '1', type: 'single', stem: '1+1=?', material: '', answer: 'A', analysis: '两个一相加。',
    options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }, { label: 'C', content: '4' }],
    imageIds: [], warnings: [], maxCenti: 500, rubric: '',
  }
  const paper = await service.savePaper(teacher.id, initial.id, { title, revision: initial.revision, draft: { questions: [question] } })
  await service.confirm(teacher.id, paper.id, { revision: paper.revision })
  const dispatch = { revision: paper.revision, classId: group.id, deadline: null }
  const first = await service.dispatch(teacher.id, paper.id, { ...dispatch, studentIds: students.map(s => s.id), requestKey: randomUUID() })
  const second = await service.dispatch(teacher.id, paper.id, { ...dispatch, studentIds: [learner.id], requestKey: randomUUID() })
  assert.equal(first.versionId, second.versionId)
  const firstAttempts = await db.testCenterAttempt.findMany({ where: { taskId: first.id } })
  const selected = firstAttempts.find(a => a.studentId === learner.id)!
  const sibling = await db.testCenterAttempt.findUniqueOrThrow({ where: { taskId_studentId: { taskId: second.id, studentId: learner.id } } })
  async function publish(attempt: { id: string; studentId: number; revision: number }, answer: string, imageIds: string[] = []) {
    const answers = [{ questionId, text: answer, imageIds }]
    const submitted = await service.saveAnswers(attempt.studentId, attempt.id, { revision: attempt.revision, answers }, true)
    await service.publish(teacher.id, attempt.id, { revision: submitted.revision,
      grades: [{ questionId, earnedCenti: answer === 'A' ? 500 : 0, comment: '隔离复核' }] })
  }
  for (const [i, student] of students.slice(0, 40).entries()) {
    await publish(firstAttempts.find(a => a.studentId === student.id)!, i < 16 ? 'B' : 'A')
  }
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM1EAAAAASUVORK5CYII=', 'base64')
  const [handwritten] = await service.upload(learner.id, 'student', sibling.id, 'response',
    [{ buffer: image, originalname: 'fixture-private-answer.png', size: image.length } as Express.Multer.File])
  await publish(sibling, 'C', [handwritten.id])
  const token = (actor: typeof teacher, role: string) =>
    jwt.sign({ sub: actor.id, username: actor.username, type: 'access', activeRole: role, tver: actor.tokenVersion })
  async function request(actor: typeof teacher, role: string, route: string, body?: object, key?: string) {
    const response = await fetch(base + '/api/' + route, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token(actor, role)}`, 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
      body: body && JSON.stringify(body),
    })
    const result = await response.json() as { data?: any }
    return { status: response.status, data: result.data ?? result }
  }
  async function submit(actor: typeof teacher, attemptId: string, answer: string, key = randomUUID(), frozenId = questionId) {
    const wrongQuestion = await db.wrongQuestion.findFirstOrThrow({ where: { userId: actor.id } })
    return request(actor, 'student', `student/wrong-questions/${wrongQuestion.id}/review`,
      { answer, testCenter: { attemptId, questionId: frozenId } }, key)
  }
  for (const student of students.slice(0, 8)) {
    const attempt = firstAttempts.find(a => a.studentId === student.id)!
    const result = await submit(student, attempt.id, 'A')
    assert.equal(result.status, 201)
    assert.equal(result.data.isCorrect, true)
  }
  const originalWrong = await db.wrongQuestion.findFirstOrThrow({ where: { userId: learner.id } })
  assert.equal(originalWrong.sourceContextRef, `test-attempt:${sibling.id}`)
  const unbound = await request(learner, 'student', `student/wrong-questions/${originalWrong.id}/review`,
    { answer: 'A' }, randomUUID())
  assert.equal(unbound.status, 201)
  assert.equal(unbound.data.isCorrect, true)
  const wrongQuestion = await db.wrongQuestion.findUniqueOrThrow({ where: { id: originalWrong.id } })
  const before = await db.testCenterAttempt.findMany({ where: { id: { in: [selected.id, sibling.id] } }, orderBy: { id: 'asc' } })
  const initialFacts = await db.learnerQuestionAttempt.findMany({ where: { sourceRef: { in: before.map(a => `test_center:${a.id}`) } }, orderBy: { id: 'asc' } })
  const progress = async () => (await request(teacher, 'teacher', 'teacher/test-center/tasks')).data.find((task: { id: string }) => task.id === first.id).correctionProgress
  const read = async (attemptId: string) => (await request(learner, 'student', `student/test-center/attempts/${attemptId}`)).data
  assert.deepEqual(await progress(), linkedProgress, 'Teacher must distinguish completed, pending correction and unsubmitted')
  assert.equal((await read(selected.id)).corrections[0].wrongQuestionId, wrongQuestion.id)
  assert.equal((await read(sibling.id)).corrections[0].wrongQuestionId, wrongQuestion.id)
  assert.equal((await request(outsider, 'teacher', `teacher/test-center/attempts/${selected.id}`)).status, 404)
  assert.equal((await submit(students[9], selected.id, 'A')).status, 404)
  assert.equal((await submit(learner, selected.id, 'A', randomUUID(), randomUUID())).status, 404)
  assert.equal(await db.wrongQuestionReview.count({ where: { userId: { in: [learner.id, students[9].id] } } }), 1)

  const coachPath = (attemptId: string, frozenId: string = questionId) => `student/test-center/attempts/${attemptId}/questions/${frozenId}/coach`
  const selectedCoachPath = coachPath(selected.id)
  const selectedContext = await request(learner, 'student', selectedCoachPath)
  assert.equal(selectedContext.status, 200)
  assert.equal(selectedContext.data.originalAnswer, 'B')
  assert.equal(selectedContext.data.earnedCenti, 0)
  assert.equal(selectedContext.data.maxCenti, 500)
  assert.equal(selectedContext.data.question.stem, '1+1=?')
  assert.deepEqual(selectedContext.data.question.options, question.options)
  assert.equal('answer' in selectedContext.data.question, false)
  const pendingAttempt = firstAttempts.find(attempt => attempt.studentId === students[49].id)!
  const fullScoreAttempt = firstAttempts.find(attempt => attempt.studentId === students[20].id)!
  for (const invalid of [
    { actor: students[9], path: selectedCoachPath },
    { actor: learner, path: coachPath(selected.id, randomUUID()) },
    { actor: students[49], path: coachPath(pendingAttempt.id) },
    { actor: students[20], path: coachPath(fullScoreAttempt.id) },
  ]) {
    assert.equal((await request(invalid.actor, 'student', invalid.path)).status, 404)
    assert.equal((await request(invalid.actor, 'student', invalid.path, {})).status, 404)
  }
  assert.equal(modelRequests.length, 0)
  const siblingContext = await request(learner, 'student', coachPath(sibling.id.toUpperCase(), questionId.toUpperCase()))
  assert.equal(siblingContext.status, 200)
  assert.equal(siblingContext.data.question.id, questionId)
  assert.equal(siblingContext.data.originalAnswer, 'C')
  assert.deepEqual(siblingContext.data.originalAnswerImageIds, [handwritten.id])
  assert.equal((await fetch(base + '/api/student/test-center/assets/' + handwritten.id, {
    headers: { Authorization: `Bearer ${token(students[9], 'student')}` },
  })).status, 404)
  await db.aiModel.update({ where: { id: coachModel.id }, data: { isActive: 0 } })
  assert.equal((await request(learner, 'student', selectedCoachPath, {})).status, 503)
  await db.aiModel.update({ where: { id: coachModel.id }, data: { isActive: 1 } })
  assert.equal(modelRequests.length, 0)
  const staleBody = { questionTitle: '伪造题目', userAnswer: '伪造答案', earnedCenti: 500 }
  assert.equal((await request(learner, 'student', coachPath(sibling.id), staleBody)).status, 201)
  assert.equal(modelRequests[0].modelAlias, '879-fixture-coach')
  assert.match(String(modelRequests[0].messages[0].content), /【学生答案】C/)
  const siblingPrompt = String(modelRequests[0].messages[0].content)
  assert.match(siblingPrompt, /附件内容未提供给模型/)
  assert.ok(!siblingPrompt.includes(handwritten.id))
  assert.doesNotMatch(siblingPrompt, /fixture-private-answer|伪造|学生9|隔离复核|派发订正确认卷/)

  const firstKey = randomUUID()
  const wrong = await submit(learner, selected.id, 'C', firstKey)
  assert.equal(wrong.data.isCorrect, false)
  assert.deepEqual(await progress(), linkedProgress)
  assert.equal((await read(selected.id)).corrections[0].status, 'incorrect')
  assert.equal((await read(sibling.id)).corrections[0].status, 'pending')
  assert.deepEqual(await submit(learner, selected.id, 'C', firstKey), wrong)
  assert.equal((await submit(learner, sibling.id, 'C', firstKey)).status, 409)

  failNextExplanation = true
  if (!browserExecutable) {
    const failed = await request(learner, 'student', selectedCoachPath, {})
    assert.equal(failed.status, 503)
    assert.doesNotMatch(JSON.stringify(failed.data), /controlled upstream failure/)
    assert.equal((await request(learner, 'student', selectedCoachPath, {})).status, 201)
    assert.deepEqual(await progress(), linkedProgress)
    const key = randomUUID()
    const result = await submit(learner, selected.id, 'A', key)
    assert.equal(result.data.isCorrect, true)
    assert.deepEqual(await submit(learner, selected.id, 'A', key), result)
  } else {
    const puppeteer = require('../../frontend/node_modules/puppeteer-core')
    const browser = await puppeteer.launch({ executablePath: browserExecutable, headless: true, args: ['--no-sandbox'] })
    t.after(() => browser.close())
    async function openAs(actor: typeof teacher, role: string, location: string) {
      const context = await browser.createBrowserContext()
      const page = await context.newPage()
      await page.setViewport({ width: 1440, height: 900 })
      await page.evaluateOnNewDocument((access: string, activeRole: string) => {
        localStorage.setItem('xy-token', access)
        localStorage.setItem('xy-role', activeRole)
      }, token(actor, role), role)
      await page.goto(base + location, { waitUntil: 'domcontentloaded' })
      return page
    }
    const teacherPage = await openAs(teacher, 'teacher', `/teacher/test-center?task=${first.id}`)
    const assertCounts = async (counts: [number, number, number]) => teacherPage.waitForFunction((expected: number[]) =>
      ['已完成', '待订正', '未提交'].every((label, index) => [...document.querySelectorAll('.task-stat')].some(card =>
        card.querySelector('span')?.textContent?.trim() === label && Number(card.querySelector('b')?.textContent) === expected[index])),
    { timeout: 9000 }, counts)
    const output = process.env.TEST_CENTER_CORRECTION_EVIDENCE
    if (output) await mkdir(output, { recursive: true })
    const checkNewSession = async (passed: boolean) => {
      const context = await browser.createBrowserContext()
      try {
        const page = await context.newPage()
        await page.setViewport({ width: 1440, height: 900 })
        const resultPath = `/student/test-center?attempt=${selected.id}`
        await page.goto(base + '/login?redirect=' + encodeURIComponent(resultPath))
        await page.waitForSelector('#login-account')
        await page.type('#login-account', learner.username)
        await page.type('#login-password', password)
        const login = page.waitForResponse((res: any) => new URL(res.url()).pathname === '/api/auth/login')
        await page.click('.login-form button[type=submit]')
        assert.ok((await login).ok())
        await page.waitForSelector('.test-correction [role=status]', { timeout: 9000 })
        assert.equal(new URL(page.url()).searchParams.get('attempt'), selected.id)
        assert.equal(await page.$eval('.test-correction [role=status]', (el: HTMLElement) => el.innerText),
          passed ? '本次订正通过' : '本次订正未通过')
        assert.equal(await page.$eval('.answer-toolbar .badge', (el: HTMLElement) => el.innerText),
          passed ? '已完成' : '待订正')
        await page.click('.answer-toolbar [aria-label="返回测试列表"]')
        await page.waitForSelector('.student-test-row', { timeout: 9000 })
        const counts = await page.$$eval('.tabs .tab-count', (els: HTMLElement[]) => els.map(el => Number(el.innerText)))
        assert.deepEqual(counts, passed ? [1, 0, 1] : [2, 0, 0])
        assert.deepEqual(await page.$$eval('.student-test-row .badge', (els: HTMLElement[]) => els.map(el => el.innerText)),
          passed ? ['已完成'] : ['待订正', '待订正'])
        if (output) await page.screenshot({ path: join(output, passed ? 'list-after.png' : 'list-before.png') })
      } finally {
        await context.close()
      }
    }
    await assertCounts([32, 8, 10])
    if (output) await teacherPage.screenshot({ path: join(output, 'teacher-before.png') })
    const studentPage = await openAs(learner, 'student', `/student/test-center?attempt=${selected.id}`)
    const recording = output ? await studentPage.screencast({ path: join(output, 'scoped-correction.webm'), fps: 12 }) : undefined
    try {
      const explanationResponse = () => studentPage.waitForResponse((response: any) =>
        new URL(response.url()).pathname === `/api/${selectedCoachPath}` && response.request().method() === 'POST')
      const firstExplanation = explanationResponse()
      await studentPage.locator('aria/AI 教练讲解').setTimeout(9000).click()
      assert.equal((await firstExplanation).status(), 503)
      await studentPage.waitForFunction(() => document.body.innerText.includes('重试讲解'))
      assert.match(await studentPage.$eval('.test-coach-question', (el: HTMLElement) => el.innerText), /1\+1=\?[\s\S]+原作答[\s\S]+B[\s\S]+原得分[\s\S]+0\s*\/\s*5/)
      assert.deepEqual(await progress(), linkedProgress)
      assert.equal((await read(selected.id)).corrections[0].status, 'incorrect')
      if (output) await studentPage.screenshot({ path: join(output, 'coach-retry.png') })

      const retry = explanationResponse()
      await studentPage.locator('aria/重试讲解').setTimeout(9000).click()
      assert.equal((await retry).status(), 201)
      await studentPage.waitForFunction(() => document.querySelector('.test-coach-explanation')?.textContent?.includes('两个一相加等于 2'))
      if (output) await studentPage.screenshot({ path: join(output, 'coach-explanation.png') })
      assert.deepEqual(await progress(), linkedProgress)
      assert.equal((await read(selected.id)).corrections[0].status, 'incorrect')
      await studentPage.locator('aria/返回原题继续订正').setTimeout(9000).click()
      const field = studentPage.locator('.test-correction textarea').setTimeout(9000)
      await studentPage.waitForFunction((id: string) =>
        new URLSearchParams(location.search).get('question') === id && document.activeElement?.id === 'test-question-0',
      { timeout: 9000 }, questionId)
      await studentPage.reload({ waitUntil: 'domcontentloaded' })
      await studentPage.waitForFunction((id: string) =>
        new URLSearchParams(location.search).get('attempt') === id && document.activeElement?.id === 'test-question-0',
      { timeout: 9000 }, selected.id)
      if (output) await studentPage.screenshot({ path: join(output, 'coach-return.png') })
      assert.equal(await studentPage.$eval('.answer-toolbar .badge', (el: HTMLElement) => el.innerText), '待订正')
      await checkNewSession(false)

      failNextExplanation = true
      const failedAgain = studentPage.waitForResponse((response: any) =>
        new URL(response.url()).pathname.toLowerCase() === `/api/${selectedCoachPath}` && response.request().method() === 'POST')
      await studentPage.goto(base + `/student/ai-teacher/test-center/${selected.id.toUpperCase()}/questions/${questionId.toUpperCase()}`, { waitUntil: 'domcontentloaded' })
      assert.equal((await failedAgain).status(), 503)
      await studentPage.waitForSelector('.test-coach-page [role="alert"]')
      await studentPage.locator('aria/返回原题继续订正').setTimeout(9000).click()
      await studentPage.waitForFunction((id: string) =>
        new URLSearchParams(location.search).get('question') === id && document.activeElement?.id === 'test-question-0',
      { timeout: 9000 }, questionId)
      assert.equal((await read(selected.id)).corrections[0].status, 'incorrect')
      assert.deepEqual(await progress(), linkedProgress)
      await field.fill('A')
      const requestPath = `/api/student/wrong-questions/${wrongQuestion.id}/review`
      const browserSubmission = studentPage.waitForResponse((response: any) =>
        new URL(response.url()).pathname === requestPath && response.request().method() === 'POST')
      await studentPage.locator('aria/提交订正').setTimeout(9000).click()
      const response = await browserSubmission
      assert.equal(response.status(), 201)
      const key = response.request().headers()['idempotency-key']
      assert.ok(key)
      const replay = await submit(learner, selected.id, 'A', key)
      assert.equal(replay.data.isCorrect, true)
      const showsPass = () => studentPage.waitForFunction(() => document.body.innerText.includes('本次订正通过'))
      await showsPass()
      assert.equal(await studentPage.$eval('.answer-toolbar .badge', (el: HTMLElement) => el.innerText), '已完成')
      await studentPage.reload({ waitUntil: 'domcontentloaded' })
      await showsPass()
      assert.equal(await studentPage.$eval('.answer-toolbar .badge', (el: HTMLElement) => el.innerText), '已完成')
      if (output) await studentPage.screenshot({ path: join(output, 'student-correct-after-refresh.png') })
      await checkNewSession(true)
    } finally {
      await recording?.stop()
    }
    await teacherPage.reload({ waitUntil: 'domcontentloaded' })
    await assertCounts([33, 7, 10])
    if (output) await teacherPage.screenshot({ path: join(output, 'teacher-after.png') })
  }
  assert.equal(modelRequests.length, browserExecutable ? 4 : 3)
  const firstDispatchPrompt = String(modelRequests[1].messages[0].content)
  assert.ok(modelRequests.slice(2).every(request => request.messages[0].content === firstDispatchPrompt))
  assert.match(firstDispatchPrompt, /【题目】1\+1=\?[\s\S]+【学生答案】B[\s\S]+【正确答案】A[\s\S]+【本次已公布得分】0 \/ 5/)
  assert.doesNotMatch(firstDispatchPrompt, /【学生答案】C|学生9|隔离复核|派发订正确认卷/)
  assert.deepEqual(await progress(), advancedProgress)
  const ownTasks = (await request(learner, 'student', 'student/test-center/tasks')).data
  assert.equal(ownTasks.find((a: { id: string }) => a.id === selected.id).correctionState, 'completed')
  assert.equal(ownTasks.find((a: { id: string }) => a.id === sibling.id).correctionState, 'pending')
  assert.ok(ownTasks.every((a: object) => !('correctionReviews' in a || 'answers' in a || 'finalGrades' in a)))
  assert.equal((await read(selected.id)).correctionState, 'completed')
  assert.equal((await read(sibling.id)).correctionState, 'pending')
  assert.equal('correctionState' in (await request(students[49], 'student', 'student/test-center/tasks')).data[0], false)
  assert.equal((await read(selected.id)).corrections[0].status, 'correct')
  assert.equal((await read(sibling.id)).corrections[0].status, 'pending')
  assert.equal((await request(teacher, 'teacher', `teacher/test-center/attempts/${selected.id}`)).data.corrections[0].status, 'correct')
  assert.equal(await db.wrongQuestionReview.count({ where: { userId: learner.id } }), 3)
  assert.deepEqual(await db.wrongQuestion.findUniqueOrThrow({ where: { id: wrongQuestion.id } }), wrongQuestion)
  assert.deepEqual(await db.testCenterAttempt.findMany({ where: { id: { in: [selected.id, sibling.id] } }, orderBy: { id: 'asc' } }), before)
  assert.deepEqual(await db.learnerQuestionAttempt.findMany({ where: { sourceRef: { in: before.map(a => `test_center:${a.id}`) } }, orderBy: { id: 'asc' } }), initialFacts)

  await t.test('text corrections preserve case in the grade, saved answer, retry and task progress', async () => {
    const title = '英文缩写的大小写'
    const draft = await service.createPaper(teacher.id, { title, subject: '英语' })
    const questions = ['blank', 'written'].map((type, i) => ({
      ...question, id: randomUUID(), number: String(i + 1), type, options: [],
      stem: i ? '按原文抄写缩写 Co。' : '按示例 Co 补全缩写 ____。', answer: 'Co', analysis: '',
    }))
    const saved = await service.savePaper(teacher.id, draft.id, { title, revision: draft.revision, draft: { questions } })
    await service.confirm(teacher.id, saved.id, { revision: saved.revision })
    const task = await service.dispatch(teacher.id, saved.id, {
      ...dispatch, revision: saved.revision, studentIds: [learner.id], requestKey: randomUUID(),
    })
    const attempt = await db.testCenterAttempt.findFirstOrThrow({ where: { taskId: task.id } })
    const submitted = await service.saveAnswers(learner.id, attempt.id, {
      revision: attempt.revision, answers: questions.map(q => ({ questionId: q.id, text: 'C', imageIds: [] })),
    }, true)
    await service.publish(teacher.id, attempt.id, {
      revision: submitted.revision, grades: questions.map(q => ({ questionId: q.id, earnedCenti: 0, comment: '' })),
    })
    const counts = async () => (await request(teacher, 'teacher', 'teacher/test-center/tasks')).data
      .find((item: { id: string }) => item.id === task.id).correctionProgress
    for (const q of questions) {
      const entry = async () => (await read(attempt.id)).corrections.find((item: { questionId: string }) => item.questionId === q.id)
      const route = 'student/wrong-questions/' + (await entry()).wrongQuestionId + '/review'
      const correct = (answer: string, key = randomUUID()) => request(learner, 'student', route,
        { answer, testCenter: { attemptId: attempt.id, questionId: q.id } }, key)
      const key = randomUUID()
      const failed = await correct('CO', key)
      assert.equal(failed.status, 201)
      assert.equal(failed.data.isCorrect, false, q.type + ' must distinguish CO from Co')
      assert.deepEqual(await correct('CO', key), failed)
      assert.equal((await correct('Co', key)).status, 409)
      assert.equal((await entry()).submittedAnswer, 'CO')
      assert.equal((await read(attempt.id)).correctionState, 'pending')
      assert.deepEqual(await counts(), { completed: 0, pendingCorrection: 1, unsubmitted: 0 })
      assert.equal((await correct('Co')).data.isCorrect, true)
      assert.equal((await entry()).submittedAnswer, 'Co')
      assert.equal(await db.wrongQuestionReview.count({ where: { testCenterAttemptId: attempt.id, testCenterQuestionId: q.id } }), 2)
    }
    assert.equal((await read(attempt.id)).correctionState, 'completed')
    assert.deepEqual(await counts(), { completed: 1, pendingCorrection: 0, unsubmitted: 0 })
  })
})
