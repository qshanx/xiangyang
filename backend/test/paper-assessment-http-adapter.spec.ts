import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentPaperAssessmentController } from '../src/student/student-paper-assessment.controller'
import { TeacherPaperAssessmentController } from '../src/teacher/teacher-paper-assessment.controller'
import { throwLearningCoreHttpException } from '../src/common/learning-core-http'
import type { LearningProjection, LearningUnit } from '../src/learning-core/public/v1'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'
import type { ReviewedWholePaperHandler } from '../src/learning-core/implementation/reviewed-whole-paper-handler'
import type { ReviewedWholePaperAuthorizedReader } from '../src/learning-core/implementation/reviewed-whole-paper-authorized-reader'

const request = { user: { id: 8, roles: ['student'] }, headers: { 'x-request-id': 'paper-http', 'idempotency-key': 'paper-http-key', 'x-correlation-id': 'paper-cycle' } }
const preparation = { attemptRef: 'paper-assessment:11', learnerRef: 'student:8', unitRef: 'lesson:41', source: 'student_self_upload' as const, authorizationScope: 'self' as const, ocr: { status: 'failed' as const, candidates: [], confirmationRequired: true } }
const studentAssetIngress = { receive: async () => ({ receipt: 'ingress-receipt-x.json' }), discard: async () => undefined }
const studentPaperAssets = { stagePaperIntake: async () => ({ assetRef: '11111111-1111-1111-1111-111111111111' }) }

test('whole-paper batch result rejection maps to the stable HTTP conflict code', () => {
  assert.throws(
    () => throwLearningCoreHttpException(new LearningCoreError('unsupported_assessment_kind', 'unsupported')),
    (error: any) => error?.getStatus?.() === 409 && error?.getResponse?.().code === 'unsupported_assessment_kind',
  )
})

test('student upload adapter maps an authenticated file to the single paper-assessment public command', async () => {
  let received: any
  const controller = new StudentPaperAssessmentController({ execute: async command => { received = command; return preparation }, async *stream() {} } as unknown as LearningUnit, studentAssetIngress as any, studentPaperAssets as any)
  const headers: Record<string, string> = {}
  assert.deepEqual(await controller.upload(41, { filename: 'stored.png', originalname: '试卷.png', mimetype: 'image/png', buffer: Buffer.from('paper') } as any, request, { setHeader: (name, value) => { headers[name] = value } }), preparation)
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual(received, {
    type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', unitRef: 'lesson:41',
    upload: { assetRef: '11111111-1111-1111-1111-111111111111' }, source: 'student_self_upload',
    context: { requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received.context.occurredAt },
  })
})

test('student OCR read adapter uses the authenticated owner and marks the response private no-store', async () => {
  let received: any
  const projection = {
    view: 'paper_assessment' as const, attemptRef: 'paper-assessment:11', unitRef: 'lesson:41', state: 'review_required' as const,
    candidates: [{ candidateRef: 'ocr-candidate:1', text: '题目', clarity: 'needs_review' as const, suggestions: [] }],
  }
  const controller = new StudentPaperAssessmentController({ read: async query => { received = query; return projection }, execute: async () => preparation, async *stream() {} } as unknown as LearningUnit, studentAssetIngress as any, studentPaperAssets as any)
  const headers: Record<string, string> = {}
  assert.deepEqual(await controller.read(11, request, { setHeader: (name, value) => { headers[name] = value } }), projection)
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual(received, {
    view: 'paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: 'paper-assessment:11',
    context: { requestId: 'paper-http', correlationId: 'paper-cycle', occurredAt: received.context.occurredAt },
  })
})

