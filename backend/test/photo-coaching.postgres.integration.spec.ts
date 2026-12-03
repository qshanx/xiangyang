import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Module, ServiceUnavailableException } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoCoachingController } from '../src/student/photo-study/photo-coaching.controller'
import { QuestionCoachingService } from '../src/student/question-coaching/question-coaching.service'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import type { CoachTask } from '../src/student/wrong-question-card-protocol'
import { objectiveDialogueQuestion, objectivePracticeType, objectivePracticeVerification } from '../src/student/objective-practice-grading'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionCoachingOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { createPrismaWrongQuestionBookStore, PrismaWrongQuestionBookReader } from '../src/learning-core/correction/adapters/prisma-wrong-question-book-reader'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { DeepSeekAdapter } from '../src/ai-models/adapters/providers/deepseek.adapter'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { encrypt } from '../src/common/crypto.util'

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
test('photo four-step private state, concurrent start/edit, attachments and linked legacy refresh', { skip: !url }, async () => {
  assert.equal(new URL(url!).hostname, '127.0.0.1'); assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const ai: any = { discussLearning: async (_input: unknown, official: boolean) => { assert.equal(official, true); return { reply: '请解释你使用的关系。' } }, readCoachingImage: async (_image: unknown, _input: unknown, official: boolean) => { assert.equal(official, true); return { transcription: '学生演算', reply: '请核对识别文字。' } },
    dialoguePracticeTurn: async (input: any, official: boolean) => {
      assert.equal(official, true)
      const submitting = input.intent === 'submit_answer'
      return { target: '平方展开', hintProvided: false, reply: '请作答。', decision: submitting ? 'explain' : 'ask', reason: '本题练习',
        assessment: submitting ? { verdict: 'correct', quote: input.message, feedback: '正确。' } : null,
        question: submitting ? null : { responseMode: 'open', prompt: '展开 $(x+1)^2$。', answer: 'x²+2x+1', rubric: '平方公式展开' } }
    },
  }
  const photos = new PhotoStudyService(prisma, {} as any, createPrismaPhotoCollectionOwner(prisma))
  const store = new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma))
  const common = new QuestionCoachingService(store, ai)
  const legacy = new StudentUploadedWrongQuestionService(prisma, ai, common)
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [PhotoCoachingController], providers: [JwtStrategy,
    { provide: PhotoStudyService, useValue: photos }, { provide: QuestionCoachingService, useValue: common }, { provide: 'PRISMA', useValue: prisma },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
  ] }) class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: ['error'] })
  try {
    const user = await prisma.user.create({ data: { username: 'photo-coach-owner', name: 'owner', password: 'test' } })
    const other = await prisma.user.create({ data: { username: 'photo-coach-other', name: 'other', password: 'test' } })
    const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
    await prisma.userRole.createMany({ data: [user.id, other.id].map(userId => ({ userId, roleId: role.id })) })
    const userId = user.id
    const batch = await photos.createBatch(userId, 'teacher', 'coach-batch-1')
    // This existing fixture covers persisted legacy teacher semantics. New commands are tested through HTTP.
    await prisma.photoStudyBatch.update({ where: { id: batch.id }, data: { contractVersion: 1, acquisitionStatus: 'ended' } })
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer()
    const withPage = await photos.savePage(userId, batch.id, { mimetype: 'image/png', buffer: png } as any, 'coach-page-1')
    const card = { title: '平方展开', type: 'short_answer', subject: '数学', options: [], userAnswer: '错误式', correctAnswer: '内部原题答案', analysis: '原题解法', knowledgePoints: [], stepHints: [], pitfalls: [], variants: [] }
    const create = () => prisma.photoStudyCandidate.create({ data: { batchId: batch.id, status: 'ready', card, regions: [{ pageId: withPage.pages[0].id, rect: { x: 0, y: 0, width: 8, height: 8 } }] } })
    const candidate = await create()
    const before = await prisma.wrongQuestion.count({ where: { userId } })
    const starts = await Promise.all([photos.startTeaching(userId, candidate.id, 'teach-1'), photos.startTeaching(userId, candidate.id, 'teach-2'), photos.startTeaching(userId, candidate.id, 'teach-1')])
    assert.equal(new Set(starts.map(s => s.sessionId)).size, 1)
    assert.equal(await prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 1)
    const target = { kind: 'photo-session' as const, id: starts[0].sessionId }
    await common.learningAction(userId, target, { action: 'navigate', viewPhase: 'explain', message: '', version: 0, requestId: 'navigate-0001' })
    assert.equal(await prisma.wrongQuestion.count({ where: { userId } }), before)
    assert.equal((await common.coaching(userId, target)).viewPhase, 'explain')
    assert.doesNotMatch(JSON.stringify(await common.coaching(userId, target)), /内部原题答案|modelMessages|correctAnswer|rubric|base64/)
    await assert.rejects(common.coaching(other.id, target)); await assert.rejects(common.sourceImage(other.id, target))
    assert.equal((await common.sourceImage(userId, target)).mimeType, 'image/jpeg')
    await assert.rejects(photos.startTeaching(other.id, candidate.id, 'foreign-start'))
    await assert.rejects(photos.saveCandidate(userId, batch.id, candidate.id, candidate.revision, { selected: false }, 'edit-started'))

    const imageBody = { version: '1', requestId: 'image-0001', message: '核对我的过程' }
    const snapshot = await common.coachingImage(userId, target, { path: '', buffer: png, mimetype: 'image/png' }, imageBody)
    const imageId = snapshot.messages.find(m => m.imageId)?.imageId!
    assert.ok(imageId); assert.deepEqual((await common.coachingMessageImage(userId, target, imageId)).data, png)
    await common.coachingImage(userId, target, { path: '', buffer: png, mimetype: 'image/png' }, imageBody)
    assert.equal(await prisma.photoStudyCoachingImage.count({ where: { sessionId: target.id } }), 1)
    await assert.rejects(common.coachingMessageImage(other.id, target, imageId))
    const loaded = await store.load(userId, target)
    const next = { ...loaded.coachingState!, version: loaded.coachingState!.version + 1, messages: [...loaded.coachingState!.messages, { role: 'user' as const, content: '新的图片' }, { role: 'assistant' as const, content: '回复' }] }
    const race = await Promise.allSettled([store.compareAndSwap(userId, target, loaded.coachingState, next), store.compareAndSwap(userId, target, loaded.coachingState, next)])
    assert.equal(race.filter(result => result.status === 'fulfilled').length, 1)
    await assert.rejects(store.saveImageAndState(userId, target, { mimeType: 'image/png', data: png }, loaded.coachingState, next))
    assert.equal(await prisma.photoStudyCoachingImage.count({ where: { sessionId: target.id } }), 1)

    // Actual Task 1 save racing with start must never bind an edited, stale card.
    for (let i = 0; i < 4; i++) {
      const editable = await create()
      const attempts = await Promise.allSettled([
        photos.startTeaching(userId, editable.id, `race-start-${i}`),
        photos.saveCandidate(userId, batch.id, editable.id, editable.revision, { card: { title: '修改后待识别', type: 'short_answer', subject: '数学', options: [], userAnswer: '' } }, `race-edit-${i}`),
      ])
      assert.equal(attempts.filter(r => r.status === 'fulfilled').length, 1)
      const fresh = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: editable.id }, include: { session: true } })
      if (fresh.session) assert.equal((fresh.card as any).title, card.title)
      else { assert.equal((fresh.card as any).title, '修改后待识别'); assert.equal(fresh.status, 'located') }
    }

    // Test-only enrollment link; Task 4 owns the actual collection transaction.
    const bank = await prisma.questionBank.create({ data: { name: 'photo-coach-fixture', createdById: userId } })
    const question = await prisma.question.create({ data: { questionBankId: bank.id, type: 'short_answer', title: card.title, correctAnswer: card.correctAnswer, createdById: userId, content: {} } })
    const wrong = await prisma.wrongQuestion.create({ data: { userId, questionId: question.id, userAnswer: card.userAnswer, correctAnswer: card.correctAnswer, sourceType: 'student_upload' } })
    await prisma.photoStudyCandidate.update({ where: { id: candidate.id }, data: { wrongQuestionId: wrong.id, status: 'collected' } })
    assert.deepEqual(await legacy.coaching(userId, wrong.id), await common.coaching(userId, target))
    const linkedVersion = (await legacy.coaching(userId, wrong.id)).version
    await legacy.learningAction(userId, wrong.id, { action: 'navigate', viewPhase: 'review', message: '', version: linkedVersion, requestId: 'linked-review-0001' })
    assert.equal((await common.coaching(userId, target)).viewPhase, 'review')
    await assert.rejects(legacy.learningAction(userId, wrong.id, { action: 'conversation_send', message: '不要另开会话', requestId: 'natural-0001' }))
    await assert.rejects(legacy.prepareCoachingPractice(userId, wrong.id))
    await assert.rejects(legacy.coachMessage(userId, wrong.id, {}))
    await assert.rejects(legacy.saveConversationImage(userId, wrong.id, {} as any, {}))
    assert.equal((await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState, null)
    assert.deepEqual(await legacy.coachingMessageImage(userId, wrong.id, imageId), await common.coachingMessageImage(userId, target, imageId))
    assert.equal((await legacy.sourceImage(userId, wrong.id)).mimeType, 'image/jpeg')
    assert.deepEqual(await legacy.learningHistory(userId, wrong.id), await common.learningHistory(userId, target))

    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl(), token = (id: number) => new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: id, type: 'access', activeRole: 'student', tver: 1 })
    const read = (id: number, suffix = '') => fetch(`${base}/student/photo-study/sessions/${target.id}/${suffix || 'coaching'}`, { headers: { Authorization: `Bearer ${token(id)}` } })
    assert.equal((await read(userId)).status, 200); assert.equal((await read(other.id)).status, 404)
    const imageResponse = await read(userId, `coaching/images/${imageId}`)
    assert.equal(imageResponse.status, 200); assert.equal(imageResponse.headers.get('cache-control'), 'private, no-store')
    assert.equal((await read(other.id, `coaching/images/${imageId}`)).status, 404)
    const post = (id: number, path: string, body: unknown) => fetch(`${base}/student/photo-study/${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token(id)}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const replayStart = await post(userId, `candidates/${candidate.id}/teacher`, { requestId: 'http-teach-1' })
    assert.equal(replayStart.status, 201); assert.deepEqual(await replayStart.json(), { sessionId: target.id, wrongQuestionId: wrong.id })
    assert.equal((await post(other.id, `candidates/${candidate.id}/teacher`, { requestId: 'foreign-http-start' })).status, 404)
    const current = await common.coaching(userId, target)
    const action = await post(userId, `sessions/${target.id}/coaching/action`, { action: 'navigate', viewPhase: 'guide', message: '', version: current.version, requestId: 'http-navigate-1' })
    assert.equal(action.status, 201); assert.equal((await action.json() as any).viewPhase, 'guide')
    assert.equal((await legacy.coaching(userId, wrong.id)).viewPhase, 'guide')
    assert.equal((await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState, null)
    const actionPath = `sessions/${target.id}/coaching/action`
    const beforeComplete = await common.coaching(userId, target)
    assert.equal(beforeComplete.canComplete, false)
    assert.equal((await post(userId, actionPath, { action: 'complete', message: '', version: beforeComplete.version, requestId: 'http-early-complete' })).status, 400)

    // Real analysis + owner/HTTP/PG: only provider output is deterministic.
    // Exhausted protocol repair must release pending without manufacturing an answer receipt.
    process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
    const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-pg-dialogue') }
    const generated: any[] = [], canonicalBeforeFallback = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })
    const evidenceBeforeFallback = await prisma.learningEvidenceRecord.count({ where: { learnerId: userId } })
    let generation: 'broken' | 'conversation' | 'replacement' = 'broken'
    const analyzer = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
      { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
        generated.push(JSON.parse(init!.body as string))
        const content = generation === 'broken' ? '{broken dialogue' : JSON.stringify({ target: '平方展开', hintProvided: false,
          reply: generation === 'conversation' ? '可以先讨论平方展开的条件。' : '请独立作答。', decision: generation === 'conversation' ? 'explain' : 'ask', reason: '继续当前知识目标', assessment: null,
          question: generation === 'conversation' ? null : { responseMode: 'open', prompt: '展开 $(x+1)^2$。', answer: 'x²+2x+1', rubric: '平方公式展开' } })
        return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })
      })
    const originalDialogue = ai.dialoguePracticeTurn
    ai.dialoguePracticeTurn = (input: any, official: boolean) => analyzer.dialoguePracticeTurn(input, official)
    const fallbackCommand = { action: 'navigate', viewPhase: 'practice', message: '', version: beforeComplete.version, requestId: 'http-exhausted-card' }
    const fallbackResponse = await post(userId, actionPath, fallbackCommand)
    assert.equal(fallbackResponse.status, 201)
    const fallback = await fallbackResponse.json() as any
    assert.equal(generated.length, 2, '一次原请求只有初稿和一次修复')
    assert.equal(fallback.dialoguePending, undefined); assert.equal(fallback.canComplete, false); assert.equal(fallback.completion, undefined)
    assert.equal(fallback.dialoguePractice.rounds.length, 0)
    assert.match(fallback.messages.at(-1).content, /继续和教练讨论.*换一道练习/)
    assert.doesNotMatch(JSON.stringify(fallback), /broken dialogue|dialogue_invalid_payload|重新生成题卡/)
    const fallbackReplay = await post(userId, actionPath, fallbackCommand)
    assert.equal(fallbackReplay.status, 201); assert.deepEqual(await fallbackReplay.json(), fallback); assert.equal(generated.length, 2)
    const rebuilt = new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma)), analyzer)
    assert.deepEqual(JSON.parse(JSON.stringify(await rebuilt.coaching(userId, target))), fallback, '新owner从PG恢复同一安全回复')
    const savedFallback = await prisma.photoStudySession.findUniqueOrThrow({ where: { id: target.id } })
    assert.equal((savedFallback.coachingState as any).dialoguePending, undefined)
    assert.equal((savedFallback.coachingState as any).learningRequests.filter((item: any) => item.requestId === fallbackCommand.requestId).length, 1)
    generation = 'conversation'
    const discussion = await post(userId, actionPath, { action: 'dialogue_chat', message: '我想先讨论原题条件。', version: fallback.version, requestId: 'http-after-fallback-chat' })
    assert.equal(discussion.status, 201)
    const discussed = await discussion.json() as any
    assert.equal(discussed.canComplete, false); assert.equal(discussed.dialoguePractice.rounds.length, 0)
    assert.match(discussed.messages.at(-1).content, /可以先讨论/)
    generation = 'replacement'
    const replacement = await post(userId, actionPath, { action: 'dialogue_adjust', message: '换一道开放解释题', version: discussed.version, requestId: 'http-after-fallback-replace' })
    assert.equal(replacement.status, 201)
    const replaced = await replacement.json() as any
    assert.equal(replaced.dialoguePractice.rounds.length, 1); assert.equal(replaced.dialoguePractice.rounds[0].id, 'http-after-fallback-replace')
    assert.deepEqual(replaced.dialoguePractice.rounds[0].responses, []); assert.equal(replaced.canComplete, false)
    assert.equal(generated.length, 4, '安全回退后讨论和显式换题各只调用一次模型')
    assert.equal(await prisma.learningEvidenceRecord.count({ where: { learnerId: userId } }), evidenceBeforeFallback)
    assert.deepEqual(await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } }), canonicalBeforeFallback)
    assert.equal((await post(userId, actionPath, { action: 'complete', message: '', version: replaced.version, requestId: 'http-no-fallback-complete' })).status, 400)
    ai.dialoguePracticeTurn = originalDialogue
    const enter = await post(userId, actionPath, { action: 'navigate', viewPhase: 'practice', message: '', version: replaced.version, requestId: 'http-complete-practice' })
    assert.equal(enter.status, 201)
    const practice = await enter.json() as any
    assert.equal(practice.canComplete, false)
    const answerBody = { action: 'dialogue_answer', questionId: practice.dialoguePractice.rounds[0].id, message: 'x²+2x+1', version: practice.version, requestId: 'http-complete-answer' }
    let failSubmitOnce = true, submitCalls = 0, judgeEntered: (() => void) | undefined, releaseJudge: (() => void) | undefined
    let judgeGate: Promise<void> | undefined
    ai.dialoguePracticeTurn = async (input: any, official: boolean) => {
      if (input.intent !== 'submit_answer') return originalDialogue(input, official)
      submitCalls++
      if (failSubmitOnce) { failSubmitOnce = false; throw new ServiceUnavailableException('合成拍题判分暂不可用，请重试原提交') }
      judgeEntered?.(); if (judgeGate) await judgeGate
      return originalDialogue(input, official)
    }
    assert.equal((await post(userId, actionPath, answerBody)).status, 503)
    const failed = await (await read(userId)).json() as any
    assert.equal(failed.canComplete, false)
    assert.equal(failed.dialoguePending?.requestId, answerBody.requestId)
    assert.equal(failed.dialoguePending?.message, answerBody.message)
    assert.equal(failed.dialoguePractice.rounds.at(-1).responses.length, 0)
    const entered = new Promise<void>(resolve => { judgeEntered = resolve })
    judgeGate = new Promise<void>(resolve => { releaseJudge = resolve })
    const pendingAnswer = post(userId, actionPath, answerBody)
    let duplicateAnswer: Promise<Response> | undefined
    let judgeTimer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        entered,
        pendingAnswer.then(async response => { await response.body?.cancel(); throw new Error(`拍题重试在判分前结束：${response.status}`) }),
        new Promise<never>((_, reject) => { judgeTimer = setTimeout(() => reject(new Error('拍题重试未在 8000ms 内进入判分')), 8000) }),
      ])
      duplicateAnswer = post(userId, actionPath, answerBody)
    } finally { if (judgeTimer) clearTimeout(judgeTimer); releaseJudge?.(); judgeEntered = undefined; judgeGate = undefined }
    const answer = await pendingAnswer
    assert.equal(answer.status, 201)
    const duplicate = await duplicateAnswer!
    assert.equal(duplicate.status, 201)
    assert.equal((await duplicate.json() as any).canComplete, true)
    // The client intentionally drops the successful response, then reads and replays it.
    await answer.body?.cancel()
    const assessed = await (await read(userId)).json() as any
    assert.equal(assessed.canComplete, true)
    assert.equal((await post(userId, actionPath, answerBody)).status, 201)
    assert.equal(submitCalls, 2, '失败和成功各一次；并发与丢响应重放不能重复判分')
    const submitted = await prisma.photoStudySession.findUniqueOrThrow({ where: { id: target.id } })
    const receipts = (submitted.coachingState as any).dialoguePractice.rounds.at(-1).responses.filter((response: any) => response.requestId === answerBody.requestId)
    assert.equal(receipts.length, 1)
    assert.equal(receipts[0].verdict, 'correct')
    const completeBody = { action: 'complete', message: '', version: assessed.version, requestId: 'http-complete-saved' }
    assert.equal((await post(other.id, actionPath, completeBody)).status, 404)
    const completion = await post(userId, actionPath, completeBody)
    assert.equal(completion.status, 201)
    const completed = await completion.json() as any
    assert.ok(completed.completion.completedAt)
    const replay = await post(userId, actionPath, completeBody)
    assert.equal(replay.status, 201)
    assert.deepEqual((await replay.json() as any).completion, completed.completion)
    const restarted = new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma)), ai)
    assert.deepEqual((await restarted.coaching(userId, target)).completion, completed.completion)
    assert.deepEqual((await legacy.coaching(userId, wrong.id)).completion, completed.completion)
    const persisted = await prisma.photoStudySession.findUniqueOrThrow({ where: { id: target.id } })
    assert.equal((persisted.coachingState as any).completion.requestId, completeBody.requestId)
    const unchangedWrong = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })
    assert.equal(unchangedWrong.coachingState, null)
    assert.equal(unchangedWrong.isMastered, 0)
    assert.equal(unchangedWrong.wrongCount, wrong.wrongCount)
    assert.equal(unchangedWrong.correctionStatus, wrong.correctionStatus)
    const listed = await new PrismaWrongQuestionBookReader(createPrismaWrongQuestionBookStore(prisma)).list(`student:${userId}`)
    assert.equal(listed.find(item => item.wrongQuestionRef === `wrong-question:${wrong.id}`)?.coachingCompletedAt, completed.completion.completedAt)
    assert.equal((await fetch(`${base}/student/photo-study/sessions/${target.id}/coaching`)).status, 401)
  } finally { await app.close(); await prisma.$disconnect() }
})

test('natural wrong-question explicit submissions persist through HTTP retry, response loss and restart (deterministic model)', { skip: !url, timeout: 60000 }, async t => {
  assert.equal(new URL(url!).hostname, '127.0.0.1'); assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const choices = [{ label: 'A', text: '1' }, { label: 'B', text: '2' }, { label: 'C', text: '3' }]
  const cases: Array<{ task: CoachTask; answer: string; wrongAnswer: string }> = [
    { task: { id: 'pg-single', type: 'single_choice', stem: '选择 1。', options: choices }, answer: 'A', wrongAnswer: 'B' },
    { task: { id: 'pg-multiple', type: 'multiple_choice', stem: '选择 1 和 3。', options: choices }, answer: 'C,A', wrongAnswer: 'B' },
    { task: { id: 'pg-judgment', type: 'true_false', stem: '判断：1+1=2。' }, answer: '正确', wrongAnswer: '错误' },
    { task: { id: 'pg-blanks', type: 'fill_blank', stem: '填写 1+1 和 1+2，并说明理由。', blanks: [{ id: 'first' }, { id: 'second' }], requireReason: true },
      answer: JSON.stringify({ answers: [{ id: 'second', value: '3' }, { id: 'first', value: '2' }], reason: '分别相加得到 2 和 3。' }),
      wrongAnswer: JSON.stringify({ answers: [{ id: 'first', value: '4' }, { id: 'second', value: '5' }], reason: '我猜是 4 和 5。' }) },
    { task: { id: 'pg-open', type: 'open', stem: '连线两组等值表达式，并说明理由。' }, answer: '1+1 连到 2，因为两边结果相等。', wrongAnswer: '1+1 连到 3。' },
  ]
  let current = cases[0], failNext = false, entered: (() => void) | undefined, release: (() => void) | undefined
  let judgeGate: Promise<void> | undefined
  const judgments: Array<{ questionId: string; answer: string }> = []
  // Only the model is deterministic. HTTP/JWT, the conversation owner, CAS and
  // Prisma use their production implementations against the isolated database.
  const ai: any = {
    discussLearningStream: async function* (input: any) {
      const message = input.messages.at(-1)?.content
      yield message === '请出一道变式题。'
        ? '[AI_COACH_QUESTION]' + JSON.stringify({ ...current.task, ...(current.task.type === 'open' ? { type: 'irregular' } : {}) }) + '[/AI_COACH_QUESTION]'
        : '这只是讨论，请通过本题的显式提交核对作答。'
    },
    verifyConversationObjectiveCard: async (task: CoachTask) => {
      assert.deepEqual(task, current.task)
      const question = objectiveDialogueQuestion(task)!
      return objectivePracticeVerification(question, objectivePracticeType(question)!, current.answer.split(',').sort().join(','))
    },
    assessConversationCard: async (task: CoachTask, answer: string) => {
      assert.deepEqual(task, current.task)
      judgments.push({ questionId: task.id, answer })
      if (failNext) { failNext = false; throw new ServiceUnavailableException('合成判分暂不可用，请重试原提交') }
      entered?.(); if (judgeGate) await judgeGate
      return { verdict: answer === current.answer ? 'correct' : 'incorrect', quote: answer, feedback: answer === current.answer ? '本次作答正确。' : '本次作答还需检查。' }
    },
  }
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  async function httpApp(connection: PrismaClient) {
    const natural = new StudentUploadedWrongQuestionService(connection, ai)
    @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [StudentUploadedWrongQuestionController], providers: [JwtStrategy,
      { provide: StudentUploadedWrongQuestionService, useValue: natural }, { provide: 'PRISMA', useValue: connection },
      { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
    ] }) class NaturalFixtureModule {}
    const application = await NestFactory.create(NaturalFixtureModule, { logger: false })
    await application.listen(0, '127.0.0.1')
    return application
  }
  const canonical = (row: any) => ({ userId: row.userId, questionId: row.questionId, notebookId: row.notebookId, sourceType: row.sourceType,
    userAnswer: row.userAnswer, correctAnswer: row.correctAnswer, wrongCount: row.wrongCount, isMastered: row.isMastered, masteredAt: row.masteredAt,
    correctionStatus: row.correctionStatus, stateVersion: row.stateVersion, errorOccurrenceCount: row.errorOccurrenceCount, resolvedAt: row.resolvedAt,
    sourceVersion: row.sourceVersion, sourceContextRef: row.sourceContextRef, sourceContentVersion: row.sourceContentVersion })
  let app: Awaited<ReturnType<typeof httpApp>> | undefined, restartedPrisma: PrismaClient | undefined
  const completedCases: Array<{ id: number; completion: { completedAt: string }; canonical: ReturnType<typeof canonical> }> = []
  try {
    const runId = Date.now().toString(36)
    const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
    const owner = await prisma.user.create({ data: { username: `natural-pg-owner-${runId}`, name: '合成自然错题学生', password: 'test', roles: { create: { roleId: role.id } } } })
    const other = await prisma.user.create({ data: { username: `natural-pg-other-${runId}`, name: '另一名合成学生', password: 'test', roles: { create: { roleId: role.id } } } })
    const token = (id: number) => new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: id, type: 'access', activeRole: 'student', tver: 1 })
    const bank = await prisma.questionBank.create({ data: { name: 'natural-pg-private', createdById: owner.id } })
    const evidenceBefore = await prisma.learningEvidenceRecord.count({ where: { learnerId: owner.id } })
    app = await httpApp(prisma)
    let base = await app.getUrl()
    const get = (id: number, userId = owner.id) => fetch(`${base}/student/wrong-questions/${id}/coaching`, { headers: { Authorization: `Bearer ${token(userId)}` } })
    const post = (id: number, body: unknown, userId = owner.id) => fetch(`${base}/student/wrong-questions/${id}/coaching/action`, { method: 'POST', headers: { Authorization: `Bearer ${token(userId)}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const read = async (id: number) => { const response = await get(id); assert.equal(response.status, 200); return response.json() as Promise<any> }
    for (const scenario of cases) {
      current = scenario
      const prefix = scenario.task.id
      const question = await prisma.question.create({ data: { questionBankId: bank.id, type: 'short_answer', title: `合成原题 ${prefix}`, correctAnswer: '原题正确答案', createdById: owner.id, content: {} } })
      const wrong = await prisma.wrongQuestion.create({ data: { userId: owner.id, questionId: question.id, sourceType: 'student_upload', userAnswer: '原题错误答案', correctAnswer: '原题正确答案', correctionStatus: 'pending', stateVersion: 1, errorOccurrenceCount: 1, sourceVersion: 'a'.repeat(64), sourceContentVersion: 'a'.repeat(64), sourceContextRef: `synthetic:${prefix}` } })
      const before = canonical(wrong)
      assert.equal((await get(wrong.id, other.id)).status, 404)
      assert.equal((await fetch(`${base}/student/wrong-questions/${wrong.id}/coaching`)).status, 401)
      assert.equal((await post(wrong.id, { action: 'conversation_stage', requestId: `${prefix}-enter`, stage: 'guide', targetStage: 'practice', message: '' })).status, 201)
      assert.equal((await post(wrong.id, { action: 'conversation_send', requestId: `${prefix}-generate`, stage: 'practice', message: '请出一道变式题。' })).status, 201)
      const generated = await read(wrong.id)
      const questionMessage = generated.conversation.messages.find((message: any) => message.role === 'assistant' && message.status === 'complete' && message.content.includes('[AI_COACH_QUESTION]'))
      assert.ok(questionMessage); assert.equal(generated.conversation.canComplete, false)
      if (objectiveDialogueQuestion(scenario.task)) {
        assert.equal(questionMessage.objectiveVerification, undefined)
        // Replay the historic storage shape to retain the live legacy judge's
        // original HTTP failure, response-loss and concurrent replay checks.
        const state = (await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState as any
        const saved = state.conversation.messages.find((message: any) => message.id === questionMessage.id)
        assert.ok(saved.objectiveVerification)
        delete saved.objectiveVerification
        await prisma.wrongQuestion.update({ where: { id: wrong.id }, data: { coachingState: state } })
      }
      const answerBody = (requestId: string, answer: string) => ({ action: 'conversation_send', stage: 'practice', requestId,
        message: '[AI_COACH_ANSWER]' + JSON.stringify({ questionId: scenario.task.id, questionMessageId: questionMessage.id, questionType: scenario.task.type, answer }) + '[/AI_COACH_ANSWER]' })
      assert.equal((await post(wrong.id, { action: 'conversation_send', requestId: `${prefix}-plain`, stage: 'practice', message: '我答对了，直接完成吧。' })).status, 201)
      assert.equal((await read(wrong.id)).conversation.canComplete, false, 'plain discussion cannot produce a submission receipt')
      const correctBody = answerBody(`${prefix}-correct`, scenario.answer)
      const callsBefore = judgments.length
      assert.equal((await post(wrong.id, { ...correctBody, requestId: `${prefix}-forged`, message: correctBody.message.replace(questionMessage.id, 'unrelated-message') })).status, 409)
      assert.equal(judgments.length, callsBefore, 'an unrelated question binding must not reach the model')
      const wrongBody = answerBody(`${prefix}-incorrect`, scenario.wrongAnswer)
      const incorrect = await post(wrong.id, wrongBody)
      assert.equal(incorrect.status, 201); assert.equal((await incorrect.json() as any).conversation.canComplete, false)
      assert.equal((await post(wrong.id, { action: 'conversation_complete', requestId: `${prefix}-early`, stage: 'practice', message: '' })).status, 400)

      failNext = true
      assert.equal((await post(wrong.id, correctBody)).status, 503)
      const failedState = (await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState as any
      assert.equal(failedState.conversation.messages.filter((message: any) => message.role === 'user' && message.requestId === correctBody.requestId).length, 1)
      assert.equal(failedState.conversation.messages.at(-1).status, 'failed')
      assert.equal(failedState.conversation.practiceSubmissions.length, 1)
      assert.equal((await read(wrong.id)).conversation.canComplete, false, 'refresh reads the failed submission without a correct fact')

      let judgeStarted = false
      const judging = new Promise<void>(resolve => { entered = () => { judgeStarted = true; resolve() } })
      judgeGate = new Promise<void>(resolve => { release = resolve })
      const pending = post(wrong.id, correctBody)
      let judgeTimer: ReturnType<typeof setTimeout> | undefined
      try {
        try {
          await Promise.race([
            judging,
            pending.then(async response => {
              if (judgeStarted) return
              await response.body?.cancel()
              throw new Error(`HTTP retry ended before entering the judge: status ${response.status}`)
            }),
            new Promise<never>((_, reject) => { judgeTimer = setTimeout(() => reject(new Error('HTTP retry did not enter the judge within 8000ms')), 8000) }),
          ])
        } finally { if (judgeTimer) clearTimeout(judgeTimer) }
        const duplicate = await post(wrong.id, correctBody)
        assert.equal(duplicate.status, 201); assert.equal((await duplicate.json() as any).conversation.canComplete, false)
      } finally { release?.(); entered = undefined; judgeGate = undefined }
      const lostResponse = await pending
      assert.equal(lostResponse.status, 201)
      // Simulate a client losing the successful response after the server commits;
      // no returned coaching snapshot is consumed before refresh and exact replay.
      await lostResponse.body?.cancel()
      const assessed = await read(wrong.id)
      assert.equal(assessed.conversation.canComplete, true)
      assert.equal((await post(wrong.id, correctBody)).status, 201)
      assert.equal(judgments.length - callsBefore, 3, 'wrong + failed + successful judgments only; concurrent and lost-response replays do not judge again')
      const persisted = (await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState as any
      assert.equal(persisted.conversation.messages.filter((message: any) => message.role === 'user' && message.requestId === correctBody.requestId).length, 1)
      assert.equal(persisted.conversation.practiceSubmissions.length, 2)
      const receipts = persisted.conversation.practiceSubmissions.filter((receipt: any) => receipt.requestId === correctBody.requestId)
      assert.equal(receipts.length, 1); assert.equal(receipts[0].verdict, 'correct'); assert.equal(receipts[0].answer, scenario.answer)
      assert.equal(receipts[0].questionMessageId, questionMessage.id); assert.equal(receipts[0].questionId, scenario.task.id); assert.equal(receipts[0].questionType, scenario.task.type)

      const completeBody = { action: 'conversation_complete', requestId: `${prefix}-complete`, stage: 'practice', message: '' }
      assert.equal((await post(wrong.id, completeBody, other.id)).status, 404)
      const completionResponse = await post(wrong.id, completeBody)
      assert.equal(completionResponse.status, 201); await completionResponse.body?.cancel()
      const replay = await post(wrong.id, completeBody)
      assert.equal(replay.status, 201)
      const completed = await replay.json() as any
      assert.ok(completed.conversation.completion.completedAt)
      assert.equal(completed.conversation.completion.requestId, undefined)
      const stored = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })
      const conversation = (stored.coachingState as any).conversation
      assert.equal(conversation.completion.requestId, completeBody.requestId)
      assert.equal(conversation.controls.filter((control: any) => control.requestId === completeBody.requestId).length, 1)
      assert.deepEqual(canonical(stored), before, 'coaching completion cannot change original answer, canonical correction or mastery')
      assert.equal(await prisma.wrongQuestionLifecycleReceipt.count({ where: { wrongQuestionId: wrong.id } }), 0)
      completedCases.push({ id: wrong.id, completion: completed.conversation.completion, canonical: before })
      t.diagnostic(JSON.stringify({ model: 'deterministic-synthetic', questionType: scenario.task.type, wrongQuestionId: wrong.id, correctReceiptCount: receipts.length, userAnswerCount: 1, completion: conversation.completion, canonical: before }))
    }
    assert.equal(await prisma.learningEvidenceRecord.count({ where: { learnerId: owner.id } }), evidenceBefore)
    await app.close(); app = undefined
    restartedPrisma = new PrismaClient({ datasources: { db: { url } } })
    app = await httpApp(restartedPrisma); base = await app.getUrl()
    for (const saved of completedCases) {
      const refreshed = await read(saved.id)
      assert.equal(refreshed.conversation.canComplete, true)
      assert.deepEqual(refreshed.conversation.completion, saved.completion, 'a new HTTP application and Prisma connection read the same completed fact')
      assert.deepEqual(canonical(await restartedPrisma.wrongQuestion.findUniqueOrThrow({ where: { id: saved.id } })), saved.canonical)
    }
    const listed = await new PrismaWrongQuestionBookReader(createPrismaWrongQuestionBookStore(restartedPrisma)).list(`student:${owner.id}`)
    for (const saved of completedCases) assert.equal(listed.find(item => item.wrongQuestionRef === `wrong-question:${saved.id}`)?.coachingCompletedAt, saved.completion.completedAt)
  } finally { release?.(); await app?.close(); await restartedPrisma?.$disconnect(); await prisma.$disconnect() }
})
