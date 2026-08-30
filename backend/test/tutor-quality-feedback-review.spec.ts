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
    new PrismaTutorQualityFeedbackStore(prisma).review({ reviewerId: 7, requestId: 'request-1', feedbackRef: `tutor-quality-feedback:${publicId}`, revisionRef: `tutor-quality-feedback-revision:${revisionId}`, decision: 'accepted', expectedStateVersion: 4 }),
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
    tutorResponseFeedback: { updateMany: async (input: any) => { updateInput = input; return { count: 1 } } },
  }
  const outcome = await new PrismaTutorQualityFeedbackStore(prisma).review({ reviewerId: 7, requestId: 'request-1', feedbackRef: `tutor-quality-feedback:${publicId}`, revisionRef: `tutor-quality-feedback-revision:${revisionId}`, decision: 'dismissed', expectedStateVersion: 4 })
  assert.equal(updateInput.where.answerIdentity.availability, 'active')
  assert.equal(updateInput.data.reviewStatus, 'dismissed')
  assert.deepEqual({ ...outcome, reviewedAt: 'time' }, { feedbackRef: `tutor-quality-feedback:${publicId}`, revisionRef: `tutor-quality-feedback-revision:${revisionId}`, reviewStatus: 'DISMISSED', stateVersion: 5, reviewedAt: 'time' })
})
