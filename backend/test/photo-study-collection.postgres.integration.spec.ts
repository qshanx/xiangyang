import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { QuestionCoachingService } from '../src/student/question-coaching/question-coaching.service'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { createPrismaWrongQuestionCoachingOwner, createPrismaPhotoCollectionOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { PrismaWrongQuestionBookReader, createPrismaWrongQuestionBookStore } from '../src/learning-core/correction/adapters/prisma-wrong-question-book-reader'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoCoachingController } from '../src/student/photo-study/photo-coaching.controller'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
test('explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates', { skip: !url }, async () => {
  assert.equal(new URL(url!).hostname, '127.0.0.1'); assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  try {
    const user = await prisma.user.create({ data: { username: 'photo-collection-owner', name: 'owner', password: 'test' } })
    const book = await prisma.studentWrongQuestionNotebook.create({ data: { userId: user.id, name: '收藏测试' } })
    const photos = new PhotoStudyService(prisma, { requireOwned: async () => book } as any)
    const batch = await photos.createBatch(user.id, 'collect', 'collection-batch', book.id)
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer()
    const page = await photos.savePage(user.id, batch.id, { mimetype: 'image/png', buffer: png } as any, 'collection-page')
    const card = { title: '2 + 3 = ?', type: 'short_answer', subject: '数学', options: [], userAnswer: '4', correctAnswer: '5', analysis: '原题私有解析', difficulty: 1, knowledgePoints: [], stepHints: [], pitfalls: [], variants: [] }
    const candidate = await prisma.photoStudyCandidate.create({ data: { batchId: batch.id, status: 'ready', card, regions: [{ pageId: page.pages[0].id, rect: { x: 0, y: 0, width: 8, height: 8 } }] } })
    const { sessionId } = await photos.startTeaching(user.id, candidate.id, 'collection-teach')
    const common = new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma)), { discussLearning: async () => ({ reply: '请说明你的解题步骤。' }) } as any)
    await common.learningAction(user.id, { kind: 'photo-session', id: sessionId }, { action: 'navigate', viewPhase: 'explain', message: '', version: 0, requestId: 'collection-navigate' })
    const before = await prisma.photoStudySession.findUniqueOrThrow({ where: { id: sessionId } })
    const ai: any = { reviewUploadedQuestion: async (_card: any, official: boolean) => { assert.equal(official, true); return { correctAnswer: '5', analysis: '完整私有解答' } } }
    const service = new PhotoCollectionService(prisma, ai, createPrismaPhotoCollectionOwner(prisma))
    const results = await Promise.all([service.collect(user.id, batch.id, [candidate.id], 'collect-1'), service.collect(user.id, batch.id, [candidate.id], 'collect-1')])
    assert.ok(results[0][0].wrongQuestionId, JSON.stringify(results))
    assert.deepEqual(results[0], results[1])
    assert.deepEqual(await service.collect(user.id, batch.id, [candidate.id], 'collect-2'), results[0])
    assert.equal(await prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 1)
    assert.deepEqual(await prisma.photoStudySession.findUniqueOrThrow({ where: { id: sessionId } }), before)
    const wrong = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: results[0][0].wrongQuestionId! }, include: { question: true } })
    assert.equal(wrong.notebookId, book.id); assert.equal(wrong.coachingState, null)
    assert.equal(wrong.question.reviewStatus, 'pending_review'); assert.equal(wrong.question.status, 0)
    assert.equal(wrong.question.correctAnswer, ''); assert.equal(wrong.question.analysis, null)
    assert.doesNotMatch(JSON.stringify(wrong.question.content), /完整私有解答|原题私有解析|userAnswer|correctAnswer/)
    assert.deepEqual(await common.coaching(user.id, { kind: 'wrong-question', id: wrong.id }), await common.coaching(user.id, { kind: 'photo-session', id: sessionId }))
    const items = await new PrismaWrongQuestionBookReader(createPrismaWrongQuestionBookStore(prisma)).list(`student:${user.id}`)
    assert.equal(items[0].notebookId, book.id); assert.equal(items[0].hasSourceImage, true); assert.equal(items[0].coachingStarted, true)
    assert.equal((await photos.readBatch(user.id, batch.id)).status, 'completed')
  } finally { await prisma.$disconnect() }
})

