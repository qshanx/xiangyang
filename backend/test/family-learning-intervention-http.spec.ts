import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import {
  ParentLearningController,
  StudentLearningReminderController,
} from '../src/family-learning/family-learning.controller'

test('family reminder HTTP adapters route requests only through Intervention', async () => {
  const commands: any[] = []
  const queries: any[] = []
  const intervention = {
    dispatch: async (command: any) => {
      commands.push(command)
      return {
        kind: 'parent_support',
        supportRef: 'learning-reminder:5',
        learnerRef: 'student:8',
        taskRef: 'daily-task:77',
        status: 'sent',
        correlationId: command.context.correlationId,
        stateVersion: 1,
        sentAt: command.context.occurredAt,
      }
    },
    progress: async (query: any) => {
      queries.push(query)
      return { view: query.view, reminders: [] }
    },
  }
  const accessQueries: any[] = []
  const projectionQueries: any[] = []
  const access = {
    listBoundLearners: async (query: any) => {
      accessQueries.push(query)
      return {
        learners: [{
          learnerRef: 'student:8',
          displayName: '小明',
          accessMode: 'guardian_binding',
        }],
        auditRef: 'audit:1',
      }
    },
  }
  const projection = {
    read: async (query: any) => {
      projectionQueries.push(query)
      return {
        view: 'guardian_learning_overview',
        child: { displayName: '小明', gradeName: '八年级' },
        summary: { pendingTasks: 1, completedTasks: 0, recentMicroAssessments: 1, initialMasteryCount: 0 },
        tasks: [],
        weakKnowledgePoints: [],
      }
    },
  }
  const parent = new ParentLearningController(intervention as any, access as any, projection as any, {} as any, {
    read: async () => ({ status: 'unavailable' }),
  })
  const student = new StudentLearningReminderController(intervention as any)
  const parentReq = {
    user: { id: 3, roles: ['parent'] },
    headers: {
      'x-request-id': 'request-parent-1',
      'x-correlation-id': 'cycle-parent-1',
      'idempotency-key': 'support-send-1',
    },
  }

  await parent.sendReminder(8, 77, {
    shortcut: 'start_now',
    message: '今晚先完成这次复测。',
  }, parentReq)
  assert.deepEqual(await parent.getChildren(parentReq), [{
    id: 8,
    name: '小明',
    avatar: null,
    relation: '',
    gradeName: '',
    accessMode: 'guardian_binding',
  }])
  assert.equal((await parent.getOverview(8, parentReq)).child.name, '小明')
  await parent.getReminders(parentReq)

  await student.getReminders({
    user: { id: 8, roles: ['student'] },
    headers: { 'x-request-id': 'request-student-1' },
  })
  await student.reply(5, { reply: '马上开始' }, {
    user: { id: 8, roles: ['student'] },
    headers: {
      'x-request-id': 'request-student-2',
      'x-correlation-id': 'cycle-parent-1',
      'idempotency-key': 'support-reply-1',
    },
  })

  assert.deepEqual(commands.map(command => ({
    type: command.type,
    actor: command.actor,
    learnerRef: command.learnerRef,
    taskRef: command.taskRef,
    supportRef: command.supportRef,
    shortcut: command.shortcut,
    reply: command.reply,
    message: command.message,
    requestId: command.context.requestId,
    idempotencyKey: command.context.idempotencyKey,
    correlationId: command.context.correlationId,
  })), [{
    type: 'send_parent_support',
    actor: { actorId: 'parent:3', role: 'parent' },
    learnerRef: 'student:8',
    taskRef: 'daily-task:77',
    supportRef: undefined,
    shortcut: 'start_now',
    reply: undefined,
    message: '今晚先完成这次复测。',
    requestId: 'request-parent-1',
    idempotencyKey: 'support-send-1',
    correlationId: 'cycle-parent-1',
  }, {
    type: 'reply_parent_support',
    actor: { actorId: 'student:8', role: 'student' },
    learnerRef: undefined,
    taskRef: undefined,
    supportRef: 'learning-reminder:5',
    shortcut: undefined,
    reply: '马上开始',
    message: undefined,
    requestId: 'request-student-2',
    idempotencyKey: 'support-reply-1',
    correlationId: 'cycle-parent-1',
  }])
  assert.deepEqual(queries.map(query => ({
    view: query.view,
    actor: query.actor,
    requestId: query.context.requestId,
  })), [{
    view: 'parent_support_outbox',
    actor: { actorId: 'parent:3', role: 'parent' },
    requestId: 'request-parent-1',
  }, {
    view: 'learner_support_inbox',
    actor: { actorId: 'student:8', role: 'student' },
    requestId: 'request-student-1',
  }])
  assert.deepEqual(accessQueries.map(query => query.actor), [{ actorId: 'parent:3', role: 'parent' }])
  assert.deepEqual(projectionQueries.map(query => ({
    view: query.view,
    actor: query.actor,
    learnerRef: query.learnerRef,
  })), [{
    view: 'guardian_learning_overview',
    actor: { actorId: 'parent:3', role: 'parent' },
    learnerRef: 'student:8',
  }])
})
