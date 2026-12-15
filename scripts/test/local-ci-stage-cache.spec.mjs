import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import os from 'node:os'
import { syncBuiltinESMExports } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { runStage } from '../local-ci-stage-cache.mjs'

const unit = ['npm', '--prefix', 'frontend', 'run', 'test:ci']
const browser = ['bash', 'scripts/run-core-learning-browser.sh', 'browser']
const script = resolve('scripts/local-ci-stage-cache.mjs')
const tap = '# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'ci-stage-cache-'))
  const put = (file, text) => { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), text) }
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' })
  put('.gitignore', 'node_modules/\n.runtime/\nfrontend/dist/\nbin/\n.env*\n')
  put('frontend/package.json', '{}')
  put('frontend/package-lock.json', '{}')
  put('frontend/node_modules/.package-lock.json', '{}')
  put('frontend/src/page.vue', '<p>first</p>')
  put('frontend/test/page.spec.mjs', '// test fixture')
  put('frontend/test/page.browser.integration.spec.mjs', '// browser fixture')
  put('frontend/test/other.browser.integration.spec.mjs', '// browser fixture')
  put('scripts/run-core-learning-tests.mjs', `console.log(JSON.stringify(process.env.CACHE_LIST_OTHER ? ['test/other.browser.integration.spec.mjs'] : ['test/page.browser.integration.spec.mjs','test/other.browser.integration.spec.mjs']))`)
  put('frontend/dist/index.html', '<p>built first</p>')
  put('scripts/local-ci.sh', '# runner fixture')
  put('scripts/run-core-learning-browser.sh', '# browser fixture')
  put('frontend/scripts/fake-tests.cjs', `const fs=require('node:fs');
fs.mkdirSync('.runtime',{recursive:true});
fs.appendFileSync('.runtime/invocations','run\\n');
fs.appendFileSync('.runtime/reuse-browser', (process.env.LOCAL_CI_REUSE_BROWSER_FILE || 'none') + '\\n');
if(process.env.CACHE_TEST_MUTATE==='1'){const p='frontend/src/page.vue',s=fs.readFileSync(p);fs.writeFileSync(p,'changed while running');fs.writeFileSync(p,s);}
if(process.env.CACHE_TEST_WAIT==='1'){fs.writeFileSync('.runtime/started','ready');setInterval(()=>{if(!fs.existsSync('.runtime/started')) process.exit(0);},1000);}
else if(process.env.CACHE_TEST_FAIL==='1'){console.log('not ok 1 - deliberate failure');process.exitCode=1;}
else if(process.env.CACHE_TEST_INCOMPLETE==='1'){console.log('no TAP summary');}
else console.log(${JSON.stringify(tap)});
`)
  const entry = `#!${process.execPath}\nif(process.argv[2]==='--version'){console.log('fixture 1');}else require(process.cwd()+'/frontend/scripts/fake-tests.cjs');\n`
  for (const binary of ['npm', 'bash', 'chrome']) { put(`bin/${binary}`, entry); execFileSync('chmod', ['+x', join(root, 'bin', binary)]) }
  git('init', '-q'); git('config', 'user.name', 'CI Fixture'); git('config', 'user.email', 'ci-fixture@example.invalid')
  git('add', '.'); git('commit', '-qm', 'fixture')
  const env = { PATH: `${root}/bin:${process.env.PATH}`, LOCAL_CI_STRICT: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', XDG_CONFIG_HOME: '/dev/null', CHROME_EXECUTABLE_PATH: join(root, 'bin/chrome') }
  const run = async (extra = {}, phase = 'frontend-student-learning', command = unit) => {
    let output = ''
    const stream = { write(value) { output += value.toString() } }
    const status = await runStage(phase, command, { cwd: root, env: { ...env, ...extra }, stdout: stream, stderr: stream })
    return { status, output }
  }
  const count = () => readFileSync(join(root, '.runtime/invocations'), 'utf8').trim().split('\n').length
  const record = phase => join(root, '.runtime/local-ci/stage-cache', `${phase || 'frontend-student-learning'}.json`)
  return { root, put, git, env, run, count, record, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

test('scoped release retries reuse passed units but execute the failed browser and forced rechecks', async t => {
  const f = fixture()
  t.after(f.cleanup)
  const retry = { LOCAL_CI_FORCE_RUN: '1', LOCAL_CI_REUSE_PASSED_BUSINESS: '1' }
  assert.equal((await f.run({}, 'frontend', unit)).status, 0)
  assert.notEqual((await f.run({ CACHE_TEST_FAIL: '1' }, 'browser', browser)).status, 0)
  assert.match((await f.run(retry, 'frontend', unit)).output, /^REUSE /)
  assert.match((await f.run(retry, 'browser', browser)).output, /^CACHE MISS /)
  assert.match((await f.run({ LOCAL_CI_FORCE_RUN: '1' }, 'frontend', unit)).output, /forced-execution/)
  assert.equal(f.count(), 4)
})

test('a citation-only change reuses frontend results, never a consumed or unknown server input', async t => {
  const f = fixture()
  t.after(f.cleanup)
  const privateFile = 'backend/src/rag/source-citation.service.ts'
  f.put(privateFile, 'export const v = 1')
  let executions = 0
  const check = async expected => {
    for (const [phase, command] of [['frontend', unit], ['browser', browser]]) {
      const result = await f.run({}, phase, command)
      assert.equal(result.status, 0, result.output)
      assert.equal(result.output.includes('REUSE '), expected, result.output)
      if (!expected) executions++
      assert.equal(f.count(), executions, phase)
    }
  }
  await check(false)
  f.put(privateFile, 'export const v = 2')
  await check(true)
  f.put('backend/src/rag/embedding.service.ts', 'export const embed = 1')
  await check(false)
  f.put('backend/src/rag/new-contract.ts', 'export const contract = 1')
  await check(false)
  f.put('backend/src/learning-core/public/v1/coach-agent-ui.ts', 'export const version = 2')
  await check(false)
  f.put('frontend/test/page.spec.mjs', "import '../../backend/src/rag/source-citation.service.ts'")
  await check(false)
  f.put(privateFile, 'export const v = 3')
  await check(false)
})

test('unchanged dirty-to-commit input reuses successful execution without issuing a commit proof', async () => {
  const f = fixture()
  try {
    f.put('frontend/src/page.vue', '<p>edited before commit</p>')
    assert.equal((await f.run({ LOCAL_CI_REPORT: '.runtime/local-ci/first' })).status, 0)
    f.git('add', '.'); f.git('commit', '-qm', 'same tested bytes')
    const reused = await f.run({ LOCAL_CI_REPORT: '.runtime/local-ci/second', LOCAL_CI_SERIALIZED: 'different-parent' })
    assert.equal(reused.status, 0); assert.match(reused.output, /^REUSE /); assert.equal(f.count(), 1)
    const report = JSON.parse(readFileSync(join(f.root, '.runtime/local-ci/second/frontend-student-learning-execution.json')))
    assert.equal(report.result, 'reused'); assert.match(report.sourceLog, /first\/frontend-student-learning\.log$/)
    assert.equal(existsSync(join(f.root, '.runtime/local-ci/success')), false)
    assert.equal(existsSync(join(f.root, '.runtime/local-ci/coverage.json')), false)
  } finally { f.cleanup() }
})

test('independent CLI calls reuse identical inputs despite changing tool call IDs and still bind semantic environment', () => {
  const f = fixture()
  const evidence = []
  try {
    for (const [phase, command] of [['frontend-student-learning', unit], ['student-learning-browser', browser]]) {
      const run = (call, extra = {}) => {
        const report = `.runtime/local-ci/${phase}-${call}`
        const output = execFileSync(process.execPath, [script, phase, '--', ...command], {
          cwd: f.root, encoding: 'utf8', env: { ...f.env, CODEX_TOOL_CALL_ID: call, LOCAL_CI_REPORT: report, ...extra },
        })
        return { output, report: JSON.parse(readFileSync(join(f.root, report, `${phase}-execution.json`))) }
      }
      const before = existsSync(join(f.root, '.runtime/invocations')) ? f.count() : 0
      assert.equal(run('first', { PHOTO_COACH_ENTRY_BROWSER: '1', WRONGBOOK_ORGANIZER_BROWSER: '1', ISSUE1074_EVIDENCE_PATH: '/synthetic/evidence.json', ISSUE1074_EVIDENCE_COMMIT: 'synthetic-commit' }).report.result, 'executed')
      const reused = run('second')
      assert.match(reused.output, /^REUSE /)
      assert.equal(reused.report.result, 'reused')
      assert.equal(reused.report.cacheDecision, 'hit')
      assert.equal(f.count(), before + 1)
      const changed = run('third', { VITE_SYNTHETIC_TEST_MODE: 'synthetic-value-never-logged' })
      assert.equal(changed.report.result, 'executed')
      assert.equal(changed.report.cacheDecision, 'environment-changed')
      assert.equal(f.count(), before + 2)
      assert.deepEqual(changed.report.environmentChanges, { available: true, added: ['VITE_SYNTHETIC_TEST_MODE'], removed: [], changed: [] })
      assert.doesNotMatch(JSON.stringify(changed.report), /synthetic-value-never-logged/)
      evidence.push({ phase, result: reused.report.result, cacheDecision: reused.report.cacheDecision,
        semanticChange: changed.report.cacheDecision, actualExecutions: f.count() - before })
    }
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'independent-cli-cache-reuse', phases: evidence }))
  } finally { f.cleanup() }
})

