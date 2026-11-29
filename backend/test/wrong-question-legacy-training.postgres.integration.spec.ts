import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { PrismaClient, type Prisma } from '@prisma/client'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { encrypt } from '../src/common/crypto.util'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { newCoaching } from '../src/student/question-coaching/question-coaching.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'

const database = process.env.PHOTO_AGENT_BROWSER_DATABASE_URL || process.env.NOTEBOOK_TEST_DATABASE_URL
const correct = '(x-1)^2，因为中间项-2x=2·x·(-1)，所以括号里用减号。'
const wrongSign = '(x+1)^2，因为括号里应当用加号。'
const wrongExpansion = '(x-1)^2=x²+2x+1，因为一次项是+2x。'
const wrongReason = '(x-1)^2，因为中间项为正数，所以括号里用减号。'
const unclear = '(x-1)^2，反正就是这个。'
const stem = '分解 x²−2x+1，并说明符号依据。'

test('#538 legacy HTTP grading preserves equivalent reasoning and atomic five-question receipts', { skip: !database }, async t => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  assert.match(new URL(database!).pathname, /^\/(photo_agent_browser_test|xiangyang_regression)$/)
  process.env.JWT_SECRET ||= 'legacy-training-isolated-jwt'
  process.env.ENCRYPTION_KEY ||= 'legacy-training-isolated-encryption'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  const suffix = randomUUID()
  const fixtureName = 'legacy-' + suffix
  let fixtureUserId = 0
  const requests: string[] = []
  let pause: (() => Promise<void>) | undefined
  const aiDatabase = {
    aiModel: { findMany: ({ where, ...args }: Prisma.AiModelFindManyArgs = {}) => prisma.aiModel.findMany({ ...args, where: { ...where, name: fixtureName } }) },
    $executeRaw: prisma.$executeRaw.bind(prisma),
  } as unknown as PrismaClient
  const ai = new StudentWrongQuestionAiAnalysisService(aiDatabase, new AdapterRegistry(), {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
    const wire = JSON.parse(String(init?.body))
    const input = JSON.parse(wire.messages.at(-1).content)
    assert.equal(input.question.title, stem)
    assert.match(wire.messages[0].content, /理由/)
    assert.ok(init?.signal)
    assert.ok(wire.max_tokens <= 800)
    requests.push(input.answer)
    await pause?.()
    const verdict = input.answer === correct ? 'correct' : input.answer === unclear ? 'uncertain' : 'incorrect'
    return Response.json({ choices: [{ message: { content: JSON.stringify({ verdict, feedback: '受控核验因式和一次项。' }) } }] })
  })
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [StudentUploadedWrongQuestionController], providers: [
    JwtStrategy, { provide: 'PRISMA', useValue: prisma }, StudentUploadedWrongQuestionService,
    { provide: StudentWrongQuestionAiAnalysisService, useValue: ai },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
  ] }) class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: false })
  try {
    const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
    const user = await prisma.user.create({ data: { username: fixtureName, password: 'unused', name: '合成学生', roles: { create: { roleId: role.id } } } })
    fixtureUserId = user.id
    const bank = await prisma.questionBank.create({ data: { name: fixtureName, createdById: user.id } })
    await prisma.aiModel.create({ data: { name: fixtureName, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', encryptedApiKey: encrypt('synthetic-legacy-538'), maxTokensLimit: 4096, connectionStatus: 1, isDefault: 1 } })
    const definitions = [
      { type: 'single_choice', title: '选择题一', correctAnswer: 'A' },
      { type: 'single_choice', title: '选择题二', correctAnswer: 'B' },
      { type: 'short_answer', title: '分解 x²−12x+36', correctAnswer: '$(x-6)^2$' },
      { type: 'short_answer', title: '分解 x²+14x+49', correctAnswer: '$(x+7)^2$' },
      { type: 'short_answer', title: stem, correctAnswer: '$(x-1)^2$，一次项系数为 -2，对应 -2a，a=1。' },
    ]
    const questions = await Promise.all(definitions.map(def => prisma.question.create({ data: {
      ...def, analysis: def.correctAnswer, content: {}, questionBankId: bank.id, createdById: user.id,
    } })))
    const questionIds = questions.map(question => question.id)
    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    const token = new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: user.id, username: user.username, type: 'access', activeRole: 'student', tver: user.tokenVersion })
    const send = (id: number, path: string, body?: unknown) => fetch(base + '/student/wrong-questions/' + id + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    const create = async (withCoaching = true) => {
      const original = await prisma.question.create({ data: { ...definitions[0], title: '触发五题的原始错题', content: {}, questionBankId: bank.id, createdById: user.id } })
      const wrong = await prisma.wrongQuestion.create({ data: { userId: user.id, questionId: original.id,
        sourceType: 'student_upload', userAnswer: 'B', correctAnswer: 'A', wrongCount: 1,
        ...(withCoaching ? { coachingState: { ...newCoaching(), phase: 'practice' } } : {}),
      } })
      const set = await prisma.studentUploadedWrongQuestionTrainingSet.create({ data: { wrongQuestionId: wrong.id, userId: user.id, attempt: 1, questionIds } })
      return { wrong, set }
    }
    const input = (last: string) => ({ answers: ['A', 'B', '(x-6)^2', '(x+7)^2', last].map((answer, i) => ({ questionId: questionIds[i], answer })) })
    const stable = await create()
    const before = await send(stable.wrong.id, '/upload-training')
    assert.equal(before.status, 200)
    assert.deepEqual((await before.json() as any).questions.map(question => question.id), questionIds)
    const submitted = await send(stable.wrong.id, '/upload-training', input(correct))
    assert.equal(submitted.status, 201, await submitted.clone().text())
    const receipt = await submitted.json() as any


    assert.deepEqual(receipt.results.slice(0, 4).map(item => item.correct), [true, true, true, true])
    assert.equal(receipt.results[4].correct, true, '#538 equivalent explanation must be accepted')
    assert.equal(receipt.mastered, true)
    assert.deepEqual(requests, [correct])
    const replay = await send(stable.wrong.id, '/upload-training', input(correct))
    assert.ok([400, 404, 409].includes(replay.status))
    assert.deepEqual(requests, [correct], 'replay must not invoke the grader again')
    const after = await prisma.studentUploadedWrongQuestionTrainingSet.findUniqueOrThrow({ where: { id: stable.set.id } })
    assert.equal(after.status, 'mastered')
    assert.deepEqual(after.submittedAnswers, receipt.results)
    assert.equal(await prisma.studentUploadedWrongQuestionTrainingSet.count({ where: { wrongQuestionId: stable.wrong.id } }), 1)
    const reflection = '先比较一次项的符号，再展开核对。'
    assert.equal((await send(stable.wrong.id, '/coaching/reflection', { reflection })).status, 201)
    assert.equal((await (await send(stable.wrong.id, '/coaching')).json() as any).reflection, reflection)
    await t.test('a legacy upload is mastered only after all five answers are submitted correctly', async () => {
      const { wrong, set } = await create(false)
      const complete = input(correct)
      const partial = await send(wrong.id, '/upload-training', { answers: complete.answers.slice(0, 4) })
      assert.equal(partial.status, 400, await partial.clone().text())
      const unsubmitted = await prisma.studentUploadedWrongQuestionTrainingSet.findUniqueOrThrow({ where: { id: set.id } })
      assert.equal(unsubmitted.status, 'active')
      assert.equal(unsubmitted.submittedAnswers, null)
      assert.equal((await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).isMastered, 0)

      const submitted = await send(wrong.id, '/upload-training', complete)
      assert.equal(submitted.status, 201, await submitted.clone().text())
      const receipt = await submitted.json() as Awaited<ReturnType<StudentUploadedWrongQuestionService['submitTraining']>>
      assert.equal(receipt.mastered, true)
      assert.equal(receipt.retryRequired, false)
      const savedSet = await prisma.studentUploadedWrongQuestionTrainingSet.findUniqueOrThrow({ where: { id: set.id } })
      assert.equal(savedSet.status, 'mastered')
      const savedWrong = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })
      assert.equal(savedWrong.isMastered, 1)
      assert.equal(savedWrong.coachingState, null)
    })

    await t.test('五道变式有错仍进入反思回顾并保留待巩固状态', async () => {
      const { wrong, set } = await create()
      const practice = input(correct)
      practice.answers[1].answer = 'A'
      const submitted = await send(wrong.id, '/coaching/practice/submit', practice)
      assert.equal(submitted.status, 201, await submitted.clone().text())
      const view = await submitted.json() as Awaited<ReturnType<StudentUploadedWrongQuestionService['submitCoachingPractice']>>
      assert.equal(view.phase, 'review')
      assert.ok(Array.isArray(view.results))
      assert.deepEqual(view.results.filter(result => !result.correct).map(result => result.questionId), [questionIds[1]])
      const savedWrong = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })
      assert.equal(savedWrong.correctionStatus, 'pending')
      const savedSet = await prisma.studentUploadedWrongQuestionTrainingSet.findUniqueOrThrow({ where: { id: set.id } })
      assert.equal(savedSet.status, 'retry_required')

      const reflection = '我漏看了中间项的负号，下次先展开检查。'
      const reflected = await send(wrong.id, '/coaching/reflection', { reflection })
      assert.equal(reflected.status, 201, await reflected.clone().text())
      assert.equal((await reflected.json() as { reflection: string }).reflection, reflection)
      const restored = await send(wrong.id, '/coaching')
      assert.equal(restored.status, 200)
      assert.equal((await restored.json() as { reflection: string }).reflection, reflection)
    })

    for (const last of [wrongSign, wrongExpansion, wrongReason]) {
      const next = await create()
      const graded = await (await send(next.wrong.id, '/upload-training', input(last))).json() as any
      assert.equal(graded.mastered, false)
      assert.equal(graded.results[4].correct, false)
    }
    const retry = await create()
    assert.equal((await send(retry.wrong.id, '/upload-training', input(unclear))).status, 503)
    const retrySet = await prisma.studentUploadedWrongQuestionTrainingSet.findUniqueOrThrow({ where: { id: retry.set.id } })
    assert.equal(retrySet.status, 'active')
    assert.equal(retrySet.submittedAnswers, null)
    const retryWrong = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: retry.wrong.id } })
    assert.equal(retryWrong.wrongCount, 1)
    assert.equal((retryWrong.coachingState as any).phase, 'practice')
    assert.equal((await send(retry.wrong.id, '/upload-training', input(correct))).status, 201)
    await assert.rejects(ai.assessVariant({ title: stem, type: 'short_answer', correctAnswer: '参考' }, correct, AbortSignal.abort()), (error: any) => error.getStatus?.() === 503)
    await prisma.question.update({ where: { id: questions[3].id }, data: { title: '分解 x²+14x+49，不要求说明理由。' } })
    const stale = await create()
    let release!: () => void
    const modelReached = new Promise<void>(resolve => { pause = () => new Promise<void>(done => { release = done; resolve() }) })
    const delayed = send(stale.wrong.id, '/upload-training', input(correct))
    await modelReached
    try {
      const calls = requests.length
      assert.equal((await send(stale.wrong.id, '/upload-training', input(correct))).status, 409)
      assert.equal(requests.length, calls)
      await prisma.question.update({ where: { id: questions[4].id }, data: { analysis: '其它权威参考' } })
    } finally { release(); pause = undefined }
    assert.equal((await delayed).status, 409)
    assert.equal((await prisma.studentUploadedWrongQuestionTrainingSet.findUniqueOrThrow({ where: { id: stale.set.id } })).status, 'active')
    t.diagnostic('original 5/5, three incorrect explanations rejected, uncertain retry, single receipt and reflection, stale assessment rejected')

  } finally {
    await app.close()
    await prisma.aiModel.deleteMany({ where: { name: fixtureName } })
    if (fixtureUserId) {
      await prisma.wrongQuestion.deleteMany({ where: { userId: fixtureUserId } })
      await prisma.question.deleteMany({ where: { createdById: fixtureUserId } })
      await prisma.questionBank.deleteMany({ where: { createdById: fixtureUserId } })
      await prisma.user.deleteMany({ where: { id: fixtureUserId } })
    }
    await prisma.$disconnect()
  }
})
