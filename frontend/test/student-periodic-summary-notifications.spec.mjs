import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createStudentPeriodicSummaryNotificationResource,
  latestUnreadNotification,
} from '../src/modules/student-periodic-summary-notifications.ts'

const item = (overrides = {}) => ({
  notificationRef: 'periodic-summary-notification:week-1',
  type: 'week',
  localStart: '2026-08-18',
  localEnd: '2026-08-24',
  generatedAt: '2026-08-25T01:00:00.000Z',
  readAt: null,
  ...overrides,
})

test('学生周报提醒只显示最新未读并在确认后切到下一条', async () => {
  const reads = []
  const resource = createStudentPeriodicSummaryNotificationResource({
    list: async () => ({ items: [item(), item({ notificationRef: 'periodic-summary-notification:month-1', type: 'month', readAt: null })], nextCursor: null }),
    markRead: async notificationRef => { reads.push(notificationRef) },
  })
  resource.refresh()
  await Promise.resolve()
  assert.equal(latestUnreadNotification(resource.state.value)?.notificationRef, 'periodic-summary-notification:week-1')
  resource.markLatestRead()
  await Promise.resolve()
  assert.deepEqual(reads, ['periodic-summary-notification:week-1'])
  assert.equal(latestUnreadNotification(resource.state.value)?.notificationRef, 'periodic-summary-notification:month-1')
  resource.dispose()
})

test('学生可以确认指定的一条未读报告通知', async () => {
  const reads = []
  const resource = createStudentPeriodicSummaryNotificationResource({
    list: async () => ({ items: [item(), item({ notificationRef: 'periodic-summary-notification:month-1', type: 'month' })], nextCursor: null }),
    markRead: async notificationRef => { reads.push(notificationRef) },
  })
  resource.refresh()
  await Promise.resolve()
  resource.markRead('periodic-summary-notification:month-1')
  await Promise.resolve()
  assert.deepEqual(reads, ['periodic-summary-notification:month-1'])
  assert.equal(resource.state.value.status, 'loaded')
  assert.equal(resource.state.value.items[1].readAt === null, false)
  resource.dispose()
})
