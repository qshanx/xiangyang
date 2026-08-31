import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryCollaborationReminderStore } from '../src/learning-core/collaboration-reminder/adapters/in-memory-collaboration-reminder-store'
import { CollaborationReminderHandler } from '../src/learning-core/collaboration-reminder/implementation/collaboration-reminder-handler'

const at = '2026-08-29T08:00:00.000Z'
const context = (idempotencyKey: string) => ({ requestId: `request-${idempotencyKey}`, correlationId: `correlation-${idempotencyKey}`, idempotencyKey, occurredAt: at })
const access = { authorize: async (query: any) => ({ decision: 'allow', reason: query.actor.role === 'teacher' ? 'teaching_assignment' : query.actor.role === 'parent' ? 'guardian_binding' : 'self', capability: query.capability, learnerRef: query.learnerRef, projectionScope: query.actor.role === 'teacher' ? 'instructor_summary' : query.actor.role === 'parent' ? 'guardian_summary' : 'learner_full', auditRef: 'audit:1' }) } as any

test('parent reminder reaches learner inbox, student receipt returns to parent timeline, and timeline strips custom body', async () => {
  const store = new InMemoryCollaborationReminderStore(new Map([['student:7:daily-task:9', { taskRef: 'daily-task:9', taskType: 'daily', title: '学习任务' }]]))
  const reminders = new CollaborationReminderHandler(access, store, 'c'.repeat(32))
  const sent = await reminders.send({ actor: { actorId: 'parent:2', role: 'parent' }, learnerRef: 'student:7', taskRef: 'daily-task:9', reminderType: 'start', body: '请先完成今天任务', context: context('send-1') })
  assert.equal(sent.replayed, false)
  assert.equal((await reminders.listInbox({ actor: { actorId: 'student:7', role: 'student' }, learnerRef: 'student:7', context: context('inbox') })).items[0].body, '请先完成今天任务')
  const receipt = await reminders.reply({ actor: { actorId: 'student:7', role: 'student' }, learnerRef: 'student:7', reminderRef: sent.reminderRef, receipt: 'starting_now', context: context('receipt-1') })
  assert.equal(receipt.replayed, false)
  const outbox = await reminders.listOwnOutbox({ actor: { actorId: 'parent:2', role: 'parent' }, learnerRef: 'student:7', context: context('outbox') })
  assert.equal(outbox.items[0].receipt, 'starting_now')
  const timeline = await reminders.listTimeline({ actor: { actorId: 'parent:2', role: 'parent' }, learnerRef: 'student:7', context: context('timeline') })
  assert.equal(timeline.items[0].receiptStatus, 'replied')
  assert.equal(timeline.items[0].receipt, 'starting_now')
  assert.deepEqual(Object.keys(timeline.items[0]).sort(), ['receipt', 'receiptStatus', 'reminderType', 'repliedAt', 'senderKind', 'sentAt', 'task'].sort())
  assert.deepEqual(Object.keys(timeline.items[0].task), ['title', 'destination'])
  await assert.rejects(() => reminders.reply({ actor: { actorId: 'student:7', role: 'student' }, learnerRef: 'student:7', reminderRef: sent.reminderRef, receipt: 'acknowledged', context: context('receipt-2') }), { name: 'LearningCoreError', code: 'invalid_state' })
})

test('same numeric user in parent and teacher roles cannot cross-read private outboxes', async () => {
  const store = new InMemoryCollaborationReminderStore(new Map([['student:7:daily-task:9', { taskRef: 'daily-task:9', taskType: 'daily', title: '学习任务' }]]))
  const reminders = new CollaborationReminderHandler(access, store, 'c'.repeat(32))
  await reminders.send({ actor: { actorId: 'parent:2', role: 'parent' }, learnerRef: 'student:7', taskRef: 'daily-task:9', reminderType: 'start', body: '家长私语', context: context('parent-send') })
  await reminders.send({ actor: { actorId: 'teacher:2', role: 'teacher' }, learnerRef: 'student:7', taskRef: 'daily-task:9', reminderType: 'complete', body: '教师私语', context: context('teacher-send') })
  const parent = await reminders.listOwnOutbox({ actor: { actorId: 'parent:2', role: 'parent' }, learnerRef: 'student:7', context: context('parent-outbox') })
  assert.deepEqual(parent.items.map(item => item.body), ['家长私语'])
  const teacher = await reminders.listOwnOutbox({ actor: { actorId: 'teacher:2', role: 'teacher' }, learnerRef: 'student:7', context: context('teacher-outbox') })
  assert.deepEqual(teacher.items.map(item => item.body), ['教师私语'])
})
