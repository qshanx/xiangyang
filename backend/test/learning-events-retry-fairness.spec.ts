import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEventOutbox } from '../src/learning-core/events/adapters/in-memory/in-memory-learning-event-outbox'
import { LearningEventOutboxDispatcher } from '../src/learning-core/events/implementation/learning-event-outbox-dispatcher'
import type { LearningCoreEvent } from '../src/learning-core/events/public/v1'

function event(id: number): LearningCoreEvent {
  return {
    eventId: `learning-evidence-recorded:${id}`,
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: `learning-evidence:${id}`,
    stateVersion: 1,
    correlationId: 'retry-fairness',
    occurredAt: new Date(Date.UTC(2026, 0, 1, 0, 0, id)).toISOString(),
    payload: {
      evidenceRef: `learning-evidence:${id}`,
      learnerRef: 'student:1',
      behaviorType: 'tutor_answered',
      source: { type: 'learning_unit', ref: 'student-v2:41' },
      contentRefs: [],
      knowledgePointRefs: [],
      result: { status: 'completed', stateVersion: 1 },
    },
  }
}

test('a full batch of failed old events cannot starve a newer healthy event', async () => {
  const outbox = new InMemoryLearningEventOutbox()
  for (let id = 1; id <= 101; id++) await outbox.append(event(id))
  let healthyDeliveries = 0
  const dispatcher = new LearningEventOutboxDispatcher(outbox, {
    hasSubscribers: () => true,
    publish: async item => {
      if (item.eventId !== event(101).eventId) throw new Error('projection unavailable')
      healthyDeliveries++
    },
  })
  const now = Date.UTC(2026, 0, 2)
  assert.equal((await dispatcher.dispatchPending({ now: new Date(now), limit: 100 })).failed, 100)
  // All old failures are eligible again: ordering, not an empty retry window,
  // must let the healthy event advance.
  const second = await dispatcher.dispatchPending({ now: new Date(now + 6_000), limit: 100 })
  assert.equal(second.published, 1)
  assert.equal(healthyDeliveries, 1)
})

test('failure backoff is capped and a long outage can still recover without losing the event', async () => {
  const outbox = new InMemoryLearningEventOutbox()
  await outbox.append(event(1))
  let unavailable = true
  const dispatcher = new LearningEventOutboxDispatcher(outbox, {
    hasSubscribers: () => true,
    publish: async () => { if (unavailable) throw new Error('temporary outage') },
  })
  let now = Date.UTC(2026, 0, 2)
  for (const delay of [5_000, 10_000, 20_000, 40_000, 80_000, 160_000, 300_000, 300_000]) {
    assert.equal((await dispatcher.dispatchPending({ now: new Date(now), limit: 100 })).failed, 1)
    assert.equal((await outbox.readPending(new Date(now + delay - 1), 100)).length, 0)
    assert.equal((await outbox.readPending(new Date(now + delay), 100)).length, 1)
    now += delay
  }
  unavailable = false
  assert.equal((await dispatcher.dispatchPending({ now: new Date(now), limit: 100 })).published, 1)
  assert.equal((await outbox.readPending(new Date(now + 300_000), 100)).length, 0)
})
