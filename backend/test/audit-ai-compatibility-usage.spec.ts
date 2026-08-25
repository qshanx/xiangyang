import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

test('compatibility usage audit retains every route when no 30-day window is requested', () => {
  const result = execFileSync(process.execPath, [
    join(process.cwd(), '../scripts/audit-ai-compatibility-usage.mjs'),
    join(process.cwd(), 'test/fixtures/ai-compatibility-access.txt'),
  ], { encoding: 'utf8' })

  const report = JSON.parse(result)
  assert.deepEqual(report.counts, {
    student_ai_v1: 2,
    student_ai_v2: 1,
  })
  assert.equal(report.window.status, 'window_not_requested')
  assert.deepEqual(report.decision, { student_ai_v1: 'retain', student_ai_v2: 'retain' })
})

test('compatibility usage audit marks only a zero-traffic route for review after a covered 30-day window', () => {
  const result = execFileSync(process.execPath, [
    join(process.cwd(), '../scripts/audit-ai-compatibility-usage.mjs'),
    '--from=2026-07-27',
    '--to=2026-08-25',
    join(process.cwd(), 'test/fixtures/ai-compatibility-v1-only-30-days.txt'),
  ], { encoding: 'utf8' })

  const report = JSON.parse(result)
  assert.equal(report.window.status, 'log_span_covered')
  assert.deepEqual(report.decision, {
    student_ai_v1: 'retain',
    student_ai_v2: 'candidate_for_review',
  })
})
