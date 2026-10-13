import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Module } from '@nestjs/common'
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
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionCoachingOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { createPrismaWrongQuestionBookStore, PrismaWrongQuestionBookReader } from '../src/learning-core/correction/adapters/prisma-wrong-question-book-reader'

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
    const enter = await post(userId, actionPath, { action: 'navigate', viewPhase: 'practice', message: '', version: beforeComplete.version, requestId: 'http-complete-practice' })
    assert.equal(enter.status, 201)
    const practice = await enter.json() as any
    assert.equal(practice.canComplete, false)
    const answer = await post(userId, actionPath, { action: 'dialogue_answer', questionId: practice.dialoguePractice.rounds[0].id, message: 'x²+2x+1', version: practice.version, requestId: 'http-complete-answer' })
    assert.equal(answer.status, 201)
    const assessed = await answer.json() as any
    assert.equal(assessed.canComplete, true)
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
