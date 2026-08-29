import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'
import { AttentionCenterCursorCodec } from '../src/learning-core/projection/implementation/attention-center-cursor'

const context = { requestId: 'attention-1', correlationId: 'attention-1', occurredAt: '2026-08-29T08:00:00.000Z' }

test('learner attention center composes owner pages and keeps private bodies out', async () => {
  const handler = attentionHandler()
  const result = await handler.read({ view: 'learner_attention_center', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', tab: 'requires_response', context })
  assert.equal(result.view, 'learner_attention_center')
  assert.deepEqual(result.sources.collaboration.items[0], { source: 'collaboration_reminder', itemRef: 'collaboration-reminder:1', occurredAt: context.occurredAt, status: 'requires_response', title: '协作学习提醒' })
  assert.equal(result.sources.parentSupport.count, 1)
  assert.deepEqual(result.sources.periodicReports, { items: [], nextCursor: null, count: 0, partial: false })
})

test('learner attention summary combines owner counts without reading owner items', async () => {
  let pageReads = 0
  const handler = attentionHandler({
    plan: {
      countLearnerFamilyAgreements: async () => ({ requiresResponse: 2, resolved: 4 }),
      read: async () => { pageReads += 1; throw new Error('summary must not read family agreement items') },
    },
    collaboration: {
      countInbox: async () => ({ requiresResponse: 3, resolved: 7 }),
      listInbox: async () => { pageReads += 1; throw new Error('summary must not read collaboration items') },
    },
    periodic: {
      unreadCount: async () => 5,
      list: async () => { pageReads += 1; throw new Error('summary must not read periodic items') },
    },
    intervention: {
      progress: async (input: { view: string }) => {
        assert.equal(input.view, 'learner_support_inbox_count')
        return { view: 'learner_support_inbox_count', learnerRef: 'student:8', count: { requiresResponse: 11, resolved: 13 } }
      },
    },
  })

  const result = await handler.read(attentionSummaryQuery())
  assert.deepEqual(result, {
    view: 'learner_attention_summary',
    scope: 'learner_full',
    learnerRef: 'student:8',
    accessAuditRef: 'access:1',
    countStatus: 'complete',
    requiresResponseCount: 16,
    unreadNotificationCount: 5,
    totalAttentionCount: 21,
    unavailableSources: [],
    asOf: context.occurredAt,
  })
  assert.equal(pageReads, 0)
})

test('learner attention summary marks only affected counts partial when an owner is unavailable', async () => {
  const handler = attentionHandler({
    collaboration: {
      countInbox: async () => { throw new Error('unavailable') },
      listInbox: async () => { throw new Error('unavailable') },
    },
  })
  const result = await handler.read(attentionSummaryQuery())
  assert.deepEqual(result, {
    view: 'learner_attention_summary',
    scope: 'learner_full',
    learnerRef: 'student:8',
    accessAuditRef: 'access:1',
    countStatus: 'partial',
    requiresResponseCount: null,
    unreadNotificationCount: 0,
    totalAttentionCount: null,
    unavailableSources: ['collaboration'],
    asOf: context.occurredAt,
  })
})

test('learner attention summary authorizes before reading any owner count', async () => {
  let ownerReads = 0
  const handler = attentionHandler({
    access: { authorize: async (input: { capability: string; learnerRef: string }) => { assert.equal(input.capability, 'learner_attention.read'); return { decision: 'deny', reason: 'not_authorized', capability: input.capability, learnerRef: input.learnerRef, auditRef: 'access:deny' } } },
    plan: { countLearnerFamilyAgreements: async () => { ownerReads += 1; return { requiresResponse: 0, resolved: 0 } } },
    collaboration: { countInbox: async () => { ownerReads += 1; return { requiresResponse: 0, resolved: 0 } } },
    periodic: { unreadCount: async () => { ownerReads += 1; return 0 }, },
    intervention: { progress: async () => { ownerReads += 1; return { view: 'learner_support_inbox_count', learnerRef: 'student:8', count: { requiresResponse: 0, resolved: 0 } } } },
  })
  await assert.rejects(
    handler.read(attentionSummaryQuery()),
    (error: unknown) => (error as { code?: string }).code === 'forbidden',
  )
  assert.equal(ownerReads, 0)
})

test('learner attention center authorizes with its dedicated capability before reading any owner', async () => {
  let ownerReads = 0
  const handler = attentionHandler({
    access: {
      authorize: async (input: { capability: string; learnerRef: string }) => {
        assert.equal(input.capability, 'learner_attention.read')
        return { decision: 'deny', reason: 'not_authorized', capability: input.capability, learnerRef: input.learnerRef, auditRef: 'access:deny' }
      },
    },
    plan: { read: async () => { ownerReads += 1; throw new Error('must not read') } },
    collaboration: { listInbox: async () => { ownerReads += 1; throw new Error('must not read') }, countInbox: async () => { ownerReads += 1; throw new Error('must not read') } },
    periodic: { list: async () => { ownerReads += 1; throw new Error('must not read') }, unreadCount: async () => { ownerReads += 1; throw new Error('must not read') } },
    intervention: { progress: async () => { ownerReads += 1; throw new Error('must not read') } },
  })
  await assert.rejects(
    handler.read(attentionQuery()),
    (error: unknown) => (error as { code?: string }).code === 'forbidden',
  )
  assert.equal(ownerReads, 0)
})

test('learner attention center seals owner cursors and rejects cross-source or cross-learner reuse', async () => {
  const ownerCursors: string[] = []
  const handler = attentionHandler({
    collaboration: {
      listInbox: async (input: { cursor?: string }) => {
        ownerCursors.push(input.cursor || '')
        return { items: [], nextCursor: 'collaboration-owner-cursor' }
      },
      countInbox: async () => ({ requiresResponse: 0, resolved: 0 }),
    },
  })
  const first = await handler.read(attentionQuery())
  const cursor = (first as any).sources.collaboration.nextCursor as string | null
  assert.ok(cursor)
  assert.notEqual(cursor, 'collaboration-owner-cursor')
  assert.doesNotMatch(cursor, /collaboration-owner-cursor/)

  await handler.read(attentionQuery({ source: 'collaboration', cursor }))
  assert.equal(ownerCursors[ownerCursors.length - 1], 'collaboration-owner-cursor')
  await assert.rejects(
    handler.read(attentionQuery({ source: 'parent_support', cursor })),
    (error: unknown) => (error as { code?: string }).code === 'invalid_command',
  )
  await assert.rejects(
    handler.read(attentionQuery({ learnerRef: 'student:9', actor: { actorId: 'student:9', role: 'student' }, source: 'collaboration', cursor })),
    (error: unknown) => (error as { code?: string }).code === 'invalid_command',
  )
  await assert.rejects(
    handler.read(attentionQuery({ source: 'collaboration', cursor: `${cursor}tampered` })),
    (error: unknown) => (error as { code?: string }).code === 'invalid_command',
  )
})

test('learner attention center accepts a previous cursor key during rotation', async () => {
  const collaboration = {
    listInbox: async () => ({ items: [], nextCursor: 'rotation-owner-cursor' }),
    countInbox: async () => ({ requiresResponse: 0, resolved: 0 }),
  }
  const oldHandler = attentionHandler({ collaboration, cursor: new AttentionCenterCursorCodec('old-key-0123456789012345678901234567') })
  const cursor = (await oldHandler.read(attentionQuery()) as any).sources.collaboration.nextCursor!
  const currentHandler = attentionHandler({
    collaboration,
    cursor: new AttentionCenterCursorCodec('new-key-0123456789012345678901234567', 'old-key-0123456789012345678901234567'),
  })
  await currentHandler.read(attentionQuery({ source: 'collaboration', cursor }))
})

test('learner attention center keeps surviving sources available when one owner fails', async () => {
  const handler = attentionHandler({
    plan: { read: async () => { throw new Error('plan unavailable') } },
  })
  const result = await handler.read(attentionQuery())
  assert.deepEqual((result as any).sources.familyAgreements, { items: [], nextCursor: null, count: 0, partial: true })
  assert.equal((result as any).sources.collaboration.partial, false)
  assert.equal((result as any).sources.parentSupport.items.length, 1)
})

test('learner attention center fails closed when every owner is unavailable', async () => {
  const unavailable = { read: async () => { throw new Error('unavailable') } }
  const handler = attentionHandler({
    plan: unavailable,
    collaboration: { listInbox: unavailable.read, countInbox: unavailable.read },
    periodic: { list: unavailable.read, unreadCount: unavailable.read },
    intervention: { progress: unavailable.read },
  })
  await assert.rejects(
    handler.read(attentionQuery()),
    (error: unknown) => (error as { code?: string }).code === 'dependency_unavailable',
  )
})

function attentionHandler(overrides: Record<string, any> = {}) {
  const cursor = overrides.cursor || new AttentionCenterCursorCodec('current-key-012345678901234567890123')
  return new LearningProjectionHandler(
    overrides.access || { authorize: async (input: { learnerRef: string }) => ({ decision: 'allow', reason: 'self', capability: 'learner_attention.read', learnerRef: input.learnerRef, projectionScope: 'learner_full', auditRef: 'access:1' }) } as any,
    {} as any, {} as any, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    overrides.plan || { countLearnerFamilyAgreements: async () => ({ requiresResponse: 1, resolved: 0 }), read: async () => ({ view: 'learner_family_agreements', learnerRef: 'student:8', agreements: [{ agreementRef: 'family-agreement:1', status: 'proposed', proposedAt: context.occurredAt, statusChangedAt: null }], nextCursor: null, count: { requiresResponse: 1, resolved: 0 } }) } as any,
    overrides.collaboration || { listInbox: async () => ({ items: [{ reminderRef: 'collaboration-reminder:1', sentAt: context.occurredAt, repliedAt: null, receipt: null, body: 'private body' }], nextCursor: null }), countInbox: async () => ({ requiresResponse: 1, resolved: 0 }) } as any,
    overrides.periodic || { list: async () => ({ items: [], nextCursor: null }), unreadCount: async () => 0 } as any,
    overrides.intervention || { progress: async (input: { view: string }) => input.view === 'learner_support_inbox_count' ? ({ view: 'learner_support_inbox_count', learnerRef: 'student:8', count: { requiresResponse: 1, resolved: 0 } }) : ({ view: 'learner_support_inbox_page', reminders: [{ supportRef: 'learning-reminder:1', sentAt: context.occurredAt, repliedAt: null, status: 'sent', message: 'private body' }], nextCursor: null, count: { requiresResponse: 1, resolved: 0 } }) } as any,
    undefined,
    cursor,
  )
}

function attentionQuery(overrides: Record<string, unknown> = {}) {
  return {
    view: 'learner_attention_center' as const,
    actor: { actorId: 'student:8', role: 'student' as const },
    learnerRef: 'student:8',
    tab: 'requires_response' as const,
    context,
    ...overrides,
  }
}

function attentionSummaryQuery(overrides: Record<string, unknown> = {}) {
  return {
    view: 'learner_attention_summary' as const,
    actor: { actorId: 'student:8', role: 'student' as const },
    learnerRef: 'student:8',
    context,
    ...overrides,
  }
}
