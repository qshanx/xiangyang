import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { DeepSeekAdapter } from '../src/ai-models/adapters/providers/deepseek.adapter'
import { encrypt } from '../src/common/crypto.util'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoCoachingController } from '../src/student/photo-study/photo-coaching.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from '../src/student/student-wrong-question-legacy-book'
import { STUDENT_WRONG_QUESTION_LEGACY_MASTERY, PrismaStudentWrongQuestionLegacyMastery, createPrismaLegacyMasteryStore } from '../src/student/student-wrong-question-legacy-mastery'
import { StudentWrongQuestionLegacyMasteryController } from '../src/student/student-wrong-question-legacy-mastery.controller'
import { PHOTO_COLLECTION_OWNER, WRONG_QUESTION_NOTEBOOK_OWNER } from '../src/learning-core/correction/public/v1'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionCoachingOwner, createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { QuestionCoachingService, newCoaching, uploadedQuestionContext } from '../src/student/question-coaching/question-coaching.service'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
test('public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries', { skip: !url }, async () => {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const secret = process.env.JWT_SECRET || 'photo-study-isolated-secret'
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const card = { title: '选出正确算式', type: 'multiple_choice', subject: '数学', options: [{ label: 'A', content: '2+3=5' }, { label: 'B', content: '2+3=4' }, { label: 'C', content: '3+2=5' }], userAnswer: 'B', correctAnswer: 'AC', analysis: '2+3=5', difficulty: 1, knowledgePoints: [], stepHints: [], pitfalls: [], variants: [], recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }
  process.env.ENCRYPTION_KEY ||= 'photo-reference-test-encryption-key-32-characters'
  let reviewCalls = 0, reviewAnswer = 'AC', recognitionCalls = 0
  const official = 'https://api.deepseek.com/v1/chat/completions'
  const reviewService = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [{ id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: official, isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('photo-reference-test-key') }] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (destination, options) => {
      assert.equal(destination, official); assert.ok(options?.signal); reviewCalls++
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ solvable: true, correctAnswer: reviewAnswer, analysis: 'fallback参考依据' }) } }] }), { status: 200 })
    })
  const ai: any = {
    locateUploadedQuestionImage: async () => [
      { rect: { x: 0, y: 0, width: 4, height: 4 }, materialRects: [] },
      { rect: { x: 4, y: 4, width: 4, height: 4 }, materialRects: [] },
    ],
    recognizePhotoStudyQuestionImage: async () => {
      const index = recognitionCalls++
      return { ...structuredClone(card), title: `${card.title}（合成题 ${index + 1}）`, ...(index === 0 ? { correctAnswer: 'A、C', analysis: '' } : {}) }
    },
    reviewUploadedQuestion: async () => { throw new Error('v2 must not regenerate the checked reference through legacy review') },
    reviewPhotoStudyQuestion: reviewService.reviewPhotoStudyQuestion.bind(reviewService),
    learningMap: async () => '原学习地图',
    dialoguePracticeTurn: async () => ({ target: '算式核对', hintProvided: false, reply: '说明理由', decision: 'ask', reason: '', assessment: null, question: { responseMode: 'open', prompt: '说明正确项', answer: 'A,C', rubric: '依据算式' } }),
  }
  const common = new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma)), ai)
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [PhotoStudyController, PhotoCoachingController, StudentWrongQuestionBookController, StudentNotebooksController, StudentUploadedWrongQuestionController, StudentWrongQuestionLegacyMasteryController], providers: [
    JwtStrategy, PhotoStudyService, PhotoRecognitionService, PhotoCollectionService, StudentNotebooksService,
    { provide: 'PRISMA', useValue: prisma }, { provide: StudentWrongQuestionAiAnalysisService, useValue: ai },
    { provide: PHOTO_COLLECTION_OWNER, useValue: createPrismaPhotoCollectionOwner(prisma) },
    { provide: WRONG_QUESTION_NOTEBOOK_OWNER, useValue: createPrismaWrongQuestionNotebookOwner(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore(prisma)) },
    { provide: QuestionCoachingService, useValue: common },
    { provide: StudentUploadedWrongQuestionService, useValue: new StudentUploadedWrongQuestionService(prisma, ai, common) },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
  ] }) class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: ['error'] })
  try {
    const user = await prisma.user.create({ data: { username: 'photo-revision-owner', password: 'test-only', name: 'revision' } })
    const role = await prisma.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
    await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } })
    const book = await prisma.studentWrongQuestionNotebook.create({ data: { userId: user.id, name: '复核' } })
    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    const token = new JwtService({ secret }).sign({ sub: user.id, username: user.username, type: 'access', activeRole: 'student', tver: 1 })
    const send = (path: string, init: RequestInit = {}) => fetch(base + '/student' + path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } })
    const json = (value: unknown) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })
    const post = async (path: string, value: unknown) => { const response = await send(path, json(value)); assert.ok(response.ok, await response.clone().text()); return await response.json() as any }
    let batch = await post('/photo-study/batches', { mode: 'collect', targetNotebookId: book.id, requestId: 'revision-batch' })
    const beforeRejectedUpload = {
      pages: await prisma.photoStudyPage.count(),
      coachingImages: await prisma.photoStudyCoachingImage.count(),
      wrongQuestions: await prisma.wrongQuestion.count(),
    }
    const rejectedUpload = async (path: string, bytes: Uint8Array, requestId: string, expectedStatus: number) => {
      const body = new FormData()
      const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
      body.append('file', new Blob([copy], { type: 'image/png' }), 'too-large.png')
      body.append('requestId', requestId)
      const response = await send(path, { method: 'POST', body })
      assert.equal(response.status, expectedStatus, `${path}: ${await response.text()}`)
    }
    // These are real multipart requests. The 64MiB source covers the large-file
    // fixture while the remaining two routes prove the same server ceiling is wired
    // at each student-facing image entry before any persistence or model work.
    const sixtyFourMiB = new Uint8Array(64 * 1024 * 1024 + 1)
    const justOverLimit = new Uint8Array(10 * 1024 * 1024 + 1)
    await rejectedUpload(`/photo-study/batches/${batch.id}/pages`, sixtyFourMiB, 'revision-page-64m', 413)
    await rejectedUpload('/photo-study/sessions/missing-session/coaching/image', justOverLimit, 'revision-coach-limit', 413)
    await rejectedUpload('/wrong-questions/999999/coaching/image', justOverLimit, 'revision-wrong-limit', 413)
    await rejectedUpload(`/photo-study/batches/${batch.id}/pages`, new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), 'revision-page-truncated', 400)
    assert.deepEqual({
      pages: await prisma.photoStudyPage.count(),
      coachingImages: await prisma.photoStudyCoachingImage.count(),
      wrongQuestions: await prisma.wrongQuestion.count(),
    }, beforeRejectedUpload)
    const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer()
    const form = new FormData(); form.append('file', new Blob([new Uint8Array(image)], { type: 'image/png' }), 'questions.png'); form.append('requestId', 'revision-page')
    batch = await (await send(`/photo-study/batches/${batch.id}/pages`, { method: 'POST', body: form })).json() as any
    batch = await post(`/photo-study/batches/${batch.id}/acquisition`, { action: 'end', expectedRevision: batch.revision, requestId: 'revision-end' })
    batch = await post(`/photo-study/pages/${batch.pages[0].id}/locate`, { expectedBatchRevision: batch.revision })
    assert.equal(batch.candidates.length, 2)
    const read = async () => await (await send(`/photo-study/batches/${batch.id}`)).json() as any
    const verifyAll = async (verifyIds?: string[]) => {
      const ids = (await read()).candidates.map((candidate: any) => candidate.id)
      for (const id of ids) {
        batch = await read(); let candidate = batch.candidates.find((item: any) => item.id === id)
        await post(`/photo-study/candidates/${id}/recognize`, { expectedRevision: candidate.revision })
        batch = await read(); candidate = batch.candidates.find((item: any) => item.id === id)
        if (verifyIds && !verifyIds.includes(id)) continue
        batch = await post(`/photo-study/candidates/${id}/verify`, { expectedRevision: candidate.revision, expectedBatchRevision: batch.revision, requestId: `verify-${id}`, verification: { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'image' } })
      }
    }
    const enroll = async (requestId: string, selectedIds?: string[]) => {
      batch = await read()
      const command = { expectedBatchRevision: batch.revision, targetNotebookId: book.id, candidates: batch.candidates.filter((candidate: any) => !selectedIds || selectedIds.includes(candidate.id)).map((candidate: any) => ({ id: candidate.id, expectedRevision: candidate.revision })), requestId }
      const results = await post(`/photo-study/batches/${batch.id}/collect`, command)
      assert.ok(results.every((item: any) => item.wrongQuestionId && !item.error), JSON.stringify(results))
      assert.deepEqual(await post(`/photo-study/batches/${batch.id}/collect`, command), results)
      return results
    }
    // New recognition must complete references; explicitly restore pre-upgrade persisted data for migration checks.
    const seedHistoricalEmptyReference = async (candidateId: string) => {
      await prisma.$transaction(async tx => {
        const candidate = await tx.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidateId } })
        assert.ok((candidate.card as any).analysis.trim(), 'new recognition must produce a complete reference before historical seeding')
        await tx.photoStudyCandidate.update({ where: { id: candidateId }, data: { card: { ...(candidate.card as any), correctAnswer: 'A、C', analysis: '' }, revision: { increment: 1 } } })
        await tx.photoStudyBatch.update({ where: { id: candidate.batchId }, data: { revision: { increment: 1 } } })
      })
    }
    // Model sessions saved before the complete-reference gate without bypassing the new HTTP gate.
    const seedHistoricalSession = (candidateId: string) => prisma.$transaction(async tx => {
      const candidate = await tx.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidateId } })
      const session = await tx.photoStudySession.create({ data: { userId: user.id, candidateId: candidate.id, coachingState: newCoaching([uploadedQuestionContext(candidate.card as any)]) as any } })
      await tx.photoStudyCandidate.update({ where: { id: candidate.id }, data: { revision: { increment: 1 } } })
      await tx.photoStudyBatch.update({ where: { id: batch.id }, data: { revision: { increment: 1 } } })
      return { sessionId: session.id }
    })
    await verifyAll([batch.candidates[0].id])
    await seedHistoricalEmptyReference(batch.candidates[0].id)
    batch = await read()
    const untouched = batch.candidates[1]
    batch = await (await send(`/photo-study/batches/${batch.id}/candidates/${untouched.id}`, { ...json({ expectedRevision: untouched.revision, requestId: 'leave-second-unselected', patch: { selected: false } }), method: 'PATCH' })).json() as any
    const beforeEnrollmentCandidate = batch.candidates[0]
    const incompleteStart = await send(`/photo-study/candidates/${beforeEnrollmentCandidate.id}/teacher`, json({ expectedRevision: beforeEnrollmentCandidate.revision, expectedBatchRevision: batch.revision, requestId: 'missing-analysis-start' }))
    assert.equal(incompleteStart.status, 400, 'new v2 sessions require a complete reference')
    assert.match((await incompleteStart.json() as any).message, /参考解析不完整/)
    assert.equal(await prisma.photoStudySession.count({ where: { candidateId: beforeEnrollmentCandidate.id } }), 0)
    // Explicitly seed a historical session from before the complete-reference gate.
    // Enrollment must still enrich that saved empty reference without losing its map/draft.
    const reviewsBeforeEnrollment = reviewCalls
    const oldStart = await seedHistoricalSession(beforeEnrollmentCandidate.id)
    await post(`/photo-study/sessions/${oldStart.sessionId}/coaching/map`, {})
    let originalLearning = await (await send(`/photo-study/sessions/${oldStart.sessionId}/coaching`)).json() as any
    originalLearning = await post(`/photo-study/sessions/${oldStart.sessionId}/coaching/action`, { action: 'dialogue_start', message: '', version: originalLearning.version, requestId: 'start-draft-practice' })
    originalLearning = await post(`/photo-study/sessions/${oldStart.sessionId}/coaching/action`, { action: 'dialogue_pause', message: '未提交的学习草稿', version: originalLearning.version, requestId: 'save-learning-draft' })
    const attemptsBeforeEnrollment = await prisma.learnerQuestionAttempt.count({ where: { learnerId: user.id } })
    const oldEnrollment = await enroll('old-enrollment', [beforeEnrollmentCandidate.id])
    assert.equal((await prisma.photoStudyBatch.findUniqueOrThrow({ where: { id: batch.id } })).status, 'draft', 'partial enrollment must persist an open batch')
    batch = await read()
    assert.equal(batch.status, 'draft', 'unselected uncollected questions must remain recoverable')
    // Seed the prior erroneous completed state only in this disposable supplemental HTTP fixture.
    const recoveryRevision = batch.revision
    for (const legacy of [{ contractVersion: 1, collectionStyle: 'batch' }, { contractVersion: 2, collectionStyle: 'manual_single' }]) {
      await prisma.photoStudyBatch.update({ where: { id: batch.id }, data: { ...legacy, status: 'completed' } })
      const historical = await read()
      assert.equal(historical.status, 'completed'); assert.equal(historical.revision, recoveryRevision)
    }
    await prisma.photoStudyBatch.update({ where: { id: batch.id }, data: { contractVersion: 2, collectionStyle: 'batch', status: 'completed' } })
    const outsider = await prisma.user.create({ data: { username: 'photo-recovery-outsider', password: 'test-only', name: 'outsider' } })
    await prisma.userRole.create({ data: { userId: outsider.id, roleId: role.id } })
    const outsiderToken = new JwtService({ secret }).sign({ sub: outsider.id, username: outsider.username, type: 'access', activeRole: 'student', tver: 1 })
    assert.equal((await fetch(base + `/student/photo-study/batches/${batch.id}`, { headers: { Authorization: `Bearer ${outsiderToken}` } })).status, 404)
    assert.equal((await prisma.photoStudyBatch.findUniqueOrThrow({ where: { id: batch.id } })).revision, recoveryRevision)
    const recovered = await Promise.all([read(), read()])
    assert.ok(recovered.every(item => item.status === 'draft' && item.revision === recoveryRevision + 1))
    batch = await read(); assert.equal(batch.revision, recoveryRevision + 1, 'repeat GET repairs once without changing content versions')
    const retainedLearning = await (await send(`/photo-study/sessions/${oldStart.sessionId}/coaching`)).json() as any
    assert.equal(retainedLearning.sessionId, oldStart.sessionId)
    assert.equal(originalLearning.learningMapNeedsRefresh, undefined)
    assert.equal(retainedLearning.learningMapNeedsRefresh, undefined, 'enrollment only enriches the empty reference without invalidating the original map')
    assert.equal(originalLearning.learningMap.content, '原学习地图')
    assert.deepEqual(retainedLearning.learningMap, originalLearning.learningMap)
    assert.equal(retainedLearning.dialoguePractice.draftAnswer, '未提交的学习草稿')
    assert.equal(retainedLearning.version, originalLearning.version)
    assert.equal(reviewCalls - reviewsBeforeEnrollment, 1, 'only the empty reference is enriched during enrollment; complete checked references are reused')
    assert.equal(await prisma.learnerQuestionAttempt.count({ where: { learnerId: user.id } }), attemptsBeforeEnrollment)
    const retainedCard = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: beforeEnrollmentCandidate.id } })
    assert.equal((retainedCard.card as any).correctAnswer, 'A,C')
    // The remaining unselected question can still be checked, explicitly enrolled, then learned.
    batch = await read(); let second = batch.candidates.find((candidate: any) => candidate.id === untouched.id)
    assert.equal(second.verification, null)
    batch = await post(`/photo-study/candidates/${second.id}/verify`, { expectedRevision: second.revision, expectedBatchRevision: batch.revision, requestId: 'verify-second-after-partial', verification: { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'image' } })
    second = batch.candidates.find((candidate: any) => candidate.id === untouched.id)
    batch = await (await send(`/photo-study/batches/${batch.id}/candidates/${second.id}`, { ...json({ expectedRevision: second.revision, requestId: 'select-second-after-partial', patch: { selected: true } }), method: 'PATCH' })).json() as any
    oldEnrollment.push(...await enroll('second-enrollment', [second.id]))
    batch = await read(); second = batch.candidates.find((candidate: any) => candidate.id === untouched.id)
    assert.equal(batch.status, 'completed', 'only all current candidates enrolled completes v2')
    assert.equal((await read()).revision, batch.revision, 'fully enrolled groups must never be reopened by GET')
    const secondStart = await post(`/photo-study/candidates/${second.id}/teacher`, { expectedRevision: second.revision, expectedBatchRevision: batch.revision, requestId: 'learn-after-enrollment' })
    assert.equal(secondStart.wrongQuestionId, oldEnrollment[1].wrongQuestionId)
    assert.deepEqual((await (await send(`/photo-study/sessions/${oldStart.sessionId}/coaching`)).json() as any).learningMap, originalLearning.learningMap)
    const endedPatch = await send(`/photo-study/batches/${batch.id}/candidates/${second.id}`, { ...json({ expectedRevision: second.revision, requestId: 'cannot-edit-completed', patch: { selected: false } }), method: 'PATCH' })
    assert.equal(endedPatch.status, 409)
    assert.equal((await send(`/photo-study/batches/${batch.id}/acquisition`, json({ action: 'resume', expectedRevision: batch.revision, requestId: 'cannot-resume-completed' }))).status, 409)
    const initialList = await (await send('/wrong-questions')).json() as any[]
    assert.equal(initialList.length, 2)
    assert.equal((await (await send('/wrong-questions/summary')).json() as any).pendingCount, 2)
    assert.equal((await (await send('/wrong-question-notebooks')).json() as any[]).find(item => item.id === book.id).count, 2)
    batch = await read()
    const oldCandidate = batch.candidates[0]
    const resumedStart = await post(`/photo-study/candidates/${oldCandidate.id}/teacher`, { expectedRevision: oldCandidate.revision, expectedBatchRevision: batch.revision, requestId: 'resume-enrolled' })
    assert.equal(resumedStart.sessionId, oldStart.sessionId)
    batch = await read()
    const originalRows = await prisma.wrongQuestion.findMany({ where: { userId: user.id }, orderBy: { id: 'asc' }, select: { id: true, wrongCount: true, errorOccurrenceCount: true } })
    const attemptCount = await prisma.learnerQuestionAttempt.count({ where: { learnerId: user.id } })
    const command = { allowProtectedRevision: true, expectedRevision: batch.revision, requestId: 'merge-revision', candidates: batch.candidates.map((candidate: any) => ({ id: candidate.id, expectedRevision: candidate.revision })), groups: [{ regions: batch.candidates.flatMap((candidate: any) => candidate.regions) }] }
    batch = await post(`/photo-study/batches/${batch.id}/structure`, command)
    assert.equal(batch.candidates.length, 1)
    assert.deepEqual(await post(`/photo-study/batches/${batch.id}/structure`, command), batch)
    assert.equal((await (await send('/wrong-questions')).json() as any[]).length, 0)
    assert.equal((await (await send('/wrong-questions/summary')).json() as any).pendingCount, 0)
    assert.equal((await (await send('/wrong-question-notebooks')).json() as any[]).find(item => item.id === book.id).count, 0)
    const oldEntry = await send(`/wrong-questions/${oldEnrollment[0].wrongQuestionId}/coaching`)
    assert.equal(oldEntry.status, 409)
    assert.equal((await oldEntry.json() as any).recovery.batchId, batch.id)
    const retiredId = oldEnrollment[0].wrongQuestionId
    const retired = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: retiredId } })
    const historicalMastery = await send(`/wrong-questions/${retiredId}/master`, json({ isMastered: !retired.isMastered }))
    assert.equal(historicalMastery.status, 404, 'historical photo wrong question cannot receive a new legacy mastery value')
    const afterRejectedMastery = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: retiredId } })
    assert.equal(afterRejectedMastery.isMastered, retired.isMastered)
    assert.deepEqual(afterRejectedMastery.masteredAt, retired.masteredAt)
    const historical = await send(`/photo-study/sessions/${oldStart.sessionId}/coaching`)
    assert.equal((await historical.json() as any).historicalVersion, true)
    card.analysis = ''
    await verifyAll()
    await seedHistoricalEmptyReference(batch.candidates[0].id)
    batch = await read()
    const fallbackCandidate = batch.candidates[0]
    const reviewsBeforeSolve = reviewCalls
    reviewAnswer = 'Z'
    const invalidFallback = await send(`/photo-study/candidates/${fallbackCandidate.id}/solve`, json({ expectedRevision: fallbackCandidate.revision, requestId: 'invalid-photo-reference' }))
    assert.equal(invalidFallback.status, 409)
    assert.match((await invalidFallback.json() as any).message, /核对参考答案阶段：correctAnswer与options标签不匹配/)
    reviewAnswer = 'AC'
    const fallback = await post(`/photo-study/candidates/${fallbackCandidate.id}/solve`, { expectedRevision: fallbackCandidate.revision, requestId: 'fallback-photo-reference' })
    assert.equal(fallback.answer, 'A,C')
    assert.equal(reviewCalls - reviewsBeforeSolve, 2, 'invalid and valid historical-reference solve attempts are reviewed independently')
    const currentEnrollment = await enroll('new-enrollment')
    assert.equal((await read()).status, 'completed', 'superseded predecessors are excluded from current completion')
    const effectiveList = await (await send('/wrong-questions')).json() as any[]
    assert.equal(effectiveList.length, 1)
    assert.equal(effectiveList[0].id, currentEnrollment[0].wrongQuestionId)
    assert.equal((await (await send('/wrong-questions/summary')).json() as any).pendingCount, 1)
    assert.equal((await (await send('/wrong-question-notebooks')).json() as any[]).find(item => item.id === book.id).count, 1)
    assert.deepEqual(await prisma.wrongQuestion.findMany({ where: { id: { in: originalRows.map(row => row.id) } }, orderBy: { id: 'asc' }, select: { id: true, wrongCount: true, errorOccurrenceCount: true } }), originalRows)
    assert.equal(await prisma.learnerQuestionAttempt.count({ where: { learnerId: user.id } }), attemptCount)
    const activeId = currentEnrollment[0].wrongQuestionId
    const activeBeforeMastery = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: activeId } })
    const other = await prisma.user.create({ data: { username: 'photo-revision-other', password: 'test-only', name: 'other' } })
    await prisma.userRole.create({ data: { userId: other.id, roleId: role.id } })
    const otherToken = new JwtService({ secret }).sign({ sub: other.id, username: other.username, type: 'access', activeRole: 'student', tver: 1 })
    const otherMastery = json({ isMastered: true })
    const forbiddenMastery = await fetch(`${base}/student/wrong-questions/${activeId}/master`, {
      ...otherMastery, headers: { ...otherMastery.headers, Authorization: `Bearer ${otherToken}` },
    })
    assert.equal(forbiddenMastery.status, 404)
    assert.deepEqual(await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: activeId } }), activeBeforeMastery)
    const activeMastery = await post(`/wrong-questions/${activeId}/master`, { isMastered: true })
    assert.deepEqual(activeMastery, { id: activeId, isMastered: true, wrongCount: activeBeforeMastery.wrongCount })
    const activeAfterMastery = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: activeId } })
    assert.equal(activeAfterMastery.correctionStatus, activeBeforeMastery.correctionStatus)
    assert.equal(activeAfterMastery.errorOccurrenceCount, activeBeforeMastery.errorOccurrenceCount)
    batch = await read(); const current = batch.candidates[0]
    const currentStart = await post(`/photo-study/candidates/${current.id}/teacher`, { expectedRevision: current.revision, expectedBatchRevision: batch.revision, requestId: 'current-start' })
    const oldResolved = await send(`/wrong-questions/${oldEnrollment[0].wrongQuestionId}/coaching`)
    assert.equal(oldResolved.status, 200)
    const resolved = await oldResolved.json() as any
    assert.equal(resolved.sessionId, currentStart.sessionId)
    assert.equal(resolved.wrongQuestionId, oldEnrollment[0].wrongQuestionId)
    // Persisted reference changes and already-stale maps must remain fenced at the HTTP boundary.
    for (const reason of ['different-answer', 'nonempty-analysis', 'already-stale'] as const) {
      card.analysis = reason === 'nonempty-analysis' ? '既有参考讲解' : ''
      reviewAnswer = reason === 'different-answer' ? 'B' : 'AC'
      batch = await post('/photo-study/batches', { mode: 'collect', targetNotebookId: book.id, requestId: `negative-${reason}` })
      const page = new FormData(); page.append('file', new Blob([new Uint8Array(image)], { type: 'image/png' }), 'questions.png'); page.append('requestId', `page-${reason}`)
      batch = await (await send(`/photo-study/batches/${batch.id}/pages`, { method: 'POST', body: page })).json() as any
      batch = await post(`/photo-study/batches/${batch.id}/acquisition`, { action: 'end', expectedRevision: batch.revision, requestId: `end-${reason}` })
      batch = await post(`/photo-study/pages/${batch.pages[0].id}/locate`, { expectedBatchRevision: batch.revision })
      await verifyAll()
      if (!card.analysis) await seedHistoricalEmptyReference(batch.candidates[0].id)
      batch = await read()
      const candidate = batch.candidates[0]
      const start = card.analysis
        ? await post(`/photo-study/candidates/${candidate.id}/teacher`, { expectedRevision: candidate.revision, expectedBatchRevision: batch.revision, requestId: `start-${reason}` })
        : await seedHistoricalSession(candidate.id)
      await post(`/photo-study/sessions/${start.sessionId}/coaching/map`, {})
      if (reason === 'nonempty-analysis') {
        // Seed a previously completed reference cache, as can exist in pre-upgrade persisted state.
        await prisma.photoStudyCandidate.update({ where: { id: candidate.id }, data: { solution: { candidateId: candidate.id, revision: candidate.revision, answer: 'A,C', explanation: '不同参考讲解' } } })
      }
      if (reason === 'already-stale') {
        const session = await prisma.photoStudySession.findUniqueOrThrow({ where: { id: start.sessionId } })
        await prisma.photoStudySession.update({ where: { id: start.sessionId }, data: { coachingState: { ...(session.coachingState as any), learningMapContext: JSON.stringify(['B', '']) } } })
        assert.equal((await (await send(`/photo-study/sessions/${start.sessionId}/coaching`)).json() as any).learningMapNeedsRefresh, true)
      }
      const attempts = await prisma.learnerQuestionAttempt.count({ where: { learnerId: user.id } })
      await enroll(`enroll-${reason}`)
      const unchangedGate = await (await send(`/photo-study/sessions/${start.sessionId}/coaching`)).json() as any
      assert.equal(unchangedGate.learningMapNeedsRefresh, true, reason)
      assert.equal(unchangedGate.learningMap, undefined, reason)
      assert.equal(await prisma.learnerQuestionAttempt.count({ where: { learnerId: user.id } }), attempts)
    }
  } finally { await app.close(); await prisma.$disconnect() }
})
