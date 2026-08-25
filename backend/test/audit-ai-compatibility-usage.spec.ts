import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

test('compatibility usage audit counts route-family tags without parsing user data', () => {
  const result = execFileSync(process.execPath, [
    join(process.cwd(), '../scripts/audit-ai-compatibility-usage.mjs'),
    join(process.cwd(), 'test/fixtures/ai-compatibility-access.txt'),
  ], { encoding: 'utf8' })

  assert.deepEqual(JSON.parse(result).counts, {
    student_ai_v1: 2,
    student_ai_v2: 1,
  })
})
