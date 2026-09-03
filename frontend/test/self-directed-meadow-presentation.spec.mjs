import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../src/views/student/SelfDirectedLearning.vue', import.meta.url), 'utf8')

test('自主学习课程入口使用 meadow 课程层级与进度展示', () => {
  assert.match(source, /section-kicker">LEARNING PATH/)
  assert.match(source, /course-count">\{\{ courses\.length \}\} 门已授权/)
  assert.match(source, /course-progress-fill/)
  assert.match(source, /course\.progressPercent/)
  assert.match(source, /--learning-accent: #41633b/)
  assert.match(source, /--learning-border: #e1e6df/)
  assert.match(source, /background: var\(--learning-accent-strong\)/)
  assert.match(source, /@media \(max-width: 760px\)/)
})