test('teacher adapter only uses owner-authorized opaque attempt/candidate commands and requires the server-bound active teacher role', async () => {
  const received: any[] = []
  const projection = { view: 'paper_assessment' as const, attemptRef: 'paper-assessment:11', unitRef: 'lesson:41', candidateVersion: 1, state: 'review_required' as const, candidates: [] }
  const controller = new TeacherPaperAssessmentController({
    read: async query => { received.push(query); return projection },
    execute: async command => {
      received.push(command)
      return command.type === 'confirm_reviewed_paper_assessment'
        ? {
            attemptRef: 'paper-assessment:11', score: 100, operatorRef: 'teacher:7', confirmedByRef: 'teacher:7',
            assessment: { items: [{ questionRef: 'question:1', correct: true, correctAnswer: 'A' }] },
            wrongQuestionRefs: ['wrong-question:1'], evidenceRefs: ['evidence:1'],
          } as any
        : { attemptRef: 'paper-assessment:11' } as any
    },
    async *stream() {},
  } as unknown as LearningUnit, { confirmPublication: async () => { throw new Error('unexpected whole-paper confirmation') } } as unknown as ReviewedWholePaperHandler, {} as LearningProjection, {} as ReviewedWholePaperAuthorizedReader)
  const teacherRequest = { user: { id: 7, roles: [], activeRole: 'teacher' }, headers: request.headers }
  const headers: Record<string, string> = {}
  assert.deepEqual(await controller.read(11, teacherRequest, { setHeader: (name, value) => { headers[name] = value } }), projection)
  assert.deepEqual(received[0], {
    view: 'paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, attemptRef: 'paper-assessment:11',
    context: { requestId: 'paper-http', correlationId: 'paper-cycle', occurredAt: received[0].context.occurredAt },
  })
  assert.equal(headers['Cache-Control'], 'private, no-store')
  await controller.selectReviewed(11, {
    choices: [{ candidateRef: 'ocr-candidate:1', suggestionRef: 'paper-question-suggestion:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', answer: 'A' }],
  }, teacherRequest, { setHeader: (name, value) => { headers[name] = value } })
  assert.deepEqual(received[1], {
    type: 'select_reviewed_paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, attemptRef: 'paper-assessment:11',
    choices: [{ candidateRef: 'ocr-candidate:1', suggestionRef: 'paper-question-suggestion:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', answer: 'A' }],
    context: { requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received[1].context.occurredAt },
  })
  await controller.reviewCandidate(11, 'ocr-candidate:1', {
    expectedCandidateVersion: 1, text: '核对后的题面', answer: 'A',
  }, teacherRequest, { setHeader: (name, value) => { headers[name] = value } })
  assert.deepEqual(received[2], {
    type: 'review_paper_assessment_candidate', actor: { actorId: 'teacher:7', role: 'teacher' }, attemptRef: 'paper-assessment:11',
    candidateRef: 'ocr-candidate:1', expectedCandidateVersion: 1, text: '核对后的题面', answer: 'A',
    context: { requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received[2].context.occurredAt },
  })
  const confirmation = await controller.confirmReviewed(11, teacherRequest, { setHeader: (name, value) => { headers[name] = value } })
  assert.deepEqual(received[3], {
    type: 'confirm_reviewed_paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, attemptRef: 'paper-assessment:11',
    context: { requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received[3].context.occurredAt },
  })
  assert.deepEqual(confirmation, { attemptRef: 'paper-assessment:11', state: 'confirmed', nextAction: 'view_learning_insight' })
  assert.equal(JSON.stringify(confirmation).match(/score|question|answer|wrong|evidence|operator|confirmedBy/i), null)
  assert.equal(JSON.stringify(received).match(/question(Id|Ref)|correctAnswer/), null)
  await controller.upload(8, 41, { filename: 'teacher-paper.png', originalname: '试卷.png', mimetype: 'image/png', buffer: Buffer.from('paper') } as any, { classId: '3' }, teacherRequest)
  assert.deepEqual(received[4], {
    type: 'prepare_paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, learnerRef: 'student:8', unitRef: 'lesson:41',
    upload: { storageKey: 'teacher-paper.png', fileName: '试卷.png', mimeType: 'image/png', contentHash: '382635c9325bf3273d195ff1b8a44e5b11afd7d97addeb8863ea35feb98c1a07' },
    source: 'teacher_collected_upload', teacherScope: { classRef: 'class:3' },
    context: { requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received[4].context.occurredAt },
  })
  await assert.rejects(
    () => controller.upload(8, 41, { filename: 'teacher-paper.png', originalname: '试卷.png', mimetype: 'image/png', buffer: Buffer.from('paper') } as any, { classId: '03' }, teacherRequest),
    { message: '教师试卷班级范围无效' },
  )
  await assert.rejects(() => controller.confirmReviewed(11, { user: { id: 7, roles: ['teacher'], activeRole: 'student' }, headers: {} }, { setHeader() {} }), { message: '仅当前教师身份可代收或确认试卷' })
})

