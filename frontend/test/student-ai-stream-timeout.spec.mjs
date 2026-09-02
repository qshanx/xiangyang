import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const source = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')

test('student AI stream uses an inactivity timeout and always clears the pending placeholder', () => {
  assert.match(source, /const armSseTimeout = \(\) =>/)
  assert.match(source, /armSseTimeout\(\)[\s\S]*await reader\.read\(\)[\s\S]*armSseTimeout\(\)/)
  assert.match(source, /}, 60000\)/)
  assert.match(source, /catch \(err\) \{\s*if \(streamTimedOut\)/)
  assert.doesNotMatch(source, /const sseTimeout = setTimeout/)
})
