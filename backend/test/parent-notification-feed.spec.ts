import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ParentNotificationFeedHandler } from '../src/learning-core/parent-notification-feed/implementation/parent-notification-feed-handler'

const context = { requestId: 'feed-request', correlationId: 'feed-correlation', occurredAt: '2026-08-29T10:00:00.000Z' }
const access = { authorize: async () => ({ decision: 'allow', reason: 'guardian_binding', capability: 'parent_task_summary.read', learnerRef: 'student:8', parentRef: 'parent:3', projectionScope: 'guardian_summary', auditRef: 'audit:1' }) } as any
const collaboration = { listParentNotificationSafe: async () => ({ items: [
  { reminderRef: 'collaboration-reminder:2', kind: 'teacher_reminder_sent', occurredAt: '2026-08-29T09:00:00.000Z', task: { taskRef: 'daily-task:7', taskType: 'daily', title: '每日任务' } },
  { reminderRef: 'collaboration-reminder:2', kind: 'student_reminder_receipt', occurredAt: '2026-08-29T09:10:00.000Z', receipt: 'acknowledged', task: { taskRef: 'daily-task:7', taskType: 'daily', title: '每日任务' } },
] , nextCursor: null }) } as any
const periodicReports = { list: async () => ({ items: [{
  sourceIdentity: 'periodic-report-range:8f7282ed2ba00a97a6faa36c3b980ce7',
  title: '自然周学习总结',
  range: { type: 'week', localStart: '2026-08-18', localEnd: '2026-08-24', timezone: 'Asia/Shanghai' },
  occurredAt: '2026-08-29T09:30:00.000Z',
  destination: { kind: 'parent_periodic_report', summaryRef: 'periodic-learning-summary:week-r2' },
}], nextCursor: null }) } as any

test('parent feed merges its available safe source and returns only whitelist projections', async () => {
  const asOfs: string[] = []
  const taskReminders = { list: async (input: any) => {
    asOfs.push(input.asOf)
    return [{ sourceIdentity: 'task-reminder:daily-task:5', occurredAt: '2026-08-29T09:20:00.000Z', destination: { kind: 'parent_task_summary' as const, ref: 'opaque-task-destination' } }]
  } }
  const teacherFeedback = { list: async (input: any) => {
    asOfs.push(input.asOf)
    return [{ sourceIdentity: 'teacher-task-feedback:feedback-1', occurredAt: '2026-08-29T09:25:00.000Z' }]
  } }
  const feed = new ParentNotificationFeedHandler(access, collaboration, 'n'.repeat(32), periodicReports, taskReminders, teacherFeedback)
  const result = await feed.list({ actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context })
  assert.deepEqual(asOfs, [context.occurredAt, context.occurredAt])
  assert.deepEqual(result.items.map(item => [item.summary, item.occurredAt]), [['学习报告已更新', '2026-08-29T09:30:00.000Z'], ['教师已就该任务提供反馈', '2026-08-29T09:25:00.000Z'], ['学习任务提醒', '2026-08-29T09:20:00.000Z'], ['学生已提交回执', '2026-08-29T09:10:00.000Z'], ['班主任发出提醒', '2026-08-29T09:00:00.000Z']])
  assert.deepEqual(Object.keys(result.items[0]).sort(), ['destination', 'occurredAt', 'source', 'summary'])
})

test('malformed or unavailable collaboration source is silently hidden without exposing its state', async () => {
  const feed = new ParentNotificationFeedHandler(access, { listParentNotificationSafe: async () => ({ items: [{ reminderRef: 'x', kind: 'teacher_reminder_sent', occurredAt: 'bad', task: { taskRef: 'bad' } }], nextCursor: null }) } as any, 'n'.repeat(32))
  assert.deepEqual((await feed.list({ actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context })).items, [])
})

test('a paged collaboration source reaches its second source page and emits a global continuation cursor', async () => {
  const source = { listParentNotificationSafe: async (input: any) => {
    const page = input.cursor ? [20] : Array.from({ length: 20 }, (_, index) => index)
    return {
      items: page.map(index => ({ reminderRef: `collaboration-reminder:${index + 1}`, kind: 'teacher_reminder_sent', occurredAt: `2026-08-29T09:${String(59 - index).padStart(2, '0')}:00.000Z`, task: { taskRef: `daily-task:${index + 1}`, taskType: 'daily', title: '每日任务' } })),
      nextCursor: input.cursor ? null : 'second-page',
    }
  } }
  const feed = new ParentNotificationFeedHandler(access, source as any, 'n'.repeat(32))
  const first = await feed.list({ actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context })
  assert.equal(first.items.length, 20)
  assert.ok(first.nextCursor)
  const second = await feed.list({ actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', cursor: first.nextCursor!, context: { ...context, occurredAt: '2026-08-29T11:00:00.000Z' } })
  assert.equal(second.items.length, 1)
  assert.equal(second.nextCursor, null)
})