test('source, tests, untracked input, CI runner, dependency locks and selected union each invalidate reuse', async () => {
  const f = fixture()
  try {
    await f.run()
    for (const [file, content] of [
      ['frontend/src/page.vue', '<p>second</p>'], ['frontend/test/page.spec.mjs', '// revised test'],
      ['frontend/src/new.ts', 'export const value=1'], ['scripts/local-ci.sh', '# revised runner'],
      ['frontend/package-lock.json', '{"version":2}'], ['frontend/node_modules/.package-lock.json', '{"version":2}'],
    ]) {
      const before = f.count(); f.put(file, content)
      assert.doesNotMatch((await f.run()).output, /^REUSE /); assert.equal(f.count(), before + 1)
    }
    const selection = { LOCAL_CI_TEST_FILES: '["test/page.spec.mjs"]', LOCAL_CI_MODULE_COMPONENTS: '["frontend-wrongbook"]' }
    await f.run(selection); assert.match((await f.run(selection)).output, /^REUSE /)
    assert.doesNotMatch((await f.run({ ...selection, LOCAL_CI_MODULE_COMPONENTS: '["frontend-photo-study"]' })).output, /^REUSE /)
    assert.doesNotMatch((await f.run({}, 'frontend-student-learning', [...unit.slice(0, -1), 'other'])).output, /^REUSE /)
    assert.equal(existsSync(f.record()), false)
  } finally { f.cleanup() }
})

