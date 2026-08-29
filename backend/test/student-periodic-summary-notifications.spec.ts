import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InProcessLearningEvents } from '../src/learning-core/events/adapters/in-process/in-process-learning-events'
import { PrismaLearningEventOutbox } from '../src/learning-core/events/adapters/prisma/prisma-learning-event-outbox'
import { InMemoryPeriodicSummaryStudentNotificationStore } from '../src/learning-core/periodic-summary/adapters/in-memory-periodic-summary-student-notification-store'
import { PeriodicSummaryStudentNotificationSubscriber } from '../src/learning-core/periodic-summary/adapters/nest/periodic-summary-student-notification-subscriber'
import { PeriodicSummaryStudentNotificationHandler } from '../src/learning-core/periodic-summary/implementation/periodic-summary-student-notifications'
import { StudentPeriodicSummaryNotificationController } from '../src/student/student-periodic-summary-notification.controller'

const event = {
  eventId: 'periodic-learning-summary-generated:week-1',
  eventType: 'periodic-learning-summary.generated.v1' as const,
  aggregateRef: 'periodic-learning-summary:week-1',
  stateVersion: 1,
  correlationId: 'summary-week-1',
  occurredAt: '2026-08-29T00:00:00.000Z',
  payload: {
    schemaVersion: 1 as const,
    summaryRef: 'periodic-learning-summary:week-1',
    learnerRef: 'student:8',
    type: 'week' as const,
    periodStart: '2026-08-21T16:00:00.000Z',
    periodEnd: '2026-08-28T16:00:00.000Z',
    timezone: 'Asia/Shanghai',
    sourceVersion: '8:3',
    revision: 1,
    status: 'completed' as const,
  },
}

test('week summary outbox projection lists only its student, marks read once, and replays without a duplicate reminder', async () => {
  const outbox = new PrismaLearningEventOutbox({ learningEventOutbox: {
    createMany: async () => ({ count: 0 }),
    findMany: async () => [{ ...event, attempts: 0 }],
    updateMany: async () => ({ count: 1 }),
  } } as any)
  const [pending] = await outbox.readPending(new Date('2026-08-29T01:00:00.000Z'), 20)
  assert.equal(pending.event.eventType, 'periodic-learning-summary.generated.v1')
  assert.equal(pending.event.payload.type, 'week')

  const store = new InMemoryPeriodicSummaryStudentNotificationStore([{
    summaryRef: event.payload.summaryRef, learnerRef: event.payload.learnerRef, type: 'week', revision: 1,
    localStart: '2026-08-22', localEnd: '2026-08-28', generatedAt: event.occurredAt, hasStudentSnapshot: true,
  }])
  const notifications = new PeriodicSummaryStudentNotificationHandler(store)
  const live = new InProcessLearningEvents()
  const subscriber = new PeriodicSummaryStudentNotificationSubscriber(live, notifications)
  subscriber.onModuleInit()
  await live.publish(pending.event)
  const controller = new StudentPeriodicSummaryNotificationController(notifications)
  const ownRequest = { user: { id: 8, activeRole: 'student' } }

  const listed = await controller.list({}, ownRequest)
  assert.equal(listed.items.length, 1)
  assert.deepEqual((await controller.list({}, { user: { id: 9, activeRole: 'student' } })).items, [])
  const notificationRef = listed.items[0].notificationRef
  const first = await controller.markRead({ notificationRef }, ownRequest)
  const repeated = await controller.markRead({ notificationRef }, ownRequest)
  assert.equal(repeated.readAt, first.readAt)

  await live.publish(pending.event)
  const replayed = await controller.list({}, ownRequest)
  assert.equal(replayed.items.length, 1)
  assert.equal(replayed.items[0].readAt, first.readAt)
  subscriber.onModuleDestroy()
})
