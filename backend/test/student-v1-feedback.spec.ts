import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentController } from '../src/student/student.controller'
import { PrismaTutorQualityFeedbackStore } from '../src/learning-core/tutor-quality/adapters/prisma-tutor-quality-feedback-store'
import { TutorQualityFeedbackHandler } from '../src/learning-core/tutor-quality/implementation/tutor-quality-feedback-handler'
import type { SubmitTutorQualityFeedbackCommand } from '../src/learning-core/tutor-quality/public/v1/tutor-quality-feedback.interface'

const command: SubmitTutorQualityFeedbackCommand = {
  type: 'submit_tutor_quality_feedback',
  actor: { actorId: 'student:9', role: 'student' },
  context: { requestId: 'request-1', idempotencyKey: 'feedback-1', correlationId: 'feedback-1', occurredAt: '2026-08-30T00:00:00.000Z' },
  answerRef: 'tutor-answer:22222222-2222-4222-8222-222222222222',
  rating: 'NOT_HELPFUL',
  category: 'SOURCE_WRONG',
}

test('V1 学生可通过 canonical answerRef 提交反馈，且仅写安全的质量快照', async () => {
  let feedbackCreate: any = null
  let revisionCreate: any = null
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    tutorAnswerIdentity: {
      updateMany: async () => ({ count: 1 }),
    },
    chatMessage: {
      findUnique: async () => ({
        id: 22, sessionId: 7, role: 'assistant', content: '周长是封闭图形一周的长度。',
        attachments: [],
        sources: [{ citationLabel: 'S1', documentId: 480, knowledgeBaseId: 65, pageStart: 71, rawSecret: 'do-not-store' }],
        sequence: 4, session: { userId: 9 },
      }),
      findFirst: async () => ({ content: '什么是周长？', attachments: [] }),
    },
    tutorResponseFeedback: {
      findUnique: async () => null,
      create: async (args: any) => {
        feedbackCreate = args
        return { id: 3, publicId: '33333333-3333-4333-8333-333333333333', rating: 'not_helpful', category: 'SOURCE_WRONG', reviewStatus: 'pending', updatedAt: new Date('2026-08-30T00:00:00.000Z') }
      },
    },
    tutorResponseFeedbackRevision: { create: async (args: any) => {
      revisionCreate = args
      return { publicId: '44444444-4444-4444-8444-444444444444' }
    } },
    tutorResponseFeedbackSubmitReceipt: { findUnique: async () => null, create: async () => ({}) },
  }
  const owner = new TutorQualityFeedbackHandler(new PrismaTutorQualityFeedbackStore(prisma), {
    resolve: async () => ({ identityId: 41, publicId: command.answerRef.slice('tutor-answer:'.length), learnerId: 9, origin: 'v1', sessionId: 7, messageId: 22, identityVersion: 1 }),
  } as any)

  const result = await owner.submit(command)

  assert.deepEqual(feedbackCreate.data, { answerIdentityId: 41, learnerId: 9, rating: 'not_helpful', category: 'SOURCE_WRONG', reviewStatus: 'pending' })
  assert.equal(revisionCreate.data.questionSnapshot, '什么是周长？')
  assert.equal(revisionCreate.data.answerSnapshot, '周长是封闭图形一周的长度。')
  assert.deepEqual(revisionCreate.data.sourcesSnapshot, [{ citationLabel: 'S1', documentRef: 'document:480', contentRef: 'knowledge-base:65', chapter: null, pageStart: 71, pageEnd: null, fileHash: null }])
  assert.equal(JSON.stringify(revisionCreate.data).includes('do-not-store'), false)
  assert.equal(result.feedbackRef, 'tutor-quality-feedback:33333333-3333-4333-8333-333333333333')
  assert.equal(result.answerRef, command.answerRef)
  assert.equal(result.rating, 'NOT_HELPFUL')
  assert.equal(result.category, 'SOURCE_WRONG')
  assert.equal(result.revisionRef, 'tutor-quality-feedback-revision:44444444-4444-4444-8444-444444444444')
  assert.equal(result.stateVersion, 1)
  assert.match(result.updatedAt, /^\d{4}-\d{2}-\d{2}T/)
})

test('V1 窄路由只接受 canonical answerRef，并把负反馈的 category 传给既有 owner', async () => {
  let submitted: any = null
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
    undefined, undefined, undefined, undefined, undefined,
    { submit: async (value: any) => {
      submitted = value
      return { feedbackRef: 'tutor-quality-feedback:33333333-3333-4333-8333-333333333333', answerRef: value.answerRef, rating: value.rating, category: value.category, detail: null, correction: null, reviewStatus: 'PENDING', revisionRef: 'tutor-quality-feedback-revision:44444444-4444-4444-8444-444444444444', stateVersion: 1, updatedAt: '2026-08-30T00:00:00.000Z' }
    } } as any,
  )
  const answerRef = command.answerRef
  const result = await controller.submitTutorAnswerFeedback({ answerRef, rating: 'NOT_HELPFUL', category: 'OTHER' }, {
    headers: { 'x-request-id': 'request-1', 'idempotency-key': 'feedback-1' }, user: { id: 9, activeRole: 'student', roles: ['student'] },
  })
  assert.equal(submitted.actor.actorId, 'student:9')
  assert.equal(submitted.answerRef, answerRef)
  assert.equal(submitted.category, 'OTHER')
  assert.deepEqual(result, {
    feedbackRef: 'tutor-quality-feedback:33333333-3333-4333-8333-333333333333', answerRef,
    rating: 'NOT_HELPFUL', category: 'OTHER', detail: null, correction: null, reviewStatus: 'PENDING', revisionRef: 'tutor-quality-feedback-revision:44444444-4444-4444-8444-444444444444', stateVersion: 1, updatedAt: '2026-08-30T00:00:00.000Z',
  })
})
