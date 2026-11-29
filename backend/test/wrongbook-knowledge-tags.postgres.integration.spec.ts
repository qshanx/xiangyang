import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { PassportModule } from '@nestjs/passport'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { StudentKnowledgeTagsController, StudentKnowledgeTagsService } from '../src/student/student-knowledge-tags'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { encrypt } from '../src/common/crypto.util'
import { sourceImageData } from '../src/student/wrong-question-source-image'
import sharp = require('sharp')
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'
import { createStudentWrongQuestionLegacyBook, STUDENT_WRONG_QUESTION_LEGACY_BOOK } from '../src/student/student-wrong-question-legacy-book'
import { createPrismaLegacyMasteryStore, PrismaStudentWrongQuestionLegacyMastery, STUDENT_WRONG_QUESTION_LEGACY_MASTERY } from '../src/student/student-wrong-question-legacy-mastery'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { PHOTO_COLLECTION_OWNER, WRONG_QUESTION_NOTEBOOK_OWNER } from '../src/learning-core/public/v1'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner, saveUploadedCoachCard } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { resolve } from 'node:path'
import { backfillWrongQuestionAiTags } from '../src/learning-runtime/tools/backfill-wrong-question-ai-tags'

const url = process.env.NOTEBOOK_TEST_DATABASE_URL
test('student edits private knowledge tags and refreshes without changing another owner of the same question', { skip: !url }, async () => {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.match(new URL(url!).pathname, /^\/(xiangyang_regression|wrongbook_tags_test)$/)
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const suffix = `tags-${Date.now()}`, subjectName = `数学-${Date.now()}`
  const secret = 'isolated-knowledge-tags-secret'
  const previous = process.env.JWT_SECRET
  process.env.JWT_SECRET = secret
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  let aiFailure = false, aiCalls = 0, variantsMode = false
  let aiLabels = ['因式分解']
  let fixedSubject = false
  let recognizedTitle = '分解 x² − 6x + 9'
  let aiChoice = false
  let onAiRequest: (() => Promise<void>) | undefined
  let variantRequest = ''
  const ai = new StudentWrongQuestionAiAnalysisService(prisma, new AdapterRegistry(), {} as any, ChatGatewayRouting.disabled(), async (destination, options) => {
    assert.equal(destination, 'https://api.deepseek.com/v1/chat/completions')
    aiCalls++
    if (variantsMode) variantRequest = String(options?.body || '')
    if (onAiRequest) await onAiRequest()
    if (aiFailure) return new Response('unavailable', { status: 503 })
    if (variantsMode) return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ variants: Array.from({ length: 5 }, (_, index) => ({ title: `计算 ${index}+1`, type: 'short_answer', difficulty: 2, level: index < 2 ? 'basic' : index < 4 ? 'intermediate' : 'advanced', correctAnswer: String(index + 1), analysis: '相加', options: [] })) }) } }] }))
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ title: recognizedTitle, type: aiChoice ? 'multiple_choice' : 'short_answer', subject: fixedSubject ? '数学' : subjectName, knowledgePoints: aiLabels, difficulty: 2, userAnswer: '', correctAnswer: aiChoice ? 'A' : '(x-3)²', analysis: '完全平方', errorReason: '待确认', remediation: '', stepHints: [], pitfalls: [], options: aiChoice ? [{ key: 'A', text: '(x-3)²' }, { key: 'B', text: '(x+3)²' }] : [], variants: [], recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank' } }) } }] }))
  })
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [StudentKnowledgeTagsController, StudentWrongQuestionBookController, StudentUploadedWrongQuestionController, StudentNotebooksController, PhotoStudyController], providers: [
    JwtStrategy, StudentKnowledgeTagsService, { provide: 'PRISMA', useValue: prisma },
    StudentUploadedWrongQuestionService, { provide: StudentWrongQuestionAiAnalysisService, useValue: ai },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(prisma) },
    { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore(prisma)) },
    PhotoStudyService, PhotoRecognitionService, PhotoCollectionService, StudentNotebooksService,
    { provide: PHOTO_COLLECTION_OWNER, useValue: createPrismaPhotoCollectionOwner(prisma) },
    { provide: WRONG_QUESTION_NOTEBOOK_OWNER, useValue: createPrismaWrongQuestionNotebookOwner(prisma) },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
  ] }) class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: false })
  let userIds: number[] = [], questionId = 0, bankId = 0, courseId = 0, subjectId = 0, gradeId = 0, modelId = 0
  try {
    const role = await prisma.role.upsert({ where: { name: 'student' }, create: { name: 'student', displayName: '学生' }, update: {} })
    for (const name of ['owner', 'other']) {
      const user = await prisma.user.create({ data: { username: `${suffix}-${name}`, password: 'fixture-only', name, roles: { create: { roleId: role.id } } } })
      userIds.push(user.id)
    }
    const bank = await prisma.questionBank.create({ data: { name: suffix, createdById: userIds[0] } }); bankId = bank.id
    const question = await prisma.question.create({ data: { questionBankId: bank.id, createdById: userIds[0], type: 'short_answer', title: '分解 x² − 6x + 9', content: {}, correctAnswer: '(x-3)²' } }); questionId = question.id
    const subject = await prisma.subject.create({ data: { code: suffix, name: subjectName } }); subjectId = subject.id
    const grade = await prisma.grade.create({ data: { code: suffix, name: '七年级' } }); gradeId = grade.id
    const course = await prisma.course.create({ data: { name: suffix, subjectId, gradeId, status: 1 } }); courseId = course.id
    await prisma.chapter.create({ data: { courseId, subjectId, title: '代数', knowledgePoints: { create: [{ name: '因式分解' }, { name: '同名知识点' }, { name: '同名知识点' }] } } })
    await prisma.question.update({ where: { id: questionId }, data: { subjectId } })
    const mistakes = await Promise.all(userIds.map(userId => prisma.wrongQuestion.create({ data: { userId, questionId, sourceType: 'upload', userAnswer: '', correctAnswer: '(x-3)²', uploadCoachCard: { knowledgePoints: ['完全平方公式'], title: question.title }, coachingState: { version: 2 } } })))
    await prisma.studentWrongQuestionSourceImage.create({ data: { wrongQuestionId: mistakes[0].id, ...sourceImageData('image/png', await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="180"><rect width="360" height="180" fill="white"/><text x="20" y="65" font-size="26">x² − 6x + 9 = ?</text><text x="20" y="120" font-size="20">A. (x−3)²   B. (x+3)²</text></svg>')).resize(2400, 1200).png().toBuffer()) } })
    process.env.ENCRYPTION_KEY ||= 'isolated-knowledge-test-key-32-characters'
    modelId = (await prisma.aiModel.create({ data: { name: suffix, provider: 'deepseek', modelCode: 'deepseek-flash', encryptedApiKey: encrypt('synthetic-no-real-key'), apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', maxTokensLimit: 4096, connectionStatus: 1, isDefault: 1 } })).id
    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl()
    const token = (id: number) => new JwtService({ secret }).sign({ sub: id, username: suffix, type: 'access', activeRole: 'student', tver: 1 })
    const send = (user: number, id: number, method = 'GET', body?: unknown) => fetch(`${base}/student/wrong-questions/${id}/knowledge-tags`, { method, headers: { Authorization: `Bearer ${token(user)}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
    const imageUrl = `${base}/student/wrong-questions/${mistakes[0].id}`
    const imageHeaders = { Authorization: `Bearer ${token(userIds[0])}` }
    const original = await fetch(`${imageUrl}/source-image`, { headers: imageHeaders })
    const originalBytes = Buffer.from(await original.arrayBuffer())
    const thumbnail = await fetch(`${imageUrl}/thumbnail`, { headers: imageHeaders })
    assert.equal(thumbnail.status, 200, await thumbnail.clone().text())
    assert.equal(thumbnail.headers.get('content-type'), 'image/webp')
    assert.match(thumbnail.headers.get('cache-control') || '', /private.*no-cache/)
    const thumbnailBytes = Buffer.from(await thumbnail.arrayBuffer())
    const dimensions = await sharp(thumbnailBytes).metadata()
    assert.equal(dimensions.width, 480)
    assert.equal(dimensions.height, 240)
    assert.ok(thumbnailBytes.length < originalBytes.length / 2, `thumbnail ${thumbnailBytes.length} should be much smaller than original ${originalBytes.length}`)
    const etag = thumbnail.headers.get('etag')!
    assert.ok(etag)
    const cached = await fetch(`${imageUrl}/thumbnail`, { headers: { ...imageHeaders, 'If-None-Match': etag } })
    assert.equal(cached.status, 304)
    assert.equal((await cached.arrayBuffer()).byteLength, 0)
    assert.equal((await fetch(`${imageUrl}/thumbnail`, { headers: { Authorization: `Bearer ${token(userIds[1])}`, 'If-None-Match': etag } })).status, 404)
    assert.equal((await fetch(`${imageUrl}/thumbnail`, { headers: { 'If-None-Match': etag } })).status, 401)
    const replacement = sourceImageData('image/png', await sharp({ create: { width: 800, height: 800, channels: 3, background: '#eee' } }).png().toBuffer())
    await prisma.studentWrongQuestionSourceImage.update({ where: { wrongQuestionId: mistakes[0].id }, data: replacement })
    const changed = await fetch(`${imageUrl}/thumbnail`, { headers: { ...imageHeaders, 'If-None-Match': etag } })
    assert.equal(changed.status, 200, 'a changed source must not replay an old cached preview')
    assert.notEqual(changed.headers.get('etag'), etag)
    await prisma.studentWrongQuestionSourceImage.delete({ where: { wrongQuestionId: mistakes[0].id } })
    assert.equal((await fetch(`${imageUrl}/thumbnail`, { headers: { ...imageHeaders, 'If-None-Match': changed.headers.get('etag')! } })).status, 404, 'deleted evidence is not served from cache')
    await prisma.studentWrongQuestionSourceImage.create({ data: { wrongQuestionId: mistakes[0].id, ...sourceImageData('image/png', originalBytes) } })
    const before = await send(userIds[0], mistakes[0].id)
    assert.equal(before.status, 200)
    const initial = await before.json() as any
    assert.deepEqual(initial.labels, ['完全平方公式'])
    const saved = await send(userIds[0], mistakes[0].id, 'PATCH', { labels: [' 因式分解 ', '因式分解'], expectedRevision: initial.revision })
    assert.equal(saved.status, 200, await saved.clone().text())
    const savedTags = await saved.json() as any
    assert.deepEqual(savedTags.labels, ['因式分解'])
    assert.equal(savedTags.status, 'pending', 'private labels do not imply a knowledge-catalog match')
    const book = await (await fetch(`${base}/student/wrong-questions`, { headers: { Authorization: `Bearer ${token(userIds[0])}` } })).json() as any[]
    const listed = book.find(item => item.id === mistakes[0].id)
    assert.deepEqual(listed.knowledgePoints, ['因式分解'])
    assert.equal(listed.knowledgePointStatus, 'pending')
    assert.equal(listed.resolved, false)
    assert.equal(listed.coachingStarted, true)
    assert.deepEqual((await (await send(userIds[0], mistakes[0].id)).json() as any).labels, ['因式分解'])
    assert.equal((await send(userIds[0], mistakes[0].id, 'PATCH', { labels: ['旧标签'], expectedRevision: initial.revision })).status, 409)
    assert.equal((await send(userIds[1], mistakes[0].id)).status, 404)
    assert.equal((await send(userIds[1], mistakes[0].id, 'PATCH', { labels: [], expectedRevision: 0 })).status, 404)
    assert.deepEqual((await (await send(userIds[1], mistakes[1].id)).json() as any).labels, ['完全平方公式'])
    assert.equal((await send(userIds[0], mistakes[0].id, 'PATCH', { labels: ['x'.repeat(81)], expectedRevision: 1 })).status, 400)
    const ambiguous = await (await send(userIds[0], mistakes[0].id, 'PATCH', { labels: ['同名知识点', '因式分解'], expectedRevision: 1 })).json() as any
    assert.equal(ambiguous.status, 'pending', 'a partial match must not claim all tags are confirmed')
    const cleared = await (await send(userIds[0], mistakes[0].id, 'PATCH', { labels: [], expectedRevision: 2 })).json() as any
    assert.equal(cleared.status, 'missing')
    assert.deepEqual(cleared.labels, [])
    const recognize = (user: number, id: number, expectedRevision: number) => fetch(`${base}/student/wrong-questions/${id}/knowledge-tags/recognize`, { method: 'POST', headers: { Authorization: `Bearer ${token(user)}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedRevision }) })
    const recognized = await recognize(userIds[0], mistakes[0].id, 3)
    assert.equal(recognized.status, 201, await recognized.clone().text())
    assert.deepEqual((await recognized.json() as any).labels, ['因式分解'])
    aiFailure = true
    assert.equal((await recognize(userIds[0], mistakes[0].id, 4)).status, 503)
    assert.deepEqual((await (await send(userIds[0], mistakes[0].id)).json() as any).labels, ['因式分解'], 'recognition failure retains saved tags')
    aiFailure = false
    onAiRequest = async () => { onAiRequest = undefined; assert.equal((await send(userIds[0], mistakes[0].id, 'PATCH', { labels: ['手动标签', '同名知识点'], expectedRevision: 4 })).status, 200) }
    assert.equal((await recognize(userIds[0], mistakes[0].id, 4)).status, 409, 'late AI result cannot overwrite a manual edit')
    assert.deepEqual((await (await send(userIds[0], mistakes[0].id)).json() as any).labels, ['手动标签', '同名知识点'])
    const callsBeforeForbidden = aiCalls
    assert.equal((await recognize(userIds[1], mistakes[0].id, 5)).status, 404)
    assert.equal(aiCalls, callsBeforeForbidden)
    await prisma.wrongQuestion.update({ where: { id: mistakes[0].id }, data: { coachingState: { version: 2, phase: 'practice', messages: [] } } })
    variantsMode = true
    const training = await fetch(`${base}/student/wrong-questions/${mistakes[0].id}/coaching/practice`, { method: 'POST', headers: { Authorization: `Bearer ${token(userIds[0])}` } })
    assert.equal(training.status, 201, await training.clone().text())
    assert.doesNotMatch(variantRequest, /手动标签|同名知识点/, 'pending private labels must not influence the external variant prompt')
    assert.match(variantRequest, /完全平方公式/, 'the original recognition context remains separate from editable annotations')
    const generated = await prisma.question.findMany({ where: { createdById: userIds[0], sourceRef: `wrong-question:${mistakes[0].id}` }, select: { content: true } })
    assert.equal(generated.length, 5)
    for (const item of generated) assert.deepEqual((item.content as any).knowledgePoints, ['完全平方公式'], 'variant metadata retains only its existing learning context')
    const afterTraining = await (await send(userIds[0], mistakes[0].id)).json() as any
    assert.equal(afterTraining.revision, 5, 'generating practice must preserve the private tag revision')
    assert.deepEqual(afterTraining.labels, ['手动标签', '同名知识点'])
    variantsMode = false
    const notebook = await prisma.studentWrongQuestionNotebook.create({ data: { userId: userIds[0], name: '数学' } })
    const batch = await prisma.photoStudyBatch.create({ data: { userId: userIds[0], mode: 'collect', targetNotebookId: notebook.id } })
    const page = await prisma.photoStudyPage.create({ data: { batchId: batch.id, uploadKey: 'thumbnail-fixture', width: 2400, height: 1200, order: 0, ...sourceImageData('image/png', originalBytes) } })
    const candidate = await prisma.photoStudyCandidate.create({ data: { batchId: batch.id, status: 'ready', regions: [{ pageId: page.id, rect: { x: 0, y: 0, width: 1200, height: 1200 } }], card: { title: `独立拍题样例：${question.title}`, subject: subjectName, knowledgePoints: ['因式分解'], type: 'short_answer', difficulty: 2, options: [], correctAnswer: '(x-3)²', analysis: '完全平方', userAnswer: '', variants: [] }, solution: { answer: '(x-3)²', explanation: '完全平方' } } })
    const collected = await fetch(`${base}/student/photo-study/batches/${batch.id}/collect`, { method: 'POST', headers: { Authorization: `Bearer ${token(userIds[0])}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedBatchRevision: batch.revision, targetNotebookId: notebook.id, candidates: [{ id: candidate.id, expectedRevision: candidate.revision }], requestId: 'tags-collect-test' }) })
    assert.equal(collected.status, 200, await collected.clone().text())
    const collectedItems = await collected.json() as any[]
    assert.ok(collectedItems[0].wrongQuestionId, JSON.stringify(collectedItems))
    const autoTags = await (await send(userIds[0], collectedItems[0].wrongQuestionId)).json() as any
    assert.deepEqual(autoTags.labels, ['因式分解'])
    assert.equal(autoTags.status, 'pending', 'AI labels are saved without matching the knowledge catalog')
    assert.equal(aiCalls, callsBeforeForbidden + 1)
    const cropThumbnail = await fetch(`${base}/student/wrong-questions/${collectedItems[0].wrongQuestionId}/thumbnail`, { headers: imageHeaders })
    assert.equal(cropThumbnail.status, 200)
    const cropDimensions = await sharp(Buffer.from(await cropThumbnail.arrayBuffer())).metadata()
    assert.equal(cropDimensions.width, 480)
    assert.equal(cropDimensions.height, 480, 'photo-study preview uses the selected square crop, not the whole page')
    const uploadImage = async (requestId: string) => {
      const form = new FormData()
      form.set('file', new Blob([new Uint8Array(originalBytes)], { type: 'image/png' }), 'question.png')
      form.set('mode', 'conversation'); form.set('requestId', requestId); form.set('userAnswer', '')
      const response = await fetch(`${base}/student/wrong-question-uploads`, { method: 'POST', headers: imageHeaders, body: form })
      assert.equal(response.status, 201, await response.clone().text())
      return (await response.json() as any).wrongQuestionId as number
    }
    let releaseRecognition!: () => void
    aiChoice = true
    onAiRequest = () => new Promise<void>(resolve => { releaseRecognition = resolve })
    const uploadedId = await uploadImage('automatic-tags-upload')
    // Saving a photo must finish even while its provider response is still pending.
    while (!releaseRecognition) await new Promise(resolve => setTimeout(resolve, 10))
    onAiRequest = undefined
    releaseRecognition()
    const waitForTags = async (id: number) => {
      for (let attempt = 0; attempt < 100; attempt++) {
        const tags = await (await send(userIds[0], id)).json() as any
        if (tags.revision > 0) return
        await new Promise(resolve => setTimeout(resolve, 20))
      }
      assert.fail('background recognition did not finish')
    }
    await waitForTags(uploadedId)
    assert.deepEqual((await (await send(userIds[0], uploadedId)).json() as any).labels, ['因式分解'], 'image-only upload saves AI labels without entering coaching')
    const refreshed = await (await fetch(`${base}/student/wrong-questions`, { headers: imageHeaders })).json() as any[]
    assert.equal(refreshed.find(item => item.id === uploadedId).title, '分解 x² − 6x + 9')
    assert.equal(refreshed.find(item => item.id === uploadedId).subject, null, 'synthetic non-fixed subject labels remain unclassified; recognition must not invent a school subject')
    assert.equal(refreshed.find(item => item.id === uploadedId).questionType, 'short_answer', 'private AI recognition must not replace the authoritative answer type')
    assert.deepEqual(refreshed.find(item => item.id === uploadedId).options, [], 'private AI options must not become correction controls')
    aiChoice = false
    assert.equal((await send(userIds[0], uploadedId, 'PATCH', { expectedRevision: 1, labels: ['用户确认标签'] })).status, 200)
    assert.equal(await uploadImage('automatic-tags-upload'), uploadedId)
    assert.deepEqual((await (await send(userIds[0], uploadedId)).json() as any).labels, ['用户确认标签'], 'upload replay cannot overwrite manual annotations')
    aiFailure = true
    const failedId = await uploadImage('failed-tags-upload')
    await app.get(StudentUploadedWrongQuestionService).collectKnowledgeTags()
    assert.equal((await (await send(userIds[0], failedId)).json() as any).status, 'missing')
    assert.equal((await fetch(`${base}/student/wrong-questions/${failedId}/source-image`, { headers: imageHeaders })).status, 200, 'model failure never loses the uploaded evidence')
    aiFailure = false
    aiLabels = [' AI新知识点 ', 'AI新知识点', '公式', '代数', '第四个']
    assert.equal((await recognize(userIds[0], failedId, 0)).status, 201)
    assert.deepEqual((await (await send(userIds[0], failedId)).json() as any).labels, ['AI新知识点', '公式', '代数'], 'retry accepts novel AI labels, deduplicated and limited to three')
    const retryBook = await (await fetch(`${base}/student/wrong-questions`, { headers: imageHeaders })).json() as any[]
    assert.equal(retryBook.find(item => item.id === failedId).subject, null, 'recognition retry keeps a non-fixed subject unclassified')
    assert.equal(retryBook.find(item => item.id === uploadedId).subject, null, 'manual knowledge tag edits cannot invent a fixed subject')
    aiLabels = ['待确认']
    fixedSubject = true
    const uncertainId = await uploadImage('uncertain-tags-upload')
    await app.get(StudentUploadedWrongQuestionService).collectKnowledgeTags()
    assert.equal((await (await send(userIds[0], uncertainId)).json() as any).status, 'missing', 'uncertainty placeholders are not knowledge labels')
    const readBook = async () => (await fetch(`${base}/student/wrong-questions`, { headers: imageHeaders })).json() as Promise<any[]>
    for (let read = 0; read < 2; read++) {
      const book = await readBook()
      const uploaded = book.find(item => item.id === uncertainId)

      assert.equal(uploaded.title, '分解 x² − 6x + 9', '#680 preserves the valid stem even without reliable knowledge tags')
      assert.equal(uploaded.subject, '数学')
      assert.equal(uploaded.knowledgePointStatus, 'missing')
      assert.deepEqual(uploaded.knowledgePoints, [])
      assert.equal(uploaded.hasSourceImage, true)
    }
    assert.equal(await uploadImage('uncertain-tags-upload'), uncertainId)

    const stored = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: uncertainId }, include: { question: { include: { knowledgePoints: true } } } })
    assert.equal(stored.question.title, '上传的原题（请查看图片）', 'preview must not rewrite the question in the bank')
    assert.equal(stored.question.reviewStatus, 'pending_review')
    assert.deepEqual(stored.question.knowledgePoints, [])
    assert.equal((stored.uploadCoachCard as any).knowledgeTagRecognition, 'failed')
    await saveUploadedCoachCard(prisma, { id: uncertainId, userId: userIds[0] }, { title: stored.question.title, type: 'short_answer' })
    assert.equal((await readBook()).find(item => item.id === uncertainId).title, '分解 x² − 6x + 9', 'legacy practice saving the placeholder must not hide the preview')
    aiLabels = ['因式分解']
    for (const [revision, title] of ['无法辨认。', stored.question.title].entries()) {
      recognizedTitle = title
      assert.equal((await recognize(userIds[0], uncertainId, revision)).status, 201)
      assert.equal((await readBook()).find(item => item.id === uncertainId).title, '分解 x² − 6x + 9', 'tag recognition with an unreadable title must preserve usable text')
    }
    aiLabels = ['待确认']
    for (const [requestId, title] of [['missing-stem-upload-680', ''], ['placeholder-stem-upload-680', '无法辨认。']]) {
      recognizedTitle = title
      const missingId = await uploadImage(requestId)
      await app.get(StudentUploadedWrongQuestionService).collectKnowledgeTags()
      assert.equal((await readBook()).find(item => item.id === missingId).title, stored.question.title)
    }
    recognizedTitle = '分解 x² − 6x + 9'
    let finishLate!: () => void
    const modelReached = new Promise<void>(resolve => {
      onAiRequest = () => new Promise<void>(release => { finishLate = release; resolve() })
    })
    const editedId = await uploadImage('manual-edit-while-recognizing-680')
    await modelReached
    onAiRequest = undefined
    try {
      assert.equal((await send(userIds[0], editedId, 'PATCH', { expectedRevision: 0, labels: ['手工标签'] })).status, 200)
    } finally { finishLate() }
    await app.get(StudentUploadedWrongQuestionService).collectKnowledgeTags()
    const edited = (await readBook()).find(item => item.id === editedId)
    assert.deepEqual(edited.knowledgePoints, ['手工标签'])
    assert.equal(edited.title, stored.question.title, 'late recognition cannot change a manually edited row')
    fixedSubject = false
    await prisma.wrongQuestion.update({ where: { id: uncertainId }, data: { uploadCoachCard: { knowledgePoints: ['待确认'] } } })
    const backfill = (apply: boolean) => backfillWrongQuestionAiTags(prisma, app.get(StudentUploadedWrongQuestionService), userIds[0], [uncertainId, uploadedId], apply)
    aiLabels = ['因式分解']
    await backfill(false)
    assert.equal((await (await send(userIds[0], uncertainId)).json() as any).revision, 0, 'backfill defaults to preview without model calls or writes')
    await backfill(true)
    assert.deepEqual((await (await send(userIds[0], uncertainId)).json() as any).labels, ['因式分解'])
    await backfill(true)
    assert.equal((await (await send(userIds[0], uncertainId)).json() as any).revision, 1, 'backfill replays skip already annotated questions')
    assert.deepEqual((await (await send(userIds[0], uploadedId)).json() as any).labels, ['用户确认标签'])
    await assert.rejects(backfillWrongQuestionAiTags(prisma, app.get(StudentUploadedWrongQuestionService), userIds[1], [uploadedId], true), /does not belong/)
    await assert.rejects(backfillWrongQuestionAiTags(prisma, app.get(StudentUploadedWrongQuestionService), userIds[0], Array.from({ length: 11 }, (_, index) => index + 1)), /1–10/)
    await prisma.wrongQuestion.update({ where: { id: uncertainId }, data: { uploadCoachCard: { knowledgeTags: { revision: 1, labels: ['待确认'], status: 'pending' } } } })
    assert.equal((await backfill(true))[0].status, 'needs-confirmation', 'legacy revisions with unknown provenance are reported, not overwritten')
    assert.deepEqual((await (await send(userIds[0], uncertainId)).json() as any).labels, ['待确认'])
    if (process.env.KNOWLEDGE_UI_BASE && process.env.CHROME_EXECUTABLE_PATH) {
      const result = await promisify(execFile)(process.execPath, [resolve(__dirname, '../../frontend/test/wrongbook-knowledge-tags.live.browser.mjs')], { env: { ...process.env, KNOWLEDGE_API_BASE: base, KNOWLEDGE_TEST_TOKEN: token(userIds[0]), KNOWLEDGE_WRONG_ID: String(mistakes[0].id) }, timeout: 60000 })
      console.log(result.stdout.trim())
      assert.deepEqual((await (await send(userIds[0], mistakes[0].id)).json() as any).labels, ['浏览器保存标签'])
    }
  } finally {
    await app.close()
    if (modelId) await prisma.aiModel.delete({ where: { id: modelId } })
    await prisma.photoStudyReceipt.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.photoStudyCandidate.deleteMany({ where: { batch: { userId: { in: userIds } } } })
    await prisma.photoStudyPage.deleteMany({ where: { batch: { userId: { in: userIds } } } })
    await prisma.photoStudyBatch.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.studentUploadedWrongQuestionTrainingSet.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.studentWrongQuestionSourceImage.deleteMany({ where: { wrongQuestion: { userId: { in: userIds } } } })
    await prisma.wrongQuestion.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.studentWrongQuestionNotebook.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.studentWrongQuestionNotebookBootstrap.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.questionOption.deleteMany({ where: { question: { createdById: { in: userIds } } } })
    await prisma.question.deleteMany({ where: { createdById: { in: userIds } } })
    await prisma.questionBank.deleteMany({ where: { createdById: { in: userIds } } })
    if (courseId) { await prisma.knowledgePoint.deleteMany({ where: { chapter: { courseId } } }); await prisma.chapter.deleteMany({ where: { courseId } }); await prisma.course.delete({ where: { id: courseId } }) }
    if (subjectId) await prisma.subject.delete({ where: { id: subjectId } })
    if (gradeId) await prisma.grade.delete({ where: { id: gradeId } })
    await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.user.deleteMany({ where: { id: { in: userIds } } })
    await prisma.$disconnect()
    if (previous === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previous
  }
})