test('the business stages reuse a completed result across CI-only commits', async () => {
  const f = fixture()
  try {
    const backend = ['bash', 'backend/scripts/test-with-isolated-postgres.sh', '--ci']
    f.put('backend/src/service.ts', 'export const answer = 1')
    f.put('backend/node_modules/.package-lock.json', '{}')
    f.put('backend/node_modules/.prisma/client/schema.prisma', '// generated schema')
    f.put('backend/scripts/test-with-isolated-postgres.sh', '# fixture')
    f.put('skills/project-skill/SKILL.md', 'checked-in worktree skill')
    mkdirSync(join(f.root, '.agents/skills'), { recursive: true })
    symlinkSync('../../skills/project-skill', join(f.root, '.agents/skills/project-skill'))
    for (const tool of ['pg_ctl', 'initdb', 'createdb', 'psql', 'postgres', '../psql']) {
      f.put(`bin/postgresql/${tool}`, '#!/bin/sh\nexit 0\n')
      execFileSync('chmod', ['+x', join(f.root, 'bin/postgresql', tool)])
    }
    const run = (phase, command, extra = {}) => f.run({ PATH: `${f.root}/bin:${f.root}/bin/postgresql:${process.env.PATH}`, ...extra }, phase, command)
    const stages = [['backend', backend], ['browser', browser]]
    const release = { LOCAL_CI_RELEASE_BASE: 'a'.repeat(40), LOCAL_CI_RUNNER_ID: 'runner',
      LOCAL_CI_SIGNER_ID: 'signer', LOCAL_CI_SIGNING_KEY_FILE: '/synthetic/key' }
    const recheck = { ...release, LOCAL_CI_RELEASE_RECHECK: '1', LOCAL_CI_TRUSTED_SIGNERS_FILE: '/synthetic/signers',
      LOCAL_CI_PROOF_TTL_SECONDS: '60' }
    const child = 'frontend/scripts/fake-tests.cjs'
    f.put(child, readFileSync(join(f.root, child), 'utf8') +
      `fs.appendFileSync('.runtime/release-inputs', JSON.stringify(${JSON.stringify(Object.keys(recheck))}.filter(k => k in process.env)) + '\\n');`)
    for (const [phase, command] of stages) {
      assert.match((await run(phase, command, { LOCAL_CI_SIGNING_KEY_FILE: '/synthetic/release-signer' })).output, /^CACHE MISS /)
    }
    for (const [phase, command] of stages) assert.match((await run(phase, command, release)).output, /^REUSE /)

    // Same three paths as the f0d3a074 → 7853f076 release-batch change.
    f.put('scripts/local-ci.sh', '# runner fixture\nunset CODEX_APP_RUNTIME_GIT_PATH')
    f.put('scripts/test/local-ci-focused-gate.spec.mjs', '// CI-only regression test')
    f.put('scripts/test/local-ci-stage-cache.spec.mjs', '// CI-only cache test')
    f.git('add', '.'); f.git('commit', '-qm', 'CI-only batch update')
    const retry = { LOCAL_CI_FORCE_RUN: '1', LOCAL_CI_REUSE_PASSED_BUSINESS: '1' }
    for (const [phase, command] of stages) {
      const reused = await run(phase, command, { ...retry, CODEX_APP_RUNTIME_GIT_PATH: '/different/desktop/git',
        LOCAL_CI_SIGNING_KEY_FILE: '/synthetic/other-release-signer' })
      assert.equal(reused.status, 0)
      assert.match(reused.output, /^REUSE /)
    }
    assert.equal(f.count(), 2)

    for (const [phase, command] of [...stages, ['frontend', unit]]) {
      assert.match((await run(phase, command, { ...recheck, LOCAL_CI_FORCE_RUN: '1' })).output, /forced-execution/)
      assert.match((await run(phase, command)).output, /^REUSE /)
      assert.match((await run(phase, command, { ...release, FEATURE_FLAG: 'changed' })).output, /environment-changed/)
      assert.match((await run(phase, command)).output, /environment-changed/)
    }
    const seen = readFileSync(join(f.root, '.runtime/release-inputs'), 'utf8').trim().split('\n').map(JSON.parse)
    assert.equal(seen.length, f.count())
    assert.ok(seen.every(names => names.length === 0))

    f.put('backend/src/service.ts', 'export const answer = 2')
    for (const [phase, command] of stages) assert.match((await run(phase, command)).output, /inputs-changed/)
    f.put('frontend/dist/index.html', '<p>changed bundle</p>')
    assert.match((await run('browser', browser)).output, /inputs-changed/)
    f.put('backend/node_modules/.prisma/client/schema.prisma', '// changed generated schema')
    assert.match((await run('backend', backend)).output, /inputs-changed/)
    for (const tool of ['psql', 'postgres']) {
      f.put(`bin/postgresql/${tool}`, '#!/bin/sh\n# upgraded\nexit 0\n')
      assert.match((await run('backend', backend)).output, /inputs-changed/)
    }
    assert.match((await run('backend', backend, { LOCAL_CI_TEST_FILES: '["test/other.spec.ts"]' })).output, /environment-changed/)
    assert.match((await run('backend', backend, { PHOTO_BATCH_RESUME_BROWSER: '1' })).output, /external-input/)
    assert.match((await run('backend', backend, { ISSUE1074_EVIDENCE_PATH: '/private/unread-fixture.json' })).output, /external-input/)
    assert.equal(existsSync(f.record('backend')), false)

    assert.equal((await run('backend', backend)).status, 0)
    assert.equal((await run('backend', backend, { ...retry, CACHE_TEST_FAIL: '1' })).status, 1)
    assert.equal(existsSync(f.record('backend')), false)
    assert.match((await run('backend', backend, retry)).output, /^CACHE MISS /)
    assert.equal(existsSync(join(f.root, '.runtime/local-ci/success')), false)
  } finally { f.cleanup() }
})

