import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryClassTeachingReviewTeacherNotificationStore } from '../src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-teacher-notification-store'
import { ClassTeachingReviewTeacherNotificationOwner } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-teacher-notifications'

const generatedAt = '2026-08-30T00:00:00.000Z'
const review = {
  reviewRef: 'class-teaching-review:review-a', classRef: 'class:9', type: 'week' as const,
  localStart: '2026-08-24', localEnd: '2026-08-30', timezone: 'Asia/Shanghai', revision: 1, generatedAt,
}

test('teacher review notification is payload-free, replay-safe, unread-only, and teacher-scoped', async () => {
  const owner = new ClassTeachingReviewTeacherNotificationOwner(new InMemoryClassTeachingReviewTeacherNotificationStore([review]))
  const created = await owner.create({ teacherRef: 'teacher:7', ...review, changeKind: 'generated' })
  const replay = await owner.create({ teacherRef: 'teacher:7', ...review, changeKind: 'generated' })
  assert.equal(replay.notificationRef, created.notificationRef)

  const listed = await owner.listUnread({ teacherRef: 'teacher:7', allowedClassRefs: ['class:9'] })
  assert.equal(listed.items.length, 1)
  assert.deepEqual((await owner.listUnread({ teacherRef: 'teacher:8', allowedClassRefs: ['class:9'] })).items, [])
  assert.equal('payload' in listed.items[0], false)

  const first = await owner.markRead({ teacherRef: 'teacher:7', allowedClassRefs: ['class:9'], notificationRef: created.notificationRef, readAt: '2026-08-30T00:01:00.000Z' })
  const repeated = await owner.markRead({ teacherRef: 'teacher:7', allowedClassRefs: ['class:9'], notificationRef: created.notificationRef, readAt: '2026-08-30T00:02:00.000Z' })
  assert.equal(repeated.readAt, first.readAt)
  assert.deepEqual((await owner.listUnread({ teacherRef: 'teacher:7', allowedClassRefs: ['class:9'] })).items, [])
})

test('teacher review notification rejects review changes and malformed cursor before touching the store', async () => {
  const owner = new ClassTeachingReviewTeacherNotificationOwner(new InMemoryClassTeachingReviewTeacherNotificationStore([review]))
  await assert.rejects(
    owner.create({ teacherRef: 'teacher:7', ...review, revision: 2, changeKind: 'revised' }),
    /教师复盘提醒暂时不可用/,
  )
  await assert.rejects(owner.listUnread({ teacherRef: 'teacher:7', allowedClassRefs: ['class:9'], cursor: 'not-a-cursor' }), /教师复盘提醒游标无效/)
})

test('teacher review notification never reads or marks a row outside the currently allowed classes', async () => {
  const owner = new ClassTeachingReviewTeacherNotificationOwner(new InMemoryClassTeachingReviewTeacherNotificationStore([review]))
  const created = await owner.create({ teacherRef: 'teacher:7', ...review, changeKind: 'generated' })
  assert.deepEqual((await owner.listUnread({ teacherRef: 'teacher:7', allowedClassRefs: ['class:10'] })).items, [])
  await assert.rejects(
    owner.markRead({ teacherRef: 'teacher:7', allowedClassRefs: ['class:10'], notificationRef: created.notificationRef, readAt: '2026-08-30T00:01:00.000Z' }),
    /教师复盘提醒不存在/,
  )
})

test('teacher review notification accepts the contract page maximum and rejects a larger page', async () => {
  const owner = new ClassTeachingReviewTeacherNotificationOwner(new InMemoryClassTeachingReviewTeacherNotificationStore())
  assert.deepEqual(await owner.listUnread({ teacherRef: 'teacher:7', allowedClassRefs: [], limit: 50 }), { items: [], unreadCount: 0, nextCursor: null })
  await assert.rejects(owner.listUnread({ teacherRef: 'teacher:7', allowedClassRefs: [], limit: 51 }), /教师复盘提醒分页参数无效/)
})
