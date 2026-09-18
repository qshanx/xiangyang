import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runTests } from '../run-core-learning-tests.mjs'

test('browser core gate includes the vocabulary learner journey', () => {
  const suites = JSON.parse(readFileSync(new URL('../core-learning-suites.json', import.meta.url), 'utf8'))
  assert.ok(suites.browser.includes('test/vocabulary-coach.browser.integration.spec.mjs'))
  assert.ok(suites.postgres.includes('test/vocabulary-learning.postgres.integration.spec.ts'))
})

test('a child that exits without TAP cannot report success', () => {
  for (const code of [0, 7]) {
    const result = runTests(['-e', `process.exit(${code})`])
    assert.equal(result.output, '')
    assert.equal(result.success, false)
  }
})

for (const [label, body, expected] of [
  ['passing behavior', "test('sum', () => assert.equal(1 + 1, 2))", true],
  ['broken behavior', "test('sum', () => assert.equal(1 + 1, 3))", false],
  ['skipped environment', "test('database', { skip: 'missing database' }, () => {})", false],
  ['empty suite', '', false],
  ['syntax error', 'this is invalid syntax', false],
  ['exit without TAP', 'process.exit(7)', false],
  ['todo', "test.todo('unfinished')", false],
]) {
  test(`strict core gate: ${label}`, () => {
    const directory = mkdtempSync(join(tmpdir(), 'core-gate-'))
    try {
      const file = join(directory, 'probe.mjs')
      writeFileSync(file, `import test from 'node:test'; import assert from 'node:assert/strict';\n${body}\n`)
      const result = runTests(['--test', '--test-reporter=tap', file])
      assert.equal(result.success, expected, result.output)
    } finally { rmSync(directory, { recursive: true, force: true }) }
  })
}
