import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaParentSupportProcessor } from '../src/learning-core/adapters/prisma/prisma-parent-support-processor'

const sentContext = {
  requestId: 'request-support-1',
  idempotencyKey: 'support-1',
  correlationId: 'cycle-support-1',
  occurredAt: '2026-08-25T08:30:00.000Z',
}

test('Prisma parent support Adapter preserves task ownership, idempotency and reply state transitions', async () => {
  let nextId = 1
  const reminders: any[] = []
  const task = { id: 77, userId: 8, title: '复测：代入消元法', status: 'pending' }
  const store: any = {
    studyTasksDaily: {
      findFirst: async ({ where }: any) => (
        where.id === task.id && where.userId === task.userId ? task : null
      ),
    },
    learningReminder: {
      findUnique: async ({ where }: any) => reminders.find(item => (
        (where.id !== undefined && item.id === where.id)
        || (where.dailyTaskId !== undefined && item.dailyTaskId === where.dailyTaskId)
        || (where.idempotencyKey !== undefined && item.idempotencyKey === where.idempotencyKey)
        || (where.replyIdempotencyKey !== undefined && item.replyIdempotencyKey === where.replyIdempotencyKey)
      )) || null,
      findFirst: async ({ where }: any) => reminders.find(item => (
        (where.id === undefined || item.id === where.id)
        && (where.childId === undefined || item.childId === where.childId)
        && (where.status === undefined || item.status === where.status)
      )) || null,
      create: async ({ data }: any) => {
        const created = { id: nextId++, reply: null, repliedAt: null, readAt: null, ...data }
        reminders.push(created)
        return created
      },
      updateMany: async ({ where, data }: any) => {
        const reminder = reminders.find(item => (
          item.id === where.id && item.childId === where.childId && item.status === where.status
        ))
        if (!reminder) return { count: 0 }
        for (const [key, value] of Object.entries(data)) {
          reminder[key] = typeof value === 'object' && value && 'increment' in value
            ? reminder[key] + (value as any).increment
            : value
        }
        return { count: 1 }
      },
      findMany: async ({ where }: any) => reminders
        .filter(item => (
          (where.parentId === undefined || item.parentId === where.parentId)
          && (where.childId === undefined || item.childId === where.childId)
        ))
        .map(item => ({ ...item, dailyTask: { id: task.id, title: task.title } })),
    },
    $transaction: async (work: any) => work(store),
  }
  const processor = new PrismaParentSupportProcessor(store)

  const sent = await processor.send({
    parentRef: 'parent:3',
    learnerRef: 'student:8',
    taskRef: 'daily-task:77',
    shortcut: 'start_now',
    message: '今晚先完成这次复测。',
    context: sentContext,
  })
  assert.deepEqual(sent, {
    supportRef: 'learning-reminder:1',
    learnerRef: 'student:8',
    taskRef: 'daily-task:77',
    status: 'sent',
    correlationId: 'cycle-support-1',
    stateVersion: 1,
    sentAt: '2026-08-25T08:30:00.000Z',
  })
  assert.deepEqual(await processor.send({
    parentRef: 'parent:3',
    learnerRef: 'student:8',
    taskRef: 'daily-task:77',
    shortcut: 'start_now',
    message: '今晚先完成这次复测。',
    context: { ...sentContext, requestId: 'request-support-retry' },
  }), sent)

  assert.deepEqual(await processor.listForLearner('student:8'), [{
    supportRef: 'learning-reminder:1',
    parentRef: 'parent:3',
    learnerRef: 'student:8',
    taskRef: 'daily-task:77',
    taskTitle: '复测：代入消元法',
    correlationId: 'cycle-support-1',
    shortcut: 'start_now',
    message: '今晚先完成这次复测。',
    status: 'sent',
    sentAt: '2026-08-25T08:30:00.000Z',
    repliedAt: null,
    reply: null,
  }])

  const replied = await processor.reply({
    learnerRef: 'student:8',
    supportRef: 'learning-reminder:1',
    reply: '马上开始',
    context: {
      requestId: 'request-support-reply',
      idempotencyKey: 'support-reply-1',
      correlationId: 'cycle-support-1',
      occurredAt: '2026-08-25T08:32:00.000Z',
    },
  })
  assert.deepEqual(replied, {
    supportRef: 'learning-reminder:1',
    learnerRef: 'student:8',
    taskRef: 'daily-task:77',
    status: 'replied',
    correlationId: 'cycle-support-1',
    stateVersion: 2,
    repliedAt: '2026-08-25T08:32:00.000Z',
    reply: '马上开始',
  })
})
