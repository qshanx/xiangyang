import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaTutorQualityFeedbackStore } from '../src/learning-core/tutor-quality/adapters/prisma-tutor-quality-feedback-store'

const publicId = '33333333-3333-4333-8333-333333333333'
const revisionId = '44444444-4444-4444-8444-444444444444'
const row = {
  id: 3, publicId, rating: 'not_helpful', category: 'SOURCE_WRONG', reviewStatus: 'pending', updatedAt: new Date('2026-08-30T00:00:00.000Z'), stateVersion: 4, currentRevisionVersion: 2,
  currentRevision: { publicId: revisionId, category: 'SOURCE_WRONG', detail: '页码不对', correction: null, questionSnapshot: '问题', answerSnapshot: '回答', sourcesSnapshot: [{ citationLabel: 'S1', documentRef: 'document:4', contentRef: 'knowledge-base:5' }], hasAttachment: true, questionTruncated: false, answerTruncated: false, sourcesTruncated: false, submittedAt: new Date('2026-08-30T00:00:00.000Z') },
}

test('质量审核员只能读取裁剪后的 pending 样本，且读操作先落无正文审计', async () => {
  const audits: any[] = []
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    user: { findUnique: async () => ({ id: 7, status: 1, roles: [{ role: { name: 'admin_quality_reviewer', permissions: [{ permission: { code: 'tutor_feedback:review' } }] } }] }) },
    auditLog: { create: async (input: any) => { audits.push(input) } },
    tutorResponseFeedback: { findMany: async () => [row] },
  }
  const result = await new PrismaTutorQualityFeedbackStore(prisma).listPending({ reviewerId: 7, requestId: 'request-1', limit: 20 })
  assert.deepEqual(result, [{ feedbackRef: `tutor-quality-feedback:${publicId}`, revisionRef: `tutor-quality-feedback-revision:${revisionId}`, category: 'SOURCE_WRONG', detail: '页码不对', correction: null, questionSnapshot: '问题', answerSnapshot: '回答', sourcesSnapshot: row.currentRevision.sourcesSnapshot, hasAttachment: true, questionTruncated: false, answerTruncated: false, sourcesTruncated: false, submittedAt: '2026-08-30T00:00:00.000Z', stateVersion: 4 }])
  assert.equal(JSON.stringify(audits[0].data.afterValue).includes('问题'), false)
  assert.equal(JSON.stringify(result).includes('learnerId'), false)
})

test('非精确质量审核角色不能读取或改变 pending 状态', async () => {
  let writeCalled = false
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    user: { findUnique: async () => ({ id: 7, status: 1, roles: [{ role: { name: 'admin_super', permissions: [{ permission: { code: 'tutor_feedback:review' } }] } }] }) },
    auditLog: { create: async () => { throw new Error('must not audit denied access') } },
    tutorResponseFeedback: { updateMany: async () => { writeCalled = true; return { count: 1 } } },
    tutorResponseFeedbackRevision: { findFirst: async () => ({ publicId: revisionId }) },
  }
  await assert.rejects(
    new PrismaTutorQualityFeedbackStore(prisma).review({ reviewerId: 7, requestId: 'request-1', idempotencyKey: 'review-1', fingerprint: 'a'.repeat(64), feedbackRef: `tutor-quality-feedback:${publicId}`, revisionRef: `tutor-quality-feedback-revision:${revisionId}`, decision: 'accepted', expectedStateVersion: 4 }),
    { name: 'LearningCoreError', code: 'forbidden' },
  )
  assert.equal(writeCalled, false)
})

test('质量审核员可按当前 revision 和 stateVersion 关闭待复核反馈', async () => {
  let updateInput: any = null
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    user: { findUnique: async () => ({ id: 7, status: 1, roles: [{ role: { name: 'admin_quality_reviewer', permissions: [{ permission: { code: 'tutor_feedback:review' } }] } }] }) },
    auditLog: { create: async () => undefined },
    tutorResponseFeedbackRevision: { findFirst: async () => ({ publicId: revisionId }) },
    tutorResponseFeedback: { findFirst: async () => ({ id: 3 }), updateMany: async (input: any) => { updateInput = input; return { count: 1 } } },
    tutorResponseFeedbackReviewReceipt: { findUnique: async () => null, create: async () => ({ reviewerId: 7, idempotencyKey: 'review-1', requestFingerprint: 'a'.repeat(64), feedbackId: 3, revisionPublicId: revisionId, decision: 'dismissed', reviewStatus: 'DISMISSED', stateVersion: 5, reviewedAt: new Date('2026-08-30T00:00:00.000Z') }) },
  }
  const outcome = await new PrismaTutorQualityFeedbackStore(prisma).review({ reviewerId: 7, requestId: 'request-1', idempotencyKey: 'review-1', fingerprint: 'a'.repeat(64), feedbackRef: `tutor-quality-feedback:${publicId}`, revisionRef: `tutor-quality-feedback-revision:${revisionId}`, decision: 'dismissed', expectedStateVersion: 4 })
  assert.equal(updateInput.where.id, 3)
  assert.equal(updateInput.data.reviewStatus, 'dismissed')
  assert.equal(updateInput.data.reviewedById, 7)
  assert.equal(updateInput.data.reviewDecision, 'dismissed')
  assert.deepEqual({ ...outcome, reviewedAt: 'time' }, { feedbackRef: `tutor-quality-feedback:${publicId}`, revisionRef: `tutor-quality-feedback-revision:${revisionId}`, reviewStatus: 'DISMISSED', stateVersion: 5, reviewedAt: 'time' })
})

