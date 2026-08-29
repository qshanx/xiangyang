import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createStudentCollaborationReminderInboxResource } from '../src/modules/student-collaboration-reminder-inbox.ts'

test('学生可以回复一条协作提醒并在成功后更新本地状态', async () => {
  const replies = []
  const resource = createStudentCollaborationReminderInboxResource({
    load: async () => ({
      items: [{
        reminderRef: 'collaboration-reminder:7', senderKind: 'parent', learnerRef: 'student:8', parentRef: 'parent:3',
        task: { taskRef: 'daily-task:11', taskType: 'practice', title: '完成练习' }, reminderType: 'start',
        body: '今天先完成这一项。', sentAt: '2026-08-29T08:00:00.000Z', receipt: null, repliedAt: null,
      }],
      nextCursor: null,
    }),
    reply: async (reminderRef, receipt) => {
      replies.push({ reminderRef, receipt })
      return { reminderRef, receipt, repliedAt: '2026-08-29T08:01:00.000Z', replayed: false }
    },
  })

  resource.refresh()
  await Promise.resolve()

  assert.deepEqual(resource.state.value, {
    status: 'loaded',
    items: [{ reminderRef: 'collaboration-reminder:7', senderKind: 'parent', reminderType: 'start', taskTitle: '完成练习', body: '今天先完成这一项。', sentAt: '2026-08-29T08:00:00.000Z', receiptStatus: 'pending' }],
    replyingRef: null,
    actionError: false,
  })
  resource.reply('collaboration-reminder:7', 'starting_now')
  await Promise.resolve()
  assert.deepEqual(replies, [{ reminderRef: 'collaboration-reminder:7', receipt: 'starting_now' }])
  assert.equal(resource.state.value.status, 'loaded')
  assert.equal(resource.state.value.items[0].receiptStatus, 'replied')
  resource.dispose()
})
