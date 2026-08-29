import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createStudentCollaborationReminderInboxResource } from '../src/modules/student-collaboration-reminder-inbox.ts'

test('学生协作提醒 inbox 只保留展示所需字段', async () => {
  const resource = createStudentCollaborationReminderInboxResource(async () => ({
    items: [{
      reminderRef: 'collaboration-reminder:7', senderKind: 'parent', learnerRef: 'student:8', parentRef: 'parent:3',
      task: { taskRef: 'daily-task:11', taskType: 'practice', title: '完成练习' }, reminderType: 'start',
      body: '今天先完成这一项。', sentAt: '2026-08-29T08:00:00.000Z', receipt: null, repliedAt: null,
    }],
    nextCursor: null,
  }))

  resource.refresh()
  await Promise.resolve()

  assert.deepEqual(resource.state.value, {
    status: 'loaded',
    items: [{ senderKind: 'parent', reminderType: 'start', taskTitle: '完成练习', body: '今天先完成这一项。', sentAt: '2026-08-29T08:00:00.000Z', receiptStatus: 'pending' }],
  })
  resource.dispose()
})
