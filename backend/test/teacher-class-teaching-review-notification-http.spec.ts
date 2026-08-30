import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { TeacherClassTeachingReviewNotificationController } from '../src/teacher/teacher-class-teaching-review-notification.controller'

const notificationRef = `class-teaching-review-notification:${'a'.repeat(48)}`
const request = { user: { id: 7, activeRole: 'teacher' }, headers: { 'x-request-id': 'notification-request', 'x-correlation-id': 'notification-correlation' } }

test('teacher notification HTTP reauthorizes class scope and forwards it to the private owner', async () => {
  const calls: any[] = []
  const controller = new TeacherClassTeachingReviewNotificationController({
    async listUnread(input: any) { calls.push(['list', input]); return { items: [], unreadCount: 0, nextCursor: null } },
    async markRead(input: any) { calls.push(['read', input]); return { notificationRef: input.notificationRef, readAt: '2026-08-30T00:01:00.000Z' } },
  } as any, {
    async listAuthorizedClasses(input: any) { calls.push(['access', input]); return { classes: [{ classRef: 'class:9', displayName: '九班', learnerCount: 20, accessScope: { role: 'head_teacher', coverage: 'class_summary' } }], auditRef: 'learning-access-audit:1' } },
  } as any)

  assert.deepEqual(await controller.list({ limit: '50' }, request), { items: [], unreadCount: 0, nextCursor: null })
  assert.deepEqual(await controller.markRead(notificationRef, request), { notificationRef, readAt: '2026-08-30T00:01:00.000Z' })
  assert.deepEqual(calls.filter(([kind]) => kind === 'list' || kind === 'read').map(([, input]) => input.allowedClassRefs), [['class:9'], ['class:9']])
  assert.equal(calls.filter(([kind]) => kind === 'access').every(([, input]) => input.capability === 'teacher_class_context.read' && input.actor.actorId === 'teacher:7'), true)
})

test('teacher notification HTTP hides unknown, cross-class, and revoked reads as not found', async () => {
  const controller = new TeacherClassTeachingReviewNotificationController({
    async listUnread() { return { items: [], unreadCount: 0, nextCursor: null } },
    async markRead() { throw new LearningCoreError('not_found', 'missing') },
  } as any, { async listAuthorizedClasses() { return { classes: ['class:9'].map(classRef => ({ classRef, displayName: '九班', learnerCount: 20, accessScope: { role: 'head_teacher', coverage: 'class_summary' } })), auditRef: 'learning-access-audit:1' } } } as any)
  await assert.rejects(controller.markRead(notificationRef, request), (error: any) => error?.getStatus?.() === 404)

  const revoked = new TeacherClassTeachingReviewNotificationController({ async markRead() { throw new Error('must not read') } } as any, { async listAuthorizedClasses() { throw new LearningCoreError('forbidden', 'revoked') } } as any)
  await assert.rejects(revoked.markRead(notificationRef, request), (error: any) => error?.getStatus?.() === 404)
})