test('generated acceptance reports and screenshots do not invalidate unit or browser results, but fixtures still do', async () => {
  for (const [phase, command] of [['frontend', unit], ['browser', browser]]) {
    const f = fixture()
    try {
      const run = () => f.run({ LOCAL_CI_REPORT: '.runtime/local-ci/evidence-boundary' }, phase, command)
      await run()
      const prefix = 'docs/acceptance/photo-two-entry/results/synthetic-run/'
      const outputs = ['final-ci.json', 'http-pg-result.json', 'review-correction.json', 'verification.json',
        'raw/final-ci-frontend.json', 'images/completed.png', 'images/completed.webp', 'images/completed.jpg']
      const hit = async () => {
        assert.match((await run()).output, /^REUSE /)
        const report = JSON.parse(readFileSync(join(f.root, '.runtime/local-ci/evidence-boundary', `${phase}-execution.json`)))
        assert.equal(report.result, 'reused'); assert.equal(report.cacheDecision, 'hit')
      }
      for (const file of outputs) f.put(prefix + file, 'first generated output')
      await hit(); assert.equal(f.count(), 1)
      f.git('add', '.'); f.git('commit', '-qm', 'archive generated evidence')
      for (const file of outputs) f.put(prefix + file, 'revised generated output')
      await hit(); assert.equal(f.count(), 1)
      for (const file of outputs) rmSync(join(f.root, prefix + file))
      await hit(); assert.equal(f.count(), 1)
      for (const file of ['manifest.json', 'images/B-02.png', 'results/synthetic-run/fixture.json',
        'results/synthetic-run/generate_samples.py', 'results/synthetic-run/images/fixture.svg']) {
        const path = 'docs/acceptance/photo-two-entry/' + file
        for (const content of ['new fixture', 'changed fixture', null]) {
          const before = f.count()
          if (content === null) rmSync(join(f.root, path)); else f.put(path, content)
          assert.match((await run()).output, /CACHE MISS .* \(inputs-changed\)/)
          assert.equal(f.count(), before + 1, path)
        }
      }
      console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'generated-evidence-boundary', phase,
        outputChangesReused: ['added', 'modified-after-commit', 'deleted'], fixtureChangesExecuted: ['added', 'modified', 'deleted'] }))
    } finally { f.cleanup() }
  }
})

test('force execution exposes failures, removes old success and rejects damaged or incomplete logs', async () => {
  const f = fixture()
  try {
    await f.run()
    const forced = await f.run({ LOCAL_CI_FORCE_RUN: '1' })
    assert.doesNotMatch(forced.output, /^REUSE /); assert.equal(f.count(), 2)
    assert.match(forced.output, /CACHE MISS .* \(forced-execution\)/)
    assert.equal((await f.run({ LOCAL_CI_FORCE_RUN: '1', CACHE_TEST_FAIL: '1', LOCAL_CI_REPORT: '.runtime/local-ci/failed' })).status, 1)
    const failed = JSON.parse(readFileSync(join(f.root, '.runtime/local-ci/failed/frontend-student-learning-execution.json')))
    assert.equal(failed.cacheWriteReason, 'stage-failed')
    assert.equal(existsSync(f.record()), false)
    assert.doesNotMatch((await f.run()).output, /^REUSE /)
    f.put('.runtime/local-ci/stage-cache/frontend-student-learning.log', tap + 'tampered')
    assert.match((await f.run()).output, /CACHE MISS .* \(invalid-log\)/)
    f.put('.runtime/local-ci/stage-cache/frontend-student-learning.json', '{broken')
    assert.match((await f.run()).output, /CACHE MISS .* \(invalid-record\)/)
    assert.equal((await f.run({ CACHE_TEST_INCOMPLETE: '1', LOCAL_CI_REPORT: '.runtime/local-ci/incomplete' })).status, 0)
    const incomplete = JSON.parse(readFileSync(join(f.root, '.runtime/local-ci/incomplete/frontend-student-learning-execution.json')))
    assert.equal(incomplete.cacheWriteReason, 'incomplete-log')
    assert.equal(existsSync(f.record()), false)
  } finally { f.cleanup() }
})

test('hostname drift during execution does not masquerade as changed source input', async t => {
  const f = fixture()
  let calls = 0
  t.mock.method(os, 'hostname', () => `synthetic-network-name-${++calls}`)
  syncBuiltinESMExports()
  try {
    const result = await f.run()
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'hostname-drift-during-stage', status: result.status,
      hostnameReads: calls, output: result.output }))
    assert.equal(result.status, 0, result.output)
    assert.match((await f.run()).output, /^REUSE /)
    assert.equal(f.count(), 1)
  } finally { t.mock.restoreAll(); syncBuiltinESMExports(); f.cleanup() }
})

test('independent CLI calls bind stable machine identity instead of network hostname', () => {
  const f = fixture()
  const metadata = join(f.root, '.runtime/machine.json'), preload = join(f.root, '.runtime/machine.cjs')
  f.put('.runtime/machine.cjs', `const fs=require('node:fs'),os=require('node:os'),cp=require('node:child_process');
const read=fs.readFileSync,exec=cp.execFileSync,meta=()=>JSON.parse(read(${JSON.stringify(metadata)},'utf8'));
os.hostname=()=>meta().hostname;
cp.execFileSync=(cmd,...args)=>cmd==='/usr/sbin/ioreg'?'"IOPlatformUUID" = "'+meta().uuid+'"':exec(cmd,...args);
fs.readFileSync=(p,...args)=>p==='/etc/machine-id'?meta().uuid.replaceAll('-',''):read(p,...args);
require('node:module').syncBuiltinESMExports();
`)
  const write = (hostname, uuid) => writeFileSync(metadata, JSON.stringify({ hostname, uuid }))
  const run = name => {
    const report = `.runtime/local-ci/machine-${name}`
    execFileSync(process.execPath, ['--require', preload, script, 'frontend-student-learning', '--', ...unit], {
      cwd: f.root, env: { ...f.env, LOCAL_CI_REPORT: report }, stdio: 'pipe',
    })
    return JSON.parse(readFileSync(join(f.root, report, 'frontend-student-learning-execution.json')))
  }
  try {
    const first = '11111111-1111-4111-8111-111111111111', second = '22222222-2222-4222-8222-222222222222'
    write('synthetic-before', first)
    assert.equal(run('first').cacheWriteReason, 'stored')
    write('synthetic-after', first)
    const renamed = run('renamed')
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'stable-machine-hostname-rename',
      result: renamed.result, cacheDecision: renamed.cacheDecision, actualExecutions: f.count() }))
    assert.equal(renamed.result, 'reused'); assert.equal(renamed.cacheDecision, 'hit'); assert.equal(f.count(), 1)
    write('synthetic-after', second)
    assert.equal(run('other-machine').result, 'executed'); assert.equal(f.count(), 2)
    write('synthetic-after', 'unavailable')
    const unavailable = run('unavailable')
    assert.equal(unavailable.result, 'executed'); assert.equal(unavailable.cacheWriteReason, 'fingerprint-error')
    assert.equal(existsSync(f.record()), false)
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'stable-machine-boundary',
      otherMachineExecuted: true, unavailableIdentityUncached: true, actualExecutions: f.count() }))
  } finally { f.cleanup() }
})