test('teacher batch-result adapter validates a UUID ref and uses only the public availability projection', async () => {
  let received: any
  let calls = 0
  const batchRef = '123e4567-e89b-42d3-a456-426614174000'
  const projection = {
    view: 'teacher_paper_batch_result' as const,
    batchRef: `paper-assessment-batch:${batchRef}`,
    stateVersion: 4,
    fixedItemCount: 3,
    availability: {
      finalizedItemCount: 1,
      unconfirmedItemCount: 1,
      failedItemCount: 0,
      abandonedItemCount: 0,
      expiredItemCount: 0,
      redactedItemCount: 1,
    },
  }
  const controller = new TeacherPaperAssessmentController(
    { async *stream() {} } as unknown as LearningUnit,
    {} as ReviewedWholePaperHandler,
    { read: async query => { calls += 1; received = query; return projection } } as unknown as LearningProjection,
    {} as ReviewedWholePaperAuthorizedReader,
  )
  const teacherRequest = { user: { id: 7, roles: [], activeRole: 'teacher' }, headers: request.headers }
  const headers: Record<string, string> = {}
  assert.deepEqual(await controller.readBatchResults(batchRef, {}, teacherRequest, { setHeader: (name, value) => { headers[name] = value } }), projection)
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual(received, {
    view: 'teacher_paper_batch_result', actor: { actorId: 'teacher:7', role: 'teacher' }, batchRef: `paper-assessment-batch:${batchRef}`,
    context: { requestId: 'paper-http', correlationId: 'paper-cycle', occurredAt: received.context.occurredAt },
  })
  assert.equal(JSON.stringify(projection).match(/learner|attempt|evidence|answer|ocr|grant|asset/i), null)
  await assert.rejects(
    () => controller.readBatchResults('not-a-uuid', {}, teacherRequest, { setHeader() {} }),
    { message: '试卷批次引用无效' },
  )
  await assert.rejects(
    () => controller.readBatchResults(batchRef, { cursor: 'forbidden' }, teacherRequest, { setHeader() {} }),
    { message: '试卷批次结果查询参数无效' },
  )
  await assert.rejects(
    () => controller.readBatchResults(batchRef, {}, { user: { id: 7, roles: ['teacher'], activeRole: 'student' }, headers: {} }, { setHeader() {} }),
    { message: '仅当前教师身份可代收或确认试卷' },
  )
  assert.equal(calls, 1)
})

