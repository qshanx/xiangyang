import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'

const context = { requestId: 'attention-1', correlationId: 'attention-1', occurredAt: '2026-08-29T08:00:00.000Z' }

test('learner attention center composes owner pages and keeps private bodies out', async () => {
  const handler = new LearningProjectionHandler(
    { authorize: async () => ({ decision: 'allow', reason: 'self', capability: 'parent_support.reply', learnerRef: 'student:8', projectionScope: 'learner_full', auditRef: 'access:1' }) } as any,
    {} as any, {} as any, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    { read: async () => ({ view: 'learner_family_agreements', learnerRef: 'student:8', agreements: [{ agreementRef: 'family-agreement:1', status: 'proposed', proposedAt: context.occurredAt, statusChangedAt: null }], nextCursor: null, count: { requiresResponse: 1, resolved: 0 } }) } as any,
    { listInbox: async () => ({ items: [{ reminderRef: 'collaboration-reminder:1', sentAt: context.occurredAt, repliedAt: null, receipt: null, body: 'private body' }], nextCursor: null }), countInbox: async () => ({ requiresResponse: 1, resolved: 0 }) } as any,
    { list: async () => ({ items: [], nextCursor: null }), unreadCount: async () => 0 } as any,
    { progress: async () => ({ view: 'learner_support_inbox_page', reminders: [{ supportRef: 'learning-reminder:1', sentAt: context.occurredAt, repliedAt: null, status: 'sent', message: 'private body' }], nextCursor: null, count: { requiresResponse: 1, resolved: 0 } }) } as any,
  )
  const result = await handler.read({ view: 'learner_attention_center', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', tab: 'requires_response', context })
  assert.equal(result.view, 'learner_attention_center')
  assert.deepEqual(result.sources.collaboration.items[0], { source: 'collaboration_reminder', itemRef: 'collaboration-reminder:1', occurredAt: context.occurredAt, status: 'requires_response', title: '协作学习提醒' })
  assert.equal(result.sources.parentSupport.count, 1)
  assert.deepEqual(result.sources.periodicReports, { items: [], nextCursor: null, count: 0, partial: false })
})