test('configuration reuse binds repository-wide inputs, backend locks, tools and backend environment', async () => {
  const f = fixture()
  try {
    f.put('backend/node_modules/.package-lock.json', '{}')
    f.put('scripts/local-ci-config.sh', '# synthetic configuration')
    const command = ['bash', 'scripts/local-ci-config.sh']
    const run = extra => f.run({ LOCAL_CI_REPORT: '.runtime/local-ci/config-inputs',
      CODEX_APP_TOOLS_PIPE_PATH: '/synthetic/host-control',
      DATABASE_URL: 'postgresql://codex@127.0.0.1:1/local_ci_unavailable', ...extra }, 'configuration', command)
    assert.equal((await run({ LOCAL_CI_FORCE_RUN: '1' })).status, 0)
    assert.match((await run()).output, /^REUSE /)
    for (const file of ['AGENTS.md', 'backend/prisma/schema.prisma', 'unknown-config.json',
      'backend/node_modules/.package-lock.json']) {
      const before = f.count()
      f.put(file, 'changed configuration input')
      assert.match((await run()).output, /CACHE MISS .* \(inputs-changed\)/)
      assert.equal(f.count(), before + 1, file)
    }
    f.put('bin/npm', readFileSync(join(f.root, 'bin/npm'), 'utf8') + '// changed tool bytes\n')
    assert.match((await run()).output, /CACHE MISS .* \(inputs-changed\)/)
    assert.match((await run({ PHOTO_COACH_ENTRY_BROWSER: '1' })).output, /CACHE MISS .* \(environment-changed\)/)
    assert.match((await run({ CODEX_APP_TOOLS_PIPE_PATH: '/synthetic/other-control' })).output, /CACHE MISS .* \(environment-changed\)/)
    assert.match((await run({ ISSUE1074_EVIDENCE_PATH: '/synthetic/private-input' })).output, /CACHE MISS .* \(external-input\)/)
    assert.equal(existsSync(f.record('configuration')), false)
    for (const name of ['TS_NODE_PROJECT', 'TS_NODE_CWD', 'TS_NODE_COMPILER', 'TS_NODE_COMPILER_OPTIONS', 'PERL5OPT', 'PERL5LIB', 'PERLLIB']) {
      assert.match((await run({ [name]: '/synthetic/external-ts-node-input' })).output, /CACHE MISS .* \(external-input\)/)
      assert.equal(existsSync(f.record('configuration')), false)
    }
    await run()
    f.put('.runtime/local-ci/stage-cache/configuration.log', tap + 'corrupted')
    assert.match((await run()).output, /CACHE MISS .* \(invalid-log\)/)
    f.put('.runtime/local-ci/stage-cache/npm-global-unset', 'synthetic unexpected configuration')
    assert.match((await run()).output, /CACHE MISS .* \(external-input\)/)
    assert.equal(existsSync(f.record('configuration')), false)
    rmSync(join(f.root, '.runtime/local-ci/stage-cache/npm-global-unset'))
    f.put('backend/.env', 'PRIVATE_SYNTHETIC_INPUT=never-read')
    assert.match((await run()).output, /CACHE MISS .* \(local-env-file\)/)
  } finally { f.cleanup() }
})

test('configuration binds internal skill links and rejects unrelated targets', async () => {
  const f = fixture()
  try {
    f.put('backend/node_modules/.package-lock.json', '{}')
    f.put('scripts/local-ci-config.sh', '# synthetic configuration')
    f.put('skills/project-skill/SKILL.md', 'first')
    mkdirSync(join(f.root, '.agents/skills'), { recursive: true })
    const link = join(f.root, '.agents/skills/project-skill')
    symlinkSync('../../skills/project-skill', link)
    const run = () => f.run({}, 'configuration', ['bash', 'scripts/local-ci-config.sh'])
    assert.equal((await run()).status, 0)
    assert.match((await run()).output, /^REUSE /)
    f.put('skills/project-skill/SKILL.md', 'changed')
    assert.match((await run()).output, /inputs-changed/)
    assert.equal(f.count(), 2)
    rmSync(link)
    symlinkSync('../../frontend', link)
    assert.match((await run()).output, /unsupported-file/)
    assert.equal(existsSync(f.record('configuration')), false)
  } finally { f.cleanup() }
})

test('configuration strips orphaned Git pairs but preserves active overrides', async () => {
  const f = fixture()
  try {
    f.put('backend/node_modules/.package-lock.json', '{}')
    f.put('scripts/local-ci-config.sh', '# synthetic configuration')
    f.put('frontend/scripts/fake-tests.cjs', String.raw`const fs = require('node:fs')
fs.mkdirSync('.runtime', { recursive: true })
const keys = Object.keys(process.env).filter(key => /^GIT_CONFIG_(KEY|VALUE)_\d+$/.test(key)).sort()
fs.appendFileSync('.runtime/config-child', JSON.stringify(keys) + '\n')
console.log(${JSON.stringify(tap)})
`)
    const run = extra => f.run(extra, 'configuration', ['bash', 'scripts/local-ci-config.sh'])
    const pair = { GIT_CONFIG_KEY_0: 'core.ignorecase', GIT_CONFIG_VALUE_0: 'true' }
    assert.equal((await run({ ...pair, GIT_CONFIG_VALUE_12: 'unused' })).status, 0)
    assert.match((await run({})).output, /^REUSE /)
    assert.match((await run({ ...pair, GIT_CONFIG_COUNT: '1' })).output, /external-input/)
    assert.deepEqual(readFileSync(join(f.root, '.runtime/config-child'), 'utf8').trim().split('\n').map(JSON.parse),
      [[], ['GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0']])
  } finally { f.cleanup() }
})