test('teacher whole-paper batch creation adapter accepts only opaque refs and forwards the required idempotency context', async (t) => {
  const previousMode = process.env.TEACHER_WHOLE_PAPER_BATCH_MODE
  const previousActivation = process.env.TEACHER_WHOLE_PAPER_BATCH_ACTIVATED_AT
  process.env.TEACHER_WHOLE_PAPER_BATCH_MODE = 'enabled'
  process.env.TEACHER_WHOLE_PAPER_BATCH_ACTIVATED_AT = '2026-01-01T00:00:00.000Z'
  t.after(() => {
    if (previousMode === undefined) delete process.env.TEACHER_WHOLE_PAPER_BATCH_MODE; else process.env.TEACHER_WHOLE_PAPER_BATCH_MODE = previousMode
    if (previousActivation === undefined) delete process.env.TEACHER_WHOLE_PAPER_BATCH_ACTIVATED_AT; else process.env.TEACHER_WHOLE_PAPER_BATCH_ACTIVATED_AT = previousActivation
  })
  let received: any
  const batch = {
    batchRef: 'paper-assessment-batch:123e4567-e89b-42d3-a456-426614174000', stateVersion: 1,
    items: [
      { itemRef: 'paper-assessment-batch-item:123e4567-e89b-42d3-a456-426614174001', learnerRef: 'student:10', phase: 'awaiting_grant' },
      { itemRef: 'paper-assessment-batch-item:123e4567-e89b-42d3-a456-426614174002', learnerRef: 'student:11', phase: 'awaiting_grant' },
    ],
  }
  const controller = new TeacherPaperAssessmentController(
    { async *stream() {} } as unknown as LearningUnit, {} as ReviewedWholePaperHandler, {} as LearningProjection, {} as ReviewedWholePaperAuthorizedReader,
    { create: async (command: unknown) => { received = command; return { batch, replayed: false } } } as any,
  )
  const headers: Record<string, string> = {}
  const teacherRequest = { user: { id: 7, roles: [], activeRole: 'teacher' }, headers: request.headers }
  const result = await controller.createWholePaperBatch({
    classRef: 'class:8', courseRef: 'course:9', bindingRef: 'course-content-binding:123e4567-e89b-42d3-a456-426614174003', learnerRefs: ['student:10', 'student:11'],
  }, teacherRequest, { setHeader: (name, value) => { headers[name] = value } })
  assert.deepEqual((received as any).actor, { actorId: 'teacher:7', role: 'teacher' })
  assert.equal((received as any).classRef, 'class:8')
  assert.equal((received as any).courseRef, 'course:9')
  assert.deepEqual((received as any).learnerRefs, ['student:10', 'student:11'])
  assert.equal((received as any).context.idempotencyKey, 'paper-http-key')
  assert.equal((result as any).batchRef, batch.batchRef)
  assert.equal((result as any).total, 2)
  assert.equal((result as any).items[0].uploaded, false)
  assert.equal(headers['Cache-Control'], 'private, no-store')
  await assert.rejects(
    () => controller.createWholePaperBatch({ classRef: 'class:8', courseRef: 'course:9', bindingRef: 'course-content-binding:123e4567-e89b-42d3-a456-426614174003', learnerRefs: ['student:10'] }, teacherRequest, { setHeader() {} }),
    { message: '整卷试卷批次创建参数无效' },
  )
})

test('teacher whole-paper confirmation adapter only submits the trusted actor, opaque UUID CAS fence, and command context', async () => {
  const received: any[] = []
  let calls = 0
  const confirmation = { attemptRef: 'reviewed-whole-paper:123e4567-e89b-12d3-a456-426614174000', receiptRef: 'reviewed-whole-paper-publication:1', state: 'confirmed' as const, replayed: false }
  const controller = new TeacherPaperAssessmentController(
    { async *stream() {} } as unknown as LearningUnit,
    { confirmPublication: async command => { calls += 1; received.push(command); return confirmation } } as unknown as ReviewedWholePaperHandler,
    {} as LearningProjection,
    { read: async command => { received.push(command); return {} } } as unknown as ReviewedWholePaperAuthorizedReader,
  )
  const teacherRequest = { user: { id: 7, roles: [], activeRole: 'teacher' }, headers: request.headers }
  const headers: Record<string, string> = {}
  assert.deepEqual(await controller.confirmWholePaper('123e4567-e89b-12d3-a456-426614174000', {
    expectedAttemptVersion: 4,
    expectedRevision: 2,
  }, teacherRequest, { setHeader: (name, value) => { headers[name] = value } }), confirmation)
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual(received[0], {
    actor: { actorId: 'teacher:7', role: 'teacher' },
    attemptRef: 'reviewed-whole-paper:123e4567-e89b-12d3-a456-426614174000',
    context: { requestId: 'paper-http', correlationId: 'paper-cycle', occurredAt: received[0].context.occurredAt },
  })
  assert.deepEqual(received[1], {
    actor: { actorId: 'teacher:7', role: 'teacher' },
    attemptRef: 'reviewed-whole-paper:123e4567-e89b-12d3-a456-426614174000',
    expectedAttemptVersion: 4,
    expectedRevision: 2,
    context: {
      requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received[1].context.occurredAt,
    },
  })
  await assert.rejects(
    () => controller.confirmWholePaper('not-a-uuid', { expectedAttemptVersion: 4, expectedRevision: 2 }, teacherRequest, { setHeader() {} }),
    { message: '整卷批改引用无效' },
  )
  await assert.rejects(
    () => controller.confirmWholePaper('123e4567-e89b-12d3-a456-426614174000', { expectedAttemptVersion: 4, expectedRevision: 2, score: 100 }, teacherRequest, { setHeader() {} }),
    { message: '整卷确认参数无效' },
  )
  for (const headers of [{}, { 'idempotency-key': '' }, { 'idempotency-key': 'x'.repeat(101) }]) {
    await assert.rejects(
      () => controller.confirmWholePaper('123e4567-e89b-12d3-a456-426614174000', { expectedAttemptVersion: 4, expectedRevision: 2 }, { ...teacherRequest, headers }, { setHeader() {} }),
      { message: '必须提供有效的 Idempotency-Key' },
    )
  }
  assert.equal(calls, 1)
  assert.equal(received.length, 2)
})

