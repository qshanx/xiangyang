import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryIntervention } from '../src/learning-core/adapters/in-memory/in-memory-intervention'
import type { Intervention } from '../src/learning-core/public/v1'

test('TEST-INTERVENTION-001: a future Module can complete and replay a task through Intervention v1', async () => {
  const intervention: Intervention = new InMemoryIntervention([{
    taskRef: 'daily-task:77',
    learnerRef: 'student:8',
    taskType: 'review',
  }])
  const command = {
    type: 'complete_task' as const,
    actor: { actorId: 'student:8', role: 'student' as const },
    context: {
      requestId: 'request-task-1',
      idempotencyKey: 'complete-task-1',
      correlationId: 'cycle-task-1',
      occurredAt: '2026-08-24T08:30:00.000Z',
    },
    taskRef: 'daily-task:77',
  }

  const first = await intervention.dispatch(command)
  const replay = await intervention.dispatch({
    ...command,
    context: {
      ...command.context,
      requestId: 'request-task-retry',
      idempotencyKey: 'complete-task-retry',
      occurredAt: '2026-08-24T08:31:00.000Z',
    },
  })

  assert.deepEqual(first, {
    taskRef: 'daily-task:77',
    learnerRef: 'student:8',
    correlationId: 'cycle-task-1',
    stateVersion: 1,
    status: 'completed',
    completedAt: '2026-08-24T08:30:00.000Z',
    evidenceRefs: ['learning-evidence:1'],
  })
  assert.deepEqual(replay, first)
})

test('TEST-INTERVENTION-008: a student reads only their own tasks scheduled for the current UTC day', async () => {
  const intervention: Intervention = new InMemoryIntervention([
    {
      taskRef: 'daily-task:17',
      learnerRef: 'student:8',
      taskType: 'lesson',
      title: '阅读分数除法',
      description: '完成例题讲解',
      status: 'pending',
      scheduledFor: '2026-08-25T00:00:00.000Z',
    },
    {
      taskRef: 'daily-task:18',
      learnerRef: 'student:8',
      taskType: 'practice',
      title: '完成三道练习',
      status: 'completed',
      scheduledFor: '2026-08-25T00:00:00.000Z',
    },
    {
      taskRef: 'daily-task:19',
      learnerRef: 'student:8',
      taskType: 'review',
      title: '明天再测',
      status: 'pending',
      scheduledFor: '2026-08-26T00:00:00.000Z',
    },
    {
      taskRef: 'daily-task:20',
      learnerRef: 'student:9',
      taskType: 'practice',
      title: '其他学生任务',
      status: 'pending',
      scheduledFor: '2026-08-25T00:00:00.000Z',
    },
  ])

  const result = await intervention.progress({
    view: 'learner_today_tasks',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request:today-tasks',
      correlationId: 'correlation:today-tasks',
      occurredAt: '2026-08-25T08:30:00.000Z',
    },
  })

  assert.deepEqual(result, {
    view: 'learner_today_tasks',
    learnerRef: 'student:8',
    tasks: [
      {
        taskRef: 'daily-task:18',
        taskType: 'practice',
        title: '完成三道练习',
        description: null,
        status: 'completed',
        scheduledFor: '2026-08-25T00:00:00.000Z',
      },
      {
        taskRef: 'daily-task:17',
        taskType: 'lesson',
        title: '阅读分数除法',
        description: '完成例题讲解',
        status: 'pending',
        scheduledFor: '2026-08-25T00:00:00.000Z',
      },
    ],
  })
})