test('configuration ignores only release inputs removed before tests', async () => {
  const f = fixture()
  try {
    f.put('backend/node_modules/.package-lock.json', '{}')
    f.put('scripts/local-ci-config.sh', '# synthetic configuration')
    f.put('frontend/scripts/fake-tests.cjs', String.raw`const fs = require('node:fs')
fs.mkdirSync('.runtime', { recursive: true })
const input = { signingPath: Object.hasOwn(process.env, 'LOCAL_CI_SIGNING_KEY_FILE'),
  trustedPath: Object.hasOwn(process.env, 'LOCAL_CI_TRUSTED_SIGNERS_FILE'),
  realExternalInput: Object.hasOwn(process.env, 'ISSUE1074_EVIDENCE_PATH') }
fs.appendFileSync('.runtime/config-child', JSON.stringify(input) + '\n')
console.log(${JSON.stringify(tap)})
`)
    const run = extra => f.run(extra, 'configuration', ['bash', 'scripts/local-ci-config.sh'])
    assert.equal((await run()).status, 0)
    const signing = { LOCAL_CI_SIGNING_KEY_FILE: '/synthetic/signing-key', LOCAL_CI_TRUSTED_SIGNERS_FILE: '/synthetic/signers' }
    assert.match((await run(signing)).output, /^REUSE /)
    assert.match((await run({ ...signing, ISSUE1074_EVIDENCE_PATH: '/synthetic/external' })).output, /external-input/)
    const childInputs = readFileSync(join(f.root, '.runtime/config-child'), 'utf8').trim().split('\n').map(JSON.parse)
    assert.deepEqual(childInputs, [
      { signingPath: false, trustedPath: false, realExternalInput: false },
      { signingPath: false, trustedPath: false, realExternalInput: true },
    ])
  } finally { f.cleanup() }
})

test('configuration source selection preserves caller global ignores without reading ignored private links', async () => {
  const f = fixture()
  try {
    f.put('backend/node_modules/.package-lock.json', '{}')
    f.put('scripts/local-ci-config.sh', '# synthetic configuration')
    const home = join(f.root, '.runtime/caller-home')
    const ignore = join(f.root, '.runtime/caller-ignore')
    f.put('.runtime/caller-home/.gitconfig', '[core]\n excludesFile = ' + JSON.stringify(ignore) + '\n')
    f.put('.runtime/caller-ignore', 'globally-private\n')
    f.put('.runtime/private-target', 'synthetic private input never opened')
    symlinkSync(join(f.root, '.runtime/private-target'), join(f.root, 'globally-private'))
    const run = () => f.run({ HOME: home, GIT_CONFIG_GLOBAL: undefined, GIT_CONFIG_PARAMETERS: undefined },
      'configuration', ['bash', 'scripts/local-ci-config.sh'])
    assert.equal((await run()).status, 0)
    assert.match((await run()).output, /^REUSE /)
    assert.equal(f.count(), 1, 'caller-ignored private links must not enter source enumeration')
  } finally { f.cleanup() }
})

test('input changes during execution, even restored bytes, fail the stage and never create reusable success', async () => {
  const f = fixture()
  try {
    const result = await f.run({ CACHE_TEST_MUTATE: '1', LOCAL_CI_REPORT: '.runtime/local-ci/mutated' })
    assert.equal(result.status, 1)
    assert.match(result.output, /阶段执行期间输入发生变化/)
    assert.equal(existsSync(f.record()), false)
    const report = JSON.parse(readFileSync(join(f.root, '.runtime/local-ci/mutated/frontend-student-learning-execution.json')))
    assert.equal(report.result, 'failed')
    assert.equal(report.cacheWriteReason, 'inputs-unstable')
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'unstable-input-cache-reason', result: report.result, cacheWriteReason: report.cacheWriteReason, cached: report.cached }))
  } finally { f.cleanup() }
})

test('browser reuse binds the built bundle and Chrome version; external state and local env files bypass it', async () => {
  const f = fixture()
  try {
    const run = extra => f.run(extra, 'student-learning-browser', browser)
    await run(); assert.match((await run()).output, /^REUSE /)
    f.put('frontend/dist/index.html', '<p>different built bundle</p>')
    assert.doesNotMatch((await run()).output, /^REUSE /)
    f.put('bin/chrome', `#!${process.execPath}\nconsole.log('fixture 2')\n`)
    assert.doesNotMatch((await run()).output, /^REUSE /)
    assert.doesNotMatch((await run({ READ_ALOUD_REAL_SERVICE: '1' })).output, /^REUSE /)
    assert.equal(existsSync(f.record('student-learning-browser')), false)
    await run()
    assert.doesNotMatch((await run({ AI_METRICS_TEST_DATABASE_URL: 'postgresql://127.0.0.1/fixture' })).output, /^REUSE /)
    f.put('frontend/.env.local', 'PRIVATE_FIXTURE_VALUE=do-not-cache-or-report')
    const bypassed = await run()
    assert.match(bypassed.output, /CACHE MISS .* \(local-env-file\)/)
    assert.doesNotMatch(bypassed.output, /REUSE|PRIVATE_FIXTURE_VALUE|do-not-cache-or-report/)
    assert.equal(existsSync(f.record('student-learning-browser')), false)
  } finally { f.cleanup() }
})

test('cancelling the wrapper returns failure and cannot preserve an earlier success record', { timeout: 30_000 }, async t => {
  const f = fixture()
  let child
  try {
    assert.equal((await f.run()).status, 0)
    assert.ok(existsSync(f.record()), 'initial run must store a receipt')
    child = spawn(process.execPath, [script, 'frontend-student-learning', '--', ...unit], {
      cwd: f.root, env: { ...f.env, LOCAL_CI_FORCE_RUN: '1', CACHE_TEST_WAIT: '1' }, stdio: 'ignore', signal: t.signal,
    })
    const completed = new Promise(resolveResult => {
      child.once('error', error => resolveResult({ error }))
      child.once('exit', status => resolveResult({ status }))
    })
    const started = join(f.root, '.runtime/started')
    while (!existsSync(started) && child.pid && child.exitCode === null && child.signalCode === null) {
      await delay(20, undefined, { signal: t.signal })
    }
    assert.ok(existsSync(started), 'wrapper exited before the stage became ready')
    assert.equal(child.kill('SIGTERM'), true)
    const { status, error } = await completed
    assert.ifError(error)
    assert.equal(status, 143)
    assert.equal(existsSync(f.record()), false)
    const fresh = await f.run()
    assert.equal(fresh.status, 0)
    assert.doesNotMatch(fresh.output, /^REUSE /)
  } finally { child?.kill('SIGTERM'); f.cleanup() }
})

