import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('lesson completion never guesses and completes an unrelated daily task', () => {
  const source = readFileSync(new URL('../src/views/student/LessonView.vue', import.meta.url), 'utf8')

  assert.doesNotMatch(source, /daily-tasks/)
  assert.doesNotMatch(source, /from '@\/api\/request'/)
})

test('teacher task cards complete only their displayed stable task identity', () => {
  const source = readFileSync(new URL('../src/views/student/Dashboard.vue', import.meta.url), 'utf8')

  assert.match(source, /completeDailyTask\(task\.id\)/)
  assert.match(source, /completeTeacherTask\(task\)/)
  assert.match(source, /query: \{ taskId: String\(task\.id\) \}/)
})
