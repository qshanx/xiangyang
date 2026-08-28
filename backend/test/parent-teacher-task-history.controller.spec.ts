import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ParentTeacherTaskHistoryController } from '../src/parent/parent-teacher-task-history.controller'

test('parent history list and task detail reauthorize before invoking their distinct safe views', async () => {
  const calls: any[] = []
  const intervention = { progress: async (query: any) => { calls.push(['progress', query]); return query } }
  const access = { authorize: async (query: any) => { calls.push(['authorize', query]); return { decision: 'allow' } } }
  const controller = new ParentTeacherTaskHistoryController(intervention as any, access as any)
  const req = { user: { id: 9, activeRole: 'parent' }, headers: { 'x-request-id': 'request-9' } }

  await controller.history('11', undefined, undefined, req)
  await controller.detail('11', '71', req)

  assert.deepEqual(calls.map(([kind, value]) => [kind, value.view || value.capability, value.learnerRef, value.taskRef]), [
    ['authorize', 'teacher_task.history.guardian', 'student:11', undefined],
    ['progress', 'authorized_teacher_task_history', 'student:11', undefined],
    ['authorize', 'teacher_task.history.guardian', 'student:11', undefined],
    ['progress', 'authorized_teacher_task_history_detail', 'student:11', 'daily-task:71'],
  ])
})
