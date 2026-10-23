import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runTests } from '../run-core-learning-tests.mjs'
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'

test('browser has an 18-minute whole-suite watchdog without changing other suites or explicit deadlines', t => {
  const timeouts = []
  const stub = t.mock.method(childProcess, 'spawnSync', (_command, _args, options) => {
    timeouts.push(options.timeout)
    return { status: 0, signal: null, stdout: 'TAP version 13\n# Subtest: bounded behavior\nok 1 - bounded behavior\n# tests 1\n# pass 1\n# fail 0\n# skipped 0\n# cancelled 0\n# todo 0\n', stderr: '' }
  })
  syncBuiltinESMExports()
  try {
    for (const options of [{ name: 'browser' }, { name: 'backend' }, { name: 'browser-postgres' }, {}, { name: 'browser', timeout: 123 }]) {
      assert.equal(runTests([], options).success, true)
    }
    assert.deepEqual(timeouts, [18 * 60_000, 720_000, 720_000, 720_000, 123])
  } finally {
    stub.mock.restore()
    syncBuiltinESMExports()
  }
})

test('whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout', () => {
  const directory = mkdtempSync(join(tmpdir(), 'core-watchdog-'))
  try {
    const file = join(directory, 'probe.mjs')
    writeFileSync(file, "import test from 'node:test';import {setTimeout as delay} from 'node:timers/promises';for(let i=0;i<3;i++)test('serial '+i,{timeout:500},async()=>{await delay(100)});\n")
    const args = ['--test', '--test-reporter=tap', '--test-concurrency=1', file]
    const truncated = runTests(args, { name: 'browser', timeout: 250 })
    assert.equal(truncated.success, false)
    assert.match(truncated.report.error, /ETIMEDOUT/)
    const complete = runTests(args, { name: 'browser', timeout: 3000 })
    assert.equal(complete.success, true, complete.output)
    assert.equal(complete.report.tests, 3)
    writeFileSync(file, "import test from 'node:test';import {setTimeout as delay} from 'node:timers/promises';test('individual deadline',{timeout:30},async()=>{await delay(100)});\n")
    const expired = runTests(args, { name: 'browser', timeout: 3000 })
    assert.equal(expired.success, false)
    assert.equal(expired.report.error, undefined)
    assert.match(expired.output, /testTimeoutFailure/)
    assert.ok(expired.report.cancelled > 0)
  } finally { rmSync(directory, { recursive: true, force: true }) }
})

test('browser core gate includes vocabulary and lesson animation learner journeys', () => {
  const suites = JSON.parse(readFileSync(new URL('../core-learning-suites.json', import.meta.url), 'utf8'))
  assert.ok(suites.browser.includes('test/vocabulary-coach.browser.integration.spec.mjs'))
  assert.ok(suites.browser.includes('test/lesson-animation.browser.integration.spec.mjs'))
  assert.ok(suites.postgres.includes('test/vocabulary-learning.postgres.integration.spec.ts'))
  assert.ok(suites['browser-postgres'].includes('test/coach-agent-owner.browser.integration.spec.mjs'))
  assert.ok(!suites.browser.includes('test/coach-agent-owner.browser.integration.spec.mjs'))
})

test('prepared PostgreSQL browser mode creates isolated schemas without rerunning component suites', () => {
  const root = mkdtempSync(join(tmpdir(), 'core-postgres-browser-'))
  const put = (path, text) => writeFileSync(join(root, path), text, { mode: 0o755 })
  try {
    for (const directory of ['scripts', 'backend', 'bin']) mkdirSync(join(root, directory), { recursive: true })
    put('scripts/run-core-learning-ci.sh', readFileSync(new URL('../run-core-learning-ci.sh', import.meta.url)))
    const log = join(root, 'commands.log')
    put('bin/node', '#!/bin/sh\nprintf "node:%s\\n" "$*" >> "$CORE_FIXTURE_LOG"\ncase "$1" in -p) echo 22;; -e) echo 55451;; esac\n')
    for (const command of ['npm', 'initdb', 'pg_ctl', 'createdb']) {
      put(`bin/${command}`, `#!/bin/sh\nprintf '${command}:%s\\n' "$*" >> "$CORE_FIXTURE_LOG"\n`)
    }
    put('bin/npx', '#!/bin/sh\nprintf "schema:%s %s\\n" "$DATABASE_URL" "$*" >> "$CORE_FIXTURE_LOG"\n[ "${FAIL_SCHEMA:-}" != 1 ]\n')
    put('scripts/run-core-learning-browser.sh', '#!/bin/sh\nprintf "browser:%s agent-db:%s\\n" "$*" "$COACH_AGENT_BROWSER_DATABASE_URL" >> "$CORE_FIXTURE_LOG"\n[ "${FAIL_BROWSER:-}" != 1 ]\n')
    const run = (mode, extra = {}) => childProcess.spawnSync('bash', ['scripts/run-core-learning-ci.sh', mode], {
      cwd: root, env: { ...process.env, PATH: `${join(root, 'bin')}:${process.env.PATH}`, CORE_FIXTURE_LOG: log, ...extra }, encoding: 'utf8', timeout: 30_000,
    })
    let result = run('--prepared-browser-postgres')
    assert.equal(result.status, 0, result.stdout + result.stderr)
    const browserOnly = readFileSync(log, 'utf8')
    assert.match(browserOnly, /createdb:.* coach_agent_browser/)
    assert.match(browserOnly, /schema:postgresql:\/\/conversation_test@127\.0\.0\.1:55451\/coach_agent_browser prisma db push --skip-generate/)
    assert.match(browserOnly, /browser:browser-postgres agent-db:postgresql:\/\/conversation_test@127\.0\.0\.1:55451\/coach_agent_browser/)
    assert.doesNotMatch(browserOnly, /npm:|node:--test|run-core-learning-tests\.mjs|browser:browser agent-db:/)
    assert.match(browserOnly, /pg_ctl:.*-m fast -w stop/)
    put('commands.log', '')
    result = run('--prepared')
    assert.equal(result.status, 0, result.stdout + result.stderr)
    const complete = readFileSync(log, 'utf8')
    for (const suite of ['backend', 'frontend', 'postgres']) assert.ok(complete.includes(`node:scripts/run-core-learning-tests.mjs ${suite}\n`))
    assert.match(complete, /node:--test scripts\/test\/core-learning-/)
    assert.match(complete, /browser:browser agent-db:/)
    assert.match(complete, /browser:browser-postgres agent-db:/)
    for (const failure of ['FAIL_SCHEMA', 'FAIL_BROWSER']) {
      put('commands.log', '')
      result = run('--prepared-browser-postgres', { [failure]: '1' })
      assert.notEqual(result.status, 0, `${failure} must block`)
      const failed = readFileSync(log, 'utf8')
      assert.match(failed, /pg_ctl:.*-m fast -w stop/)
      if (failure === 'FAIL_SCHEMA') assert.doesNotMatch(failed, /browser:browser-postgres/)
    }
  } finally { rmSync(root, { recursive: true, force: true }) }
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