test('同一审核幂等键只重放同一指纹，且不再写状态', async () => {
  let writes = 0
  const receipt = { reviewerId: 7, idempotencyKey: 'review-1', requestFingerprint: 'a'.repeat(64), feedbackId: 3, revisionPublicId: revisionId, decision: 'accepted', reviewStatus: 'ACCEPTED', stateVersion: 5, reviewedAt: new Date('2026-08-30T00:00:00.000Z') }
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    user: { findUnique: async () => ({ id: 7, status: 1, roles: [{ role: { name: 'admin_quality_reviewer', permissions: [{ permission: { code: 'tutor_feedback:review' } }] } }] }) },
    auditLog: { create: async () => undefined },
    tutorResponseFeedbackReviewReceipt: { findUnique: async () => receipt },
    tutorResponseFeedback: { updateMany: async () => { writes += 1; return { count: 1 } } },
  }
  const store = new PrismaTutorQualityFeedbackStore(prisma)
  const input = { reviewerId: 7, requestId: 'request-1', idempotencyKey: 'review-1', fingerprint: 'a'.repeat(64), feedbackRef: `tutor-quality-feedback:${publicId}`, revisionRef: `tutor-quality-feedback-revision:${revisionId}`, decision: 'accepted' as const, expectedStateVersion: 4 }
  assert.equal((await store.review(input)).reviewStatus, 'ACCEPTED')
  await assert.rejects(store.review({ ...input, fingerprint: 'b'.repeat(64) }), { name: 'LearningCoreError', code: 'idempotency_conflict' })
  assert.equal(writes, 0)
})

test('学生旧幂等键精确重放 canonical 回执，且不触碰 V2 legacy feedback writer', async () => {
  let legacyWrite = 0
  const receipt = {
    learnerId: 8, idempotencyKey: 'submit-1', requestFingerprint: 'c'.repeat(64), feedbackId: 3, feedbackPublicId: publicId,
    revisionPublicId: revisionId, rating: 'not_helpful', category: 'SOURCE_WRONG', detail: '页码不对', correction: null,
    reviewStatus: 'pending', stateVersion: 2, updatedAt: new Date('2026-08-30T00:00:00.000Z'),
  }
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    tutorAnswerIdentity: { updateMany: async ({ where }: any) => { assert.equal(where.id, 11); assert.equal(where.learnerId, 8); return { count: 1 } } },
    tutorResponseFeedbackSubmitReceipt: { findUnique: async () => receipt, create: async () => { throw new Error('must not write') } },
    chatMessageFeedbackV2: { upsert: async () => { legacyWrite += 1 } },
  }
  const outcome = await new PrismaTutorQualityFeedbackStore(prisma).submit({
    learnerId: 8, answerIdentityId: 11, origin: 'v2', answerId: 21, rating: 'NOT_HELPFUL', category: 'SOURCE_WRONG',
    detail: '页码不对', correction: null, expectedStateVersion: 1, idempotencyKey: 'submit-1', fingerprint: 'c'.repeat(64),
  })
  assert.deepEqual(outcome, {
    feedbackRef: `tutor-quality-feedback:${publicId}`, rating: 'NOT_HELPFUL', category: 'SOURCE_WRONG', detail: '页码不对', correction: null,
    reviewStatus: 'PENDING', revisionRef: `tutor-quality-feedback-revision:${revisionId}`, stateVersion: 2, updatedAt: '2026-08-30T00:00:00.000Z', compatibilityId: 3,
  })
  assert.equal(legacyWrite, 0)
})

test('receipt unique race replays the exact receipt; a different-key aggregate race is a stable conflict', async () => {
  const receipt = { learnerId: 8, idempotencyKey: 'submit-1', requestFingerprint: 'c'.repeat(64), feedbackId: 3, feedbackPublicId: publicId, revisionPublicId: revisionId, rating: 'helpful', category: null, detail: null, correction: null, reviewStatus: 'not_required', stateVersion: 1, updatedAt: new Date('2026-08-30T00:00:00.000Z') }
  const input: any = { learnerId: 8, answerIdentityId: 11, origin: 'v2', answerId: 21, rating: 'HELPFUL', category: null, detail: null, correction: null, idempotencyKey: 'submit-1', fingerprint: 'c'.repeat(64) }
  const replayStore: any = { $transaction: async () => { throw { code: 'P2002' } }, tutorResponseFeedbackSubmitReceipt: { findUnique: async () => receipt } }
  assert.equal((await new PrismaTutorQualityFeedbackStore(replayStore).submit(input)).feedbackRef, `tutor-quality-feedback:${publicId}`)
  const conflictStore: any = { $transaction: async () => { throw { code: 'P2002' } }, tutorResponseFeedbackSubmitReceipt: { findUnique: async () => null } }
  await assert.rejects(new PrismaTutorQualityFeedbackStore(conflictStore).submit({ ...input, idempotencyKey: 'submit-2' }), { name: 'LearningCoreError', code: 'invalid_state' })
})
