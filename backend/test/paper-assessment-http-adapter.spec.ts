import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentPaperAssessmentController } from '../src/student/student-paper-assessment.controller'
import { TeacherPaperAssessmentController } from '../src/teacher/teacher-paper-assessment.controller'
import type { LearningUnit } from '../src/learning-core/public/v1'

const request = { user: { id: 8, roles: ['student'] }, headers: { 'x-request-id': 'paper-http', 'idempotency-key': 'paper-http-key', 'x-correlation-id': 'paper-cycle' } }
const preparation = { attemptRef: 'paper-assessment:11', learnerRef: 'student:8', unitRef: 'lesson:41', source: 'student_self_upload' as const, authorizationScope: 'self' as const, ocr: { status: 'failed' as const, candidates: [], confirmationRequired: true } }

test('student upload adapter maps an authenticated file to the single paper-assessment public command', async () => {
  let received: any
  const controller = new StudentPaperAssessmentController({ execute: async command => { received = command; return preparation }, async *stream() {} } as unknown as LearningUnit)
  assert.deepEqual(await controller.upload(41, { filename: 'stored.png', originalname: '试卷.png', mimetype: 'image/png', buffer: Buffer.from('paper') } as any, request), preparation)
  assert.deepEqual(received, {
    type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', unitRef: 'lesson:41',
    upload: { storageKey: 'stored.png', fileName: '试卷.png', mimeType: 'image/png', contentHash: '382635c9325bf3273d195ff1b8a44e5b11afd7d97addeb8863ea35feb98c1a07' }, source: 'student_self_upload',
    context: { requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received.context.occurredAt },
  })
})

test('teacher adapter uses the same confirmation command and rejects a non-teacher before it', async () => {
  let received: any
  const controller = new TeacherPaperAssessmentController({ execute: async command => { received = command; return { attemptRef: 'paper-assessment:11' } as any }, async *stream() {} } as unknown as LearningUnit)
  await controller.confirm(11, { answers: [{ questionId: 1, answer: 'A' }, { questionId: 2, answer: 'B' }, { questionId: 3, answer: 'C' }] }, { user: { id: 7, roles: ['teacher'] }, headers: request.headers })
  assert.deepEqual(received, {
    type: 'confirm_paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, attemptRef: 'paper-assessment:11',
    responses: [{ questionRef: 'question:1', answer: 'A' }, { questionRef: 'question:2', answer: 'B' }, { questionRef: 'question:3', answer: 'C' }],
    context: { requestId: 'paper-http', idempotencyKey: 'paper-http-key', correlationId: 'paper-cycle', occurredAt: received.context.occurredAt },
  })
  await assert.rejects(() => controller.confirm(11, { answers: [] }, { user: { id: 7, roles: ['parent'] }, headers: {} }), { message: '仅教师可代收或确认试卷' })
})
