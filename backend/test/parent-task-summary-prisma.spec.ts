import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaParentTaskSummaryReminderReader, PrismaParentTaskSummaryTaskReader } from '../src/learning-core/intervention/adapters/prisma/prisma-parent-task-summary-readers'

test('Prisma reminder reader selects only safe columns and uses asOf tuple keyset', async () => {
  let args: any
  const reader = new PrismaParentTaskSummaryReminderReader({ learningReminder: { findMany: async (value: any) => {
    args = value
    return [{ dailyTaskId: 10, sentAt: new Date('2026-08-28T07:00:00.000Z') }]
  } } } as any)
  const result = await reader.listForLearner({
    learnerRef: 'student:8', asOf: '2026-08-28T08:00:00.000Z',
    after: { sentAt: '2026-08-28T07:00:00.000Z', dailyTaskId: 10 }, take: 20,
  })
  assert.deepEqual(result, [{ taskRef: 'daily-task:10', sentAt: '2026-08-28T07:00:00.000Z' }])
  assert.deepEqual(args.select, { dailyTaskId: true, sentAt: true })
  assert.deepEqual(args.orderBy, [{ sentAt: 'desc' }, { dailyTaskId: 'desc' }])
  assert.equal(args.take, 20)
  assert.deepEqual(args.where.sentAt, { lte: new Date('2026-08-28T08:00:00.000Z') })
  assert.deepEqual(args.where.OR, [
    { sentAt: { lt: new Date('2026-08-28T07:00:00.000Z') } },
    { sentAt: new Date('2026-08-28T07:00:00.000Z'), dailyTaskId: { lt: 10 } },
  ])
  assert.equal(JSON.stringify(args.select).includes('parentId'), false)
  assert.equal(JSON.stringify(args.select).includes('message'), false)
})

test('task reader validates teacher publication time and derives no due date for normal daily tasks', async () => {
  const normal = new PrismaParentTaskSummaryTaskReader({ studyTasksDaily: { findFirst: async () => ({ id: 10, userId: 8, taskType: 'daily', status: 'pending', taskDate: new Date('2026-08-28T00:00:00.000Z'), sourceType: 'weak_point', sourceId: 4 }) } } as any)
  assert.deepEqual(await normal.findForLearnerTask({ learnerRef: 'student:8', taskRef: 'daily-task:10' }), {
    taskRef: 'daily-task:10', taskType: 'daily', status: 'pending', plannedAt: '2026-08-28T00:00:00.000Z', dueAt: null,
  })
  const teacher = new PrismaParentTaskSummaryTaskReader({
    studyTasksDaily: { findFirst: async () => ({ id: 11, userId: 8, taskType: 'lesson', status: 'pending', taskDate: new Date('2026-08-28T00:00:00.000Z'), sourceType: 'teacher_assignment', sourceId: 2 }) },
    teacherTaskPublication: { findUnique: async () => ({ scheduledFor: new Date('2026-08-29T00:00:00.000Z'), dueAt: null }) },
  } as any)
  await assert.rejects(() => teacher.findForLearnerTask({ learnerRef: 'student:8', taskRef: 'daily-task:11' }), /教师任务发布时间不一致/)
})
