import * as assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { test } from 'node:test'

test('普通 dry-run 候选报告不能被当成金标审批报告激活', () => {
  const result = spawnSync(process.execPath, [
    '--require',
    'ts-node/register',
    'scripts/batch-rebuild-textbook-outlines.ts',
    '--mode=activate',
    '--document-ids=449',
    '--approved-report=reports/textbook-outline-batch/dry-run-2026-07-19T17-10-08-812Z.json',
  ], {
    cwd: resolve(__dirname, '..'),
    encoding: 'utf8',
  })

  assert.notEqual(result.status, 0)
  assert.match(
    `${result.stderr}\n${result.stdout}`,
    /GOLDEN_OUTLINE_EXACT_MATCH.*dry-run 自校验报告不能用于激活/,
  )
})
