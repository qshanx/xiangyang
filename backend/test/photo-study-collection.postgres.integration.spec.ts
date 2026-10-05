import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { QuestionCoachingService } from '../src/student/question-coaching/question-coaching.service'
import { WrongQuestionConversationSession } from '../src/student/wrong-question-conversation'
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
    const user = await prisma.user.create({ data: { username: `photo-collection-owner-${Date.now()}`, name: 'owner', password: 'test' } })
    const book = await prisma.studentWrongQuestionNotebook.create({ data: { userId: user.id, name: '收藏测试' } })
    const photos = new PhotoStudyService(prisma, { requireOwned: async () => book } as any, createPrismaPhotoCollectionOwner(prisma))
    const batch = await photos.createBatch(user.id, 'collect', 'collection-batch', book.id)
    // The pre-existing direct-service fixture covers legacy compatibility; versioned commands use public HTTP tests.
    await prisma.photoStudyBatch.update({ where: { id: batch.id }, data: { contractVersion: 1, acquisitionStatus: 'ended' } })
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer()
    const page = await photos.savePage(user.id, batch.id, { mimetype: 'image/png', buffer: png } as any, 'collection-page')
    const card = { title: '2 + 3 = ?', type: 'short_answer', subject: '数学', options: [], userAnswer: '4', correctAnswer: '识别答案A', analysis: '识别解析A', difficulty: 1, knowledgePoints: [], stepHints: [], pitfalls: [], variants: [] }
    const candidate = await prisma.photoStudyCandidate.create({ data: { batchId: batch.id, status: 'ready', card, regions: [{ pageId: page.pages[0].id, rect: { x: 0, y: 0, width: 8, height: 8 } }] } })
    const { sessionId } = await photos.startTeaching(user.id, candidate.id, 'collection-teach')
    const store = new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma))
    const prompts: any[] = []
    const common = new QuestionCoachingService(store, { discussLearning: async (input: any) => { prompts.push(input); return { reply: '请说明你的解题步骤。' } },
      learningMap: async (input: any) => { assert.equal(input.correctAnswer, '识别答案A'); return '识别讲解A' },
      learningMapStream: async function* (input: any) { assert.equal(input.correctAnswer, '5'); yield { type: 'completed', content: '复核解答B' } },
    } as any)
    await common.learningAction(user.id, { kind: 'photo-session', id: sessionId }, { action: 'navigate', viewPhase: 'explain', message: '', version: 0, requestId: 'collection-navigate' })
    await common.prepareLearningMap(user.id, { kind: 'photo-session', id: sessionId })
    const before = await prisma.photoStudySession.findUniqueOrThrow({ where: { id: sessionId } })
    const ai: any = { reviewUploadedQuestion: async (_card: any, official: boolean) => { assert.equal(official, true); return { correctAnswer: '5', analysis: '完整私有解答' } } }
    const service = new PhotoCollectionService(prisma, ai, createPrismaPhotoCollectionOwner(prisma))
    const results = await Promise.all([service.collect(user.id, batch.id, [candidate.id], 'collect-1'), service.collect(user.id, batch.id, [candidate.id], 'collect-1')])
    assert.ok(results[0][0].wrongQuestionId, JSON.stringify(results))
    assert.deepEqual(results[0], results[1])
    const anotherRequest = await service.collect(user.id, batch.id, [candidate.id], 'collect-2')
    assert.equal(anotherRequest[0].wrongQuestionId, null)
    assert.match(anotherRequest[0].error!, /重新加载.*核对/)
    assert.equal(await prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 1)
    assert.equal((await store.load(user.id, { kind: 'photo-session', id: sessionId })).correctAnswer, '5')
    const after = await prisma.photoStudySession.findUniqueOrThrow({ where: { id: sessionId } })
    assert.deepEqual(after.coachingState, before.coachingState)
    assert.equal(after.revision, before.revision + 1)
    const wrong = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: results[0][0].wrongQuestionId! }, include: { question: true } })
    assert.equal(wrong.notebookId, book.id); assert.equal(wrong.coachingState, null)
    const natural = new StudentUploadedWrongQuestionService(prisma, ai, common)
    await assert.rejects(natural.learningAction(user.id, wrong.id, { action: 'conversation_stage', stage: 'explain', targetStage: 'review', message: '', requestId: 'session-natural-rejected' }), /拍题四步辅导/)
    assert.equal((await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState, null)
    assert.deepEqual((await prisma.photoStudySession.findUniqueOrThrow({ where: { id: sessionId } })).coachingState, after.coachingState)
    assert.equal(wrong.question.reviewStatus, 'pending_review'); assert.equal(wrong.question.status, 0)
    assert.equal(wrong.question.correctAnswer, ''); assert.equal(wrong.question.analysis, null)
    assert.doesNotMatch(JSON.stringify(wrong.question.content), /完整私有解答|原题私有解析|userAnswer|correctAnswer/)
    assert.deepEqual(await common.coaching(user.id, { kind: 'wrong-question', id: wrong.id }), await common.coaching(user.id, { kind: 'photo-session', id: sessionId }))
    assert.equal((await store.load(user.id, { kind: 'wrong-question', id: wrong.id })).correctAnswer, '5')
    const invalidated = await common.coaching(user.id, { kind: 'photo-session', id: sessionId })
    assert.equal(invalidated.learningMap, undefined)
    assert.equal((invalidated as any).learningMapNeedsRefresh, true)
    assert.equal((await common.learningHistory(user.id, { kind: 'photo-session', id: sessionId }) as any).previousLearningMaps[0].content, '识别讲解A')
    await common.learningAction(user.id, { kind: 'wrong-question', id: wrong.id }, { action: 'chat', message: '继续解释', version: 2, requestId: 'reviewed-context-chat' })
    assert.equal(JSON.parse(prompts[0].messages[0].content).correctAnswer, '识别答案A')
    assert.equal(JSON.parse(prompts[1].messages[1].content).correctAnswer, '5')
    assert.equal(JSON.parse(prompts[1].messages[1].content).analysis, '完整私有解答')
    assert.doesNotMatch(JSON.stringify(prompts[1]), /识别讲解A/)
    const events: any[] = []
    for await (const event of common.prepareLearningMapStream(user.id, { kind: 'photo-session', id: sessionId })) events.push(event)
    assert.equal(events.find(event => event.type === 'answer_preview').content, '5')
    assert.equal((await common.learningHistory(user.id, { kind: 'photo-session', id: sessionId }) as any).previousLearningMaps[0].content, '识别讲解A')
    assert.deepEqual(await common.learningHistory(user.id, { kind: 'wrong-question', id: wrong.id }), await common.learningHistory(user.id, { kind: 'photo-session', id: sessionId }))
    assert.doesNotMatch(JSON.stringify(await common.coaching(user.id, { kind: 'wrong-question', id: wrong.id })), /learningMapContext|learningMapHistory|previousLearningMaps|识别讲解A/)
    const items = await new PrismaWrongQuestionBookReader(createPrismaWrongQuestionBookStore(prisma)).list(`student:${user.id}`)
    assert.equal(items[0].notebookId, book.id); assert.equal(items[0].hasSourceImage, true); assert.equal(items[0].coachingStarted, true)
    assert.equal((await photos.readBatch(user.id, batch.id)).status, 'completed')
  } finally { await prisma.$disconnect() }
})

