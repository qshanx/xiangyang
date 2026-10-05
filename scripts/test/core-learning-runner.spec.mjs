import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runTests } from '../run-core-learning-tests.mjs'

test('browser core gate includes vocabulary and lesson animation learner journeys', () => {
  const suites = JSON.parse(readFileSync(new URL('../core-learning-suites.json', import.meta.url), 'utf8'))
  assert.ok(suites.browser.includes('test/vocabulary-coach.browser.integration.spec.mjs'))
  assert.ok(suites.browser.includes('test/lesson-animation.browser.integration.spec.mjs'))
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

test('模块浏览器沿用当前环境登记清单，登记用例失败仍阻断', async () => {
  const { mkdirSync, copyFileSync } = await import('node:fs')
  const { spawnSync } = await import('node:child_process')
  const root = mkdtempSync(join(tmpdir(), 'core-module-browser-'))
  try {
    mkdirSync(join(root, 'scripts'), { recursive: true })
    mkdirSync(join(root, 'frontend/test'), { recursive: true })
    for (const file of ['run-core-learning-tests.mjs', 'local-ci-modules.mjs']) copyFileSync(new URL('../' + file, import.meta.url), join(root, 'scripts', file))
    const registered = 'ai-coach-registered.browser.integration.spec.mjs'
    writeFileSync(join(root, 'scripts/core-learning-suites.json'), JSON.stringify({ frontend: [], browser: ['test/' + registered], 'browser-postgres': ['test/ai-coach-postgres.browser.integration.spec.mjs'] }))
    const header = "import test from 'node:test';\n"
    const selected = join(root, 'frontend/test', registered)
    writeFileSync(selected, header + "test('registered path',()=>{})")
    writeFileSync(join(root, 'frontend/test/ai-coach-postgres.browser.integration.spec.mjs'), header + "test('other environment',{skip:'requires PostgreSQL'},()=>{})")
    writeFileSync(join(root, 'frontend/test/ai-coach-unregistered.browser.integration.spec.mjs'), header + "test('unregistered path',()=>{throw Error('not registered in this environment')})")
    const run = () => spawnSync(process.execPath, ['scripts/run-core-learning-tests.mjs', 'browser'], { cwd: root, env: { ...process.env, LOCAL_CI_BUSINESS_MODULE: 'student-learning', CORE_CI_ARTIFACTS: join(root, 'artifacts') }, encoding: 'utf8', timeout: 30000 })
    const passing = run()
    assert.equal(passing.status, 0, passing.stdout + passing.stderr)
    assert.match(passing.stdout, /# tests 1/)
    assert.match(passing.stdout, /# skipped 0/)
    assert.doesNotMatch(passing.stdout, /other environment|unregistered path/)
    writeFileSync(selected, header + "test('registered path',()=>{throw Error('registered failure must block')})")
    const failing = run()
    assert.notEqual(failing.status, 0)
    assert.match(failing.stdout, /registered failure must block/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
