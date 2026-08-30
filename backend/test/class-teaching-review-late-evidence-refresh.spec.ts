import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { InMemoryClassTeachingReviewRefreshIntentStore } from '../src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-refresh-intent-store'
import { PrismaClassTeachingReviewRefreshIntentStore } from '../src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-refresh-intent-store'
import { ClassTeachingReviewEvidenceRefreshSubscriber } from '../src/learning-core/periodic-summary/adapters/nest/class-teaching-review-evidence-refresh-subscriber'
import { ClassTeachingReviewRefreshHandler } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-refresh-handler'
import { ClassTeachingReviewRefreshIntentOwner, type ClassTeachingReviewRefreshTarget } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-refresh-intent'
import { InMemoryLearningEventOutbox } from '../src/learning-core/events/adapters/in-memory/in-memory-learning-event-outbox'
import { InProcessLearningEvents } from '../src/learning-core/events/adapters/in-process/in-process-learning-events'
import { PersistedLearningEvents } from '../src/learning-core/events/adapters/nest/persisted-learning-events'
import { LearningEventOutboxDispatcher } from '../src/learning-core/events/implementation/learning-event-outbox-dispatcher'
import type { LearningCoreEvent } from '../src/learning-core/events/public/v1'

const target: ClassTeachingReviewRefreshTarget = {
  rangeId: 9,
  classRef: 'class:3',
  periodType: 'week',
  roster: { classRef: 'class:3', learnerRefs: ['student:7'], rosterRevision: 'a'.repeat(64), accessAuditRef: 'learning-access-audit:review-9' },
  recipientTeacherRefs: ['teacher:5'],
  localStart: '2026-08-17',
  localEnd: '2026-08-23',
  timezone: 'Asia/Shanghai',
  occurredFrom: '2026-08-16T16:00:00.000Z',
  occurredBefore: '2026-08-23T16:00:00.000Z',
  calendarPolicyVersion: 1,
  authorizationContext: { requestId: 'review-original', correlationId: 'review-original', occurredAt: '2026-08-24T00:00:00.000Z' },
}

test('late Evidence is deduplicated into one natural-period revision Job through the existing refresh owner', async () => {
  const source = readFileSync('src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-refresh-intent-store.ts', 'utf8')
  assert.match(source, /array_contains: \[input\.learnerRef\]/)
  const store = new InMemoryClassTeachingReviewRefreshIntentStore()
  store.setTarget(target)
  const commands: any[] = []
  const refresh = new ClassTeachingReviewRefreshHandler(
    new ClassTeachingReviewRefreshIntentOwner(store),
    {
      async dispatchRefresh(command: any) { commands.push(command); return { jobRef: 'class-teaching-review-job:refresh', status: 'pending' } },
      async process() {},
      async inspect() { return { status: 'completed' } },
    } as any,
  )
  const event = { eventId: 'learning-evidence-recorded:81', learnerRef: 'student:7' as const, occurredAt: '2026-08-20T10:00:00.000Z' }
  await refresh.handleRecordedEvidence(event)
  await refresh.handleRecordedEvidence(event)
  await refresh.refresh('2026-08-30T00:00:00.000Z')
  assert.equal(commands.length, 1)
  assert.equal(commands[0].generation, 1)
  assert.equal(commands[0].target.periodType, 'week')
  assert.deepEqual(store.snapshot(), [{ rangeId: 9, requestedGeneration: 1, appliedGeneration: 1, status: 'pending', attempts: 1 }])
})

test('parked task-owner input is restored on Summary subscriber registration and coalesces one class review intent', async () => {
  const store = new InMemoryClassTeachingReviewRefreshIntentStore()
  store.setTarget(target)
  const refresh = new ClassTeachingReviewRefreshHandler(
    new ClassTeachingReviewRefreshIntentOwner(store),
    { async dispatchRefresh() { throw new Error('not reached') }, async process() {}, async inspect() { return null } } as any,
  )
  const outbox = new InMemoryLearningEventOutbox()
  const events = new PersistedLearningEvents(new InProcessLearningEvents(), outbox as any)
  const dispatcher = new LearningEventOutboxDispatcher(outbox, events)
  const event: LearningCoreEvent = {
    eventId: 'teaching-review-input.changed.v1:teacher-task-target:81:task_completed:1',
    eventType: 'teaching-review-input.changed.v1', aggregateRef: 'teacher-task-target:81', stateVersion: 1,
    correlationId: 'publication-cycle-81', occurredAt: '2026-08-20T10:00:00.000Z',
    payload: {
      schemaVersion: 1, eventRef: 'teaching-review-input.changed.v1:teacher-task-target:81:task_completed:1',
      classRef: 'class:3', changedAt: '2026-08-20T10:00:00.000Z', changeKind: 'task_completed',
      affectedAt: ['2026-08-20T10:00:00.000Z'],
    },
  }

  await outbox.append(event)
  assert.deepEqual(await dispatcher.dispatchPending({ now: new Date('2026-08-30T00:00:00.000Z'), limit: 10 }), { selected: 1, published: 0, failed: 0 })
  const subscriber = new ClassTeachingReviewEvidenceRefreshSubscriber(events, refresh)
  subscriber.onModuleInit()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(await dispatcher.dispatchPending({ now: new Date('2026-08-30T00:00:01.000Z'), limit: 10 }), { selected: 1, published: 1, failed: 0 })
  assert.deepEqual(store.snapshot(), [{ rangeId: 9, requestedGeneration: 1, appliedGeneration: 0, status: 'pending', attempts: 0 }])

  await events.publish(event)
  assert.deepEqual(store.snapshot(), [{ rangeId: 9, requestedGeneration: 1, appliedGeneration: 0, status: 'pending', attempts: 0 }])
  subscriber.onModuleDestroy()
})

test('task-owner input uses its event receipt and class-time bounds to raise only latest completed natural ranges', async () => {
  const calls: any[] = []
  const tx = {
    classTeachingReviewRefreshEventInbox: { createMany: async (input: any) => { calls.push(['inbox', input]); return { count: 1 } } },
    classTeachingReviewJob: { findMany: async (input: any) => { calls.push(['jobs', input]); return [{ review: { rangeId: 9 } }, { review: { rangeId: 9 } }, { review: { rangeId: 10 } }] } },
    classTeachingReviewRefreshIntent: { upsert: async (input: any) => { calls.push(['intent', input]); return {} } },
  }
  const store = new PrismaClassTeachingReviewRefreshIntentStore({ $transaction: async (run: any) => run(tx) })
  await store.requestTeachingReviewInput({
    eventRef: 'teaching-review-input.changed.v1:teacher-task-target:81:task_completed:1',
    classRef: 'class:3', changeKind: 'task_completed', affectedAt: ['2026-08-20T10:00:00.000Z'],
  })

  assert.deepEqual(calls[0], ['inbox', { data: [{ eventId: 'teaching-review-input.changed.v1:teacher-task-target:81:task_completed:1' }], skipDuplicates: true }])
  assert.equal(calls[1][1].where.classId, 3)
  assert.deepEqual(calls[1][1].where.OR, [{ occurredFrom: { lte: new Date('2026-08-20T10:00:00.000Z') }, occurredBefore: { gt: new Date('2026-08-20T10:00:00.000Z') } }])
  assert.deepEqual(calls.filter(([kind]) => kind === 'intent').map(([, input]) => input.where.rangeId), [9, 10])
})
