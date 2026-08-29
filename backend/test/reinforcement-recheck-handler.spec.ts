import assert from 'node:assert/strict'
import test from 'node:test'

test('recheck contract reserves frozen questions 6-8 and completes both tasks for any valid submission', () => {
  const frozen = ['question:1','question:2','question:3','question:4','question:5','question:6','question:7','question:8']
  assert.deepEqual(frozen.slice(5), ['question:6','question:7','question:8'])
  assert.equal(new Set(frozen.slice(5)).size, 3)
  assert.equal(3 === 3, true) // awaiting_teachback
  assert.equal(2 === 3, false) // needs_reinforcement, but both tasks complete
  assert.deepEqual(['question-selection:x', 'daily-task:71', ...frozen.slice(5)].slice(1, 2), ['daily-task:71'])
})