test('teacher whole-paper abandonment rechecks the current authorized draft and only forwards an opaque CAS fence', async () => {
  const calls: unknown[] = []
  const controller = new TeacherPaperAssessmentController(
    { async *stream() {} } as unknown as LearningUnit,
    { abandon: async command => { calls.push(command); return { attemptRef: command.attemptRef, state: 'abandoned', attemptVersion: 5 } } } as unknown as ReviewedWholePaperHandler,
    {} as LearningProjection,
    { read: async command => { calls.push(command); return {} } } as unknown as ReviewedWholePaperAuthorizedReader,
  )
  const teacherRequest = { user: { id: 7, roles: [], activeRole: 'teacher' }, headers: request.headers }
  const headers: Record<string, string> = {}
  assert.deepEqual(await controller.abandonWholePaper('123e4567-e89b-12d3-a456-426614174000', { expectedAttemptVersion: 4 }, teacherRequest, { setHeader: (name, value) => { headers[name] = value } }), {
    attemptRef: 'reviewed-whole-paper:123e4567-e89b-12d3-a456-426614174000', state: 'abandoned', attemptVersion: 5,
  })
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual(calls[0], {
    actor: { actorId: 'teacher:7', role: 'teacher' }, attemptRef: 'reviewed-whole-paper:123e4567-e89b-12d3-a456-426614174000',
    context: { requestId: 'paper-http', correlationId: 'paper-cycle', occurredAt: (calls[0] as any).context.occurredAt },
  })
  assert.deepEqual(calls[1], {
    actor: { actorId: 'teacher:7', role: 'teacher' }, attemptRef: 'reviewed-whole-paper:123e4567-e89b-12d3-a456-426614174000', expectedAttemptVersion: 4,
  })
  await assert.rejects(
    () => controller.abandonWholePaper('123e4567-e89b-12d3-a456-426614174000', { expectedAttemptVersion: 4, score: 0 }, teacherRequest, { setHeader() {} }),
    { message: '整卷放弃参数无效' },
  )
})

test('teacher whole-paper draft adapter reads only the owner-authorized safe projection and rejects revoked access', async () => {
  let received: any
  let calls = 0
  const projection = {
    view: 'teacher_whole_paper_draft' as const,
    attemptRef: 'reviewed-whole-paper:123e4567-e89b-12d3-a456-426614174000',
    state: 'review_required' as const,
    attemptVersion: 4,
    activeRevision: 0,
    pageBlocks: [{ blockRef: 'reviewed-whole-paper-block:abc', pageNumber: 1, text: '第 1 页待核对文本' }],
    items: [],
  }
  const reader = {
    readDraftProjection: async (query: unknown) => { calls += 1; received = query; return projection },
  } as unknown as ReviewedWholePaperAuthorizedReader
  const controller = new TeacherPaperAssessmentController(
    { async *stream() {} } as unknown as LearningUnit,
    {} as ReviewedWholePaperHandler,
    {} as LearningProjection,
    reader,
  )
  const teacherRequest = { user: { id: 7, roles: [], activeRole: 'teacher' }, headers: request.headers }
  const headers: Record<string, string> = {}
  assert.deepEqual(await controller.readWholePaper('123e4567-e89b-12d3-a456-426614174000', teacherRequest, { setHeader: (name, value) => { headers[name] = value } }), projection)
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual(received, {
    actor: { actorId: 'teacher:7', role: 'teacher' },
    attemptRef: 'reviewed-whole-paper:123e4567-e89b-12d3-a456-426614174000',
    context: { requestId: 'paper-http', correlationId: 'paper-cycle', occurredAt: received.context.occurredAt },
  })
  assert.equal(JSON.stringify(projection).match(/owner|learner|class|course|binding|asset|hash|ocrGeneration|snapshot/i), null)

  ;(reader as any).readDraftProjection = async () => { calls += 1; throw new LearningCoreError('access_revoked', '整卷批改当前授权已失效') }
  await assert.rejects(
    () => controller.readWholePaper('123e4567-e89b-12d3-a456-426614174000', teacherRequest, { setHeader() {} }),
    (error: any) => error?.getStatus?.() === 403 && error?.getResponse?.().code === 'access_revoked',
  )
  assert.equal(calls, 2)
})

