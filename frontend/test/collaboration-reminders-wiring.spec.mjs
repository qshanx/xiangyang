import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('三端协作提醒入口复用同一任务提醒 API，并让学生回执回到家长/教师时间线', () => {
  const api = source('src/api/collaboration-reminders.ts')
  const routes = source('src/router/index.ts')
  const student = source('src/views/student/CollaborationReminders.vue')
  const parent = source('src/views/parent/CollaborationReminders.vue')
  const teacher = source('src/views/teacher/CollaborationReminders.vue')

  assert.match(api, /parent\/children\/\$\{positive\(childId\)\}\/collaboration-reminders\/tasks\/\$\{positive\(taskId\)\}/)
  assert.match(api, /teacher\/students\/\$\{positive\(studentId\)\}\/collaboration-reminders\/tasks\/\$\{positive\(taskId\)\}/)
  assert.match(api, /student\/collaboration-reminders\/\$\{id\}\/receipt/)
  assert.match(api, /collaboration-reminders\/timeline/)
  assert.match(student, /replyToCollaborationReminder/)
  assert.match(parent, /sendParentCollaborationReminder/)
  assert.match(teacher, /sendTeacherCollaborationReminder/)
  assert.match(routes, /StudentCollaborationReminders/)
  assert.match(routes, /ParentCollaborationReminders/)
  assert.match(routes, /TeacherCollaborationReminders/)
})
