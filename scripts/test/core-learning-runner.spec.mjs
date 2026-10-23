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

async function moduleBrowserFixture(t) {
  const { mkdirSync, copyFileSync } = await import('node:fs')
  const { spawnSync } = await import('node:child_process')
  const root = mkdtempSync(join(tmpdir(), 'core-module-browser-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'scripts'), { recursive: true })
  mkdirSync(join(root, 'frontend/test'), { recursive: true })
  for (const file of ['run-core-learning-tests.mjs', 'local-ci-modules.mjs', 'local-ci-frontend-suites.json']) {
    copyFileSync(new URL('../' + file, import.meta.url), join(root, 'scripts', file))
  }
  const suites = JSON.parse(readFileSync(join(root, 'scripts/local-ci-frontend-suites.json'), 'utf8'))
  writeFileSync(join(root, 'scripts/core-learning-suites.json'), JSON.stringify({ frontend: [], browser: [] }))
  const put = (file, body = '') => writeFileSync(join(root, 'frontend/test', file),
    `import test from 'node:test'; test(${JSON.stringify(file)}, () => { ${body} });\n`)
  put('mobile-release.browser.integration.spec.mjs')
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('LOCAL_CI_')))
  const run = selection => spawnSync(process.execPath, ['scripts/run-core-learning-tests.mjs', 'browser'], {
    cwd: root, env: { ...env, ...selection, CORE_CI_ARTIFACTS: join(root, 'artifacts') },
    encoding: 'utf8', timeout: 30000,
  })
  const files = () => JSON.parse(readFileSync(join(root, 'artifacts/browser-files.json'), 'utf8'))
  return { suites, put, run, files }
}

test('parent and whole frontend discover browser cases while standalone environments stay excluded', async t => {
  const f = await moduleBrowserFixture(t)
  const discovered = 'ai-coach-discovered.browser.integration.spec.mjs'
  f.put(discovered)
  f.put(f.suites.standaloneBrowser[0], "throw Error('standalone environment must not run')")
  const selections = [{ LOCAL_CI_BUSINESS_MODULE: 'student-learning' }, {}]
  for (const selection of selections) {
    const passing = f.run(selection)
    assert.equal(passing.status, 0, passing.stdout + passing.stderr)
    assert.deepEqual(f.files(), ['test/' + discovered, 'test/mobile-release.browser.integration.spec.mjs'])
    assert.doesNotMatch(passing.stdout, /standalone environment must not run/)
  }
  f.put(discovered, "throw Error('discovered failure must block')")
  for (const selection of selections) {
    const failing = f.run(selection)
    assert.notEqual(failing.status, 0)
    assert.match(failing.stdout, /discovered failure must block/)
  }
})

test('focused browser groups run their union with protected and newly discovered cases', async t => {
  const f = await moduleBrowserFixture(t)
  const components = ['frontend-wrongbook', 'frontend-photo-study']
  const discovered = 'ai-coach-new-feature.browser.integration.spec.mjs'
  const selected = [...new Set([...f.suites.protectedBrowser,
    ...components.flatMap(component => f.suites.components[component].browser), discovered])].sort()
  for (const file of selected) f.put(file)
  for (const file of f.suites.parentOnlyBrowser) f.put(file, "throw Error('unrelated parent-only case')")
  f.put(f.suites.standaloneBrowser[0], "throw Error('standalone environment must not run')")
  const selection = { LOCAL_CI_MODULE_COMPONENTS: JSON.stringify(components) }
  const passing = f.run(selection)
  assert.equal(passing.status, 0, passing.stdout + passing.stderr)
  assert.deepEqual(f.files(), selected.map(file => 'test/' + file))
  assert.equal(f.files().filter(file => file.endsWith('mobile-release.browser.integration.spec.mjs')).length, 1)
  f.put(discovered, "throw Error('new unknown browser failure must block')")
  const failing = f.run(selection)
  assert.notEqual(failing.status, 0)
  assert.match(failing.stdout, /new unknown browser failure must block/)
})