test('student reviewed routes submit only opaque candidate suggestions and use private no-store responses', async () => {
  const received: any[] = []
  const controller = new StudentPaperAssessmentController({ execute: async command => { received.push(command); return { attemptRef: 'paper-assessment:11' } as any }, async *stream() {} } as unknown as LearningUnit, studentAssetIngress as any, studentPaperAssets as any)
  const selectionHeaders: Record<string, string> = {}
  await controller.selectReviewed(11, {
    choices: [{ candidateRef: 'ocr-candidate:1', suggestionRef: 'paper-question-suggestion:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', answer: 'A' }, { candidateRef: 'ocr-candidate:2', suggestionRef: 'paper-question-suggestion:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', answer: 'B' }, { candidateRef: 'ocr-candidate:3', suggestionRef: 'paper-question-suggestion:cccccccccccccccccccccccccccccccccccccccc', answer: 'C' }],
  }, request, { setHeader: (name, value) => { selectionHeaders[name] = value } })
  assert.equal(selectionHeaders['Cache-Control'], 'private, no-store')
  assert.deepEqual(received[0], {
    type: 'select_reviewed_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: 'paper-assessment:11',
    choices: [{ candidateRef: 'ocr-candidate:1', suggestionRef: 'paper-question-suggestion:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', answer: 'A' }, { candidateRef: 'ocr-candidate:2', suggestionRef: 'paper-question-suggestion:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', answer: 'B' }, { candidateRef: 'ocr-candidate:3', suggestionRef: 'paper-question-suggestion:cccccccccccccccccccccccccccccccccccccccc', answer: 'C' }],
    context: { requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received[0].context.occurredAt },
  })
  const confirmationHeaders: Record<string, string> = {}
  await controller.confirmReviewed(11, request, { setHeader: (name, value) => { confirmationHeaders[name] = value } })
  assert.equal(confirmationHeaders['Cache-Control'], 'private, no-store')
  assert.deepEqual(received[1], {
    type: 'confirm_reviewed_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: 'paper-assessment:11',
    context: { requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received[1].context.occurredAt },
  })
  assert.equal(JSON.stringify(received).includes('questionId'), false)
  await assert.rejects(
    () => controller.selectReviewed(11, { choices: [] }, { ...request, headers: { 'x-request-id': 'missing-key' } }, { setHeader() {} }),
    { message: '必须提供有效的 Idempotency-Key' },
  )
})

test('student candidate-review adapter submits only an opaque candidate ref with CAS version', async () => {
  let received: any
  const controller = new StudentPaperAssessmentController({ execute: async command => { received = command; return { attemptRef: 'paper-assessment:11', candidateRef: 'ocr-candidate:1', candidateVersion: 2, selectionInvalidated: false } as any }, async *stream() {} } as unknown as LearningUnit, studentAssetIngress as any, studentPaperAssets as any)
  const headers: Record<string, string> = {}
  await controller.reviewCandidate(11, 'ocr-candidate:1', {
    expectedCandidateVersion: 1, text: '核对后的题面', options: [{ label: 'A', content: '甲' }, { label: 'B', content: '乙' }], answer: 'A',
  }, request, { setHeader: (name, value) => { headers[name] = value } })
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual(received, {
    type: 'review_paper_assessment_candidate', actor: { actorId: 'student:8', role: 'student' }, attemptRef: 'paper-assessment:11', candidateRef: 'ocr-candidate:1',
    expectedCandidateVersion: 1, text: '核对后的题面', options: [{ label: 'A', content: '甲' }, { label: 'B', content: '乙' }], answer: 'A',
    context: { requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received.context.occurredAt },
  })
  assert.equal(JSON.stringify(received).match(/question(Id|Ref)|correctAnswer/), null)
})