test('external manifests, upload files and mutable tool state always execute even when the same path is reused', async () => {
  const f = fixture()
  try {
    for (const key of ['TEXTBOOK_PREVIEW_MANIFEST', 'ANIMATION_MANIFEST', 'PHOTO_STUDY_BROWSER_IMAGE', 'TEST_CENTER_BROWSER_FIXTURE', 'VITE_CACHE_DIR', 'FFMPEG_PATH', 'VOICE_GLOW_VIDEO']) {
      await f.run()
      const file = '.runtime/external-fixture.json', extra = { [key]: join(f.root, file) }, before = f.count()
      f.put(file, 'synthetic first input')
      assert.doesNotMatch((await f.run(extra)).output, /^REUSE /, key)
      assert.equal(existsSync(f.record()), false, key)
      f.put(file, 'synthetic changed input at the same path')
      assert.doesNotMatch((await f.run(extra)).output, /^REUSE /, key)
      assert.equal(f.count(), before + 2, key)
      assert.equal(existsSync(f.record()), false, key)
    }
  } finally { f.cleanup() }
})

test('browser service URLs and acceptance modes cannot reuse deterministic frontend results', async () => {
  const f = fixture()
  try {
    for (const extra of [
      { PHOTO_STUDY_BROWSER_BASE: 'http://127.0.0.1:55453' },
      { PRODUCT_ANALYTICS_BROWSER_URL: 'http://127.0.0.1:55453' },
      { PHOTO_STUDY_BROWSER_ACCEPTANCE: '1' },
      { WRONG_QUESTION_NATURAL_ACCEPTANCE: '1' },
      { COACH_CARD_COMPONENT_ACCEPTANCE: '1' },
      { PHOTO_IMAGE_COMPONENT_ACCEPTANCE: '1' },
      { LEARNING_MAP_STEPS_ACCEPTANCE: '1' },
      { READ_ALOUD_REAL_SERVICE: '1' },
    ]) {
      await f.run()
      const before = f.count()
      assert.doesNotMatch((await f.run(extra)).output, /^REUSE /)
      assert.doesNotMatch((await f.run(extra)).output, /^REUSE /)
      assert.equal(f.count(), before + 2)
      assert.equal(existsSync(f.record()), false)
    }
  } finally { f.cleanup() }
})


test('environment diagnostics name added, removed and changed variables without storing their values', async () => {
  const f = fixture()
  try {
    const first = { SYNTHETIC_CHANGED: 'old-secret', SYNTHETIC_REMOVED: 'removed-secret' }
    await f.run(first)
    const supplied = { ...f.env, PHOTO_COACH_ENTRY_BROWSER: '1', WRONGBOOK_ORGANIZER_BROWSER: '1', ISSUE1074_EVIDENCE_PATH: '/synthetic/evidence.json', ISSUE1074_EVIDENCE_COMMIT: 'synthetic-commit' }
    // The wrapper must strip backend flags from its child, without mutating its caller.
    f.put('frontend/scripts/fake-tests.cjs', readFileSync(join(f.root, 'frontend/scripts/fake-tests.cjs'), 'utf8') +
      "if(process.env.PHOTO_COACH_ENTRY_BROWSER||process.env.WRONGBOOK_ORGANIZER_BROWSER||process.env.ISSUE1074_EVIDENCE_PATH||process.env.ISSUE1074_EVIDENCE_COMMIT)process.exitCode=1;\n")
    const stream = { write() {} }
    assert.equal(await runStage('frontend-student-learning', unit, { cwd: f.root, env: supplied, stdout: stream, stderr: stream }), 0)
    for (const name of ['PHOTO_COACH_ENTRY_BROWSER', 'WRONGBOOK_ORGANIZER_BROWSER', 'ISSUE1074_EVIDENCE_PATH', 'ISSUE1074_EVIDENCE_COMMIT']) assert.ok(supplied[name], name)
    await f.run({ ...first, LOCAL_CI_REPORT: '.runtime/local-ci/env-before' })
    const previous = JSON.parse(readFileSync(f.record(), 'utf8'))
    await f.run({ SYNTHETIC_CHANGED: 'new-secret', SYNTHETIC_ADDED: 'added-secret', LOCAL_CI_REPORT: '.runtime/local-ci/env-diff' })
    const report = JSON.parse(readFileSync(join(f.root, '.runtime/local-ci/env-diff/frontend-student-learning-execution.json')))
    assert.equal(report.cacheDecision, 'environment-changed')
    assert.deepEqual(report.environmentChanges, { available: true, added: ['SYNTHETIC_ADDED'], removed: ['SYNTHETIC_REMOVED'], changed: ['SYNTHETIC_CHANGED'] })
    const record = readFileSync(f.record(), 'utf8')
    assert.doesNotMatch(record + JSON.stringify(report), /old-secret|new-secret|removed-secret|added-secret/)
    assert.ok(report.environmentFingerprint.entries.SYNTHETIC_CHANGED)
    assert.ok(!('PHOTO_COACH_ENTRY_BROWSER' in report.environmentFingerprint.entries))
    assert.equal(report.environmentSourceLog, previous.sourceLog)
    assert.equal(report.environmentCompletedAt, previous.completedAt)
    const keyMode = statSync(join(f.root, '.runtime/local-ci/stage-cache/environment-hmac-key')).mode & 0o777
    assert.equal(keyMode, 0o600)
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'environment-change-diagnostics', result: report.result, cacheDecision: report.cacheDecision,
      environmentChanges: report.environmentChanges, environmentSourceLog: report.environmentSourceLog, environmentCompletedAt: report.environmentCompletedAt,
      previousSourceMatched: report.environmentSourceLog === previous.sourceLog, previousTimeMatched: report.environmentCompletedAt === previous.completedAt,
      keyMode: keyMode.toString(8), rawValuesAbsent: !/old-secret|new-secret|removed-secret|added-secret/.test(record + JSON.stringify(report)), callerEnvironmentPreserved: true }))
  } finally { f.cleanup() }
})

