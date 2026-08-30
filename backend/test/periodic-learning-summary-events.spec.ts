import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEventOutbox } from '../src/learning-core/events/adapters/in-memory/in-memory-learning-event-outbox'
import { InProcessLearningEvents } from '../src/learning-core/events/adapters/in-process/in-process-learning-events'
import { PersistedLearningEvents } from '../src/learning-core/events/adapters/nest/persisted-learning-events'
import { PrismaLearningEventOutbox } from '../src/learning-core/events/adapters/prisma/prisma-learning-event-outbox'
import { LearningEventOutboxDispatcher } from '../src/learning-core/events/implementation/learning-event-outbox-dispatcher'
import type { LearningCoreEvent } from '../src/learning-core/events/public/v1'

const summaryEvent: LearningCoreEvent = {
  eventId: 'periodic-learning-summary-generated:1',
  eventType: 'periodic-learning-summary.generated.v1',
  aggregateRef: 'periodic-learning-summary:1',
  stateVersion: 1,
  correlationId: 'summary-cycle-1',
  occurredAt: '2026-08-29T00:00:00.000Z',
  payload: {
    schemaVersion: 1,
    summaryRef: 'periodic-learning-summary:1',
    learnerRef: 'student:8',
    type: 'stage',
    periodStart: '2026-08-01T16:00:00.000Z',
    periodEnd: '2026-08-29T16:00:00.000Z',
    timezone: 'Asia/Shanghai',
    sourceVersion: 'opaque-source-version',
    revision: 1,
    status: 'completed',
  },
}

const evidenceEvent: LearningCoreEvent = {
  eventId: 'learning-evidence-recorded:99',
  eventType: 'learning-evidence.recorded.v1',
  aggregateRef: 'learning-evidence:99',
  stateVersion: 1,
  correlationId: 'evidence-cycle-99',
  occurredAt: '2026-08-29T00:00:01.000Z',
  payload: {
    evidenceRef: 'learning-evidence:99', learnerRef: 'student:8', behaviorType: 'tutor_answered',
    source: { type: 'learning_unit', ref: 'student-v2:41' }, contentRefs: [], knowledgePointRefs: [], result: { status: 'completed' },
  },
}

const teachingReviewInputEvent: LearningCoreEvent = {
  eventId: 'teaching-review-input.changed.v1:teacher-task-target:99:task_completed:1',
  eventType: 'teaching-review-input.changed.v1',
  aggregateRef: 'teacher-task-target:99', stateVersion: 1, correlationId: 'publication-cycle-99',
  occurredAt: '2026-08-29T00:00:00.000Z',
  payload: {
    schemaVersion: 1, eventRef: 'teaching-review-input.changed.v1:teacher-task-target:99:task_completed:1',
    classRef: 'class:3', changedAt: '2026-08-29T00:00:00.000Z', changeKind: 'task_completed',
    affectedAt: ['2026-08-29T00:00:00.000Z'],
  },
}

test('known summary events park without attempts and resume after their first subscriber', async () => {
  const outbox = new InMemoryLearningEventOutbox()
  const live = new InProcessLearningEvents()
  const events = new PersistedLearningEvents(live, outbox as any)
  const dispatcher = new LearningEventOutboxDispatcher(outbox, events)
  const delivered: string[] = []

  await outbox.append(summaryEvent)
  assert.deepEqual(await dispatcher.dispatchPending({ now: new Date('2026-08-29T01:00:00.000Z'), limit: 10 }), {
    selected: 1, published: 0, failed: 0,
  })
  assert.deepEqual(await outbox.readPending(new Date('2026-08-29T01:00:01.000Z'), 10), [])

  events.subscribe('periodic-learning-summary.generated.v1', event => { delivered.push(event.eventId) })
  await new Promise(resolve => setImmediate(resolve))

  assert.deepEqual(await dispatcher.dispatchPending({ now: new Date('2026-08-29T01:00:02.000Z'), limit: 10 }), {
    selected: 1, published: 1, failed: 0,
  })
  assert.deepEqual(delivered, ['periodic-learning-summary-generated:1'])
})

test('parking an unsubscribed summary does not starve ready evidence delivery', async () => {
  const outbox = new InMemoryLearningEventOutbox()
  const live = new InProcessLearningEvents()
  const dispatcher = new LearningEventOutboxDispatcher(outbox, live)
  const delivered: string[] = []
  live.subscribe('learning-evidence.recorded.v1', event => { delivered.push(event.eventId) })
  await outbox.append(summaryEvent)
  await outbox.append(evidenceEvent)

  assert.deepEqual(await dispatcher.dispatchPending({ now: new Date('2026-08-29T01:00:00.000Z'), limit: 10 }), {
    selected: 2, published: 1, failed: 0,
  })
  assert.deepEqual(delivered, ['learning-evidence-recorded:99'])
})

test('the persisted outbox parks and restores the known summary type without retry attempts', async () => {
  const calls: any[] = []
  const outbox = new PrismaLearningEventOutbox({
    learningEventOutbox: {
      createMany: async () => ({ count: 0 }),
      findMany: async () => [],
      updateMany: async (input: any) => { calls.push(input); return { count: 1 } },
    },
  } as any)

  await outbox.parkNoSubscriber(summaryEvent.eventId, new Date('2026-08-29T01:00:00.000Z'))
  await outbox.restoreNoSubscriberEvents(summaryEvent.eventType, new Date('2026-08-29T01:00:01.000Z'))

  assert.deepEqual(calls, [{
    where: { eventId: summaryEvent.eventId, status: 'pending' },
    data: { status: 'parked', parkedAt: new Date('2026-08-29T01:00:00.000Z'), parkReason: 'no_subscriber', lastError: null },
  }, {
    where: { eventType: 'periodic-learning-summary.generated.v1', status: 'parked', parkReason: 'no_subscriber' },
    data: { status: 'pending', availableAt: new Date('2026-08-29T01:00:01.000Z'), parkedAt: null, parkReason: null, lastError: null },
  }])
})

test('the persisted outbox decodes only the current sealed task-owner input change kind', async () => {
  const calls: any[] = []
  const valid = { ...teachingReviewInputEvent, occurredAt: new Date(teachingReviewInputEvent.occurredAt), attempts: 0, id: 1 }
  const invalid = { ...valid, eventId: 'teaching-review-input.changed.v1:teacher-task-target:100:other:1', payload: { ...teachingReviewInputEvent.payload, eventRef: 'teaching-review-input.changed.v1:teacher-task-target:100:other:1', changeKind: 'other' } }
  const outbox = new PrismaLearningEventOutbox({
    learningEventOutbox: {
      createMany: async () => ({ count: 0 }), findMany: async () => [valid as any, invalid as any],
      updateMany: async (input: any) => { calls.push(input); return { count: 1 } },
    },
  } as any)

  const pending = await outbox.readPending(new Date('2026-08-29T01:00:00.000Z'), 10)
  assert.deepEqual(pending.map(item => item.event), [teachingReviewInputEvent])
  assert.deepEqual(calls, [{
    where: { eventId: invalid.eventId, status: 'pending' },
    data: { status: 'parked', parkedAt: new Date('2026-08-29T01:00:00.000Z'), parkReason: 'invalid_teaching_review_input_changed_payload', lastError: null },
  }])
})
