import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

test('the private insight rebuild command keeps bounded, resumable, serial recovery semantics', () => {
  const source = readFileSync(resolve(__dirname, '../scripts/rebuild-learner-insights.ts'), 'utf8')

  assert.match(source, /const TAKE = 100/)
  assert.match(source, /--cursor=/)
  assert.match(source, /groupBy\(\{[\s\S]*by: \['learnerId'\][\s\S]*take: TAKE/)
  assert.match(source, /for \(const learner of learners\)/)
  assert.match(source, /status: 'rebuilt'/)
  assert.match(source, /status: 'failed'/)
  assert.match(source, /status: 'batch_complete'/)
  assert.match(source, /process\.exitCode = 1/)
})