test('old records without per-variable history remain conservative and explicitly report unavailable diagnostics', async () => {
  const f = fixture()
  try {
    await f.run()
    const old = JSON.parse(readFileSync(f.record(), 'utf8'))
    delete old.environmentFingerprint
    f.put('.runtime/local-ci/stage-cache/frontend-student-learning.json', JSON.stringify(old))
    await f.run({ NEW_SEMANTIC_INPUT: 'private', LOCAL_CI_REPORT: '.runtime/local-ci/old-env' })
    const report = JSON.parse(readFileSync(join(f.root, '.runtime/local-ci/old-env/frontend-student-learning-execution.json')))
    assert.equal(report.result, 'executed')
    assert.equal(report.cacheDecision, 'environment-changed')
    assert.deepEqual(report.environmentChanges, { available: false, reason: 'missing-history' })
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'legacy-environment-diagnostics', result: report.result, cacheDecision: report.cacheDecision, environmentChanges: report.environmentChanges }))
  } finally { f.cleanup() }
})

test('a passed single browser file is reused inside the matching suite only with unchanged inputs', async () => {
  const f = fixture()
  try {
    const single = ['bash', 'scripts/run-core-learning-browser.sh', 'browser-file', 'frontend/test/page.browser.integration.spec.mjs']
    assert.equal((await f.run({ LOCAL_CI_FORCE_RUN:'1' }, 'browser-file', single)).status, 0)
    const suite = await f.run({ LOCAL_CI_MODULE_COMPONENTS:'["frontend-photo-study"]', LOCAL_CI_DESKTOP_ONLY:'1', LOCAL_CI_REPORT:'.runtime/local-ci/group-report' }, 'student-learning-browser', browser)
    assert.equal(suite.status, 0); assert.match(suite.output, /REUSE browser-file frontend\/test\/page/)
    assert.match(readFileSync(join(f.root,'.runtime/reuse-browser'),'utf8'), /test\/page\.browser\.integration\.spec\.mjs/)
    assert.equal(f.count(), 2)
    const report = JSON.parse(readFileSync(join(f.root,'.runtime/local-ci/group-report/student-learning-browser-execution.json'),'utf8'))
    assert.equal(report.reusedBrowserFile.file, 'frontend/test/page.browser.integration.spec.mjs')
    assert.equal(readFileSync(report.reusedBrowserFile.sourceLog,'utf8').trim(), tap.trim())
    f.put('.runtime/local-ci/stage-cache/browser-file.log', 'later overwritten')
    assert.equal(readFileSync(report.reusedBrowserFile.sourceLog,'utf8').trim(), tap.trim(), 'report retains its own evidence')
    f.put('frontend/src/page.vue', '<p>changed after single file</p>')
    const changed = await f.run({ LOCAL_CI_MODULE_COMPONENTS:'["frontend-photo-study"]' }, 'student-learning-browser', browser)
    assert.equal(changed.status, 0); assert.doesNotMatch(changed.output, /REUSE browser-file/)
    assert.equal(readFileSync(join(f.root,'.runtime/reuse-browser'),'utf8').trim().split('\n').at(-1), 'none')
  } finally { f.cleanup() }
})

test('single browser evidence cannot bypass a forced run or a corrupted log', async () => {
  const f = fixture()
  try {
    const single = ['bash', 'scripts/run-core-learning-browser.sh', 'browser-file', 'frontend/test/page.browser.integration.spec.mjs']
    await f.run({ LOCAL_CI_FORCE_RUN:'1' }, 'browser-file', single)
    const forced = await f.run({ LOCAL_CI_FORCE_RUN:'1' }, 'student-learning-browser', browser)
    assert.equal(forced.status, 0); assert.doesNotMatch(forced.output, /REUSE browser-file/)
    const diagnostic = await f.run({ LOCAL_CI_FORCE_RUN:'1', LOCAL_CI_DIAGNOSTIC_FILE_REUSE:'1' }, 'student-learning-browser', browser)
    assert.equal(diagnostic.status, 0); assert.match(diagnostic.output, /REUSE browser-file/)
    f.put('.runtime/local-ci/stage-cache/browser-file.log', 'corrupted')
    const invalid = await f.run({ LOCAL_CI_MODULE_COMPONENTS:'["frontend-photo-study"]' }, 'student-learning-browser', browser)
    assert.equal(invalid.status, 0); assert.doesNotMatch(invalid.output, /REUSE browser-file/)
  } finally { f.cleanup() }
})

test('single file is not reused when it is outside the current browser selection', async () => {
  const f = fixture()
  try {
    const single = ['bash', 'scripts/run-core-learning-browser.sh', 'browser-file', 'frontend/test/page.browser.integration.spec.mjs']
    assert.equal((await f.run({ CACHE_LIST_OTHER:'1', LOCAL_CI_FORCE_RUN:'1' }, 'browser-file', single)).status, 0)
    const suite = await f.run({ CACHE_LIST_OTHER:'1' }, 'student-learning-browser', browser)
    assert.equal(suite.status, 0); assert.doesNotMatch(suite.output, /REUSE browser-file/)
    assert.equal(readFileSync(join(f.root,'.runtime/reuse-browser'),'utf8').trim().split('\n').at(-1), 'none')
  } finally { f.cleanup() }
})
