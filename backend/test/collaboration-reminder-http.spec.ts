import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ParentCollaborationReminderController } from '../src/parent/parent-collaboration-reminder.controller'
import { StudentCollaborationReminderController } from '../src/student/student-collaboration-reminder.controller'
import { TeacherCollaborationReminderController } from '../src/teacher/teacher-collaboration-reminder.controller'

test('collaboration reminder HTTP adapters map the three active roles only through public v1', async () => {
  const calls: Array<{ method: string; input: any }> = []
  const collaborationReminder = {
    send: async (input: any) => {
      calls.push({ method: 'send', input })
      return { reminderRef: 'collaboration-reminder:9', replayed: false }
    },
    listInbox: async (input: any) => {
      calls.push({ method: 'listInbox', input })
      return { items: [], nextCursor: null }
    },
    reply: async (input: any) => {
      calls.push({ method: 'reply', input })
      return { reminderRef: input.reminderRef, receipt: input.receipt, repliedAt: input.context.occurredAt, replayed: false }
    },
    listOwnOutbox: async (input: any) => {
      calls.push({ method: 'listOwnOutbox', input })
      return { items: [], nextCursor: null }
    },
    listTimeline: async (input: any) => {
      calls.push({ method: 'listTimeline', input })
      return { items: [], nextCursor: null }
    },
  }
  const parent = new ParentCollaborationReminderController(collaborationReminder as any)
  const teacher = new TeacherCollaborationReminderController(collaborationReminder as any)
  const student = new StudentCollaborationReminderController(collaborationReminder as any)
  const parentReq = request(3, 'parent', 'parent-send', 'family-cycle')
  const teacherReq = request(5, 'teacher', 'teacher-send', 'class-cycle')
  const studentReq = request(8, 'student', 'student-reply', 'family-cycle')

  await parent.send(8, 77, { reminderType: 'start', body: '今晚先完成练习。' }, parentReq)
  await parent.outbox(8, { cursor: 'parent-outbox-cursor' }, parentReq)
  await parent.timeline(8, {}, parentReq)
  await teacher.send(8, 77, { reminderType: 'need_help', body: '不会的题明天一起看。' }, teacherReq)
  await teacher.outbox(8, {}, teacherReq)
  await teacher.timeline(8, { cursor: 'teacher-timeline-cursor' }, teacherReq)
  await student.inbox({ cursor: 'student-inbox-cursor' }, studentReq)
  await student.reply(9, { receipt: 'starting_now' }, studentReq)

  assert.deepEqual(calls.map(({ method, input }) => ({
    method,
    actor: input.actor,
    learnerRef: input.learnerRef,
    taskRef: input.taskRef,
    reminderRef: input.reminderRef,
    reminderType: input.reminderType,
    body: input.body,
    receipt: input.receipt,
    cursor: input.cursor,
    requestId: input.context.requestId,
    correlationId: input.context.correlationId,
    idempotencyKey: input.context.idempotencyKey,
  })), [
    { method: 'send', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', taskRef: 'daily-task:77', reminderRef: undefined, reminderType: 'start', body: '今晚先完成练习。', receipt: undefined, cursor: undefined, requestId: 'parent-send', correlationId: 'family-cycle', idempotencyKey: 'parent-send-key' },
    { method: 'listOwnOutbox', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', taskRef: undefined, reminderRef: undefined, reminderType: undefined, body: undefined, receipt: undefined, cursor: 'parent-outbox-cursor', requestId: 'parent-send', correlationId: 'family-cycle', idempotencyKey: undefined },
    { method: 'listTimeline', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', taskRef: undefined, reminderRef: undefined, reminderType: undefined, body: undefined, receipt: undefined, cursor: undefined, requestId: 'parent-send', correlationId: 'family-cycle', idempotencyKey: undefined },
    { method: 'send', actor: { actorId: 'teacher:5', role: 'teacher' }, learnerRef: 'student:8', taskRef: 'daily-task:77', reminderRef: undefined, reminderType: 'need_help', body: '不会的题明天一起看。', receipt: undefined, cursor: undefined, requestId: 'teacher-send', correlationId: 'class-cycle', idempotencyKey: 'teacher-send-key' },
    { method: 'listOwnOutbox', actor: { actorId: 'teacher:5', role: 'teacher' }, learnerRef: 'student:8', taskRef: undefined, reminderRef: undefined, reminderType: undefined, body: undefined, receipt: undefined, cursor: undefined, requestId: 'teacher-send', correlationId: 'class-cycle', idempotencyKey: undefined },
    { method: 'listTimeline', actor: { actorId: 'teacher:5', role: 'teacher' }, learnerRef: 'student:8', taskRef: undefined, reminderRef: undefined, reminderType: undefined, body: undefined, receipt: undefined, cursor: 'teacher-timeline-cursor', requestId: 'teacher-send', correlationId: 'class-cycle', idempotencyKey: undefined },
    { method: 'listInbox', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', taskRef: undefined, reminderRef: undefined, reminderType: undefined, body: undefined, receipt: undefined, cursor: 'student-inbox-cursor', requestId: 'student-reply', correlationId: 'family-cycle', idempotencyKey: undefined },
    { method: 'reply', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', taskRef: undefined, reminderRef: 'collaboration-reminder:9', reminderType: undefined, body: undefined, receipt: 'starting_now', cursor: undefined, requestId: 'student-reply', correlationId: 'family-cycle', idempotencyKey: 'student-reply-key' },
  ])
})

function request(id: number, activeRole: 'parent' | 'teacher' | 'student', requestId: string, correlationId: string) {
  return {
    user: { id, activeRole, roles: [activeRole] },
    headers: {
      'x-request-id': requestId,
      'x-correlation-id': correlationId,
      'idempotency-key': `${requestId}-key`,
    },
  }
}