test('partial failure, edited titles, target races, authorization and collection before teaching', { skip: !url }, async t => {
  assert.equal(new URL(url!).hostname, '127.0.0.1'); assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  try {
    const user = await prisma.user.create({ data: { username: `photo-collection-cases-${Date.now()}`, name: 'owner', password: 'test' } })
    const other = await prisma.user.create({ data: { username: `photo-collection-foreign-${Date.now()}`, name: 'other', password: 'test' } })
    const book = await prisma.studentWrongQuestionNotebook.create({ data: { userId: user.id, name: '数学' } })
    const another = await prisma.studentWrongQuestionNotebook.create({ data: { userId: user.id, name: '复习' } })
    const photos = new PhotoStudyService(prisma, { requireOwned: async () => book } as any, createPrismaPhotoCollectionOwner(prisma))
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer()
    const card = { title: '计算', type: 'short_answer', subject: '数学', options: [], userAnswer: '4', correctAnswer: '旧识别答案', analysis: '识别提示', difficulty: 1, knowledgePoints: [], stepHints: [], pitfalls: [], variants: [] }
    let sequence = 0, calls = 0
    let review: (card: any) => Promise<any> = async () => ({ correctAnswer: '5', analysis: '完整解析' })
    const ai: any = { reviewUploadedQuestion: async (card: any, official: boolean) => { calls++; assert.equal(official, true); return review(card) }, discussLearning: async (_input: any, official: boolean) => { assert.equal(official, true); return { reply: '请解释你的思路。' } } }
    const service = new PhotoCollectionService(prisma, ai, createPrismaPhotoCollectionOwner(prisma))
    const store = new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma), new WrongQuestionConversationSession(prisma, ai))
    const common = new QuestionCoachingService(store, ai)
    const legacy = new StudentUploadedWrongQuestionService(prisma, ai, common)
    const fixture = async (titles = ['计算'], target: number | null = book.id, collectionStyle: 'batch' | 'manual_single' = 'batch') => {
      const key = `case-${++sequence}`
      const batch = await photos.createBatch(user.id, 'collect', key, target, collectionStyle)
      await prisma.photoStudyBatch.update({ where: { id: batch.id }, data: { contractVersion: 1, acquisitionStatus: 'ended' } })
      const page = await photos.savePage(user.id, batch.id, { mimetype: 'image/png', buffer: png } as any, key)
      const candidates = await Promise.all(titles.map(title => prisma.photoStudyCandidate.create({ data: { batchId: batch.id, status: 'ready', card: { ...card, title }, regions: [{ pageId: page.pages[0].id, rect: { x: 0, y: 0, width: 8, height: 8 } }] } })))
      return { batch, candidates }
    }
    await t.test('item 2 failure preserves item 1 and same-request retry only retries the failure', async () => {
      const { batch, candidates } = await fixture(['成功题', '失败题'])
      let fail = true
      review = async c => { if (c.title === '失败题' && fail) throw new Error('model unavailable'); return { correctAnswer: '5', analysis: '完整解析' } }
      const ids = candidates.map(c => c.id)
      const view = await photos.readBatch(user.id, batch.id)
      const command = { expectedBatchRevision: view.revision, targetNotebookId: book.id, candidates: candidates.map(item => ({ id: item.id, expectedRevision: item.revision })) }
      const first = await service.collect(user.id, batch.id, command, 'partial')
      assert.ok(first[0].wrongQuestionId); assert.equal(first[1].wrongQuestionId, null); assert.equal(first[1].error, '收录未完成，请重试')
      assert.equal((await photos.readBatch(user.id, batch.id)).status, 'draft')
      fail = false; const beforeCalls = calls
      const retried = await service.collect(user.id, batch.id, command, 'partial')
      assert.equal(retried[0].wrongQuestionId, first[0].wrongQuestionId); assert.ok(retried[1].wrongQuestionId); assert.equal(calls - beforeCalls, 1)
      assert.equal((await photos.readBatch(user.id, batch.id)).status, 'completed')
      assert.deepEqual(await service.collect(user.id, batch.id, command, 'partial'), retried)
      await assert.rejects(service.collect(user.id, batch.id, { ...command, targetNotebookId: another.id }, 'partial'), /请求编号/)
      await assert.rejects(service.collect(user.id, batch.id, { ...command, expectedBatchRevision: command.expectedBatchRevision + 1 }, 'partial'), /请求编号/)
      await assert.rejects(service.collect(user.id, batch.id, { ...command, candidates: command.candidates.map(item => ({ ...item, expectedRevision: item.expectedRevision + 1 })) }, 'partial'), /请求编号/)
      await assert.rejects(service.collect(user.id, batch.id, [ids[1]], 'partial'))
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id, sourceContextRef: { in: ids.map(id => `photo-study:${id}`) } } }), 2)
    })
    await t.test('manual collection stays open for a second crop and completes only after pending work is cleared', async () => {
      const { batch, candidates: [first] } = await fixture(['第一题'], book.id, 'manual_single')
      const firstView = await photos.readBatch(user.id, batch.id)
      assert.equal(firstView.collectionStyle, 'manual_single')
      await assert.rejects(photos.complete(user.id, batch.id, firstView.revision, 'manual-empty'), /至少一道题/)
      const command = { expectedBatchRevision: firstView.revision, targetNotebookId: book.id, candidates: [{ id: first.id, expectedRevision: first.revision }] }
      const collected = await service.collect(user.id, batch.id, command, 'manual-collect-first')
      assert.ok(collected[0].wrongQuestionId)
      assert.deepEqual(await service.collect(user.id, batch.id, command, 'manual-collect-first'), collected)
      const afterFirst = await photos.readBatch(user.id, batch.id)
      assert.equal(afterFirst.status, 'draft')
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id, sourceContextRef: `photo-study:${first.id}` } }), 1)
      const region = [{ pageId: afterFirst.pages[0].id, rect: { x: 0, y: 0, width: 4, height: 8 } }]
      const secondView = await photos.createCandidate(user.id, batch.id, region, afterFirst.revision, 'manual-second-crop')
      const second = secondView.candidates.find(item => item.id !== first.id)!
      await assert.rejects(photos.complete(user.id, batch.id, secondView.revision, 'manual-pending'), /当前题目/)
      await assert.rejects(photos.complete(other.id, batch.id, secondView.revision, 'manual-other'), /不存在/)
      await assert.rejects(photos.complete(user.id, batch.id, afterFirst.revision, 'manual-stale'), /更新/)
      await prisma.photoStudyCandidate.update({ where: { id: second.id }, data: { selected: false, status: 'recognizing' } })
      await assert.rejects(photos.complete(user.id, batch.id, secondView.revision, 'manual-recognizing'), /当前题目/)
      const cleared = await photos.saveCandidate(user.id, batch.id, second.id, second.revision, { selected: false }, 'manual-deselect')
      const completed = await photos.complete(user.id, batch.id, cleared.revision, 'manual-complete')
      assert.equal(completed.status, 'completed')
      assert.equal(completed.revision, cleared.revision + 1)
      assert.deepEqual(await photos.complete(user.id, batch.id, cleared.revision, 'manual-complete'), completed)
      await assert.rejects(photos.complete(user.id, batch.id, completed.revision, 'manual-again'), /已结束/)
      await assert.rejects(photos.createCandidate(user.id, batch.id, region, completed.revision, 'manual-after-complete'), /已结束/)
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
    await t.test('solve then teacher seeds and reads the same reviewed private answer', async () => {
      const { candidates: [candidate] } = await fixture()
      await service.solve(user.id, candidate.id, candidate.revision, 'solve-before-teacher')
      const { sessionId } = await photos.startTeaching(user.id, candidate.id, 'teacher-after-solve')
      const context = await store.load(user.id, { kind: 'photo-session', id: sessionId })
      assert.equal(context.correctAnswer, '5'); assert.equal(context.question.analysis, '完整解析')
      assert.equal(JSON.parse(context.coachingState!.modelMessages![0].content).correctAnswer, '5')
      const practiceCoach = new QuestionCoachingService(store, { dialoguePracticeTurn: async (input: any) => {
        assert.equal(input.question.correctAnswer, '5')
        return { target: '加法', hintProvided: false, reply: '请说明计算过程。', decision: 'ask', reason: '', assessment: null,
          question: { responseMode: 'open', prompt: '解释另一道加法题', answer: '内部答案', rubric: '内部评分规则' } }
      } } as any)
      const practice = await practiceCoach.learningAction(user.id, { kind: 'photo-session', id: sessionId }, { action: 'dialogue_start', message: '', version: 0, requestId: 'context-practice' })
      assert.equal(practice.dialoguePractice!.rounds.length, 1)
      assert.equal((await prisma.photoStudySession.findUniqueOrThrow({ where: { id: sessionId } })).revision, context.coachingRevision! + 2)
    })
    await t.test('concurrent solves at one revision share the first persisted review and fence teaching once', async () => {
      const { batch, candidates: [candidate] } = await fixture()
      const { sessionId } = await photos.startTeaching(user.id, candidate.id, 'concurrent-solve-teacher')
      const original = await prisma.photoStudySession.findUniqueOrThrow({ where: { id: sessionId } })
      let signalStarted!: () => void, release!: () => void, reviews = 0
      const started = new Promise<void>(resolve => { signalStarted = resolve })
      const delayed = new Promise<void>(resolve => { release = resolve })
      review = async () => {
        if (++reviews === 1) { signalStarted(); await delayed; return { correctAnswer: '迟到答案', analysis: '迟到解析' } }
        return { correctAnswer: '先保存答案', analysis: '先保存解析' }
      }
      const revision = (await photos.readBatch(user.id, batch.id)).candidates[0].revision
      const late = service.solve(user.id, candidate.id, revision, 'late-solve')
      await started
      const first = await service.solve(user.id, candidate.id, revision, 'first-solve')
      release()
      assert.deepEqual(await late, first)
      assert.equal(first.answer, '先保存答案')
      const fresh = await prisma.photoStudySession.findUniqueOrThrow({ where: { id: sessionId } })
      assert.deepEqual(fresh.coachingState, original.coachingState); assert.equal(fresh.revision, original.revision + 1)
      const collected = await service.collect(user.id, batch.id, [candidate.id], 'concurrent-solve-collect')
      assert.equal((await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: collected[0].wrongQuestionId! } })).correctAnswer, first.answer)
      assert.equal(reviews, 2)
      review = async () => ({ correctAnswer: '5', analysis: '完整解析' })
    })
    for (const operation of ['solve', 'collect']) await t.test(`${operation} changes private context without resetting history and fences an in-flight coaching reply`, async () => {
      const { batch, candidates: [candidate] } = await fixture()
      const { sessionId } = await photos.startTeaching(user.id, candidate.id, `context-teacher-${operation}`)
      const target = { kind: 'photo-session' as const, id: sessionId }
      const before = await store.load(user.id, target)
      const racingCoach = new QuestionCoachingService(store, { discussLearning: async (input: any) => {
        assert.equal(JSON.parse(input.messages[1].content).correctAnswer, '旧识别答案')
        if (operation === 'solve') await service.solve(user.id, candidate.id, (await photos.readBatch(user.id, batch.id)).candidates[0].revision, 'racing-solve')
        else assert.ok((await service.collect(user.id, batch.id, [candidate.id], 'racing-collect'))[0].wrongQuestionId)
        return { reply: '基于旧识别答案的过期回复' }
      } } as any)
      const command = { action: 'chat', message: '解释一下', version: 0, requestId: `context-race-${operation}` }
      await assert.rejects(racingCoach.learningAction(user.id, target, command), /更新/)
      const after = await store.load(user.id, target)
      assert.deepEqual(after.coachingState, before.coachingState)
      assert.equal(after.correctAnswer, '5')
      const current = new QuestionCoachingService(store, { discussLearning: async (input: any) => {
        assert.equal(JSON.parse(input.messages[1].content).correctAnswer, '5')
        return { reply: '基于复核答案的新回复' }
      } } as any)
      await current.learningAction(user.id, target, command)
      assert.equal((await current.coaching(user.id, target)).messages.at(-1)!.content, '基于复核答案的新回复')
    })
    await t.test('private answer changes roll back an in-flight coaching image together with its reply', async () => {
      const { batch, candidates: [candidate] } = await fixture()
      const { sessionId } = await photos.startTeaching(user.id, candidate.id, 'image-context-teacher')
      const target = { kind: 'photo-session' as const, id: sessionId }
      const original = await store.load(user.id, target)
      const imageCoach = new QuestionCoachingService(store, { readCoachingImage: async () => {
        await service.solve(user.id, candidate.id, (await photos.readBatch(user.id, batch.id)).candidates[0].revision, 'image-context-solve')
        return { transcription: '旧题卡下识别的过程', reply: '过期图片回复' }
      } } as any)
      await assert.rejects(imageCoach.coachingImage(user.id, target, { path: '', mimetype: 'image/png', buffer: png }, { version: '0', requestId: 'image-context-race' }), /更新/)
      assert.equal(await prisma.photoStudyCoachingImage.count({ where: { sessionId } }), 0)
      assert.deepEqual((await store.load(user.id, target)).coachingState, original.coachingState)
    })
    await t.test('target changes during model review roll back content and placement, then requires a fresh confirmation', async () => {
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
      const staleRetry = await service.collect(user.id, batch.id, ids, 'race-target')
      assert.equal(staleRetry[0].wrongQuestionId, null); assert.match(staleRetry[0].error!, /更新/)
      const reconfirmed = await service.collect(user.id, batch.id, ids, 'race-target-reconfirm')
      const stored = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: reconfirmed[0].wrongQuestionId! } })
      assert.equal(stored.notebookId, another.id)
    })
    await t.test('collection rejects the reviewed target and candidate versions after another device changes them', async () => {
      const beforeCalls = calls, beforeQuestions = await prisma.question.count()
      const { batch, candidates: [candidate] } = await fixture()
      const reviewed = await photos.readBatch(user.id, batch.id)
      const item = reviewed.candidates.find(value => value.id === candidate.id)!
      const command = { expectedBatchRevision: reviewed.revision, targetNotebookId: reviewed.targetNotebookId!, candidates: [{ id: item.id, expectedRevision: item.revision }] }
      await photos.updateTarget(user.id, batch.id, another.id, reviewed.revision, 'other-device-target')
      await assert.rejects(service.collect(user.id, batch.id, command, 'stale-target-confirm'), /更新/)

      const second = await fixture()
      const current = await photos.readBatch(user.id, second.batch.id)
      const secondItem = current.candidates.find(value => value.id === second.candidates[0].id)!
      const staleCard = { expectedBatchRevision: current.revision, targetNotebookId: current.targetNotebookId!, candidates: [{ id: secondItem.id, expectedRevision: secondItem.revision }] }
      await photos.saveCandidate(user.id, second.batch.id, secondItem.id, secondItem.revision, { card: { title: '设备 B 已修改', type: card.type, subject: card.subject, options: [], userAnswer: '' } }, 'other-device-card')
      await assert.rejects(service.collect(user.id, second.batch.id, staleCard, 'stale-card-confirm'), /更新/)
      assert.equal(calls, beforeCalls)
      assert.equal(await prisma.question.count(), beforeQuestions)
      assert.equal(await prisma.photoStudyReceipt.count({ where: { userId: user.id, requestId: { in: ['stale-target-confirm', 'stale-card-confirm'] } } }), 0)
    })
    await t.test('a confirmed request cannot replay a different request that collected the candidate first', async () => {
      const { batch, candidates: [candidate] } = await fixture()
      const reviewed = await photos.readBatch(user.id, batch.id)
      const reviewedCandidate = reviewed.candidates.find(item => item.id === candidate.id)!
      const staleCommand = { expectedBatchRevision: reviewed.revision, targetNotebookId: reviewed.targetNotebookId!, candidates: [{ id: candidate.id, expectedRevision: reviewedCandidate.revision }] }
      let firstReview = true, signalStarted!: () => void, release!: () => void
      const started = new Promise<void>(resolve => { signalStarted = resolve })
      const delayed = new Promise<void>(resolve => { release = resolve })
      review = async () => {
        if (firstReview) {
          firstReview = false
          signalStarted()
          await delayed
        }
        return { correctAnswer: '5', analysis: '完整解析' }
      }
      const oldConfirmation = service.collect(user.id, batch.id, staleCommand, 'device-a-confirm')
      await started
      const current = await photos.readBatch(user.id, batch.id)
      await photos.updateTarget(user.id, batch.id, another.id, current.revision, 'device-b-target')
      const deviceB = await photos.readBatch(user.id, batch.id)
      const deviceBCandidate = deviceB.candidates.find(item => item.id === candidate.id)!
      const accepted = await service.collect(user.id, batch.id, {
        expectedBatchRevision: deviceB.revision,
        targetNotebookId: another.id,
        candidates: [{ id: candidate.id, expectedRevision: deviceBCandidate.revision }],
      }, 'device-b-confirm')
      assert.ok(accepted[0].wrongQuestionId)
      release()
      const stale = await oldConfirmation
      assert.equal(stale[0].wrongQuestionId, null)
      assert.match(stale[0].error!, /重新加载.*核对/)
      const replay = await service.collect(user.id, batch.id, staleCommand, 'device-a-confirm')
      assert.equal(replay[0].wrongQuestionId, null)
      assert.match(replay[0].error!, /重新加载.*核对/)
      const collected = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: accepted[0].wrongQuestionId! } })
      assert.equal(collected.notebookId, another.id)
      review = async () => ({ correctAnswer: '5', analysis: '完整解析' })
    })
    await t.test('every selected card revision is validated before accepting a mixed snapshot manifest', async () => {
      const { batch, candidates } = await fixture(['已核对题', '设备 B 修改题'])
      await photos.saveCandidate(user.id, batch.id, candidates[1].id, candidates[1].revision, { card: { title: '设备 B 新题面', type: card.type, subject: card.subject, options: [], userAnswer: '' } }, 'mixed-snapshot-edit')
      const current = await photos.readBatch(user.id, batch.id)
      const command = { expectedBatchRevision: current.revision, targetNotebookId: book.id, candidates: candidates.map(item => ({ id: item.id, expectedRevision: item.revision })) }
      const beforeCalls = calls, beforeQuestions = await prisma.question.count()
      await assert.rejects(service.collect(user.id, batch.id, command, 'mixed-snapshot-confirm'), /重新加载.*核对/)
      assert.equal(calls, beforeCalls)
      assert.equal(await prisma.question.count(), beforeQuestions)
      assert.equal(await prisma.photoStudyReceipt.count({ where: { userId: user.id, requestId: 'mixed-snapshot-confirm' } }), 0)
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
      await assert.rejects(legacy.learningAction(user.id, id, { action: 'conversation_send', message: '缺少阶段的请求仍无效', requestId: 'legacy-natural' }))
      await legacy.learningAction(user.id, id, { action: 'conversation_stage', stage: 'explain', targetStage: 'review', message: '', requestId: 'collected-natural-stage' })
      const natural = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id } })
      assert.equal((natural.coachingState as any).conversation.stage, 'review')
      assert.equal(natural.correctionStatus, 'pending')
      await assert.rejects(legacy.coachMessage(user.id, id, {}))
      assert.equal((await legacy.coaching(user.id, id)).question.hasSourceImage, true)
    })
    await t.test('unprocessed pages prevent completion after all selected candidates are collected', async () => {
      const { batch, candidates: [candidate] } = await fixture()
      const distinctPage = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#eee' } }).png().toBuffer()
      await photos.savePage(user.id, batch.id, { mimetype: 'image/png', buffer: distinctPage } as any, 'unprocessed-page')
      assert.ok((await service.collect(user.id, batch.id, [candidate.id], 'unprocessed'))[0].wrongQuestionId)
      assert.equal((await photos.readBatch(user.id, batch.id)).status, 'draft')
    })
    await t.test('owner failure rolls back both content and correction rows and remains retryable', async () => {
      const { batch, candidates: [candidate] } = await fixture()
      const owner = createPrismaPhotoCollectionOwner(prisma)
      const faulty = new PhotoCollectionService(prisma, ai, { ...owner, create: async (input, tx) => { await owner.create(input, tx); throw new Error('synthetic rollback') } })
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
        const current = await photos.readBatch(user.id, batch.id)
        const reviewed = current.candidates.find(item => item.id === candidate.id)!
        const collection = { expectedBatchRevision: current.revision, targetNotebookId: current.targetNotebookId!, candidates: [{ id: reviewed.id, expectedRevision: reviewed.revision }], requestId: 'http-collect' }
        assert.equal((await post(`/batches/${batch.id}/collect`, collection, other.id)).status, 404)
        const collected = await post(`/batches/${batch.id}/collect`, collection)
        assert.equal(collected.status, 200); assert.equal(collected.headers.get('cache-control'), 'private, no-store'); assert.ok((await collected.json() as any)[0].wrongQuestionId)
        assert.equal((await post(`/candidates/${candidate.id}/teacher`, { requestId: 'http-new-teacher' })).status, 409)
        const taught = await fixture()
        const start = await post(`/candidates/${taught.candidates[0].id}/teacher`, { requestId: 'http-old-teacher' })
        const session = await start.json() as any
        assert.ok(session.sessionId)
        await service.collect(user.id, taught.batch.id, [taught.candidates[0].id], 'http-taught-collect')
        const resumed = await post(`/candidates/${taught.candidates[0].id}/teacher`, { requestId: 'http-resume-teacher' })
        assert.equal((await resumed.json() as any).sessionId, session.sessionId)
        const manual = await fixture(['手动题'], book.id, 'manual_single')
        const manualView = await photos.readBatch(user.id, manual.batch.id)
        assert.ok((await service.collect(user.id, manual.batch.id, { expectedBatchRevision: manualView.revision, targetNotebookId: book.id,
          candidates: [{ id: manual.candidates[0].id, expectedRevision: manual.candidates[0].revision }] }, 'http-manual-collect'))[0].wrongQuestionId)
        const openManual = await photos.readBatch(user.id, manual.batch.id)
        const finish = { expectedRevision: openManual.revision, requestId: 'http-manual-complete' }
        assert.equal((await post(`/batches/${manual.batch.id}/complete`, finish, null)).status, 401)
        assert.equal((await post(`/batches/${manual.batch.id}/complete`, finish, other.id)).status, 404)
        const completedResponse = await post(`/batches/${manual.batch.id}/complete`, finish)
        assert.equal(completedResponse.status, 200); assert.equal(completedResponse.headers.get('cache-control'), 'private, no-store')
        const completedView = await completedResponse.json() as any
        assert.equal(completedView.status, 'completed')
        assert.deepEqual(await (await post(`/batches/${manual.batch.id}/complete`, finish)).json(), completedView)
        assert.equal((await post(`/batches/${manual.batch.id}/complete`, { expectedRevision: completedView.revision, requestId: 'http-manual-again' })).status, 409)
      } finally { await app.close() }
    })
  } finally { await prisma.$disconnect() }
})
