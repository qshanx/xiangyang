import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTeachingReviewNotificationResource, decodeTeachingReviewNotificationPage } from '../src/modules/teaching-reviews.ts'

const item = {
  notificationRef: `class-teaching-review-notification:${'a'.repeat(48)}`,
  reviewRef: 'class-teaching-review:123e4567-e89b-12d3-a456-426614174000',
  classRef: 'class:9', type: 'week', localStart: '2026-08-17', localEnd: '2026-08-23', timezone: 'Asia/Shanghai', revision: 1, changeKind: 'generated', generatedAt: '2026-08-24T00:00:00.000Z',
}

test('教师复盘提醒严格解码，标记已读后移除并打开已有详情', async () => {
  const page = decodeTeachingReviewNotificationPage({ items: [item], unreadCount: 1, nextCursor: null })
  assert.equal(page.items[0].reviewRef, item.reviewRef)
  const reads = []
  const opened = []
  const resource = createTeachingReviewNotificationResource({
    list: async () => page,
    markRead: async ref => { reads.push(ref); return { notificationRef: ref, readAt: '2026-08-30T00:00:00.000Z' } },
  })
  resource.refresh()
  await Promise.resolve()
  resource.markRead(item.notificationRef, notification => opened.push(notification.reviewRef))
  await Promise.resolve()
  assert.deepEqual(reads, [item.notificationRef])
  assert.deepEqual(opened, [item.reviewRef])
  assert.deepEqual(resource.state.value.status === 'ready' && resource.state.value.items, [])
  resource.dispose()
})
