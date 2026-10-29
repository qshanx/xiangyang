import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { PrismaClient } from '@prisma/client'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { PhotoCoachingController } from '../src/student/photo-study/photo-coaching.controller'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionCoachingOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { QuestionCoachingService } from '../src/student/question-coaching/question-coaching.service'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PHOTO_COLLECTION_OWNER } from '../src/learning-core/correction/public/v1'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { WrongQuestionAnalysisUnavailableError } from '../src/student/wrong-question-ai-errors'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import sharp = require('sharp')

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
test('private persisted photo batches, idempotency and revision', { skip: !url }, async () => {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const secret = 'photo-study-isolated-secret'
  const before = process.env.JWT_SECRET
  process.env.JWT_SECRET = secret
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  let locateCalls = 0, recognizeCalls = 0, reviewCalls = 0
  const locateSingleModes: Array<boolean | undefined> = [], recognizeIntakeModes: Array<boolean | undefined> = []
  let locatedQuestions: Array<{ rect: { x: number; y: number; width: number; height: number }; materialRects: Array<{ x: number; y: number; width: number; height: number }>; recognizedCard?: any }> = [{ rect: { x: 0, y: 1, width: 3, height: 1 }, materialRects: [{ x: 0, y: 0, width: 3, height: 1 }] }]
  let recognizeImage: (signal?: AbortSignal) => Promise<any> = async () => ({ title: '题一', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: 'A', analysis: '计算', variants: [] })
  let reviewReference: (card: any, signal?: AbortSignal) => Promise<any> = async card => { assert.equal(card.title, '修改后的题'); return { correctAnswer: 'B', analysis: '重新核对' } }
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [PhotoStudyController, PhotoCoachingController], providers: [
    JwtStrategy, PhotoStudyService, PhotoRecognitionService,
    { provide: QuestionCoachingService, useValue: new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, createPrismaWrongQuestionCoachingOwner(prisma)), { discussLearning: async () => ({ reply: '历史题目应保持只读。' }) } as any) },
    { provide: PhotoCollectionService, useValue: {} },
    { provide: StudentWrongQuestionAiAnalysisService, useValue: {
      locateUploadedQuestionImage: async (_image: unknown, _signal?: AbortSignal, recognizeSingle?: boolean) => { locateCalls++; locateSingleModes.push(recognizeSingle); return locatedQuestions },
      recognizePhotoStudyQuestionImage: async (_image: unknown, signal?: AbortSignal, useIntakeModel?: boolean) => { recognizeCalls++; recognizeIntakeModes.push(useIntakeModel); return recognizeImage(signal) },
      reviewPhotoStudyQuestion: async (card: any, signal?: AbortSignal) => { reviewCalls++; return reviewReference(card, signal) },
      reviewUploadedQuestion: async (card: any, officialOnly: boolean) => { reviewCalls++; assert.equal(officialOnly, true); return reviewReference(card) },
    } },
    { provide: StudentNotebooksService, useValue: { requireOwned: async (userId: number, id: number) => {
      const found = await prisma.studentWrongQuestionNotebook.findFirst({ where: { id, userId } })
      if (!found) { const { NotFoundException } = await import('@nestjs/common'); throw new NotFoundException('错题本不存在') }
      return found
    } } },
    { provide: 'PRISMA', useValue: prisma },
    { provide: PHOTO_COLLECTION_OWNER, useValue: createPrismaPhotoCollectionOwner(prisma) },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
  ] }) class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: ['error'] })
  app.setGlobalPrefix('api')
  try {
    const student = await prisma.user.create({ data: { username: 'photo-owner', password: 'test-only', name: 'owner' } })
    const other = await prisma.user.create({ data: { username: 'photo-other', password: 'test-only', name: 'other' } })
    const role = await prisma.role.create({ data: { name: 'student', displayName: '学生', description: 'isolated test student' } })
    await prisma.userRole.createMany({ data: [student.id, other.id].map(userId => ({ userId, roleId: role.id })) })
    const notebook = await prisma.studentWrongQuestionNotebook.create({ data: { userId: student.id, name: '数学' } })
    const foreign = await prisma.studentWrongQuestionNotebook.create({ data: { userId: other.id, name: '数学' } })
    await app.listen(0, '127.0.0.1')
    const baseUrl = await app.getUrl()
    const token = (id: number) => new JwtService({ secret }).sign({ sub: id, username: `user${id}`, type: 'access', activeRole: 'student', tver: 1 })
    const studentToken = token(student.id), otherStudentToken = token(other.id)
    const send = (bearer: string, path: string, init: RequestInit = {}) => fetch(baseUrl + '/api/student/photo-study' + path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${bearer}` } })
    const json = (body: unknown) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const first = await send(studentToken, '/batches', json({ mode: 'collect', requestId: 'batch-1' }))
    assert.equal(first.status, 201)
    const batch = await first.json() as any
    assert.equal(batch.collectionStyle, 'batch')
    const manualStyleResponse = await send(studentToken, '/batches', json({ mode: 'collect', collectionStyle: 'manual_single', requestId: 'manual-style' }))
    assert.equal(manualStyleResponse.status, 201, await manualStyleResponse.clone().text())
    let manualBatch = await manualStyleResponse.json() as any
    assert.equal(manualBatch.collectionStyle, 'manual_single')
    assert.equal(manualBatch.contractVersion, 1)
    const legacyPng = await sharp({ create: { width: 3, height: 2, channels: 3, background: '#ffffff' } }).png().toBuffer()
    const legacyForm = new FormData()
    legacyForm.append('file', new Blob([new Uint8Array(legacyPng)], { type: 'image/png' }), 'legacy.png')
    legacyForm.append('requestId', 'legacy-intake-page')
    manualBatch = await (await send(studentToken, `/batches/${manualBatch.id}/pages`, { method: 'POST', body: legacyForm })).json() as any
    const legacyLocatedResponse = await send(studentToken, `/pages/${manualBatch.pages[0].id}/locate`, json({ expectedBatchRevision: manualBatch.revision }))
    assert.equal(legacyLocatedResponse.status, 200, await legacyLocatedResponse.clone().text())
    manualBatch = await legacyLocatedResponse.json() as any
    assert.equal(locateSingleModes[locateSingleModes.length - 1], false, 'V1 locate does not opt into intake')
    const legacyCandidate = manualBatch.candidates[0]
    const legacyRecognizedResponse = await send(studentToken, `/candidates/${legacyCandidate.id}/recognize`, json({ expectedRevision: legacyCandidate.revision }))
    assert.equal(legacyRecognizedResponse.status, 200, await legacyRecognizedResponse.clone().text())
    assert.equal((await legacyRecognizedResponse.json() as any).status, 'ready')
    assert.equal(recognizeIntakeModes[recognizeIntakeModes.length - 1], false, 'V1 recognition keeps its original model path')
    manualBatch = await (await send(studentToken, `/batches/${manualBatch.id}`)).json() as any
    assert.equal((await send(studentToken, '/batches', json({ mode: 'solve', collectionStyle: 'manual_single', requestId: 'manual-invalid-mode' }))).status, 400)
    assert.equal((await send(studentToken, '/batches', json({ mode: 'collect', collectionStyle: 'unknown', requestId: 'manual-invalid-style' }))).status, 400)
    assert.equal((await send(studentToken, `/batches/${manualBatch.id}/abandon`, json({ expectedRevision: manualBatch.revision, requestId: 'manual-cleanup' }))).status, 200)
    assert.equal((await send(otherStudentToken, `/batches/${batch.id}`)).status, 404)
    assert.equal((await (await send(studentToken, '/draft')).json() as any).id, batch.id)
    const foreignDraft = await send(otherStudentToken, '/batches', json({ mode: 'collect', requestId: 'foreign-draft' }))
    assert.equal(foreignDraft.status, 201)
    const foreignDraftId = (await foreignDraft.json() as any).id
    const secondDraft = await send(studentToken, '/batches', json({ mode: 'collect', requestId: 'second-draft' }))
    assert.equal(secondDraft.status, 201)
    const secondDraftId = (await secondDraft.json() as any).id
    const ownerDraftsResponse = await send(studentToken, '/drafts?offset=0')
    assert.equal(ownerDraftsResponse.status, 200)
    const ownerDrafts = await ownerDraftsResponse.json() as any
    assert.deepEqual(new Set(ownerDrafts.items.map((item: any) => item.id)), new Set([batch.id, secondDraftId]))
    assert.equal(ownerDrafts.nextOffset, null)
    assert.equal(JSON.stringify(ownerDrafts).includes(foreignDraftId), false)
    assert.equal(JSON.stringify(ownerDrafts).includes('correctAnswer'), false)
    const otherDrafts = await (await send(otherStudentToken, '/drafts?offset=0')).json() as any
    assert.deepEqual(otherDrafts.items.map((item: any) => item.id), [foreignDraftId])
    assert.equal((await send(studentToken, '/drafts?offset=-1')).status, 400)
    await prisma.photoStudyBatch.createMany({ data: Array.from({ length: 20 }, () => ({ userId: student.id, mode: 'collect' })) })
    const firstDraftPage = await (await send(studentToken, '/drafts?offset=0')).json() as any
    assert.equal(firstDraftPage.items.length, 20)
    assert.equal(firstDraftPage.nextOffset, 20)
    const olderDraftPage = await (await send(studentToken, '/drafts?offset=20')).json() as any
    assert.ok(olderDraftPage.items.some((item: any) => item.id === batch.id), 'older draft remains reachable')
    assert.equal(olderDraftPage.nextOffset, null)
    await prisma.photoStudyBatch.updateMany({ where: { userId: student.id, mode: 'collect', id: { not: batch.id } }, data: { status: 'abandoned' } })
    assert.equal((await (await send(studentToken, '/batches', json({ mode: 'collect', requestId: 'batch-1' }))).json() as any).id, batch.id)
    assert.equal((await send(studentToken, '/batches', json({ mode: 'solve', requestId: 'batch-1' }))).status, 409)
    assert.equal((await send(studentToken, '/batches', json({ mode: 'collect', requestId: 'foreign-target', targetNotebookId: foreign.id }))).status, 404)
    assert.equal((await send(studentToken, `/batches/${batch.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetNotebookId: foreign.id, expectedRevision: batch.revision, requestId: 'foreign-patch' }) })).status, 404)
    assert.equal((await send(studentToken, `/batches/${batch.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'solve', targetNotebookId: notebook.id, expectedRevision: batch.revision, requestId: 'mode-patch' }) })).status, 400)
    const updated = await send(studentToken, `/batches/${batch.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetNotebookId: notebook.id, expectedRevision: batch.revision, requestId: 'target-1' }) })
    assert.equal(updated.status, 200, await updated.clone().text())
    assert.equal((await updated.json() as any).targetNotebookId, notebook.id)
    assert.equal((await send(studentToken, `/batches/${batch.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetNotebookId: null, expectedRevision: batch.revision, requestId: 'target-2' }) })).status, 409)
    const fresh = new PhotoStudyService(prisma, app.get(StudentNotebooksService), createPrismaPhotoCollectionOwner(prisma))
    assert.equal((await fresh.readBatch(student.id, batch.id)).targetNotebookId, notebook.id)
    const png = await sharp({ create: { width: 3, height: 2, channels: 3, background: '#ffffff' } }).png().toBuffer()
    const originalRegions = locatedQuestions
    const intakeCard = { title: '求1+1', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: '2', analysis: '', variants: [],
      recognitionEvidence: { complete: true, missing: [], answerStatus: 'not_provided', source: 'image' } }
    for (const [name, card, expectedStatus] of [
      ['complete', intakeCard, 'ready'],
      ['missing-condition', { ...intakeCard, recognitionEvidence: { ...intakeCard.recognitionEvidence, complete: false, missing: ['条件未拍全'] } }, 'needs_review'],
      ['missing-reference', { ...intakeCard, correctAnswer: '' }, 'needs_review'],
      ['invalid-choice', { ...intakeCard, type: 'single_choice', options: [{ label: 'A', content: '甲' }, { label: 'B', content: '乙' }], correctAnswer: 'C' }, 'needs_review'],
    ] as const) {
      let intake = await (await send(studentToken, '/batches', json({ requestId: `single-intake-${name}` }))).json() as any
      const form = new FormData(); form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'single.png'); form.append('requestId', `single-page-${name}`)
      intake = await (await send(studentToken, `/batches/${intake.id}/pages`, { method: 'POST', body: form })).json() as any
      const beforeLocate = locateCalls, beforeRecognize = recognizeCalls
      locatedQuestions = [{ rect: { x: 0, y: 0, width: 3, height: 2 }, materialRects: [], recognizedCard: card }]
      assert.equal((await send(otherStudentToken, `/pages/${intake.pages[0].id}/locate`, json({ expectedBatchRevision: intake.revision }))).status, 404)
      const result = await send(studentToken, `/pages/${intake.pages[0].id}/locate`, json({ expectedBatchRevision: intake.revision }))
      assert.equal(result.status, 200, await result.clone().text())
      const saved = await result.json() as any
      assert.equal(saved.candidates.length, 1)
      assert.equal(saved.candidates[0].status, expectedStatus)
      assert.equal(saved.candidates[0].verification, null, 'model intake never impersonates student verification')
      assert.equal(saved.candidates[0].card.title, card.title)
      assert.equal(recognizeCalls, beforeRecognize, 'single intake does not call another recognition model')
      assert.equal(locateCalls, beforeLocate + 1)
      const recovered = await fresh.readBatch(student.id, intake.id)
      assert.equal(recovered.candidates[0].status, expectedStatus)
      const stored = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: saved.candidates[0].id } })
      assert.equal((stored.card as any).correctAnswer, card.correctAnswer)
      assert.equal((stored.rawCard as any).title, card.title)
      assert.equal((await send(studentToken, `/pages/${intake.pages[0].id}/locate`, json({ expectedBatchRevision: saved.revision }))).status, 409)
      assert.equal(locateCalls, beforeLocate + 1, 'duplicate locate is rejected before a second model call')
      assert.equal((await send(studentToken, `/batches/${intake.id}/abandon`, json({ expectedRevision: saved.revision, requestId: `single-cleanup-${name}` }))).status, 200)
    }
    locatedQuestions = originalRegions
    // New default commands require ended acquisition and an explicit versioned verification.
    const initialNew = await send(studentToken, '/batches', json({ requestId: 'new-default' }))
    assert.equal(initialNew.status, 201)
    let newBatch = await initialNew.json() as any
    assert.equal(newBatch.mode, 'teacher')
    assert.equal(newBatch.acquisitionStatus, 'collecting')
    assert.equal(newBatch.contractVersion, 2)
    assert.equal((await send(studentToken, `/batches/${newBatch.id}/acquisition`, json({ action: 'end', expectedRevision: newBatch.revision, requestId: 'empty-end' }))).status, 400)
    const formNew = new FormData()
    formNew.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'new.png')
    formNew.append('requestId', 'new-page')
    newBatch = await (await send(studentToken, `/batches/${newBatch.id}/pages`, { method: 'POST', body: formNew })).json() as any
    const ended = await send(studentToken, `/batches/${newBatch.id}/acquisition`, json({ action: 'end', expectedRevision: newBatch.revision, requestId: 'new-end' }))
    assert.equal(ended.status, 200)
    newBatch = await ended.json() as any
    newBatch = await (await send(studentToken, `/pages/${newBatch.pages[0].id}/locate`, json({ expectedBatchRevision: newBatch.revision }))).json() as any
    assert.equal(locateSingleModes[locateSingleModes.length - 1], true, 'V2 locate opts into intake')
    const unselected = await send(studentToken, `/batches/${newBatch.id}/candidates/${newBatch.candidates[0].id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedRevision: newBatch.candidates[0].revision, requestId: 'decline-enrollment', patch: { selected: false } }) })
    assert.equal(unselected.status, 200)
    newBatch = await unselected.json() as any
    const originalRecognition = recognizeImage
    recognizeImage = async () => { throw new Error('unselected recoverable recognition failure') }
    const unselectedFailure = await (await send(studentToken, `/candidates/${newBatch.candidates[0].id}/recognize`, json({ expectedRevision: newBatch.candidates[0].revision }))).json() as any
    assert.equal(unselectedFailure.status, 'failed')
    newBatch = await (await send(studentToken, `/batches/${newBatch.id}`)).json() as any
    recognizeImage = originalRecognition
    let newCandidate = await (await send(studentToken, `/candidates/${newBatch.candidates[0].id}/recognize`, json({ expectedRevision: newBatch.candidates[0].revision }))).json() as any
    assert.equal(newCandidate.status, 'ready', 'declining enrollment must not block recognition')
    assert.equal(recognizeIntakeModes[recognizeIntakeModes.length - 1], true, 'V2 recognition opts into the intake model')
    assert.equal(newCandidate.selected, false)
    newBatch = await (await send(studentToken, `/batches/${newBatch.id}`)).json() as any
    const teachBody = { requestId: 'unverified-start', expectedRevision: newCandidate.revision, expectedBatchRevision: newBatch.revision }
    assert.equal((await send(studentToken, `/candidates/${newCandidate.id}/teacher`, json(teachBody))).status, 409)
    assert.equal(await prisma.photoStudySession.count({ where: { candidateId: newCandidate.id } }), 0)
    const verification = { complete: true, structureConfirmed: true, missing: [], answerStatus: 'unreadable', source: 'image' }
    const verifyBody = { requestId: 'new-verify', expectedRevision: newCandidate.revision, expectedBatchRevision: newBatch.revision, verification }
    assert.equal((await send(otherStudentToken, `/candidates/${newCandidate.id}/verify`, json(verifyBody))).status, 404)
    const missingBody = { ...verifyBody, requestId: 'missing-verify', verification: { ...verification, missing: ['必要图表未提供'] } }
    assert.equal((await send(studentToken, `/candidates/${newCandidate.id}/verify`, json(missingBody))).status, 409)
    const verified = await send(studentToken, `/candidates/${newCandidate.id}/verify`, json(verifyBody))
    assert.equal(verified.status, 200, await verified.clone().text())
    newBatch = await verified.json() as any
    newCandidate = newBatch.candidates[0]
    assert.equal(newCandidate.verification.answerStatus, 'unreadable')
    const replayVerify = await send(studentToken, `/candidates/${newCandidate.id}/verify`, json(verifyBody))
    assert.deepEqual(await replayVerify.json(), newBatch)
    assert.equal((await send(studentToken, `/candidates/${newCandidate.id}/teacher`, json(teachBody))).status, 409, 'old version cannot start')
    const startBody = { requestId: 'verified-start', expectedRevision: newCandidate.revision, expectedBatchRevision: newBatch.revision }
    const countBeforeStart = await prisma.wrongQuestion.count({ where: { userId: student.id } })
    const firstStart = await send(studentToken, `/candidates/${newCandidate.id}/teacher`, json(startBody))
    assert.equal(firstStart.status, 201, await firstStart.clone().text())
    const confirmedStart = await firstStart.json() as any
    assert.equal(confirmedStart.wrongQuestionId, null)
    assert.deepEqual(await (await send(studentToken, `/candidates/${newCandidate.id}/teacher`, json(startBody))).json(), confirmedStart)
    assert.equal(await prisma.photoStudySession.count({ where: { candidateId: newCandidate.id } }), 1)
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: student.id } }), countBeforeStart)
    let learnedBatch = await (await send(studentToken, `/batches/${newBatch.id}`)).json() as any
    const savedViewState = { selectedCandidateId: newCandidate.id, pageId: learnedBatch.pages[0].id, filter: 'learned', scrollTop: 270 }
    const presentationBody = { name: '复习题组', candidateIds: [newCandidate.id], viewState: savedViewState, expectedRevision: learnedBatch.revision, requestId: 'group-presentation' }
    const presented = await send(studentToken, `/batches/${newBatch.id}/presentation`, json(presentationBody))
    assert.equal(presented.status, 200, await presented.clone().text())
    learnedBatch = await presented.json() as any
    assert.equal(learnedBatch.name, '复习题组')
    assert.deepEqual(learnedBatch.viewState, savedViewState)
    assert.equal(learnedBatch.candidates[0].sessionId, confirmedStart.sessionId)
    assert.equal(learnedBatch.candidates[0].revision, newCandidate.revision + 1)
    const reloadedGroup = await (await send(studentToken, `/batches/${newBatch.id}`)).json() as any
    assert.deepEqual(reloadedGroup.viewState, savedViewState)
    const allGroups = await (await send(studentToken, '/batches')).json() as any
    assert.ok(allGroups.items.some((group: any) => group.id === newBatch.id))
    assert.equal(allGroups.items.some((group: any) => group.id === foreignDraftId), false)
    const structureBody = { expectedRevision: learnedBatch.revision, requestId: 'protected-structure', candidates: [{ id: newCandidate.id, expectedRevision: learnedBatch.candidates[0].revision }], groups: [{ regions: learnedBatch.candidates[0].regions }] }
    assert.equal((await send(studentToken, `/batches/${newBatch.id}/structure`, json(structureBody))).status, 409)
    const successorResponse = await send(studentToken, `/batches/${newBatch.id}/structure`, json({ ...structureBody, requestId: 'correct-structure', allowProtectedRevision: true }))
    assert.equal(successorResponse.status, 200, await successorResponse.clone().text())
    learnedBatch = await successorResponse.json() as any
    assert.equal(learnedBatch.candidates.length, 1)
    assert.notEqual(learnedBatch.candidates[0].id, newCandidate.id)
    assert.deepEqual(learnedBatch.candidates[0].lineage.predecessorIds, [newCandidate.id])
    assert.equal((await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: newCandidate.id } })).status, 'superseded')
    assert.equal(await prisma.photoStudySession.count({ where: { candidateId: newCandidate.id } }), 1, 'old session remains historical')
    assert.equal((await send(studentToken, `/candidates/${newCandidate.id}/teacher`, json(startBody))).status, 409, 'old teacher receipt cannot restart superseded learning')
    assert.deepEqual((await (await send(studentToken, `/candidates/${newCandidate.id}/teacher`, json(startBody))).json() as any).recovery, { batchId: newBatch.id })
    const historicalResponse = await send(studentToken, `/sessions/${confirmedStart.sessionId}/coaching`)
    assert.equal(historicalResponse.status, 200)
    assert.equal((await historicalResponse.json() as any).historicalVersion, true)
    const oldWrite = await send(studentToken, `/sessions/${confirmedStart.sessionId}/coaching/action`, json({ action: 'navigate', viewPhase: 'explain', version: 0, message: '', requestId: 'old-history-write' }))
    assert.equal(oldWrite.status, 409, 'historical session cannot append current learning state')
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: student.id } }), countBeforeStart)

    assert.equal((await send(studentToken, `/batches/${newBatch.id}/abandon`, json({ expectedRevision: learnedBatch.revision, requestId: 'new-cleanup' }))).status, 200)
    locateCalls = 0; recognizeCalls = 0
    const upload = (bytes: Buffer, requestId: string) => {
      const form = new FormData()
      form.append('file', new Blob([new Uint8Array(bytes)], { type: 'image/png' }), 'question.png')
      form.append('requestId', requestId)
      return send(studentToken, `/batches/${batch.id}/pages`, { method: 'POST', body: form })
    }
    const savedPageResponse = await upload(png, 'upload-1')
    assert.equal(savedPageResponse.status, 201, await savedPageResponse.clone().text())
    const saved = await savedPageResponse.json() as any
    assert.equal(saved.pages.length, 1)
    assert.deepEqual([saved.pages[0].width, saved.pages[0].height], [3, 2])
    assert.equal((await (await upload(png, 'upload-1')).json() as any).pages.length, 1)
    assert.equal((await upload(await sharp(png).negate().toBuffer(), 'upload-1')).status, 409)
    const image = await send(studentToken, `/pages/${saved.pages[0].id}/image`)
    assert.equal(image.status, 200)
    assert.equal(image.headers.get('cache-control'), 'private, no-store')
    assert.equal(image.headers.get('x-content-type-options'), 'nosniff')
    assert.equal((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).width, 3)
    assert.equal((await send(otherStudentToken, `/pages/${saved.pages[0].id}/image`)).status, 404)
    assert.equal((await upload(Buffer.from('<svg/>'), 'bad-upload')).status, 400)
    assert.equal((await fresh.readBatch(student.id, batch.id)).pages.length, 1)
    const candidate = await prisma.photoStudyCandidate.create({ data: {
      batchId: batch.id, regions: [{ pageId: saved.pages[0].id, rect: { x: 0, y: 0, width: 2, height: 2 } }],
      card: { title: '题一', type: 'single', subject: '数学', options: [], userAnswer: 'B', correctAnswer: 'A' },
      solution: { answer: 'A' }, status: 'ready',
    } })
    const projectedDraft = (await (await send(studentToken, '/drafts?offset=0')).json() as any).items.find((item: any) => item.id === batch.id)
    assert.equal(projectedDraft.pages[0].data, undefined)
    assert.equal(projectedDraft.candidates[0].card.correctAnswer, undefined)
    assert.equal(projectedDraft.candidates[0].solution, undefined)
    const edit = (revision: number, patch: unknown, requestId: string, bearer = studentToken) => send(bearer, `/batches/${batch.id}/candidates/${candidate.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedRevision: revision, patch, requestId }),
    })
    assert.equal((await edit(1, { selected: false }, 'edit-foreign', otherStudentToken)).status, 404)
    const edited = await edit(1, { card: { title: '题一改', type: 'single', subject: '数学', options: [], userAnswer: 'B' } }, 'edit-1')
    assert.equal(edited.status, 200, await edited.clone().text())
    const editedBody = await edited.json() as any
    assert.equal(editedBody.candidates[0].card.correctAnswer, undefined)
    assert.equal(editedBody.candidates[0].status, 'located')
    assert.equal((await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })).solution, null)
    assert.equal(((await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })).card as any).correctAnswer, undefined)
    assert.equal((await edit(1, { selected: false }, 'edit-stale')).status, 409)
    assert.equal((await edit(2, { regions: [{ pageId: saved.pages[0].id, rect: { x: 2, y: 0, width: 2, height: 2 } }] }, 'edit-outside')).status, 400)
    assert.equal((await edit(2, { card: { title: '坏选项', type: 'single', subject: null, options: [null], userAnswer: 'B' } }, 'edit-null-option')).status, 400)
    assert.equal((await edit(2, { selected: false }, 'edit-2')).status, 200)
    await prisma.photoStudySession.create({ data: { userId: student.id, candidateId: candidate.id, coachingState: {} } })
    assert.equal((await edit(3, { selected: true }, 'edit-used')).status, 200, 'new batches may select a studied draft without changing its content')
    const abandoned = await send(studentToken, `/batches/${batch.id}/abandon`, json({ expectedRevision: editedBody.revision + 2, requestId: 'abandon-1' }))
    assert.equal(abandoned.status, 200)
    assert.equal((await prisma.photoStudyPage.count({ where: { batchId: batch.id } })), 1)
    assert.equal((await prisma.photoStudySession.count({ where: { candidateId: candidate.id } })), 1)
    assert.equal(await fresh.latestDraft(student.id), null)
    const solve = await send(studentToken, '/batches', json({ mode: 'solve', requestId: 'solve-1', targetNotebookId: notebook.id }))
    assert.equal(solve.status, 201)
    const solveBatch = await solve.json() as any
    assert.equal(solveBatch.targetNotebookId, notebook.id)
    assert.equal((await fresh.latestDraft(student.id))?.id, solveBatch.id)
    await prisma.$executeRawUnsafe('CREATE FUNCTION photo_study_test_delay() RETURNS trigger AS $$ BEGIN PERFORM pg_sleep(0.5); RETURN NEW; END; $$ LANGUAGE plpgsql')
    await prisma.$executeRawUnsafe('CREATE TRIGGER photo_study_test_delay BEFORE UPDATE ON photo_study_batches FOR EACH ROW EXECUTE FUNCTION photo_study_test_delay()')
    try {
      const targetPatch = (targetNotebookId: number | null) => send(studentToken, `/batches/${solveBatch.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetNotebookId, expectedRevision: 1, requestId: 'concurrent-target' }),
      })
      const firstPatch = targetPatch(null)
      await new Promise(resolve => setTimeout(resolve, 100))
      const secondPatch = targetPatch(null)
      const [one, two] = await Promise.all([firstPatch, secondPatch])
      assert.deepEqual([one.status, two.status], [200, 200], `first=${await one.clone().text()} second=${await two.clone().text()}`)
      assert.deepEqual(await one.json(), await two.json())
      assert.equal((await fresh.readBatch(student.id, solveBatch.id)).revision, 2)
      assert.equal(await prisma.photoStudyReceipt.count({ where: { userId: student.id, operation: `batch:target:${solveBatch.id}`, requestId: 'concurrent-target' } }), 1)
      assert.equal((await targetPatch(notebook.id)).status, 409)
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER photo_study_test_delay ON photo_study_batches')
      await prisma.$executeRawUnsafe('DROP FUNCTION photo_study_test_delay()')
    }
    const recognitionBatchResponse = await send(studentToken, '/batches', json({ mode: 'solve', requestId: 'recognition-batch' }))
    const recognitionBatch = await recognitionBatchResponse.json() as any
    const recognitionForm = new FormData()
    recognitionForm.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'question.png')
    recognitionForm.append('requestId', 'recognition-page')
    const recognitionPageResponse = await send(studentToken, `/batches/${recognitionBatch.id}/pages`, { method: 'POST', body: recognitionForm })
    const recognitionPageBatch = await recognitionPageResponse.json() as any
    const recognitionPage = recognitionPageBatch.pages[0]
    const locate = (bearer: string, revision: number) => send(bearer, `/pages/${recognitionPage.id}/locate`, json({ expectedBatchRevision: revision }))
    assert.equal((await locate(otherStudentToken, recognitionPageBatch.revision)).status, 404)
    assert.equal(locateCalls, 0)
    const locatedResponse = await locate(studentToken, recognitionPageBatch.revision)
    assert.equal(locatedResponse.status, 200, await locatedResponse.clone().text())
    const located = await locatedResponse.json() as any
    assert.equal(located.candidates.length, 1)
    assert.deepEqual(located.candidates[0].regions, [
      { pageId: recognitionPage.id, rect: { x: 0, y: 0, width: 3, height: 1 } },
      { pageId: recognitionPage.id, rect: { x: 0, y: 1, width: 3, height: 1 } },
    ], 'one detected question preserves its shared material and tight model box')
    assert.equal((await locate(studentToken, located.revision)).status, 409)
    assert.equal(locateCalls, 1)
    const wrongBefore = await prisma.wrongQuestion.count({ where: { userId: student.id } })
    const recognize = (id: string, revision: number) => send(studentToken, `/candidates/${id}/recognize`, json({ expectedRevision: revision }))
    const recognizedResponse = await recognize(located.candidates[0].id, 1)
    assert.equal(recognizedResponse.status, 200, await recognizedResponse.clone().text())
    const recognized = await recognizedResponse.json() as any
    assert.equal(recognized.status, 'ready')
    assert.equal(recognized.card.correctAnswer, undefined)
    assert.equal(recognizeCalls, 1)
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: student.id } }), wrongBefore)
    const editRecognized = await send(studentToken, `/batches/${recognitionBatch.id}/candidates/${recognized.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedRevision: recognized.revision, requestId: 'edit-recognized-text', patch: { card: { title: '修改后的题', type: 'single_choice', subject: '数学', options: [{ label: 'A', content: '干扰项' }, { label: 'B', content: '新的正确项' }], userAnswer: '' } } }) })
    assert.equal(editRecognized.status, 200, await editRecognized.clone().text())
    const revised = await editRecognized.json() as any
    const reviewedResponse = await recognize(recognized.id, revised.candidates[0].revision)
    assert.equal(reviewedResponse.status, 200, await reviewedResponse.clone().text())
    const reviewed = await reviewedResponse.json() as any
    assert.equal(reviewed.card.title, '修改后的题')
    assert.equal(reviewCalls, 1)
    assert.equal(((await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: recognized.id } })).card as any).correctAnswer, 'B')
    const freshBatch = await fresh.readBatch(student.id, recognitionBatch.id)
    const manualResponse = await send(studentToken, `/batches/${recognitionBatch.id}/candidates`, json({ expectedRevision: freshBatch.revision, requestId: 'manual-stale', regions: [{ pageId: recognitionPage.id, rect: { x: 0, y: 0, width: 2, height: 1 } }] }))
    assert.equal(manualResponse.status, 201, await manualResponse.clone().text())
    const manual = await manualResponse.json() as any
    const manualCandidate = manual.candidates.find((candidate: any) => candidate.id !== recognized.id)
    let entered!: () => void, release!: () => void
    const started = new Promise<void>(resolve => { entered = resolve })
    const gate = new Promise<void>(resolve => { release = resolve })
    recognizeImage = async () => { entered(); await gate; return { title: '过期识别', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: 'A', analysis: '计算', variants: [] } }
    const pending = recognize(manualCandidate.id, 1)
    await started
    const editedResponse = await send(studentToken, `/batches/${recognitionBatch.id}/candidates/${manualCandidate.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedRevision: 2, requestId: 'crop-during-recognition', patch: { regions: [{ pageId: recognitionPage.id, rect: { x: 1, y: 1, width: 2, height: 1 } }] } }) })
    assert.equal(editedResponse.status, 200, await editedResponse.clone().text())
    release()
    assert.equal((await pending).status, 409)
    assert.equal((await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: manualCandidate.id } })).card, null)
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: student.id } }), wrongBefore)
    recognizeImage = async () => { throw new Error('synthetic model failure') }
    const failedResponse = await recognize(manualCandidate.id, 3)
    assert.equal(failedResponse.status, 200, await failedResponse.clone().text())
    const failed = await failedResponse.json() as any
    assert.equal(failed.status, 'failed')
    assert.equal(failed.error, '识别失败，请重试')
    recognizeImage = async () => ({ title: '重试成功', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: 'A', analysis: '计算', variants: [] })
    const retriedResponse = await recognize(manualCandidate.id, failed.revision)
    assert.equal(retriedResponse.status, 200, await retriedResponse.clone().text())
    const retried = await retriedResponse.json() as any
    assert.equal(retried.status, 'ready')
    let startedAgain!: () => void, releaseAgain!: () => void
    const secondStart = new Promise<void>(resolve => { startedAgain = resolve })
    const secondGate = new Promise<void>(resolve => { releaseAgain = resolve })
    recognizeImage = async () => { startedAgain(); await secondGate; return { title: '过期结果', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: 'A', analysis: '计算', variants: [] } }
    const pendingBatchChange = recognize(manualCandidate.id, retried.revision)
    await secondStart
    const beforeTarget = await fresh.readBatch(student.id, recognitionBatch.id)
    const targetDuringRecognition = await send(studentToken, `/batches/${recognitionBatch.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetNotebookId: null, expectedRevision: beforeTarget.revision, requestId: 'target-during-recognition' }) })
    assert.equal(targetDuringRecognition.status, 200, await targetDuringRecognition.clone().text())
    releaseAgain()
    assert.equal((await pendingBatchChange).status, 409)
    const staleCandidate = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: manualCandidate.id } })
    assert.equal(staleCandidate.status, 'failed')
    assert.equal(staleCandidate.error, '内容已更新，请重试识别')
    const sessionsBefore = await prisma.photoStudySession.count({ where: { candidateId: manualCandidate.id } })
    recognizeImage = async () => ({ title: '待确认', type: 'short_answer', subject: null, options: [], userAnswer: '未填写', correctAnswer: '', analysis: '', variants: [] })
    const placeholderResponse = await recognize(manualCandidate.id, staleCandidate.revision)
    assert.equal(placeholderResponse.status, 200, await placeholderResponse.clone().text())
    const placeholder = await placeholderResponse.json() as any
    assert.equal(placeholder.status, 'failed')
    assert.match(placeholder.error, /手动.*区域|题干/)
    assert.equal(placeholder.card.title, '待确认')
    assert.equal(await prisma.photoStudySession.count({ where: { candidateId: manualCandidate.id } }), sessionsBefore)
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: student.id } }), wrongBefore)
    const fullFrameEdit = await send(studentToken, `/batches/${recognitionBatch.id}/candidates/${manualCandidate.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedRevision: placeholder.revision, requestId: 'manual-full-frame-recovery', patch: { regions: [{ pageId: recognitionPage.id, rect: { x: 0, y: 0, width: 3, height: 2 } }] } }) })
    assert.equal(fullFrameEdit.status, 200, await fullFrameEdit.clone().text())
    const recovered = await fullFrameEdit.json() as any
    const recoverable = recovered.candidates.find((candidate: any) => candidate.id === manualCandidate.id)
    let recoveryRevision = recoverable.revision
    for (const [answer, analysis] of [['未填写', ''], ['无法判断，因为题目不完整', ''], ['x=4', '无法判断，因为题目不完整']]) {
      recognizeImage = async () => ({ title: '可识别的题目', type: 'short_answer', subject: '数学', options: [], userAnswer: '未填写', correctAnswer: answer, analysis, variants: [] })
      const incompleteResponse = await recognize(manualCandidate.id, recoveryRevision)
      assert.equal(incompleteResponse.status, 200, await incompleteResponse.clone().text())
      const incomplete = await incompleteResponse.json() as any
      assert.equal(incomplete.status, 'failed')
      recoveryRevision = incomplete.revision
      assert.equal(await prisma.photoStudySession.count({ where: { candidateId: manualCandidate.id } }), sessionsBefore)
      assert.equal(await prisma.wrongQuestion.count({ where: { userId: student.id } }), wrongBefore)
    }
    recognizeImage = async () => ({ title: '可识别的题目', type: 'short_answer', subject: '数学', options: [], userAnswer: '未填写', correctAnswer: 'x=4', analysis: '', variants: [] })
    const recoveryResponse = await recognize(manualCandidate.id, recoveryRevision)
    assert.equal(recoveryResponse.status, 200, await recoveryResponse.clone().text())
    assert.equal((await recoveryResponse.json() as any).status, 'ready')
    const choiceOptions = ['A', 'B', 'C', 'D'].map((label, index) => ({ label, content: String(index + 1) }))
    for (const answer of ['AC', 'A、C']) {
      recognizeImage = async () => ({ title: '选择所有正确项', type: 'multiple_choice', subject: '数学', options: choiceOptions, userAnswer: 'A、C', correctAnswer: answer, analysis: '参考解答', variants: [], recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } })
      const beforeChoice = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: manualCandidate.id } })
      const multipleResponse = await recognize(manualCandidate.id, beforeChoice.revision)
      assert.equal(multipleResponse.status, 200)
      const multiple = await multipleResponse.json() as any
      assert.equal(multiple.status, 'ready', 'compact or delimited multiple-choice labels remain valid')
      const savedChoice = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: manualCandidate.id } })
      assert.equal((savedChoice.card as any).correctAnswer, answer === 'AC' ? 'A,C' : 'A、C')
      assert.equal((savedChoice.rawCard as any).correctAnswer, answer, 'raw model output remains independently recoverable')
      assert.equal((savedChoice.card as any).userAnswer, 'A、C')
    }
    recognizeImage = async () => ({ title: '缺少题干，仅有解答', type: 'short_answer', subject: '数学', options: [], userAnswer: 'x=4', correctAnswer: '', analysis: '', variants: [], recognitionEvidence: { complete: false, missing: ['题干未拍到'], answerStatus: 'readable', source: 'image' } })
    const beforeMissing = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: manualCandidate.id } })
    const missingResponse = await recognize(manualCandidate.id, beforeMissing.revision)
    assert.equal((await missingResponse.json() as any).status, 'needs_review')
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: student.id } }), wrongBefore)
    const referenceBatchBefore = await (await send(studentToken, `/batches/${recognitionBatch.id}`)).json() as any
    const referenceCandidateCreated = await send(studentToken, `/batches/${recognitionBatch.id}/candidates`, json({ expectedRevision: referenceBatchBefore.revision, requestId: 'reference-answer-completion', regions: [{ pageId: recognitionPage.id, rect: { x: 0, y: 0, width: 2, height: 1 } }] }))
    assert.equal(referenceCandidateCreated.status, 201, await referenceCandidateCreated.clone().text())
    const referenceBatch = await referenceCandidateCreated.json() as any
    const referenceCandidateId = referenceBatch.candidates.find((candidate: any) => !referenceBatchBefore.candidates.some((before: any) => before.id === candidate.id))?.id
    assert.ok(referenceCandidateId)
    const reviewBeforeReferenceCompletion = reviewCalls
    reviewReference = async card => {
      assert.equal(card.title, '填空题：3/4 米 = ____ 厘米')
      assert.equal(card.correctAnswer, '')
      return { correctAnswer: '75', analysis: '1 米等于 100 厘米。' }
    }
    recognizeImage = async () => ({ title: '填空题：3/4 米 = ____ 厘米', type: 'fill_blank', subject: '数学', options: [], userAnswer: '', correctAnswer: '', analysis: '', variants: [], recognitionEvidence: { complete: true, missing: [], answerStatus: 'not_provided', source: 'image' } })
    let referenceCandidate = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: referenceCandidateId } })
    const completedReferenceResponse = await recognize(referenceCandidateId, referenceCandidate.revision)
    assert.equal(completedReferenceResponse.status, 200, await completedReferenceResponse.clone().text())
    const completedReference = await completedReferenceResponse.json() as any
    assert.equal(completedReference.status, 'ready')
    assert.equal(completedReference.recognitionEvidence.answerStatus, 'blank')
    assert.equal(completedReference.referenceAnswer.value, '75')
    assert.equal(reviewCalls, reviewBeforeReferenceCompletion + 1, 'only the missing reference answer triggers one completion review')
    const completedReferenceRow = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: referenceCandidateId } })
    assert.equal((completedReferenceRow.rawCard as any).correctAnswer, '')
    assert.equal((completedReferenceRow.rawCard as any).recognitionEvidence.answerStatus, 'blank')
    assert.equal((completedReferenceRow.card as any).correctAnswer, '75')
    const reviewBeforeUnsolvable = reviewCalls
    reviewReference = async () => { throw new WrongQuestionAnalysisUnavailableError('题面仍缺必要条件，请补拍或补录') }
    referenceCandidate = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: referenceCandidateId } })
    const unsolvableResponse = await recognize(referenceCandidateId, referenceCandidate.revision)
    assert.equal(unsolvableResponse.status, 200, await unsolvableResponse.clone().text())
    const unsolvable = await unsolvableResponse.json() as any
    assert.equal(unsolvable.status, 'needs_review')
    assert.equal(unsolvable.error, '参考答案无法确定，请补拍或补录')
    assert.deepEqual(unsolvable.recognitionEvidence, { complete: false, missing: ['参考答案无法确定，请补拍或补录'], answerStatus: 'blank', source: 'image' })
    assert.equal(reviewCalls, reviewBeforeUnsolvable + 1)
    const reviewBeforeIndependentUnsolvable = reviewCalls, recognizeBeforeIndependentUnsolvable = recognizeCalls
    const independentUnsolvable = { title: '填空题：3/4 米 = ____ 厘米', type: 'fill_blank', subject: '数学', options: [], userAnswer: '', correctAnswer: '', analysis: '', variants: [],
      recognitionEvidence: { complete: false, missing: ['参考答案无法确定，请补拍或补录'], answerStatus: 'blank', source: 'image' } }
    recognizeImage = async () => independentUnsolvable
    referenceCandidate = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: referenceCandidateId } })
    const alreadyReviewedResponse = await recognize(referenceCandidateId, referenceCandidate.revision)
    assert.equal(alreadyReviewedResponse.status, 200, await alreadyReviewedResponse.clone().text())
    const alreadyReviewed = await alreadyReviewedResponse.json() as any
    assert.equal(alreadyReviewed.status, 'needs_review')
    assert.equal(alreadyReviewed.error, '参考答案无法确定，请补拍或补录')
    assert.equal(recognizeIntakeModes[recognizeIntakeModes.length - 1], true)
    assert.equal(recognizeCalls, recognizeBeforeIndependentUnsolvable + 1)
    assert.equal(reviewCalls, reviewBeforeIndependentUnsolvable, 'intake already marked an unsolvable reference; do not invoke another review')
    const alreadyReviewedRow = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: referenceCandidateId } })
    assert.equal(alreadyReviewedRow.status, 'needs_review')
    assert.equal((alreadyReviewedRow.card as any).correctAnswer, '')
    assert.equal((alreadyReviewedRow.card as any).analysis, '')
    assert.deepEqual(alreadyReviewedRow.recognitionEvidence, independentUnsolvable.recognitionEvidence)
    const reviewBeforeIncompleteEvidence = reviewCalls
    recognizeImage = async () => ({ title: '填空题：3/4 米 = ____ 厘米', type: 'fill_blank', subject: '数学', options: [], userAnswer: '', correctAnswer: '', analysis: '', variants: [], recognitionEvidence: { complete: false, missing: ['答题区未入镜'], answerStatus: 'not_provided', source: 'image' } })
    referenceCandidate = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: referenceCandidateId } })
    const missingAnswerAreaResponse = await recognize(referenceCandidateId, referenceCandidate.revision)
    assert.equal(missingAnswerAreaResponse.status, 200, await missingAnswerAreaResponse.clone().text())
    const missingAnswerArea = await missingAnswerAreaResponse.json() as any
    assert.equal(missingAnswerArea.status, 'needs_review')
    assert.equal(missingAnswerArea.recognitionEvidence.answerStatus, 'not_provided')
    assert.equal(reviewCalls, reviewBeforeIncompleteEvidence, 'missing answer area never triggers reference completion')
    recognizeImage = async () => ({ title: '如图求角', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: '', analysis: '', variants: [], recognitionEvidence: { complete: false, missing: ['图表未拍到'], answerStatus: 'blank', source: 'image' } })
    referenceCandidate = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: referenceCandidateId } })
    const missingDiagramResponse = await recognize(referenceCandidateId, referenceCandidate.revision)
    assert.equal(missingDiagramResponse.status, 200, await missingDiagramResponse.clone().text())
    assert.equal((await missingDiagramResponse.json() as any).status, 'needs_review')
    assert.equal(reviewCalls, reviewBeforeIncompleteEvidence, 'missing diagram never triggers reference completion')
    const reviewBeforeIncompleteQuestion = reviewCalls
    recognizeImage = async () => ({ title: '选出正确项', type: 'single_choice', subject: '数学', options: [{ label: 'A', content: '甲' }], userAnswer: '', correctAnswer: '', analysis: '', variants: [], recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } })
    referenceCandidate = await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: referenceCandidateId } })
    const incompleteQuestionResponse = await recognize(referenceCandidateId, referenceCandidate.revision)
    assert.equal(incompleteQuestionResponse.status, 200, await incompleteQuestionResponse.clone().text())
    assert.equal((await incompleteQuestionResponse.json() as any).status, 'failed')
    assert.equal(reviewCalls, reviewBeforeIncompleteQuestion, 'missing options never triggers reference completion')
    const safeDiagnostic = '核对参考答案阶段：correctAnswer与options标签不匹配'
    recognizeImage = async () => { throw new WrongQuestionAnalysisUnavailableError(safeDiagnostic) }
    let diagnosticBatch = await (await send(studentToken, `/batches/${recognitionBatch.id}`)).json() as any
    let diagnosticCandidate = diagnosticBatch.candidates.find((item: any) => item.id === manualCandidate.id)
    const diagnosticResponse = await recognize(manualCandidate.id, diagnosticCandidate.revision)
    assert.equal((await diagnosticResponse.json() as any).error, safeDiagnostic)
    recognizeImage = async () => { throw new WrongQuestionAnalysisUnavailableError('provider secret sk-private-token') }
    diagnosticBatch = await (await send(studentToken, `/batches/${recognitionBatch.id}`)).json() as any
    diagnosticCandidate = diagnosticBatch.candidates.find((item: any) => item.id === manualCandidate.id)
    const privateFailure = await recognize(manualCandidate.id, diagnosticCandidate.revision)
    const privateFailureResult = await privateFailure.json() as any
    assert.equal(privateFailureResult.error, '模型没有返回完整题目，原图已保留，可重试识别或调整题框')
    assert.doesNotMatch(JSON.stringify(privateFailureResult), /provider secret|sk-private-token/, 'safe error categories must never expose upstream text')
    recognizeImage = async () => ({ title: '可识别的题目', type: 'short_answer', subject: '数学', options: [], userAnswer: '未填写', correctAnswer: 'x=4', analysis: '', variants: [] })
    const actualNow = Date.now
    try {
      Date.now = () => actualNow() + 600_001
      diagnosticBatch = await (await send(studentToken, `/batches/${recognitionBatch.id}`)).json() as any
      diagnosticCandidate = diagnosticBatch.candidates.find((item: any) => item.id === manualCandidate.id)
      assert.equal(diagnosticBatch.modelBudget.paused, true)
      const pausedResult = await (await recognize(manualCandidate.id, diagnosticCandidate.revision)).json() as any
      assert.equal(pausedResult.status, 'failed')
      assert.match(pausedResult.error, /10分钟预算/)
      const pausedView = await (await send(studentToken, `/batches/${recognitionBatch.id}`)).json() as any
      assert.ok(pausedView.candidates.some((item: any) => item.id === recognized.id && item.status === 'ready'), 'budget pause retains completed cards')
      const resumed = await send(studentToken, `/batches/${recognitionBatch.id}/acquisition`, json({ action: 'end', expectedRevision: pausedView.revision, requestId: 'budget-continue' }))
      assert.equal(resumed.status, 200)
      assert.equal((await resumed.json() as any).modelBudget.paused, false)
    } finally { Date.now = actualNow }
    const realSetTimeout = global.setTimeout
    recognizeImage = async signal => new Promise((_resolve, reject) => { assert.ok(signal); signal!.addEventListener('abort', () => reject(signal!.reason), { once: true }) })
    try {
      global.setTimeout = ((callback: any, delay: number, ...args: any[]) => realSetTimeout(callback, delay === 45_000 ? 1 : delay, ...args)) as typeof setTimeout
      diagnosticBatch = await (await send(studentToken, `/batches/${recognitionBatch.id}`)).json() as any
      diagnosticCandidate = diagnosticBatch.candidates.find((item: any) => item.id === manualCandidate.id)
      const timedOut = await (await recognize(manualCandidate.id, diagnosticCandidate.revision)).json() as any
      assert.equal(timedOut.status, 'failed')
      assert.match(timedOut.error, /45秒/)
    } finally { global.setTimeout = realSetTimeout }
    recognizeImage = async () => ({ title: '超时后重试成功', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: '4', analysis: '', variants: [] })
    diagnosticBatch = await (await send(studentToken, `/batches/${recognitionBatch.id}`)).json() as any
    assert.equal(diagnosticBatch.modelBudget.busy, false)
    diagnosticCandidate = diagnosticBatch.candidates.find((item: any) => item.id === manualCandidate.id)
    assert.equal((await (await recognize(manualCandidate.id, diagnosticCandidate.revision)).json() as any).status, 'ready')
    const attemptsBeforeSelectionRace = await prisma.learnerQuestionAttempt.count({ where: { learnerId: student.id } })
    const raceBatch = await (await send(studentToken, `/batches/${recognitionBatch.id}`)).json() as any
    const raceCreated = await (await send(studentToken, `/batches/${recognitionBatch.id}/candidates`, json({ expectedRevision: raceBatch.revision, requestId: 'unselected-race-candidate', regions: [{ pageId: recognitionPage.id, rect: { x: 0, y: 0, width: 2, height: 1 } }] }))).json() as any
    const raceCandidate = raceCreated.candidates.find((item: any) => !raceBatch.candidates.some((prior: any) => prior.id === item.id))
    let raceEntered!: () => void, raceRelease!: () => void
    const raceStart = new Promise<void>(resolve => { raceEntered = resolve })
    const raceGate = new Promise<void>(resolve => { raceRelease = resolve })
    recognizeImage = async () => { raceEntered(); await raceGate; return { title: '应丢弃的旧识别', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: '9', analysis: '', variants: [] } }
    const racePending = recognize(raceCandidate.id, raceCandidate.revision)
    await raceStart
    const racePatch = await send(studentToken, `/batches/${recognitionBatch.id}/candidates/${raceCandidate.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedRevision: raceCandidate.revision + 1, requestId: 'other-device-unselect', patch: { selected: false } }) })
    raceRelease()
    assert.equal(racePatch.status, 200)
    assert.equal((await racePending).status, 409)
    const raceRestored = await (await send(studentToken, `/batches/${recognitionBatch.id}`)).json() as any
    const raceCurrent = raceRestored.candidates.find((item: any) => item.id === raceCandidate.id)
    assert.equal(raceCurrent.status, 'located', 'cross-device unselect leaves a retryable state')
    assert.equal(raceCurrent.card, null, 'stale recognition must not overwrite the newer selection')
    assert.equal(raceCurrent.selected, false)
    recognizeImage = async () => ({ title: '未收录题重试成功', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: '4', analysis: '', variants: [] })
    assert.equal((await (await recognize(raceCandidate.id, raceCurrent.revision)).json() as any).status, 'ready')
    assert.equal(await prisma.learnerQuestionAttempt.count({ where: { learnerId: student.id } }), attemptsBeforeSelectionRace)
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: student.id } }), wrongBefore)
    locatedQuestions = [
      { rect: { x: 0, y: 0, width: 1, height: 1 }, materialRects: [] },
      { rect: { x: 2, y: 1, width: 1, height: 1 }, materialRects: [] },
    ]
    const multiBatchResponse = await send(studentToken, '/batches', json({ mode: 'solve', requestId: 'multi-question-batch' }))
    const multiBatch = await multiBatchResponse.json() as any
    const multiForm = new FormData()
    multiForm.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'questions.png')
    multiForm.append('requestId', 'multi-question-page')
    const multiPageResponse = await send(studentToken, `/batches/${multiBatch.id}/pages`, { method: 'POST', body: multiForm })
    assert.equal(multiPageResponse.status, 201, await multiPageResponse.clone().text())
    const multiPageBatch = await multiPageResponse.json() as any
    const multiPage = multiPageBatch.pages[0]
    const multiLocatedResponse = await send(studentToken, `/pages/${multiPage.id}/locate`, json({ expectedBatchRevision: multiPageBatch.revision }))
    assert.equal(multiLocatedResponse.status, 200, await multiLocatedResponse.clone().text())
    const multiLocated = await multiLocatedResponse.json() as any
    assert.deepEqual(multiLocated.candidates.map((item: any) => item.regions).sort((a: any, b: any) => a[0].rect.x - b[0].rect.x), locatedQuestions.map(question => [{ pageId: multiPage.id, rect: question.rect }]), 'multiple detected questions retain distinct editable boxes')
    const assertRejectedLocation = async (requestId: string, questions: any[], expectedMessage: RegExp) => {
      locatedQuestions = questions
      const rejectedBatch = await (await send(studentToken, '/batches', json({ mode: 'solve', requestId }))).json() as any
      const rejectedForm = new FormData()
      rejectedForm.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'questions.png')
      rejectedForm.append('requestId', `${requestId}-page`)
      const rejectedPageBatch = await (await send(studentToken, `/batches/${rejectedBatch.id}/pages`, { method: 'POST', body: rejectedForm })).json() as any
      const rejected = await send(studentToken, `/pages/${rejectedPageBatch.pages[0].id}/locate`, json({ expectedBatchRevision: rejectedPageBatch.revision }))
      assert.equal(rejected.status, 400, await rejected.clone().text())
      assert.match((await rejected.json() as any).message, expectedMessage)
      assert.equal((await fresh.readBatch(student.id, rejectedBatch.id)).candidates.length, 0)
    }
    await assertRejectedLocation('empty-location-batch', [], /未定位到题目/)
    await assertRejectedLocation('invalid-location-batch', [{ rect: { x: 0, y: 0, width: 0, height: 1 }, materialRects: [] }], /请调整题目范围/)
  } finally { await app.close(); await prisma.$disconnect(); if (before === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = before }
})
