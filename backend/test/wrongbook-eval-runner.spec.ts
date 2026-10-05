import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import * as assert from 'node:assert/strict'

test('wrongbook eval rejects transport, persistence and unsupported scoring evidence', () => {
  // A nested node:test must run its own test process, not inherit the parent's IPC context.
  const { NODE_TEST_CONTEXT: _context, ...env } = process.env
  const output = execFileSync(process.execPath, ['--experimental-strip-types', '--test', '--test-reporter=tap', 'scripts/wrongbook-eval/eval.test.mjs', 'scripts/wrongbook-eval/teaching-replay.test.mjs', 'scripts/wrongbook-eval/teaching-replay-cli.test.mjs'], {
    cwd: resolve(__dirname, '../..'), env, encoding: 'utf8', stdio: 'pipe', timeout: 30_000,
  })
  assert.match(output, /^# tests [1-9]\d*$/m)
  assert.match(output, /^# fail 0$/m)
})
