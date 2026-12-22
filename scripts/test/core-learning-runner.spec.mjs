import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runTests, selectBrowserFile, withoutReusedBrowserFile } from '../run-core-learning-tests.mjs'
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { createServer } from 'node:http'
import { copyFileSync, existsSync } from 'node:fs'

for (const suite of ['browser', 'browser-postgres']) test(`${suite} refuses an occupied foreign server before running tests`, async t => {
  const root = mkdtempSync(join(tmpdir(), 'core-preview-owner-'))
  let requests = 0
  const foreign = createServer((_req, res) => { requests++; res.end('foreign application') })
  await new Promise(resolve => foreign.listen(0, '127.0.0.1', resolve))
  t.after(async () => { await new Promise(resolve => foreign.close(resolve)); rmSync(root, { recursive: true, force: true }) })
  for (const directory of ['scripts', 'frontend/dist', 'backend', 'bin', 'artifacts']) mkdirSync(join(root, directory), { recursive: true })
  copyFileSync(new URL('../run-core-learning-browser.sh', import.meta.url), join(root, 'scripts/run-core-learning-browser.sh'))
  writeFileSync(join(root, 'frontend/dist/index.html'), 'candidate application')
  const marker = join(root, 'tests-started')
  writeFileSync(join(root, 'bin/node'), `#!/bin/sh\ncase "$*" in\n *vite.js*|*wrong-question-conversation-server.ts*) echo 'Port already in use' >&2; sleep 1; exit 1;;\n *run-core-learning-tests.mjs*) touch '${marker}'; exit 0;;\n *) exec '${process.execPath}' "$@";;\nesac\n`, { mode: 0o755 })
  const port = String(foreign.address().port)
  writeFileSync(join(root, 'artifacts/preview.log'), `Local: http://127.0.0.1:${port}/\n`)
  writeFileSync(join(root, 'artifacts/integration-server.log'), `Synthetic automation only ready on ${port}\n`)
  const child = childProcess.spawn('bash', ['scripts/run-core-learning-browser.sh', suite], { cwd: root,
    env: { ...process.env, PATH: `${root}/bin:${process.env.PATH}`, CHROME_EXECUTABLE_PATH: process.execPath,
      CORE_CI_ARTIFACTS: join(root, 'artifacts'), CORE_CI_PREVIEW_PORT: port, CORE_CI_PORT: port,
      WRONG_QUESTION_ACCEPTANCE_DATABASE_URL: 'postgresql://synthetic.invalid/not-used' }, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''; child.stdout.on('data', data => { output += data }); child.stderr.on('data', data => { output += data })
  const code = await new Promise(resolve => child.once('exit', resolve))
  assert.notEqual(code, 0, `an unrelated application cannot satisfy server readiness: ${output}`)
  assert.equal(existsSync(marker), false, 'browser tests must not execute against a foreign instance')
  assert.equal(requests, 0, 'do not probe the foreign application while our server failed to bind')
})

test('preview defaults to an independent port and passes its own ready URL to tests', async t => {
  const root = mkdtempSync(join(tmpdir(), 'core-preview-ready-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const directory of ['scripts', 'frontend/dist', 'bin']) mkdirSync(join(root, directory), { recursive: true })
  copyFileSync(new URL('../run-core-learning-browser.sh', import.meta.url), join(root, 'scripts/run-core-learning-browser.sh'))
  writeFileSync(join(root, 'frontend/dist/index.html'), 'candidate')
  writeFileSync(join(root, 'server.mjs'), `import {createServer} from 'node:http';import {writeFileSync} from 'node:fs';
const port=Number(process.argv[process.argv.indexOf('--port')+1]);writeFileSync(${JSON.stringify(join(root, 'requested-port'))},String(port));
const server=createServer((req,res)=>{writeFileSync(${JSON.stringify(join(root, 'request-path'))},req.url);res.end('candidate')});
server.listen(port,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:'+server.address().port+'/'));`)
  writeFileSync(join(root, 'bin/node'), `#!/bin/sh\ncase "$*" in\n *vite.js*) exec '${process.execPath}' '${root}/server.mjs' "$@";;\n *run-core-learning-tests.mjs*) printf '%s' "$TEST_BASE_URL" > '${root}/tested-url';;\n *) exit 1;;\nesac\n`, { mode: 0o755 })
  const env = { ...process.env, PATH: `${root}/bin:${process.env.PATH}`, CHROME_EXECUTABLE_PATH: process.execPath, CORE_CI_ARTIFACTS: join(root, 'artifacts') }
  delete env.CORE_CI_PREVIEW_PORT
  const child = childProcess.spawn('bash', ['scripts/run-core-learning-browser.sh', 'browser'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''; child.stdout.on('data', data => { output += data }); child.stderr.on('data', data => { output += data })
  assert.equal(await new Promise(resolve => child.once('exit', resolve)), 0, output)
  assert.equal(readFileSync(join(root, 'requested-port'), 'utf8'), '0')
  assert.equal(readFileSync(join(root, 'request-path'), 'utf8'), '/student/ai-teacher')
  const url = readFileSync(join(root, 'tested-url'), 'utf8')
  assert.ok(Number(new URL(url).port) > 0)
  assert.ok(readFileSync(join(root, 'artifacts/preview.log'), 'utf8').includes(url))
})

test('browser has a 30-minute whole-suite watchdog without changing other suites or explicit deadlines', t => {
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
    assert.deepEqual(timeouts, [30 * 60_000, 720_000, 720_000, 720_000, 123])
  } finally {
    stub.mock.restore()
    syncBuiltinESMExports()
  }
})

test('Chrome probe retries launch once, closes owned browsers and fails closed', t => {
  const root = mkdtempSync(join(tmpdir(), 'chrome-probe-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const module = join(root, 'frontend/node_modules/puppeteer-core')
  mkdirSync(module, { recursive: true })
  mkdirSync(join(root, 'scripts'))
  const probe = join(root, 'scripts/local-ci-chrome-startup.mjs')
  copyFileSync(new URL('../local-ci-chrome-startup.mjs', import.meta.url), probe)
  writeFileSync(join(module, 'index.js'), `
    let count = 0
    exports.launch = async () => {
      console.log('launch')
      if (++count <= Number(process.env.FAIL_LAUNCH)) throw Error('fixture startup failure')
      return { connected: true, close: async () => console.log('closed'),
        newPage: async () => ({ evaluate: async () => process.env.PAGE_STATE }) }
    }
  `)
  for (const [failures, state, status, attempts] of [[1, 'complete', 0, 2], [2, 'complete', 1, 2], [0, 'loading', 1, 1]]) {
    const result = childProcess.spawnSync(process.execPath, [probe], {
      env: { ...process.env, FAIL_LAUNCH: String(failures), PAGE_STATE: state }, encoding: 'utf8',
    })
    assert.equal(result.status, status, result.stderr)
    assert.equal(result.stdout.match(/^launch$/gm)?.length, attempts)
    assert.equal(result.stdout.includes('closed'), failures < 2)
  }
})

test('only isolated Puppeteer transport failures replay once, retaining the first TAP', t => {
  const root = mkdtempSync(join(tmpdir(), 'browser-retry-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = join(root, 'transport.mjs')
  const launch = 'Timed out after 30000 ms while waiting for the WS endpoint URL to appear in stdout!'
  function attempt(message, { name = 'browser', mixed = false, persist = false, dropCase = false } = {}) {
    const logDirectory = mkdtempSync(join(root, 'logs-'))
    const marker = join(logDirectory, 'runs')
    const frame = message === launch ? 'ChromeLauncher.launch (/puppeteer-core/lib/node/BrowserLauncher.js:1:1)' : 'Connection.send (/puppeteer-core/lib/cdp/Connection.js:1:1)'
    writeFileSync(file, `
      import test from 'node:test'
      import assert from 'node:assert/strict'
      import { appendFileSync, readFileSync } from 'node:fs'
      const marker = ${JSON.stringify(marker)}
      appendFileSync(marker, 'x')
      const first = readFileSync(marker, 'utf8') === 'x'
      test('transport', () => {
        if (!first && !${persist}) return
        const error = Error(${JSON.stringify(message)})
        error.stack = 'Error: ' + error.message + '\\n    at ${frame}'
        throw error
      })
      if (first || !${dropCase}) test('business', () => { if (${mixed} && first) assert.fail('wrong answer') })
    `)
    const result = runTests(['--test', '--test-reporter=tap', file], { name, logDirectory })
    return { success: result.success, runs: readFileSync(marker, 'utf8'), logDirectory }
  }
  for (const message of [launch, 'Connection closed.']) {
    const recovered = attempt(message)
    assert.equal(recovered.runs, 'xx')
    assert.equal(recovered.success, true)
    assert.ok(readFileSync(join(recovered.logDirectory, `browser.${process.pid}.attempt-1.log`), 'utf8').includes(message))
  }
  assert.equal(attempt(launch, { dropCase: true }).success, false)
  const repeated = attempt(launch, { persist: true })
  assert.equal(repeated.runs, 'xx')
  assert.equal(repeated.success, false)
  for (const failure of [attempt(launch, { mixed: true }), attempt(launch, { name: 'browser-postgres' }),
    attempt('Navigating frame was detached'), attempt('test timed out after 25000ms')]) {
    assert.equal(failure.runs, 'x')
    assert.equal(failure.success, false)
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

test('timed-out browser with an open fixture exits red before the suite watchdog', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'browser-leaked-fixture-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const file = join(cwd, 'hung.mjs')
  writeFileSync(file, `import test from 'node:test'
    import { writeFileSync } from 'node:fs'
    test('lost browser', { timeout: 60 }, async () => {
      writeFileSync('worker', String(process.pid))
      const handle = setInterval(() => {}, 1000)
      setTimeout(() => clearInterval(handle), 5000)
      await new Promise(() => {})
    })
    test('next case still runs', () => writeFileSync('next', 'done'))`)
  const { success, report, output } = runTests(['--test', '--test-reporter=tap', file], { cwd, name: 'browser', timeout: 3000 })
  assert.equal(success, false)
  assert.equal(report.error, undefined, output)
  assert.equal(report.cancelled, 1)
  assert.equal(report.passed, 1)
  assert.match(output, /testTimeoutFailure/)
  assert.equal(readFileSync(join(cwd, 'next'), 'utf8'), 'done')
  assert.throws(() => process.kill(Number(readFileSync(join(cwd, 'worker'))), 0), { code: 'ESRCH' })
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
    put('bin/node', '#!/bin/sh\nprintf "node:%s\\n" "$*" >> "$CORE_FIXTURE_LOG"\ncase "$1" in -p) echo 22;; -e) echo 55451;; --test) case "$*" in *photo-page-agent*) [ "$PHOTO_AGENT_DESKTOP_ONLY" = 1 ] || exit 9;; esac; printf "photo-db:%s\\n" "$PHOTO_AGENT_BROWSER_DATABASE_URL" >> "$CORE_FIXTURE_LOG"; [ "${FAIL_PHOTO_BROWSER:-}" != 1 ];; esac\n')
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
    assert.match(browserOnly, /createdb:.* photo_agent_browser_test/)
    assert.match(browserOnly, /schema:postgresql:\/\/conversation_test@127\.0\.0\.1:55451\/photo_agent_browser_test prisma db push --skip-generate/)
    assert.match(browserOnly, /photo-db:postgresql:\/\/conversation_test@127\.0\.0\.1:55451\/photo_agent_browser_test/)
    const workers = browserOnly.split('\n').filter(line => line.startsWith('node:--test'))
    assert.equal(workers.length, 1)
    // Exercise the captured flags with Node itself. A mocked CLI alone cannot
    // detect a preload that sends the TypeScript entry past ts-node/register.
    const worker = workers[0].slice('node:'.length).split(' ')
    for (const dir of ['backend/test', 'backend/node_modules/ts-node', 'frontend/test', 'frontend/node_modules/puppeteer-core']) {
      mkdirSync(join(root, dir), { recursive: true })
    }
    // The release-flow checks also run without installed packages. This one
    // syntax needs a CommonJS loader, just like the real photo test entry.
    put('backend/node_modules/ts-node/register.js', `
      require.extensions['.ts'] = (mod, path) => {
        const source = require('node:fs').readFileSync(path, 'utf8')
        mod._compile(source.replace('import test =', 'const test ='), path)
      }
    `)
    for (const file of ['desktop-viewport.mjs', 'desktop-cases.mjs']) {
      copyFileSync(new URL('../../frontend/test/' + file, import.meta.url), join(root, 'frontend/test', file))
    }
    put('frontend/node_modules/puppeteer-core/index.js', `
      exports.CdpPage = class { async setViewport(view) { this.view = view } viewport() { return this.view } }
    `)
    put('backend/' + worker.at(-1), `
      import test = require('node:test')
      const { CdpPage } = require('../../frontend/node_modules/puppeteer-core')
      test('photo worker', async () => { await new CdpPage().setViewport({ width: 1440, height: 900 }) })
    `)
    const loaded = runTests(worker, { cwd: join(root, 'backend'), name: 'photo-worker' })
    assert.ok(loaded.success, loaded.output)
    assert.match(loaded.output, /XY_VIEWPORT .*"width":1440/)
    assert.deepEqual(workers, ['node:--test --require ts-node/register --require ../frontend/test/desktop-viewport.mjs test/photo-page-agent.browser.postgres.integration.spec.ts'])
    assert.doesNotMatch(browserOnly, /npm:|run-core-learning-tests\.mjs|browser:browser agent-db:/)
    assert.match(browserOnly, /pg_ctl:.*-m fast -w stop/)
    put('commands.log', '')
    result = run('--prepared')
    assert.equal(result.status, 0, result.stdout + result.stderr)
    const complete = readFileSync(log, 'utf8')
    for (const suite of ['backend', 'frontend', 'postgres']) assert.ok(complete.includes(`node:scripts/run-core-learning-tests.mjs ${suite}\n`))
    assert.match(complete, /node:--test scripts\/test\/core-learning-/)
    assert.match(complete, /browser:browser agent-db:/)
    assert.match(complete, /browser:browser-postgres agent-db:/)
    put('commands.log', '')
    result = run('--prepared-desktop-browser-postgres')
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /DESKTOP_ONLY_MOBILE_NOT_RUN/)
    assert.equal(readFileSync(log, 'utf8').split('\n').filter(line => line.startsWith('node:--test --require ts-node/register --require ../frontend/test/desktop-viewport.mjs')).length, 2)
    for (const failure of ['FAIL_SCHEMA', 'FAIL_BROWSER', 'FAIL_PHOTO_BROWSER']) {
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
  // This suite exercises the scheduler with synthetic test workers, without Chrome.
  mkdirSync(join(root, 'frontend/test'), { recursive: true })
  copyFileSync(new URL('../../frontend/test/desktop-cases.mjs', import.meta.url), join(root, 'frontend/test/desktop-cases.mjs'))
  writeFileSync(join(root, 'frontend/test/desktop-viewport.mjs'), `
    import { basename } from 'node:path'
    if (process.env.NODE_TEST_CONTEXT) console.log('XY_VIEWPORT ' + JSON.stringify({
      file: basename(process.argv[1]), target:'desktop', actual:'desktop', width:1440, isMobile:false, hasTouch:false,
    }))
  `)
  for (const file of ['run-core-learning-tests.mjs', 'local-ci-modules.mjs', 'local-ci-frontend-suites.json']) {
    copyFileSync(new URL('../' + file, import.meta.url), join(root, 'scripts', file))
  }
  const suites = JSON.parse(readFileSync(join(root, 'scripts/local-ci-frontend-suites.json'), 'utf8'))
  writeFileSync(join(root, 'scripts/core-learning-suites.json'), JSON.stringify({ frontend: [], browser: [] }))
  const put = (file, body = '') => writeFileSync(join(root, 'frontend/test', file),
    `import test from 'node:test'; test(${JSON.stringify(file)}, () => { ${body} });\n`)
  put('desktop-wrongbook.browser.integration.spec.mjs')
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('LOCAL_CI_')))
  const run = (selection, suite = 'browser') => spawnSync(process.execPath, ['scripts/run-core-learning-tests.mjs', suite], {
    cwd: root, env: { ...env, ...selection, CORE_CI_ARTIFACTS: join(root, 'artifacts') },
    encoding: 'utf8', timeout: 30000,
  })
  const files = () => JSON.parse(readFileSync(join(root, 'artifacts/browser-files.json'), 'utf8'))
  return { root, suites, put, run, files }
}

test('controlled browser files overlap with a maximum of two isolated workers and still block failure', async t => {
  const f = await moduleBrowserFixture(t)
  const events = join(f.root, 'events.jsonl')
  const names = ['a', 'b', 'c'].map(label => `ai-coach-parallel-${label}.browser.integration.spec.mjs`)
  for (const [index, name] of names.entries()) writeFileSync(join(f.root, 'frontend/test', name), `
import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';
import {appendFileSync,readFileSync,mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
test('isolated HTTP worker ${index}',{timeout:10000},async()=>{
 const directory=mkdtempSync(join(tmpdir(),'core-browser-worker-'));
 const server=createServer((_req,res)=>res.end('${index}'));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const record=event=>appendFileSync(${JSON.stringify(events)},JSON.stringify({event,pid:process.pid,directory})+'\\n');
 record('start');
 try{
  if(${index}<2){const deadline=Date.now()+3000;
   while(readFileSync(${JSON.stringify(events)},'utf8').split('\\n').filter(line=>line.includes('"event":"start"')).length<2&&Date.now()<deadline)await delay(10);
   assert.ok(readFileSync(${JSON.stringify(events)},'utf8').split('\\n').filter(line=>line.includes('"event":"start"')).length>=2,'two independent browser files must be scheduled together');
  }
  assert.equal(await (await fetch('http://127.0.0.1:'+server.address().port)).text(),'${index}');
  await delay(80);
 }finally{record('end');await new Promise(resolve=>server.close(resolve));rmSync(directory,{recursive:true,force:true})}
});`)
  const result = f.run({})
  assert.equal(result.status, 0, result.stdout + result.stderr)
  const recorded = readFileSync(events, 'utf8').trim().split('\n').map(line => JSON.parse(line))
  let active = 0, maximum = 0
  for (const row of recorded) { active += row.event === 'start' ? 1 : -1; maximum = Math.max(maximum, active) }
  assert.equal(maximum, 2)
  assert.equal(active, 0)
  assert.equal(new Set(recorded.map(row => row.pid)).size, 3)
  assert.equal(new Set(recorded.map(row => row.directory)).size, 3)
  f.put(names[0], "throw Error('concurrent browser failure must block')")
  const failed = f.run({})
  assert.notEqual(failed.status, 0)
  assert.match(failed.stdout, /concurrent browser failure must block/)
})

test('database browser files remain serialized', async t => {
  const f = await moduleBrowserFixture(t)
  const lock = join(f.root, 'database-owner')
  const names = ['pg-a.mjs', 'pg-b.mjs']
  for (const name of names) writeFileSync(join(f.root, 'frontend/test', name), `
import test from 'node:test';import {openSync,closeSync,unlinkSync} from 'node:fs';
test('exclusive database fixture ${name}',()=>{const fd=openSync(${JSON.stringify(lock)},'wx');
try{Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,500)}finally{closeSync(fd);unlinkSync(${JSON.stringify(lock)})}});`)
  writeFileSync(join(f.root, 'scripts/core-learning-suites.json'), JSON.stringify({ 'browser-postgres': names.map(name => 'test/' + name) }))
  const result = f.run({}, 'browser-postgres')
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout, /# tests 2\n/)
  const runner = join(f.root, 'scripts/run-core-learning-tests.mjs')
  writeFileSync(runner, readFileSync(runner, 'utf8').replace(/const concurrency = [^\n]+/, 'const concurrency = 2'))
  const conflicting = f.run({}, 'browser-postgres')
  assert.notEqual(conflicting.status, 0)
  assert.match(conflicting.stdout, /EEXIST/)
})

test('parent and whole frontend discover browser cases while standalone environments stay excluded', async t => {
  const f = await moduleBrowserFixture(t)
  const discovered = 'ai-coach-discovered.browser.integration.spec.mjs'
  f.put('mobile-photo-future.browser.integration.spec.mjs', "throw Error('mobile test must not run')")
  f.put(discovered)
  f.put(f.suites.standaloneBrowser[0], "throw Error('standalone environment must not run')")
  const selections = [{ LOCAL_CI_BUSINESS_MODULE: 'student-learning' }, {}]
  for (const selection of selections) {
    const passing = f.run(selection)
    assert.equal(passing.status, 0, passing.stdout + passing.stderr)
    assert.deepEqual(f.files(), ['test/' + discovered, 'test/desktop-wrongbook.browser.integration.spec.mjs'])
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
  assert.equal(f.files().filter(file => file.endsWith('desktop-wrongbook.browser.integration.spec.mjs')).length, 1)
  f.put(discovered, "throw Error('new unknown browser failure must block')")
  const failing = f.run(selection)
  assert.notEqual(failing.status, 0)
  assert.match(failing.stdout, /new unknown browser failure must block/)
})

test('single browser diagnostics only select a registered file and reject traversal', () => {
  const allowed = new Set(['test/known.browser.spec.mjs'])
  assert.equal(selectBrowserFile('frontend/test/known.browser.spec.mjs', allowed), 'test/known.browser.spec.mjs')
  assert.throws(() => selectBrowserFile('frontend/test/unknown.browser.spec.mjs', allowed), /未登记/)
  assert.throws(() => selectBrowserFile('frontend/test/../private.mjs', allowed), /无效/)
})

test('default frontend test runner excludes separately named mobile tests', async t => {
  const { mkdirSync, copyFileSync } = await import('node:fs')
  const { spawnSync } = await import('node:child_process')
  const root = mkdtempSync(join(tmpdir(), 'frontend-desktop-only-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'scripts')); mkdirSync(join(root, 'test'))
  copyFileSync(new URL('../../frontend/scripts/run-ci-tests.js', import.meta.url), join(root, 'scripts/run-ci-tests.mjs'))
  writeFileSync(join(root, 'scripts/ci-known-failure-baseline.txt'), '')
  writeFileSync(join(root, 'test/desktop.spec.mjs'), "import test from 'node:test'; test('desktop sentinel',()=>{})\n")
  writeFileSync(join(root, 'test/mobile-photo.spec.mjs'), "throw Error('mobile test must not run')\n")
  const env = { ...process.env, LOCAL_CI_STRICT: '1' }; delete env.LOCAL_CI_TEST_FILES; delete env.NODE_TEST_CONTEXT
  const result = spawnSync(process.execPath, ['scripts/run-ci-tests.mjs'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout, /desktop sentinel/)
  assert.doesNotMatch(result.stdout, /mobile test must not run/)
})

test('browser reuse excludes only a file actually in the selected suite', () => {
  const selected = ['test/a.browser.integration.spec.mjs', 'test/b.browser.integration.spec.mjs']
  assert.deepEqual(withoutReusedBrowserFile(selected, selected[0]), [selected[1]])
  assert.deepEqual(withoutReusedBrowserFile([selected[0]], selected[0]), [])
  assert.throws(() => withoutReusedBrowserFile(selected, 'test/other.browser.integration.spec.mjs'), /不在本次选组/)
})

test('browser test child does not inherit CI selection or desktop markers', t => {
  const root = mkdtempSync(join(tmpdir(), 'browser-env-isolation-'))
  t.after(() => rmSync(root, { recursive:true, force:true }))
  const file = join(root, 'case.mjs')
  writeFileSync(file, `import test from 'node:test'; import assert from 'node:assert/strict'; test('browser env', () => { for (const k of ['LOCAL_CI_DESKTOP_ONLY','LOCAL_CI_MODULE_COMPONENTS','LOCAL_CI_TEST_FILES','LOCAL_CI_REUSE_BROWSER_FILE']) assert.equal(process.env[k], undefined) })`)
  const keys = ['LOCAL_CI_DESKTOP_ONLY','LOCAL_CI_MODULE_COMPONENTS','LOCAL_CI_TEST_FILES','LOCAL_CI_REUSE_BROWSER_FILE']
  const prior = Object.fromEntries(keys.map(k => [k, process.env[k]]))
  try {
    for (const k of keys) process.env[k] = 'fixture'
    assert.equal(runTests(['--test', '--test-reporter=tap', file], { cwd:root, name:'browser' }).success, true)
  } finally { for (const k of keys) prior[k] === undefined ? delete process.env[k] : process.env[k] = prior[k] }
})

test('wrongbook status filtering registers only the desktop child before opening a page', () => {
  const probe = `
    import { registerHooks } from 'node:module'
    const cases = []
    globalThis.collect = (name, options, fn) => cases.push({ name, fn })
    registerHooks({ resolve(specifier, context, next) {
      if (!['node:test', 'puppeteer-core'].includes(specifier)) return next(specifier, context)
      const stub = specifier === 'node:test' ? 'export default globalThis.collect'
        : 'export default { launch: async () => ({ close() {}, newPage() { throw Error("inventory only") } }) }'
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stub) }
    } })
    await import('${new URL('../../frontend/test/wrongbook-notebooks.browser.integration.spec.mjs', import.meta.url).href}')
    const children = []
    await cases.find(c => c.name.includes('切换订正状态')).fn({ test: name => children.push(name) })
    console.log(JSON.stringify(children))
  `
  const result = childProcess.spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding:'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout), ['宽度 1440'])
})