test('TEST-INTERVENTION-002: a bound parent can send one task-linked support reminder and a student can reply through Intervention v1', async () => {
  const intervention: Intervention = new InMemoryIntervention([{
    taskRef: 'daily-task:77',
    learnerRef: 'student:8',
    taskType: 'review',
    title: '复测：代入消元法',
  }], {
    guardianBindings: [{ parentRef: 'parent:3', learnerRef: 'student:8' }],
  })
  const sent = await intervention.dispatch({
    type: 'send_parent_support',
    actor: { actorId: 'parent:3', role: 'parent' },
    learnerRef: 'student:8',
    taskRef: 'daily-task:77',
    shortcut: 'start_now',
    message: '今晚先完成这次复测，需要帮助就告诉我。',
    context: {
      requestId: 'request-support-1',
      idempotencyKey: 'support-1',
      correlationId: 'cycle-support-1',
      occurredAt: '2026-08-25T08:30:00.000Z',
    },
  })

  assert.deepEqual(sent, {
    kind: 'parent_support',
    supportRef: 'learning-reminder:1',
    learnerRef: 'student:8',
    taskRef: 'daily-task:77',
    status: 'sent',
    correlationId: 'cycle-support-1',
    stateVersion: 1,
    sentAt: '2026-08-25T08:30:00.000Z',
  })

  await assert.rejects(
    intervention.dispatch({
      type: 'send_parent_support',
      actor: { actorId: 'parent:3', role: 'parent' },
      learnerRef: 'student:8',
      taskRef: 'daily-task:77',
      shortcut: 'need_help',
      context: {
        requestId: 'request-support-duplicate',
        idempotencyKey: 'support-duplicate',
        correlationId: 'cycle-support-duplicate',
        occurredAt: '2026-08-25T08:31:00.000Z',
      },
    }),
    (error: any) => error?.code === 'invalid_state',
  )

  assert.deepEqual(await intervention.progress({
    view: 'learner_support_inbox',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-inbox-1',
      correlationId: 'cycle-support-1',
      occurredAt: '2026-08-25T08:31:00.000Z',
    },
  }), {
    view: 'learner_support_inbox',
    learnerRef: 'student:8',
    reminders: [{
      supportRef: 'learning-reminder:1',
      parentRef: 'parent:3',
      learnerRef: 'student:8',
      taskRef: 'daily-task:77',
      taskTitle: '复测：代入消元法',
      correlationId: 'cycle-support-1',
      shortcut: 'start_now',
      message: '今晚先完成这次复测，需要帮助就告诉我。',
      status: 'sent',
      sentAt: '2026-08-25T08:30:00.000Z',
      repliedAt: null,
      reply: null,
    }],
  })

  await assert.rejects(
    intervention.dispatch({
      type: 'reply_parent_support',
      actor: { actorId: 'student:8', role: 'student' },
      supportRef: 'learning-reminder:1',
      reply: '马上开始',
      context: {
        requestId: 'request-support-reply-wrong-cycle',
        idempotencyKey: 'support-reply-wrong-cycle',
        correlationId: 'cycle-other',
        occurredAt: '2026-08-25T08:32:00.000Z',
      },
    }),
    (error: any) => error?.code === 'invalid_state',
  )

  const replied = await intervention.dispatch({
    type: 'reply_parent_support',
    actor: { actorId: 'student:8', role: 'student' },
    supportRef: 'learning-reminder:1',
    reply: '马上开始',
    context: {
      requestId: 'request-support-reply-1',
      idempotencyKey: 'support-reply-1',
      correlationId: 'cycle-support-1',
      occurredAt: '2026-08-25T08:32:00.000Z',
    },
  })

  assert.deepEqual(replied, {
    kind: 'parent_support',
    supportRef: 'learning-reminder:1',
    learnerRef: 'student:8',
    taskRef: 'daily-task:77',
    status: 'replied',
    correlationId: 'cycle-support-1',
    stateVersion: 2,
    repliedAt: '2026-08-25T08:32:00.000Z',
    reply: '马上开始',
  })

  assert.deepEqual(await intervention.progress({
    view: 'parent_support_outbox',
    actor: { actorId: 'parent:3', role: 'parent' },
    context: {
      requestId: 'request-outbox-1',
      correlationId: 'cycle-support-1',
      occurredAt: '2026-08-25T08:33:00.000Z',
    },
  }), {
    view: 'parent_support_outbox',
    parentRef: 'parent:3',
    reminders: [{
      supportRef: 'learning-reminder:1',
      parentRef: 'parent:3',
      learnerRef: 'student:8',
      taskRef: 'daily-task:77',
      taskTitle: '复测：代入消元法',
      correlationId: 'cycle-support-1',
      shortcut: 'start_now',
      message: '今晚先完成这次复测，需要帮助就告诉我。',
      status: 'replied',
      sentAt: '2026-08-25T08:30:00.000Z',
      repliedAt: '2026-08-25T08:32:00.000Z',
      reply: '马上开始',
    }],
  })
})
