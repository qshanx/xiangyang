import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('lesson completion never guesses and completes an unrelated daily task', () => {
  const source = readFileSync(new URL('../src/views/student/LessonView.vue', import.meta.url), 'utf8')

  assert.doesNotMatch(source, /daily-tasks/)
  assert.doesNotMatch(source, /from '@\/api\/request'/)
})
