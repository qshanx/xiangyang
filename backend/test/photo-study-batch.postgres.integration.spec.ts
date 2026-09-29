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
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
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
  let locatedQuestions = [{ rect: { x: 0, y: 1, width: 3, height: 1 }, materialRects: [{ x: 0, y: 0, width: 3, height: 1 }] }]
  let recognizeImage: () => Promise<any> = async () => ({ title: '题一', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: 'A', analysis: '计算', variants: [] })
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [PhotoStudyController], providers: [
    JwtStrategy, PhotoStudyService, PhotoRecognitionService,
    { provide: PhotoCollectionService, useValue: {} },
    { provide: StudentWrongQuestionAiAnalysisService, useValue: {
      locateUploadedQuestionImage: async () => { locateCalls++; return locatedQuestions },
      recognizePhotoStudyQuestionImage: async () => { recognizeCalls++; return recognizeImage() },
      reviewUploadedQuestion: async (card: any, officialOnly: boolean) => { reviewCalls++; assert.equal(officialOnly, true); assert.equal(card.title, '修改后的题'); return { correctAnswer: 'B', analysis: '重新核对' } },
    } },
    { provide: StudentNotebooksService, useValue: { requireOwned: async (userId: number, id: number) => {
      const found = await prisma.studentWrongQuestionNotebook.findFirst({ where: { id, userId } })
      if (!found) { const { NotFoundException } = await import('@nestjs/common'); throw new NotFoundException('错题本不存在') }
      return found
    } } },
    { provide: 'PRISMA', useValue: prisma },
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
    const manualBatch = await manualStyleResponse.json() as any
    assert.equal(manualBatch.collectionStyle, 'manual_single')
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
    const fresh = new PhotoStudyService(prisma, app.get(StudentNotebooksService))
    assert.equal((await fresh.readBatch(student.id, batch.id)).targetNotebookId, notebook.id)
    const png = await sharp({ create: { width: 3, height: 2, channels: 3, background: '#ffffff' } }).png().toBuffer()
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
    assert.equal((await edit(3, { selected: true }, 'edit-used')).status, 409)
    const abandoned = await send(studentToken, `/batches/${batch.id}/abandon`, json({ expectedRevision: editedBody.revision + 1, requestId: 'abandon-1' }))
    assert.equal(abandoned.status, 200)
    assert.equal((await prisma.photoStudyPage.count({ where: { batchId: batch.id } })), 1)
    assert.equal((await prisma.photoStudySession.count({ where: { candidateId: candidate.id } })), 1)
    assert.equal(await fresh.latestDraft(student.id), null)
    const solve = await send(studentToken, '/batches', json({ mode: 'solve', requestId: 'solve-1', targetNotebookId: notebook.id }))
    assert.equal(solve.status, 201)
    const solveBatch = await solve.json() as any
    assert.equal(solveBatch.targetNotebookId, notebook.id)
    assert.equal(await fresh.latestDraft(student.id), null)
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
    assert.deepEqual(located.candidates[0].regions, [{ pageId: recognitionPage.id, rect: { x: 0, y: 0, width: 3, height: 2 } }], 'one detected question keeps the complete uploaded page for recognition')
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
  } finally { await app.close(); await prisma.$disconnect(); if (before === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = before }
})