test('partial failure, edited titles, target races, authorization and collection before teaching', { skip: !url }, async t => {
  assert.equal(new URL(url!).hostname, '127.0.0.1'); assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  try {
    const user = await prisma.user.create({ data: { username: 'photo-collection-cases', name: 'owner', password: 'test' } })
    const other = await prisma.user.create({ data: { username: 'photo-collection-foreign', name: 'other', password: 'test' } })
    const book = await prisma.studentWrongQuestionNotebook.create({ data: { userId: user.id, name: '数学' } })
    const another = await prisma.studentWrongQuestionNotebook.create({ data: { userId: user.id, name: '复习' } })
    const photos = new PhotoStudyService(prisma, { requireOwned: async () => book } as any)
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer()
    const card = { title: '计算', type: 'short_answer', subject: '数学', options: [], userAnswer: '4', correctAnswer: '旧识别答案', analysis: '识别提示', difficulty: 1, knowledgePoints: [], stepHints: [], pitfalls: [], variants: [] }
    let sequence = 0, calls = 0
    let review: (card: any) => Promise<any> = async () => ({ correctAnswer: '5', analysis: '完整解析' })
    const ai: any = { reviewUploadedQuestion: async (card: any, official: boolean) => { calls++; assert.equal(official, true); return review(card) }, discussLearning: async (_input: any, official: boolean) => { assert.equal(official, true); return { reply: '请解释你的思路。' } } }
    const service = new PhotoCollectionService(prisma, ai, createPrismaPhotoCollectionOwner(prisma))
    const store = new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma))
    const common = new QuestionCoachingService(store, ai)
    const legacy = new StudentUploadedWrongQuestionService(prisma, ai, common)
    const fixture = async (titles = ['计算'], target: number | null = book.id) => {
      const key = `case-${++sequence}`
      const batch = await photos.createBatch(user.id, 'collect', key, target)
      const page = await photos.savePage(user.id, batch.id, { mimetype: 'image/png', buffer: png } as any, key)
      const candidates = await Promise.all(titles.map(title => prisma.photoStudyCandidate.create({ data: { batchId: batch.id, status: 'ready', card: { ...card, title }, regions: [{ pageId: page.pages[0].id, rect: { x: 0, y: 0, width: 8, height: 8 } }] } })))
      return { batch, candidates }
    }
    await t.test('item 2 failure preserves item 1 and same-request retry only retries the failure', async () => {
      const { batch, candidates } = await fixture(['成功题', '失败题'])
      let fail = true
      review = async c => { if (c.title === '失败题' && fail) throw new Error('model unavailable'); return { correctAnswer: '5', analysis: '完整解析' } }
      const ids = candidates.map(c => c.id)
      const first = await service.collect(user.id, batch.id, ids, 'partial')
      assert.ok(first[0].wrongQuestionId); assert.equal(first[1].wrongQuestionId, null); assert.equal(first[1].error, '收录未完成，请重试')
      assert.equal((await photos.readBatch(user.id, batch.id)).status, 'draft')
      fail = false; const beforeCalls = calls
      const retried = await service.collect(user.id, batch.id, ids, 'partial')
      assert.equal(retried[0].wrongQuestionId, first[0].wrongQuestionId); assert.ok(retried[1].wrongQuestionId); assert.equal(calls - beforeCalls, 1)
      assert.equal((await photos.readBatch(user.id, batch.id)).status, 'completed')
      await assert.rejects(service.collect(user.id, batch.id, [ids[1]], 'partial'))
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id, sourceContextRef: { in: ids.map(id => `photo-study:${id}`) } } }), 2)
    })
    await t.test('foreign candidates and missing targets fail before model or content work', async () => {
      const { batch, candidates } = await fixture()
      const missing = await fixture(['计算'], null)
      const beforeCalls = calls, beforeQuestions = await prisma.question.count()
      await assert.rejects(service.collect(other.id, batch.id, [candidates[0].id], 'foreign'))
      await assert.rejects(service.collect(user.id, batch.id, [missing.candidates[0].id], 'wrong-batch'))
      assert.equal((await service.collect(user.id, missing.batch.id, [missing.candidates[0].id], 'no-target'))[0].error, '请选择目标错题本')
      assert.equal(calls, beforeCalls); assert.equal(await prisma.question.count(), beforeQuestions)
    })
    await t.test('an edited invalid title cannot persist an old answer', async () => {
      const { batch, candidates: [candidate] } = await fixture()
      await service.solve(user.id, candidate.id, candidate.revision, 'old-solve')
      await photos.saveCandidate(user.id, batch.id, candidate.id, candidate.revision, { card: { title: '', type: card.type, subject: card.subject, options: [], userAnswer: '4' } }, 'invalid-title')
      const beforeCalls = calls
      const result = await service.collect(user.id, batch.id, [candidate.id], 'invalid-collect')
      assert.equal(result[0].wrongQuestionId, null); assert.equal(calls, beforeCalls)
      const stored = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
      assert.equal(stored.solution, null); assert.equal(stored.wrongQuestionId, null)
    })
    await t.test('target changes during model review roll back content and placement, then retry uses new target', async () => {
      const { batch, candidates } = await fixture(['目标切换题', '下一题'])
      const ids = candidates.map(item => item.id)
      const beforeQuestions = await prisma.question.count()
      let switched = false
      review = async () => {
        if (!switched) {
          switched = true
          const current = await photos.readBatch(user.id, batch.id)
          await photos.updateTarget(user.id, batch.id, another.id, current.revision, 'move-during-ai')
        }
        return { correctAnswer: '5', analysis: '完整解析' }
      }
      const result = await service.collect(user.id, batch.id, ids, 'race-target')
      assert.equal(result[0].wrongQuestionId, null); assert.match(result[0].error!, /更新/)
      assert.equal(result[1].wrongQuestionId, null)
      assert.equal(await prisma.question.count(), beforeQuestions)
      review = async () => ({ correctAnswer: '5', analysis: '完整解析' })
      const retried = await service.collect(user.id, batch.id, ids, 'race-target')
      const stored = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: retried[0].wrongQuestionId! } })
      assert.equal(stored.notebookId, another.id)
    })
    await t.test('collection without teaching retains the image and cannot create a competing photo session later', async () => {
      const { batch, candidates: [candidate] } = await fixture()
      const result = await service.collect(user.id, batch.id, [candidate.id], 'untaught')
      const id = result[0].wrongQuestionId!
      assert.ok(id); assert.equal(await prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 0)
      assert.equal((await store.load(user.id, { kind: 'wrong-question', id })).question.analysis, '完整解析')
      assert.equal((await legacy.sourceImage(user.id, id)).mimeType, 'image/jpeg')
      await assert.rejects(legacy.sourceImage(other.id, id))
      await legacy.learningAction(user.id, id, { action: 'navigate', viewPhase: 'explain', message: '', version: 0, requestId: 'legacy-untaught' })
      await assert.rejects(photos.startTeaching(user.id, candidate.id, 'after-collect'), /错题本/)
      assert.equal(await prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 0)
      assert.equal((await legacy.coaching(user.id, id)).viewPhase, 'explain')
      await assert.rejects(legacy.learningAction(user.id, id, { action: 'conversation_send', message: '不能绕过官方路由', requestId: 'legacy-natural' }))
      await assert.rejects(legacy.coachMessage(user.id, id, {}))
      assert.equal((await legacy.coaching(user.id, id)).question.hasSourceImage, true)
    })
    await t.test('unprocessed pages prevent completion after all selected candidates are collected', async () => {
      const { batch, candidates: [candidate] } = await fixture()
      await photos.savePage(user.id, batch.id, { mimetype: 'image/png', buffer: png } as any, 'unprocessed-page')
      assert.ok((await service.collect(user.id, batch.id, [candidate.id], 'unprocessed'))[0].wrongQuestionId)
      assert.equal((await photos.readBatch(user.id, batch.id)).status, 'draft')
    })
    await t.test('owner failure rolls back both content and correction rows and remains retryable', async () => {
      const { batch, candidates: [candidate] } = await fixture()
      const owner = createPrismaPhotoCollectionOwner(prisma)
      const faulty = new PhotoCollectionService(prisma, ai, { create: async (input, tx) => { await owner.create(input, tx); throw new Error('synthetic rollback') } })
      const beforeQuestions = await prisma.question.count(), beforeWrong = await prisma.wrongQuestion.count()
      assert.equal((await faulty.collect(user.id, batch.id, [candidate.id], 'rollback'))[0].wrongQuestionId, null)
      assert.equal(await prisma.question.count(), beforeQuestions); assert.equal(await prisma.wrongQuestion.count(), beforeWrong)
      assert.ok((await service.collect(user.id, batch.id, [candidate.id], 'rollback'))[0].wrongQuestionId)
    })
    await t.test('an edit while solve is in flight cannot persist or return the superseded answer', async () => {
      const { batch, candidates: [candidate] } = await fixture()
      review = async () => {
        await photos.saveCandidate(user.id, batch.id, candidate.id, candidate.revision, { card: { title: '改题', type: card.type, subject: card.subject, options: [], userAnswer: '' } }, 'edit-during-solve')
        return { correctAnswer: '过期答案', analysis: '过期解析' }
      }
      await assert.rejects(service.solve(user.id, candidate.id, candidate.revision, 'solve-race'), /更新/)
      assert.equal((await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })).solution, null)
      assert.equal(await prisma.photoStudyReceipt.count({ where: { userId: user.id, requestId: 'solve-race' } }), 0)
      review = async () => ({ correctAnswer: '5', analysis: '完整解析' })
    })
    await t.test('authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules', async () => {
      const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
      await prisma.userRole.createMany({ data: [user.id, other.id].map(userId => ({ userId, roleId: role.id })) })
      const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
      @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [PhotoStudyController, PhotoCoachingController], providers: [JwtStrategy,
        { provide: 'PRISMA', useValue: prisma }, { provide: PhotoStudyService, useValue: photos }, { provide: PhotoCollectionService, useValue: service },
        { provide: PhotoRecognitionService, useValue: {} }, { provide: QuestionCoachingService, useValue: common },
        { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
      ] }) class FixtureModule {}
      const app = await NestFactory.create(FixtureModule, { logger: ['error'] })
      try {
        await app.listen(0, '127.0.0.1')
        const base = await app.getUrl()
        const token = (id: number) => new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: id, username: `user${id}`, type: 'access', activeRole: 'student', tver: 1 })
        const post = (path: string, body: any, actor: number | null = user.id) => fetch(base + '/student/photo-study' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(actor ? { Authorization: `Bearer ${token(actor)}` } : {}) }, body: JSON.stringify(body) })
        const { batch, candidates: [candidate] } = await fixture()
        const command = { expectedRevision: candidate.revision, requestId: 'http-solve' }
        assert.equal((await post(`/candidates/${candidate.id}/solve`, command, null)).status, 401)
        assert.equal((await post(`/candidates/${candidate.id}/solve`, command, other.id)).status, 404)
        const solved = await post(`/candidates/${candidate.id}/solve`, command)
        assert.equal(solved.status, 200); assert.equal(solved.headers.get('cache-control'), 'private, no-store'); assert.equal((await solved.json() as any).answer, '5')
        assert.equal((await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })).wrongQuestionId, null)
        assert.equal((await post(`/batches/${batch.id}/collect`, { candidateIds: [candidate.id], requestId: 'http-collect' }, other.id)).status, 404)
        const collected = await post(`/batches/${batch.id}/collect`, { candidateIds: [candidate.id], requestId: 'http-collect' })
        assert.equal(collected.status, 200); assert.equal(collected.headers.get('cache-control'), 'private, no-store'); assert.ok((await collected.json() as any)[0].wrongQuestionId)
        assert.equal((await post(`/candidates/${candidate.id}/teacher`, { requestId: 'http-new-teacher' })).status, 409)
        const taught = await fixture()
        const start = await post(`/candidates/${taught.candidates[0].id}/teacher`, { requestId: 'http-old-teacher' })
        const session = await start.json() as any
        assert.ok(session.sessionId)
        await service.collect(user.id, taught.batch.id, [taught.candidates[0].id], 'http-taught-collect')
        const resumed = await post(`/candidates/${taught.candidates[0].id}/teacher`, { requestId: 'http-resume-teacher' })
        assert.equal((await resumed.json() as any).sessionId, session.sessionId)
      } finally { await app.close() }
    })
  } finally { await prisma.$disconnect() }
})
