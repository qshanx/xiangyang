import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Module } from '@nestjs/common'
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

const database = process.env.NOTEBOOK_TEST_DATABASE_URL
test('accepted current input reaches the final model boundary intact, including retries and images', { skip: !database, timeout: 120_000 }, async () => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  process.env.JWT_SECRET ||= 'synthetic-current-input-secret'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = new PrismaClient({ datasources: { db: { url: database } } })
  const calls: any[] = []
  let failNext = false
  let reply = '已收到你的推理。'
  // Only the external model is substituted. The actual context builder and AI
  // request adapter must deliver the complete accepted request to this boundary.
  const model: any = { async *stream(input: any) {
    calls.push(structuredClone(input.messages))
    yield { content: reply }
    if (failNext) { failNext = false; throw new Error('synthetic interrupted stream') }
  } }
  const coach = new StudentWrongQuestionAiAnalysisService(prisma, {} as any, model, { enabled: true, resolve: (candidate: any) => candidate.modelCode === 'synthetic-current-input' ? 'synthetic-current-input' : null } as any)
  const service = new StudentUploadedWrongQuestionService(prisma, coach)
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [StudentUploadedWrongQuestionController], providers: [
    JwtStrategy, { provide: 'PRISMA', useValue: prisma }, { provide: StudentUploadedWrongQuestionService, useValue: service },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
  ] }) class TestModule {}
  const app = await NestFactory.create(TestModule, { logger: false })
  let modelId: number | undefined
  try {
    // This Gateway-only fixture must not become an official-model candidate
    // for other tests running concurrently against the same isolated database.
    modelId = (await prisma.aiModel.create({ data: { name: `input-${Date.now()}`, provider: 'ollama', modelCode: 'synthetic-current-input', encryptedApiKey: 'synthetic-unused', maxTokensLimit: 8192, allowStudentSelect: 1, connectionStatus: 1 } })).id
    const role = await prisma.role.upsert({ where: { name: 'student' }, create: { name: 'student', displayName: '学生' }, update: {} })
    const user = await prisma.user.create({ data: { username: `current-input-${Date.now()}`, name: '合成学生', password: 'unused', roles: { create: { roleId: role.id } } } })
    const jwt = new JwtService({ secret: process.env.JWT_SECRET })
    const token = jwt.sign({ sub: user.id, username: user.username, type: 'access', activeRole: 'student', tver: user.tokenVersion })
    app.setGlobalPrefix('api')
    await app.listen(0, '127.0.0.1')
    // This deliberately long request-boundary regression exceeds the service's
    // 30s background collection interval. Keep the integration fixture isolated
    // from its own poller so it cannot race the foreground attachment CAS.
    service.onModuleDestroy()
    const base = await app.getUrl()
    const call = async (path: string, body?: any) => {
      const response = await fetch(`${base}/api/student/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${token}`, ...(body instanceof FormData || body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) })
      return { status: response.status, data: await response.json() as any }
    }
    const image = await sharp({ create: { width: 80, height: 60, channels: 3, background: 'white' } }).png().toBuffer()
    const upload = new FormData()
    upload.set('file', new Blob([Uint8Array.from(image)], { type: 'image/png' }), 'synthetic.png')
    upload.set('mode', 'conversation'); upload.set('requestId', 'current-input-source'); upload.set('userAnswer', '')
    const created = await call('wrong-question-uploads', upload)
    assert.equal(created.status, 201, JSON.stringify(created.data))
    const id = created.data.wrongQuestionId
    const action = (body: any) => call(`wrong-questions/${id}/coaching/action`, body)
    // Lost acknowledgements may cause overlapping retries. Check the real HTTP
    // response as well as a fresh database read before growing the transcript.
    const retry = { action: 'conversation_send', stage: 'guide', requestId: 'current-input-replay', message: '请看原题中的条件。' }
    const accepted = await action(retry)
    assert.equal(accepted.status, 201)
    const observed = calls.length
    await Promise.all(Array.from({ length: 100 }, async () => {
      const repeated = await action(retry)
      assert.equal(repeated.status, 201)
      assert.deepEqual(repeated.data.conversation, accepted.data.conversation)
    }))
    const reread = await call(`wrong-questions/${id}/coaching`)
    assert.equal(reread.status, 200)
    assert.deepEqual(reread.data.conversation, accepted.data.conversation)
    assert.equal(calls.length, observed)
    let stage = 'guide', sequence = 0
    const textOf = (message: any) => typeof message.content === 'string' ? message.content : message.content.filter((part: any) => part.type === 'text').map((part: any) => part.text).join('')
    for (const next of ['guide', 'explain', 'practice', 'review']) {
      if (next !== stage) {
        const result = await action({ action: 'conversation_stage', stage, targetStage: next, message: '', requestId: `switch-stage-${next}` })
        assert.equal(result.status, 201); stage = next
      }
      for (const length of [999, 1000, 1001, 1711, 3999, 4000]) {
        for (const placement of ['head', 'middle', 'tail']) {
          const condition = '关键条件：x必须为正数'
          const before = placement === 'head' ? 0 : placement === 'tail' ? length - condition.length : Math.floor((length - condition.length) / 2)
          const message = '甲'.repeat(before) + condition + '乙'.repeat(length - before - condition.length)
          const requestId = `current-input-${++sequence}`
          const result = await action({ action: 'conversation_send', stage, message, requestId })
          assert.equal(result.status, 201, JSON.stringify(result.data))
          const sent = calls.at(-1)
          assert.equal(textOf(sent.at(-1)), message, `${stage}/${length}/${placement}: final model input must equal the accepted text`)
          assert.equal(sent.filter((item: any) => textOf(item) === message && item.role === 'user').length, 1)
          assert.equal(result.data.conversation.messages.find((item: any) => item.requestId === requestId).content, message)
          assert.ok(sent.length <= 18, 'old conversation remains bounded')
        }
      }
    }
    const attachment = new FormData()
    attachment.set('file', new Blob([Uint8Array.from(image)], { type: 'image/png' }), 'work.png')
    attachment.set('requestId', 'current-input-attachment'); attachment.set('mode', 'conversation')
    const attached = await call(`wrong-questions/${id}/coaching/image`, attachment)
    assert.equal(attached.status, 201, JSON.stringify(attached.data))
    // This regression covers ordinary long conversation input with an image.
    // Reserved card submissions require a saved practice task and are covered
    // by the bound-card submission tests, not a fabricated review-stage card.
    const answer = '我的长作答：' + '甲'.repeat(850) + '关键条件：x必须为正数' + '乙'.repeat(850)
    const body = { action: 'conversation_send', stage, message: answer, imageId: attached.data.imageId, requestId: 'current-input-retry' }
    failNext = true
    assert.equal((await action(body)).status, 503)
    for (let index = 0; index < 8; index++) {
      assert.equal((await action({ action: 'conversation_send', stage, message: `另一个问题 ${index}`, requestId: `intervening-input-${index}` })).status, 201)
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await action(body)
      assert.equal(result.status, 201, JSON.stringify(result.data))
      const current = calls.at(-1).at(-1)
      assert.equal(textOf(current), answer)
      assert.ok(current.content.some((part: any) => part.type === 'image_url' && part.image_url.url.endsWith(image.toString('base64'))))
      assert.equal(result.data.conversation.messages.filter((item: any) => item.requestId === body.requestId).length, 1)
    }
    const count = calls.length
    assert.equal((await action(body)).status, 201)
    assert.equal(calls.length, count, 'completed replay does not invoke the model again')
    assert.equal((await action({ ...body, message: '字'.repeat(4001), requestId: 'current-input-too-long' })).status, 400)
    assert.equal(calls.length, count)
    assert.equal((await action({ ...body, message: answer + '不同' })).status, 409)
    const retryCard = { id: 'image-separate-card', type: 'single_choice', stem: '选择 2 + 2 的结果，并说明理由。', requireReason: true, options: [{ label: 'A', text: '4' }, { label: 'B', text: '9' }] }
    assert.equal((await action({ action: 'conversation_stage', stage, targetStage: 'practice', message: '', requestId: 'enter-practice-for-card-retry' })).status, 201)
    stage = 'practice'; reply = `[AI_COACH_QUESTION]${JSON.stringify(retryCard)}[/AI_COACH_QUESTION]`
    const generatedCard = await action({ action: 'conversation_send', stage, message: '请出一道带选项的练习', requestId: 'image-separate-card-question' })
    assert.equal(generatedCard.status, 201)
    const questionMessageId = generatedCard.data.conversation.messages.find((item: any) => item.role === 'assistant' && item.content.includes('image-separate-card'))?.id
    assert.equal(typeof questionMessageId, 'string')
    const answerWithReason = JSON.stringify({ answers: [{ id: 'answer', value: 'A' }], reason: '2 + 2 = 4' })
    reply = JSON.stringify({ hintProvided: false, target: '当前题核对', reply: '选项 A 正确。', decision: 'explain', reason: '已核对当前题作答', question: null, assessment: { verdict: 'correct', quote: answerWithReason, feedback: '选项 A 正确。' } })
    const cardAnswer = `我的选择：A\n\n[AI_COACH_ANSWER]${JSON.stringify({ questionId: retryCard.id, questionMessageId, questionType: 'single_choice', answer: answerWithReason })}[/AI_COACH_ANSWER]`
    const cardRetry = { action: 'conversation_send', stage, message: cardAnswer, requestId: 'image-separate-card-retry' }
    failNext = true
    assert.equal((await action(cardRetry)).status, 503)
    const failedCardUser = (await call(`wrong-questions/${id}/coaching`)).data.conversation.messages.find((item: any) => item.requestId === cardRetry.requestId)
    assert.equal(failedCardUser?.imageId, undefined, '题卡请求从未绑定独立聊天附件')
    assert.equal((await action({ ...cardRetry, imageId: attached.data.imageId })).status, 409, '独立聊天图片不能追加到原题卡 requestId')
    const card = (stem: string) => `[AI_COACH_QUESTION]${JSON.stringify({ id: 'interrupted-card', stem })}[/AI_COACH_QUESTION]`
    reply = card('甲'.repeat(2795 - card('').length))
    failNext = true
    assert.equal((await action({ action: 'conversation_send', stage, message: '请继续出题', requestId: 'interrupted-card-input' })).status, 503)
    reply = '已收到你的推理。'
    assert.equal((await action({ action: 'conversation_send', stage, message: '请继续讲解', requestId: 'after-interrupted-card' })).status, 201)
    assert.ok(calls.at(-1).filter((item: any) => item.role !== 'system').every((item: any) => !textOf(item).includes('[AI_COACH_QUESTION]') || !textOf(item).includes('[历史对话已压缩')), 'unfinished-history prefix must not push a whole card into text truncation')
  } finally {
    try { await app.close() }
    finally {
      try { if (modelId !== undefined) await prisma.aiModel.delete({ where: { id: modelId } }) }
      finally { await prisma.$disconnect() }
    }
  }
})
