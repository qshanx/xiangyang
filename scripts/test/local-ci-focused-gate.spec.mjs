import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, watch, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'

const fixtureEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !key.startsWith('GIT_') && !key.startsWith('LOCAL_CI_') && !['NODE_TEST_CONTEXT', 'NPM_CONFIG_USERCONFIG', 'NPM_CONFIG_GLOBALCONFIG'].includes(key)))
const suites = JSON.parse(readFileSync(new URL('../local-ci-frontend-suites.json', import.meta.url), 'utf8'))
const core = JSON.parse(readFileSync(new URL('../core-learning-suites.json', import.meta.url), 'utf8'))
const groups = ['frontend-photo-study', 'frontend-question-card', 'frontend-wrong-coach', 'frontend-wrongbook']
const tap = 'TAP version 13\nok 1 - synthetic check\n1..1\n# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n'
const evidence = (name, events, details) => console.log('CI_EVIDENCE ' + JSON.stringify({
  name, events: events.map(({ phase, components }) => ({ phase, components })), ...details,
}))
const cacheResults = (root, result) => {
  const report = result.stdout.match(/计划：([^\n]+)\/plan\.json/)
  if (!report) return []
  return ['frontend-student-learning', 'student-learning-browser'].flatMap(phase => {
    const file = join(root, report[1], `${phase}-execution.json`)
    return existsSync(file) ? [{ phase, result: JSON.parse(readFileSync(file, 'utf8')).result }] : []
  })
}

// Keep planning, coverage, orchestration, installation and reuse real. Only the
// expensive commands are replaced; these fixtures never contact an application.
function fixture(t, components, { commitChange = true } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'xiangyang-ci-focused-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const put = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content, { mode: 0o755 })
  }
  let callId = 0
  const run = (command, args, extra = {}) => spawnSync(command, args, {
    cwd: root, encoding: 'utf8', timeout: 30000,
    env: { ...fixtureEnv, CODEX_TOOL_CALL_ID: `fixture-call-${++callId}`, PATH: `${join(root, 'bin')}:${fixtureEnv.PATH}`,
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', XDG_CONFIG_HOME: '/dev/null', TMPDIR: root, ...extra },
  })
  const git = (...args) => {
    const result = run('git', ['-c', 'core.hooksPath=/dev/null', ...args])
    assert.equal(result.status, 0, result.stdout + result.stderr)
    return result.stdout.trim()
  }
  for (const name of ['local-ci.sh', 'local-ci-plan.mjs', 'local-ci-coverage.mjs', 'local-ci-modules.mjs',
    'local-ci-proof.mjs', 'local-ci-stage-cache.mjs', 'local-ci-serial.mjs', 'local-ci-install.mjs', 'local-ci-build.mjs',
    'local-ci-frontend-suites.json', 'core-learning-suites.json']) {
    put(`scripts/${name}`, readFileSync(new URL(`../${name}`, import.meta.url)))
  }
  put('scripts/local-ci-env.sh', 'if [[ -f .runtime/fail-env ]]; then echo "synthetic prerequisite failure" >&2; exit 1; fi\nexport PATH="$PWD/bin:$PATH"\nexport CHROME_EXECUTABLE_PATH="$PWD/bin/chrome"\n')
  put('scripts/repository-safety-check.sh', 'exit 0\n')
  put('scripts/local-ci-config.sh', 'if [[ "${1:-}" == --postgres || "${1:-}" == --archive ]]; then exit 0; fi\nnode scripts/fixture-config.cjs\n')
  put('scripts/fixture-config.cjs', `
const { appendFileSync, existsSync } = require('node:fs')
appendFileSync('.runtime/events.jsonl', JSON.stringify({ phase: 'config', components: ['config'] }) + '\\n')
if (existsSync('.runtime/fail-config')) { console.error('synthetic configuration failure'); process.exit(9) }
process.stdout.write(${JSON.stringify(tap)})
`)
  put('scripts/run-core-learning-browser.sh', 'node scripts/fixture-browser.cjs\n')
  put('scripts/fixture-browser.cjs', `
const { appendFileSync, existsSync, writeFileSync } = require('node:fs')
appendFileSync('.runtime/events.jsonl', JSON.stringify({ phase: 'browser',
  components: JSON.parse(process.env.LOCAL_CI_MODULE_COMPONENTS || '[]'),
  files: JSON.parse(process.env.LOCAL_CI_TEST_FILES || '[]') }) + '\\n')
if (existsSync('.runtime/fail-browser')) {
  console.log('not ok 1 - deliberate browser failure')
  process.exit(7)
}
if (existsSync('.runtime/browser-hold')) {
  writeFileSync('.runtime/browser-ready', 'ready\\n')
  const signal = new Int32Array(new SharedArrayBuffer(4)), deadline = Date.now() + 30000
  while (!existsSync('.runtime/browser-release')) {
    if (Date.now() > deadline) throw Error('browser release latch timed out')
    Atomics.wait(signal, 0, 0, 20)
  }
}
process.stdout.write(${JSON.stringify(tap)})
`)
  put('bin/gh', '#!/bin/sh\nexit 1\n')
  put('bin/chrome', '#!/bin/sh\necho "Synthetic Chrome 1"\n')
  put('bin/npm', `#!/usr/bin/env node
process.chdir(require('node:path').resolve(__dirname, '..'))
const { appendFileSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const args = process.argv.slice(2)
if (args[0] === '--version') { console.log('10.9.0-fixture'); process.exit(0) }
const phase = args.includes('ci') ? 'install' : args.includes('build') ? 'build' : args.includes('test:ci') ? 'unit' : null
if (!phase) throw Error('Unexpected npm command: ' + args.join(' '))
appendFileSync('.runtime/events.jsonl', JSON.stringify({ phase,
  components: JSON.parse(process.env.LOCAL_CI_MODULE_COMPONENTS || '[]'),
  files: JSON.parse(process.env.LOCAL_CI_TEST_FILES || '[]') }) + '\\n')
if (phase === 'install') {
  const owner = args[args.indexOf('--prefix') + 1]
  mkdirSync(owner + '/node_modules', { recursive: true })
  writeFileSync(owner + '/node_modules/.package-lock.json', readFileSync(owner + '/package-lock.json'))
} else if (phase === 'build') {
  mkdirSync('frontend/dist', { recursive: true })
  writeFileSync('frontend/dist/index.html', '<main>stable synthetic bundle</main>')
} else process.stdout.write(${JSON.stringify(tap)})
`)
  put('frontend/package.json', '{"name":"ci-fixture","version":"1.0.0"}\n')
  put('frontend/package-lock.json', '{"name":"ci-fixture","lockfileVersion":3}\n')
  put('backend/package.json', '{"name":"ci-config-fixture","version":"1.0.0"}\n')
  put('backend/package-lock.json', '{"name":"ci-config-fixture","lockfileVersion":3}\n')
  put('.gitignore', '.runtime/\nfrontend/node_modules/\nbackend/node_modules/\nfrontend/dist/\nxiangyang-ci-*.lock/\n')
  const testFiles = new Set([...core.frontend, ...core.browser,
    ...suites.protectedBrowser.map(file => `test/${file}`),
    ...suites.parentOnlyBrowser.map(file => `test/${file}`),
    ...Object.values(suites.components).flatMap(suite => [...suite.tests, ...suite.browser].map(file => `test/${file}`))])
  for (const file of testFiles) put(`frontend/${file}`, '// Synthetic fixture; the selected command is stubbed.\n')
  for (const component of groups) put(suites.components[component].sources[0], '<template>before</template>\n')
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'ci-test@example.invalid')
  git('config', 'user.name', 'CI fixture')
  git('add', '.')
  git('commit', '-qm', 'fixture baseline')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  git('checkout', '-qb', 'fixture-task')
  for (const component of components) put(suites.components[component].sources[0], '<template>after</template>\n')
  if (commitChange) { git('add', '.'); git('commit', '-qm', 'focused change') }
  const events = () => existsSync(join(root, '.runtime/events.jsonl'))
    ? readFileSync(join(root, '.runtime/events.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line)) : []
  const gate = (...args) => run('bash', ['scripts/local-ci.sh', ...args])
  const gateWithEnv = (extra, ...args) => run('bash', ['scripts/local-ci.sh', ...args], extra)
  const assertPass = result => assert.equal(result.status, 0, result.stdout + result.stderr)
  const plan = () => {
    const result = gate('--plan')
    assertPass(result)
    return JSON.parse(result.stdout)
  }
  const selectedFiles = component => {
    const result = run(process.execPath, ['scripts/local-ci-modules.mjs', component])
    assertPass(result)
    return JSON.parse(result.stdout)
  }
  const success = () => existsSync(join(root, '.runtime/local-ci/success'))
  return { root, put, run, git, gate, gateWithEnv, events, assertPass, plan, selectedFiles, success }
}

function machineControl(f) {
  const metadata = join(f.root, '.runtime/gate-machine.json'), preload = join(f.root, '.runtime/gate-machine.cjs')
  f.put('.runtime/gate-machine.cjs', `const fs=require('node:fs'),os=require('node:os'),cp=require('node:child_process');
const read=fs.readFileSync,exec=cp.execFileSync,meta=()=>JSON.parse(read(${JSON.stringify(metadata)},'utf8'));
const identity=()=>{if(process.env.SYNTHETIC_IDENTITY_HOLD==='1'){
fs.writeFileSync(${JSON.stringify(metadata + '.ready')},'ready');const signal=new Int32Array(new SharedArrayBuffer(4)),deadline=Date.now()+20000;
while(!fs.existsSync(${JSON.stringify(metadata + '.release')})&&Date.now()<deadline)Atomics.wait(signal,0,0,20);
if(!fs.existsSync(${JSON.stringify(metadata + '.release')}))throw Error('synthetic identity release timeout');return 'unavailable';}return meta().uuid;};
os.hostname=()=>meta().hostname;
cp.execFileSync=(cmd,...args)=>cmd==='/usr/sbin/ioreg'?'"IOPlatformUUID" = "'+identity()+'"':exec(cmd,...args);
fs.readFileSync=(p,...args)=>p==='/etc/machine-id'?identity().replaceAll('-',''):read(p,...args);
require('node:module').syncBuiltinESMExports();
`)
  f.put('.runtime/machine-tools/node', `#!/bin/sh\nexec "${process.execPath}" --require "${preload}" "$@"\n`)
  return { env: { PATH: `${join(f.root, '.runtime/machine-tools')}:${join(f.root, 'bin')}:${fixtureEnv.PATH}`, NODE_DISABLE_COMPILE_CACHE: '1', NODE_OPTIONS: `--require ${preload}` },
    ready: metadata + '.ready', release: () => writeFileSync(metadata + '.release', 'release'),
    write: (hostname, uuid) => writeFileSync(metadata, JSON.stringify({ hostname, uuid })) }
}

for (const mode of ['other-machine', 'missing-identity', 'legacy-receipt']) test(`successful receipt consumers reject ${mode}`, t => {
  const f = fixture(t, [], { commitChange: false }), machine = machineControl(f)
  const first = '11111111-1111-4111-8111-111111111111', second = '22222222-2222-4222-8222-222222222222'
  machine.write('synthetic-before', first)
  f.put('scripts/local-ci-config.sh', readFileSync(join(f.root, 'scripts/local-ci-config.sh'), 'utf8') + '\n# machine context fixture\n')
  f.git('add', '.'); f.git('commit', '-qm', 'machine context consumer')
  f.assertPass(f.gateWithEnv(machine.env))
  f.assertPass(f.gateWithEnv(machine.env, '--verify'))
  machine.write('synthetic-after', first)
  f.assertPass(f.gateWithEnv(machine.env, '--verify'))
  const before = f.events().filter(e => e.phase === 'config').length
  assert.match(f.gateWithEnv(machine.env).stdout, /复用当前提交的 CI 通过记录/)
  if (mode === 'legacy-receipt') {
    const path = join(f.root, '.git/local-ci-proofs', f.git('rev-parse', 'HEAD') + '.json')
    const proof = JSON.parse(readFileSync(path))
    writeFileSync(path, JSON.stringify({ ...proof, environment: proof.environment.replace(/^v[23]\|/, 'v2|') }))
  } else machine.write('synthetic-after', mode === 'other-machine' ? second : 'unavailable')
  const invalid = f.gateWithEnv(machine.env, '--verify')
  evidence('receipt-consumer-before-recovery-' + mode, f.events(), { positiveVerifyPassed: true,
    renamedShortcutPassed: true, invalidVerifyExit: invalid.status })
  assert.notEqual(invalid.status, 0, invalid.stdout + invalid.stderr)
  if (mode === 'missing-identity') {
    const path = join(f.root, '.git/local-ci-proofs', f.git('rev-parse', 'HEAD') + '.json')
    const revoked = JSON.parse(readFileSync(path))
    evidence('verify-only-identity-revocation', f.events(), { state: revoked.state,
      environmentUnavailable: revoked.environmentUnavailable, scope: revoked.scope, components: revoked.components })
    assert.equal(revoked.state, 'revoked', 'verify failure alone must revoke success before any default run')
    assert.equal(revoked.environmentUnavailable, true)
    assert.deepEqual(revoked.components, ['config'], 'identity failure preserves actual coverage instead of forcing full CI')
    machine.write('synthetic-after', first)
    assert.notEqual(f.gateWithEnv(machine.env, '--verify').status, 0, 'identity recovery cannot resurrect the old success')
  }
  const recovered = f.gateWithEnv(machine.env)
  assert.doesNotMatch(recovered.stdout, /复用当前提交的 CI 通过记录/)
  f.assertPass(recovered)
  f.assertPass(f.gateWithEnv(machine.env, '--verify'))
  const report = recovered.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const plan = JSON.parse(readFileSync(join(f.root, report[1], 'plan.json')))
  assert.ok(plan.components.includes('config'), 'the rejected receipt must return to the real configuration gate')
  const execution = JSON.parse(readFileSync(join(f.root, report[1], 'configuration-execution.json')))
  if (mode !== 'legacy-receipt') assert.equal(f.events().filter(e => e.phase === 'config').length, before + 1)
  assert.equal(execution.cacheDecision, 'external-input', 'the controlled OS preload itself stays outside cache trust')
  evidence('receipt-consumer-recovered-' + mode, f.events(), { verifyRejected: true, defaultShortcutRejected: true,
    restoredVerifyPassed: true, cacheDecision: execution.cacheDecision, result: execution.result })
})

test('focused groups use one union run and manual selection cannot omit a required group', t => {
  const f = fixture(t, groups)
  const requiredComponents = f.plan().components
  assert.deepEqual(requiredComponents, groups)
  const missing = f.gate('--partial', 'frontend-wrongbook', '--reason', 'synthetic missing group')
  assert.equal(missing.status, 2, missing.stdout + missing.stderr)
  assert.match(missing.stderr, /未覆盖必需范围/)
  assert.deepEqual(f.events(), [])
  assert.equal(f.success(), false)

  const result = f.gate()
  f.assertPass(result)
  assert.deepEqual(f.events().map(event => event.phase), ['install', 'unit', 'build', 'browser'])
  assert.equal((result.stdout.match(/▶ install-frontend/g) || []).length, 1)
  const expectedFiles = [...new Set(groups.flatMap(f.selectedFiles))].sort()
  for (const event of f.events().filter(event => ['unit', 'browser'].includes(event.phase))) {
    assert.deepEqual(event.components, groups)
    assert.deepEqual(event.files, expectedFiles)
  }
  assert.equal(f.success(), true)
  f.assertPass(f.gate('--verify'))
  const coverage = JSON.parse(readFileSync(join(f.root, '.runtime/local-ci/coverage.json'), 'utf8'))
  assert.deepEqual(coverage.components, groups)
  const proof = JSON.parse(readFileSync(join(f.root, '.git/local-ci-proofs', `${f.git('rev-parse', 'HEAD')}.json`), 'utf8'))
  evidence('focused-union', f.events(), {
    requiredComponents, cacheExecutions: cacheResults(f.root, result),
    proof: { state: proof.state, components: proof.components },
  })
})

test('unchanged dirty-to-committed stages reuse evidence while diagnostics force execution', t => {
  const f = fixture(t, ['frontend-wrongbook'], { commitChange: false })
  const requiredComponents = f.plan().components
  f.assertPass(f.gateWithEnv({ PHOTO_COACH_ENTRY_BROWSER: '1', WRONGBOOK_ORGANIZER_BROWSER: '1', ISSUE1074_EVIDENCE_PATH: '/synthetic/evidence.json', ISSUE1074_EVIDENCE_COMMIT: 'synthetic-commit' }))
  assert.equal(f.success(), false, 'a dirty run may cache execution but cannot certify HEAD')
  f.git('add', '.')
  f.git('commit', '-qm', 'commit the already checked bytes')
  const finalized = f.gate()
  f.assertPass(finalized)
  assert.deepEqual(f.events().map(event => event.phase), ['install', 'unit', 'build', 'browser'])
  assert.equal(f.success(), true)
  const report = finalized.stdout.match(/计划：([^\n]+)\/plan\.json/)
  assert.ok(report, finalized.stdout)
  const cacheExecutions = []
  for (const phase of ['frontend-student-learning', 'student-learning-browser']) {
    const execution = JSON.parse(readFileSync(join(f.root, report[1], `${phase}-execution.json`), 'utf8'))
    assert.equal(execution.result, 'reused')
    cacheExecutions.push({ phase, result: execution.result })
  }
  f.assertPass(f.gate())
  assert.equal(f.events().length, 4, 'the successful clean commit must reuse its certificate')
  f.put('frontend/dist/index.html', 'corrupted generated output')
  const restored = f.gate('--build', 'frontend')
  f.assertPass(restored)
  assert.match(restored.stdout, /复用 frontend 构建/)
  assert.equal(readFileSync(join(f.root, 'frontend/dist/index.html'), 'utf8'), '<main>stable synthetic bundle</main>')
  f.assertPass(f.gate('--verify'))
  assert.equal(f.events().length, 4, 'restoring a build must not rerun stages or replace the test proof')

  // An ignored failure marker leaves cache inputs identical, so only the
  // diagnostic force flag can expose this deliberately changed stub behavior.
  f.put('.runtime/fail-browser', 'fail\n')
  const forced = f.gate('--check', 'frontend-wrongbook')
  assert.equal(forced.status, 1, forced.stdout + forced.stderr)
  assert.match(forced.stdout, /FAIL student-learning-browser/)
  assert.deepEqual(f.events().slice(4).map(event => event.phase), ['unit', 'browser'])
  assert.equal(existsSync(join(f.root, '.runtime/local-ci/stage-cache/student-learning-browser.json')), false)
  assert.equal(f.success(), false, 'a failed diagnostic must revoke the previous successful certificate')
  const proofFile = join(f.root, '.git/local-ci-proofs', `${f.git('rev-parse', 'HEAD')}.json`)
  assert.equal(JSON.parse(readFileSync(proofFile, 'utf8')).state, 'revoked')
  assert.notEqual(f.gate('--verify').status, 0)
  const browserRuns = f.events().filter(event => event.phase === 'browser').length
  const retry = f.gate()
  assert.equal(retry.status, 1, retry.stdout + retry.stderr)
  assert.match(retry.stdout, /FAIL student-learning-browser/)
  assert.equal(f.events().filter(event => event.phase === 'browser').length, browserRuns + 1,
    'the default retry must execute the failed browser stage instead of reviving old success')
  assert.equal(f.success(), false)
  assert.equal(JSON.parse(readFileSync(proofFile, 'utf8')).state, 'revoked')
  const proof = JSON.parse(readFileSync(proofFile, 'utf8'))
  evidence('commit-reuse-and-diagnostic-revocation', f.events(), {
    requiredComponents, cacheExecutions, diagnosticExit: forced.status, retryExit: retry.status,
    proof: { state: proof.state, components: proof.components },
  })
})

test('a browser failure blocks the default gate and a later dirty pass still cannot certify', t => {
  const f = fixture(t, ['frontend-photo-study'])
  f.put('.runtime/fail-browser', 'fail\n')
  const failed = f.gate()
  assert.equal(failed.status, 1, failed.stdout + failed.stderr)
  assert.match(failed.stdout, /FAIL student-learning-browser/)
  assert.match(failed.stdout, /CI 失败/)
  assert.equal(f.success(), false, 'failure inside an || true call site must reach the final gate result')
  assert.equal(existsSync(join(f.root, '.runtime/local-ci/lock')), false)

  rmSync(join(f.root, '.runtime/fail-browser'))
  f.put(suites.components['frontend-photo-study'].sources[0], '<template>dirty correction</template>\n')
  const corrected = f.gate()
  f.assertPass(corrected)
  assert.equal(f.events().filter(event => event.phase === 'browser').length, 2)
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
})

test('configuration diagnostic evidence survives commit but never bypasses clean proof, coverage or failed recovery', t => {
  const f = fixture(t, [], { commitChange: false })
  const desktopEnvironment = { CODEX_APP_RUNTIME_GIT_PATH: '/synthetic/codex-desktop/git' }
  f.put('scripts/local-ci-config.sh', `if [[ "\${1:-}" == --archive ]]; then
node - <<'NODE'
const fs = require('node:fs'), cp = require('node:child_process')
fs.appendFileSync('.runtime/archive-trees', cp.execFileSync('git',['rev-parse','HEAD^{tree}']))
if(fs.existsSync('.runtime/fail-config-archive')) process.exit(7)
process.stdout.write(${JSON.stringify(tap)})
NODE
elif [[ "\${1:-}" == --postgres ]]; then
node - <<'NODE'
const fs = require('node:fs')
fs.appendFileSync('.runtime/events.jsonl', JSON.stringify({phase:'config-pg', components:['config']})+'\\n')
if(fs.existsSync('.runtime/fail-config-pg')) process.exit(8)
process.stdout.write(${JSON.stringify(tap)})
NODE
else
  node scripts/fixture-config.cjs
fi
`)
  f.assertPass(f.gateWithEnv(desktopEnvironment, '--check', 'config'))
  assert.equal(f.success(), false, 'diagnostics never issue a commit proof')
  const count = () => f.events().filter(event => event.phase === 'config').length
  assert.equal(count(), 1)
  f.git('add', '.'); f.git('commit', '-qm', 'commit the diagnosed configuration bytes')
  const finalized = f.gateWithEnv(desktopEnvironment)
  f.assertPass(finalized)
  assert.equal(count(), 1, 'committing unchanged bytes must not execute config again')
  assert.ok(existsSync(join(f.root, '.runtime/archive-trees')), 'HEAD archive checks must execute even when configuration is reused')
  const archiveTrees = readFileSync(join(f.root, '.runtime/archive-trees'), 'utf8').trim().split('\n')
  assert.equal(archiveTrees.length, 2, 'HEAD archive checks must execute both before and after commit')
  assert.notEqual(archiveTrees[0], archiveTrees[1], 'the formal archive check must consume the newly committed tree')
  assert.equal(f.events().filter(event => event.phase === 'config-pg').length, 2, 'PostgreSQL checks must execute even on a configuration hit')
  assert.equal(f.success(), true)
  f.assertPass(f.gate('--verify'))
  const report = finalized.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const execution = JSON.parse(readFileSync(join(f.root, report[1], 'configuration-execution.json')))
  assert.equal(execution.result, 'reused'); assert.equal(execution.cacheDecision, 'hit')
  assert.ok(execution.sourceLog); assert.ok(execution.originalCompletedAt)
  assert.equal(typeof execution.originalElapsedMs, 'number')

  f.put('.runtime/fail-config-archive', 'fail\n')
  const archiveFailed = f.gate('--partial', 'config', '--reason', 'check uncached HEAD archive')
  assert.notEqual(archiveFailed.status, 0)
  assert.match(archiveFailed.stdout, /FAIL configuration-archive/)
  const archiveReport = archiveFailed.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const archiveExecution = JSON.parse(readFileSync(join(f.root, archiveReport[1], 'configuration-execution.json')))
  assert.equal(archiveExecution.result, 'reused'); assert.equal(archiveExecution.cacheDecision, 'hit')
  assert.equal(count(), 1, 'configuration can hit while the actual HEAD archive fails independently')
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
  rmSync(join(f.root, '.runtime/fail-config-archive'))
  f.assertPass(f.gate())
  assert.equal(count(), 2, 'archive failure recovery still forces configuration execution')
  f.assertPass(f.gate('--verify'))

  f.put('.runtime/fail-config-pg', 'fail\n')
  assert.notEqual(f.gate('--partial', 'config', '--reason', 'check uncached postgres').status, 0)
  assert.equal(count(), 2, 'configuration can hit while PostgreSQL fails independently')
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
  rmSync(join(f.root, '.runtime/fail-config-pg'))
  f.assertPass(f.gate())
  assert.equal(count(), 3, 'PostgreSQL failure recovery still forces configuration execution')

  f.put('frontend/src/unknown-shared.ts', 'export const value = 1\n')
  assert.notEqual(f.gate('--partial', 'config', '--reason', 'cannot omit frontend').status, 0)
  assert.equal(count(), 3, 'coverage rejection happens before reuse')
  rmSync(join(f.root, 'frontend/src/unknown-shared.ts'))
  f.put('.runtime/fail-config', 'fail\n')
  const failed = f.gate('--check', 'config')
  assert.notEqual(failed.status, 0)
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
  assert.equal(existsSync(join(f.root, '.runtime/local-ci/stage-cache/configuration.json')), false)
  assert.notEqual(f.gate().status, 0, 'default recovery must expose the same failure')
  assert.equal(count(), 5)
  rmSync(join(f.root, '.runtime/fail-config'))
  f.assertPass(f.gate())
  assert.equal(count(), 6, 'revoked proof recovery must execute config')
  f.assertPass(f.gate('--verify'))
  evidence('configuration-diagnostic-commit-reuse', f.events(), {
    result: execution.result, cacheDecision: execution.cacheDecision,
    diagnosticExecuted: 1, executionsAfterCommit: 1, executionsAfterFailureRecovery: count(),
    sourceLog: execution.sourceLog, originalElapsedMs: execution.originalElapsedMs,
    elapsedMs: execution.elapsedMs, cleanProofVerified: true, omittedCoverageRejected: true,
    postgresAlwaysExecuted: true, postgresFailureRevokedProof: true,
    archiveTreesRechecked: archiveTrees.length, archiveFailureCacheDecision: archiveExecution.cacheDecision,
    archiveFailureRevokedProof: true, archiveFailureRecoveryVerified: true,
  })
})

test('configuration isolates mutable default Git configuration while preserving reuse and fresh commits', t => {
  const f = fixture(t, [], { commitChange: false })
  const home = join(f.root, '.runtime/synthetic-home')
  const env = { HOME: home, XDG_CONFIG_HOME: join(home, '.config'), GIT_CONFIG_PARAMETERS: undefined,
    GIT_CONFIG_GLOBAL: undefined, GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
  f.put('.runtime/synthetic-home/.gitconfig', '# synthetic default config\n')
  f.put('.runtime/synthetic-home/.config/git/attributes', '# synthetic default attributes\n')
  f.put('scripts/local-ci-config.sh', 'if [[ "${1:-}" == --postgres || "${1:-}" == --archive ]]; then exit 0; fi\nnode .runtime/git-check.cjs\n')
  f.put('.runtime/git-check.cjs', `
const fs = require('node:fs'), cp = require('node:child_process'), path = require('node:path')
const root = fs.mkdtempSync(path.join('.runtime/', 'git-check-'))
const git = (...args) => cp.execFileSync('git', args, {cwd:root, stdio:'pipe'})
git('init','-q'); git('config','user.name','CI fixture'); git('config','user.email','fixture@example.invalid')
fs.writeFileSync(path.join(root,'file'),'synthetic commit')
git('add','.'); git('commit','-qm','configuration check')
fs.rmSync(root,{recursive:true,force:true})
fs.appendFileSync('.runtime/events.jsonl', JSON.stringify({phase:'config',components:['config']})+'\\n')
process.stdout.write(${JSON.stringify(tap)})
`)
  f.assertPass(f.gateWithEnv(env, '--check', 'config'))
  f.git('add', '.'); f.git('commit', '-qm', 'commit diagnosed git fixture')
  f.put('.runtime/synthetic-home/.gitconfig', '[commit]\n gpgsign = true\n[gpg]\n program = /usr/bin/false\n')
  f.put('.runtime/synthetic-home/.config/git/attributes', 'file working-tree-encoding=CI_INVALID_ENCODING\n')
  const attributeControl = join(f.root, '.runtime/attribute-control')
  f.put('.runtime/attribute-control/file', 'synthetic attribute input')
  f.assertPass(f.run('git', ['init', '-q', attributeControl], env))
  const control = f.run('git', ['-C', attributeControl, 'add', 'file'], env)
  assert.notEqual(control.status, 0, 'the unisolated real Git must load the changed attributes')
  assert.match(control.stderr, /CI_INVALID_ENCODING/)
  const reused = f.gateWithEnv(env)
  f.assertPass(reused)
  const report = reused.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const execution = JSON.parse(readFileSync(join(f.root, report[1], 'configuration-execution.json')))
  assert.equal(execution.result, 'reused'); assert.equal(execution.cacheDecision, 'hit')
  f.assertPass(f.gate('--verify'))
  // Force the actual same temporary Git commit: an old cached success alone
  // would hide the changed host configuration's signing failure.
  const fresh = f.gateWithEnv(env, '--check', 'config')
  f.assertPass(fresh)
  assert.equal(f.events().filter(event => event.phase === 'config').length, 2)
  evidence('configuration-default-git-isolation', f.events(), {
    result:'reused', cacheDecision:'hit', freshTemporaryCommitPassed:true, defaultAttributesIgnored:true, unisolatedAttributesFailed:true, diagnosticProofAbsent:!f.success(),
  })
})

test('configuration isolates default npm configuration from actual npm test execution', t => {
  const f = fixture(t, [], { commitChange: false })
  const npm = fixtureEnv.PATH.split(':').map(directory => join(directory, 'npm')).find(existsSync)
  assert.ok(npm)
  const home = join(f.root, '.runtime/npm-home')
  const env = { HOME: home, NODE_DISABLE_COMPILE_CACHE: '1', NPM_CONFIG_USERCONFIG: undefined, NPM_CONFIG_GLOBALCONFIG: undefined,
    npm_config_userconfig: undefined, npm_config_globalconfig: undefined }
  f.put('.runtime/npm-home/.npmrc', '# synthetic default npm config\n')
  f.put('.runtime/npm-project/package.json', JSON.stringify({scripts:{test:'node -e "process.exit(0)"'}}))
  f.put('scripts/local-ci-config.sh', `set -e
if [[ "\${1:-}" == --postgres || "\${1:-}" == --archive ]]; then exit 0; fi
"${npm}" --prefix .runtime/npm-project test
node scripts/fixture-config.cjs
`)
  f.assertPass(f.gateWithEnv(env, '--check', 'config'))
  f.git('add', '.'); f.git('commit', '-qm','commit npm fixture')
  f.put('.runtime/npm-home/.npmrc', 'script-shell=/usr/bin/false\n')
  const control = f.run(npm,['--prefix','.runtime/npm-project','test'],env)
  assert.notEqual(control.status,0,'the unisolated actual npm must expose the synthetic default config failure: '+control.stdout+control.stderr)
  const reused = f.gateWithEnv(env)
  f.assertPass(reused)
  const report = reused.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const execution = JSON.parse(readFileSync(join(f.root,report[1],'configuration-execution.json')))
  assert.equal(execution.result,'reused'); assert.equal(execution.cacheDecision,'hit')
  f.assertPass(f.gate('--verify'))
  f.assertPass(f.gateWithEnv(env, '--check', 'config'))
  assert.equal(f.events().filter(event=>event.phase==='config').length,2)
  evidence('configuration-default-npm-isolation',f.events(),{result:'reused',cacheDecision:'hit',freshNpmTestPassed:true})
})

for (const name of ['NPM_CONFIG_NODE_OPTIONS', 'npm_config_node_options', 'NPM_CONFIG_SCRIPT_SHELL']) test(`external ${name} cannot hide changed npm lifecycle input`, t => {
  const f = fixture(t, [], { commitChange: false })
  const npm = fixtureEnv.PATH.split(':').map(directory => join(directory, 'npm')).find(existsSync)
  assert.ok(npm)
  const shell = name.endsWith('SCRIPT_SHELL'), input = join(f.root, '.runtime/npm-external-input')
  const env = { NODE_DISABLE_COMPILE_CACHE: '1', [name]: shell ? input : `--require ${input}` }
  f.put('.runtime/npm-external-input', shell ? '#!/bin/sh\nexec /bin/sh "$@"\n' : '// synthetic benign preload\n')
  f.put('.runtime/npm-project/package.json', JSON.stringify({ scripts: { test: 'node -e "process.exit(0)"' } }))
  f.put('scripts/local-ci-config.sh', `set -e
if [[ "\${1:-}" == --postgres || "\${1:-}" == --archive ]]; then exit 0; fi
"${npm}" --prefix .runtime/npm-project test
node scripts/fixture-config.cjs
`)
  const diagnosed = f.gateWithEnv(env, '--check', 'config')
  f.assertPass(diagnosed)
  const before = diagnosed.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const initial = JSON.parse(readFileSync(join(f.root, before[1], 'configuration-execution.json')))
  evidence('npm-external-initial-' + name, f.events(), { cacheWriteReason: initial.cacheWriteReason })
  f.git('add', '.'); f.git('commit', '-qm', 'commit npm external input fixture')
  f.put('.runtime/npm-external-input', shell ? '#!/bin/sh\necho synthetic-npm-external-failure >&2\nexit 23\n'
    : 'throw Error("synthetic-npm-external-failure")\n')
  const result = f.gateWithEnv(env)
  assert.notEqual(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout + result.stderr, /synthetic-npm-external-failure/)
  const report = result.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const execution = JSON.parse(readFileSync(join(f.root, report[1], 'configuration-execution.json')))
  assert.equal(execution.cacheDecision, 'external-input')
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
  evidence('npm-external-rejected-' + name, f.events(), { actualNpmLifecycleFailed: true,
    cacheDecision: execution.cacheDecision, commitProofAbsent: true })
})

test('configuration isolates default Python user startup while preserving reuse and actual execution', t => {
  const f = fixture(t, [], { commitChange: false })
  const home = join(f.root, '.runtime/python-home')
  const python = join(f.root, '.runtime/python/bin/python3')
  const tools = join(f.root, '.runtime/python-tools')
  const env = { HOME: home, PATH: `${tools}:${join(f.root, 'bin')}:${fixtureEnv.PATH}`,
    PYTHONNOUSERSITE: undefined, PYTHONUSERBASE: undefined,
    PYTHONPATH: undefined, PYTHONDONTWRITEBYTECODE: '1' }
  f.put('.runtime/python-home/marker', 'synthetic home')
  f.assertPass(f.run('python3', ['-m', 'venv', '--without-pip', '--system-site-packages',
    join(f.root, '.runtime/python')], env))
  const info = f.run(python, ['-c', 'import json,site;print(json.dumps([site.ENABLE_USER_SITE,site.getusersitepackages()]))'], env)
  f.assertPass(info)
  const [enabled, site] = JSON.parse(info.stdout)
  assert.equal(enabled, true, 'the controlled Python runtime must actually enable user site')
  assert.ok(site.startsWith(home + '/'), 'never write outside the synthetic home')
  mkdirSync(site, { recursive: true })
  const customize = join(site, 'usercustomize.py')
  writeFileSync(customize, '# synthetic benign startup\n')
  f.put('.runtime/python-tools/python3', `#!/bin/sh\nexec "${python}" "$@"\n`)
  f.put('scripts/local-ci-config.sh', `set -e
if [[ "\${1:-}" == --postgres || "\${1:-}" == --archive ]]; then exit 0; fi
python3 -c 'pass'
node scripts/fixture-config.cjs
`)
  f.assertPass(f.gateWithEnv(env, '--check', 'config'))
  f.git('add', '.'); f.git('commit', '-qm', 'commit diagnosed Python startup fixture')
  writeFileSync(customize, 'raise SystemExit(13)\n')
  const control = f.run('python3', ['-c', 'pass'], env)
  assert.notEqual(control.status, 0, 'the unisolated real interpreter must load the changed startup')
  assert.match(control.stderr, /usercustomize|SystemExit/)
  const reused = f.gateWithEnv(env)
  f.assertPass(reused)
  const report = reused.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const execution = JSON.parse(readFileSync(join(f.root, report[1], 'configuration-execution.json')))
  assert.equal(execution.result, 'reused'); assert.equal(execution.cacheDecision, 'hit')
  f.assertPass(f.gate('--verify'))
  f.assertPass(f.gateWithEnv(env, '--check', 'config'))
  assert.equal(f.events().filter(event => event.phase === 'config').length, 2)
  evidence('configuration-default-python-isolation', f.events(), {
    userSiteEnabled: true, unisolatedControlFailed: true,
    result: 'reused', cacheDecision: 'hit', freshPythonStartupPassed: true,
  })
})

for (const tool of ['shasum', 'perl', 'absolute-interpreter']) test(`configuration invalidates changed ${tool} bytes before signing`, t => {
  const f = fixture(t, [], { commitChange: false })
  const tools = join(f.root, '.runtime/digest-tools')
  const env = { PATH: `${tools}:${join(f.root, 'bin')}:${fixtureEnv.PATH}` }
  const interpreter = fixtureEnv.PATH.split(':').map(path => join(path, 'perl')).find(existsSync)
  assert.ok(interpreter, 'the real Perl interpreter is required')
  f.put('.runtime/digest-tools/perl', `#!/bin/sh\nexec "${realpathSync(interpreter)}" -x "$@"\n`)
  symlinkSync('/bin/sh', join(tools, 'absolute-interpreter'))
  const shebang = tool === 'absolute-interpreter' ? join(tools, tool) : '/usr/bin/env perl'
  const body = tool === 'absolute-interpreter' ? 'echo synthetic-checksum\n' : '#!perl\nprint "synthetic checksum\\n";\n'
  f.put('.runtime/digest-tools/shasum', `#!${shebang}\n${body}`)
  f.put('scripts/local-ci-config.sh', `set -e
if [[ "\${1:-}" == --postgres || "\${1:-}" == --archive ]]; then exit 0; fi
shasum -a 256 scripts/local-ci-config.sh >/dev/null
node scripts/fixture-config.cjs
`)
  const diagnosed = f.gateWithEnv(env, '--check', 'config')
  f.assertPass(diagnosed)
  const diagnosticReport = diagnosed.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const original = JSON.parse(readFileSync(join(f.root, diagnosticReport[1], 'configuration-execution.json')))
  assert.equal(original.cacheWriteReason, 'stored', 'the target requires an eligible successful cache record')
  f.git('add', '.'); f.git('commit', '-qm', 'commit diagnosed digest tool fixture')
  if (tool === 'absolute-interpreter') {
    rmSync(join(tools, tool))
    symlinkSync('/usr/bin/false', join(tools, tool))
  } else f.put(`.runtime/digest-tools/${tool}`, '#!/bin/sh\necho synthetic-digest-tool-changed >&2\nexit 23\n')
  const result = f.gateWithEnv(env)
  assert.notEqual(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout + result.stderr, tool === 'absolute-interpreter' ? /FAIL configuration/ : /synthetic-digest-tool-changed/)
  const report = result.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const execution = JSON.parse(readFileSync(join(f.root, report[1], 'configuration-execution.json')))
  assert.equal(execution.result, 'failed'); assert.equal(execution.cacheDecision, 'inputs-changed')
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
  evidence('configuration-digest-tool-' + tool, f.events(), {
    realToolInvocation: true, unchangedPath: true, result: execution.result,
    cacheDecision: execution.cacheDecision, commitProofAbsent: true,
  })
})

test('configuration binds the executable PATH tool behind a non-executable shadow', t => {
  const f = fixture(t, [], { commitChange: false })
  const first = join(f.root, '.runtime/tool-shadow-a'), second = join(f.root, '.runtime/tool-shadow-b')
  const env = { PATH: `${first}:${second}:${join(f.root, 'bin')}:${fixtureEnv.PATH}` }
  f.put('.runtime/tool-shadow-a/shasum', '#!/bin/sh\necho synthetic-wrong-shadow >&2\nexit 29\n')
  chmodSync(join(first, 'shasum'), 0o644)
  f.put('.runtime/tool-shadow-b/shasum', '#!/bin/sh\necho actual-tool >> .runtime/shasum-calls\necho synthetic-checksum\n')
  f.put('scripts/local-ci-config.sh', `set -e
if [[ "\${1:-}" == --postgres || "\${1:-}" == --archive ]]; then exit 0; fi
shasum -a 256 scripts/local-ci-config.sh >/dev/null
node scripts/fixture-config.cjs
`)
  const diagnosed = f.gateWithEnv(env, '--check', 'config')
  f.assertPass(diagnosed)
  const initialReport = diagnosed.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const initial = JSON.parse(readFileSync(join(f.root, initialReport[1], 'configuration-execution.json')))
  assert.equal(initial.cacheWriteReason, 'stored')
  assert.equal(readFileSync(join(f.root, '.runtime/shasum-calls'), 'utf8'), 'actual-tool\n')
  evidence('executable-path-shadow-initial', f.events(), { actualToolInvoked: true, cacheWriteReason: initial.cacheWriteReason })
  f.git('add', '.'); f.git('commit', '-qm', 'commit executable PATH tool fixture')
  f.put('.runtime/tool-shadow-b/shasum', '#!/bin/sh\necho synthetic-executable-tool-changed >&2\nexit 23\n')
  const result = f.gateWithEnv(env)
  assert.notEqual(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout + result.stderr, /synthetic-executable-tool-changed/)
  const report = result.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const execution = JSON.parse(readFileSync(join(f.root, report[1], 'configuration-execution.json')))
  assert.equal(execution.result, 'failed'); assert.equal(execution.cacheDecision, 'inputs-changed')
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
  evidence('executable-path-shadow-rejected', f.events(), { result: execution.result,
    cacheDecision: execution.cacheDecision, commitProofAbsent: true })
})

for (const tool of ['cp', 'chmod', 'awk', 'mv', 'rm', 'install', 'cksum', 'node', 'rmdir', 'rg']) test(`configuration invalidates changed snapshot ${tool} before signing`, t => {
  const f = fixture(t, [], { commitChange: false })
  const tools = join(f.root, '.runtime/copy-tools')
  const env = { PATH: `${tools}:${join(f.root, 'bin')}:${fixtureEnv.PATH}` }
  const actual = fixtureEnv.PATH.split(':').map(path => join(path, tool)).find(existsSync)
  assert.ok(actual, `the real ${tool} tool is required`)
  const forward = `exec "${realpathSync(actual)}" "$@"\n`
  f.put(`.runtime/copy-tools/${tool}`, '#!/bin/sh\n' + forward)
  f.put('.runtime/copy-input', 'synthetic snapshot input\n')
  f.put('scripts/local-ci-config.sh', `set -e
if [[ "\${1:-}" == --postgres || "\${1:-}" == --archive ]]; then exit 0; fi
install -d .runtime/copy-dir
cp .runtime/copy-input .runtime/copy-a
rg -q 'synthetic snapshot input' .runtime/copy-input
chmod 600 .runtime/copy-a
cksum .runtime/copy-a >/dev/null
awk '{print}' .runtime/copy-a > .runtime/copy-b
mv .runtime/copy-b .runtime/copy-c
rm .runtime/copy-a .runtime/copy-c
rmdir .runtime/copy-dir
node scripts/fixture-config.cjs
`)
  const diagnosed = f.gateWithEnv(env, '--check', 'config')
  f.assertPass(diagnosed)
  const before = diagnosed.stdout.match(/计划：([^\n]+)\/plan\.json/)
  assert.equal(JSON.parse(readFileSync(join(f.root, before[1], 'configuration-execution.json'))).cacheWriteReason, 'stored')
  f.git('add', '.'); f.git('commit', '-qm', 'commit diagnosed copy tool fixture')
  const target = tool === 'node' ? 'scripts/fixture-config.cjs' : '.runtime/copy-'
  f.put(`.runtime/copy-tools/${tool}`, `#!/bin/sh\ncase "$*" in *"${target}"*) echo synthetic-copy-tool-changed >&2; exit 23;; esac\n` + forward)
  const result = f.gateWithEnv(env)
  assert.notEqual(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout + result.stderr, /synthetic-copy-tool-changed/)
  const report = result.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const execution = JSON.parse(readFileSync(join(f.root, report[1], 'configuration-execution.json')))
  assert.equal(execution.result, 'failed'); assert.equal(execution.cacheDecision, 'inputs-changed')
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
  evidence('configuration-copy-tool-' + tool, f.events(), {
    realToolInvocation: true, unchangedPath: true, result: execution.result,
    cacheDecision: execution.cacheDecision, commitProofAbsent: true,
  })
})

test('external Perl startup modules cannot hide a changed shasum failure', t => {
  const f = fixture(t, [], { commitChange: false })
  const library = join(f.root, '.runtime/perl')
  const env = { PERL5LIB: library, PERL5OPT: '-Mci_cache_startup' }
  f.put('.runtime/perl/ci_cache_startup.pm', 'package ci_cache_startup; 1;\n')
  f.put('.runtime/hash-input', 'synthetic digest input\n')
  f.put('scripts/local-ci-config.sh', `set -e
if [[ "\${1:-}" == --postgres || "\${1:-}" == --archive ]]; then exit 0; fi
shasum -a 256 .runtime/hash-input >/dev/null
node scripts/fixture-config.cjs
`)
  f.assertPass(f.gateWithEnv(env, '--check', 'config'))
  f.git('add', '.'); f.git('commit', '-qm', 'commit diagnosed Perl fixture')
  f.put('.runtime/perl/ci_cache_startup.pm', 'package ci_cache_startup; BEGIN { die "synthetic-perl-startup-failure" } 1;\n')
  const result = f.gateWithEnv(env)
  assert.notEqual(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout + result.stderr, /synthetic-perl-startup-failure/)
  const report = result.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const execution = JSON.parse(readFileSync(join(f.root, report[1], 'configuration-execution.json')))
  assert.equal(execution.cacheDecision, 'external-input')
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
  evidence('configuration-external-perl', f.events(), { actualShasumFailure: true, cacheDisabled: true, commitProofAbsent: true })
})

test('an external TS_NODE_PROJECT changed at the same path cannot hide an actual ts-node failure', t => {
  const f = fixture(t, [], { commitChange: false })
  const register = realpathSync(fileURLToPath(new URL('../../backend/node_modules/ts-node/register/index.js', import.meta.url)))
  const project = join(f.root, '.runtime/external-tsconfig.json')
  f.put('.runtime/external-tsconfig.json', '{"compilerOptions":{"module":"commonjs"}}\n')
  f.put('scripts/local-ci-config.sh', `set -e
if [[ "\${1:-}" == --postgres || "\${1:-}" == --archive ]]; then exit 0; fi
node --require "${register}" -e 'void 0'
node scripts/fixture-config.cjs
`)
  const env = { TS_NODE_PROJECT: project, NODE_DISABLE_COMPILE_CACHE: '1', DISABLE_V8_COMPILE_CACHE: '1' }
  f.assertPass(f.gateWithEnv(env, '--check', 'config'))
  assert.equal(f.success(), false)
  f.git('add', '.'); f.git('commit', '-qm', 'commit diagnosed ts-node configuration')
  f.put('.runtime/external-tsconfig.json', '{ synthetic invalid tsconfig }\n')
  const result = f.gateWithEnv(env)
  assert.notEqual(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout + result.stderr, /TSError|error TS/)
  const report = result.stdout.match(/计划：([^\n]+)\/plan\.json/)
  const execution = JSON.parse(readFileSync(join(f.root, report[1], 'configuration-execution.json')))
  assert.equal(execution.cacheDecision, 'external-input')
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
  evidence('configuration-external-ts-node', f.events(), {
    actualRegisterFailure: true, cacheDisabled: true, commitProofAbsent: true,
  })
})

test('an external BASH_ENV changed at the same path cannot hide a configuration failure', t => {
  const f = fixture(t, [], { commitChange: false })
  const file = join(f.root, '.runtime/external-startup.sh')
  f.put('scripts/local-ci-config.sh', 'if [[ "${1:-}" == --postgres || "${1:-}" == --archive ]]; then exit 0; fi\nnode scripts/fixture-config.cjs\n# changed config\n')
  f.put('.runtime/external-startup.sh', '# synthetic external startup\n')
  f.assertPass(f.gateWithEnv({ BASH_ENV: file }, '--check', 'config'))
  f.git('add', '.'); f.git('commit', '-qm', 'commit diagnosed bytes with external startup')
  f.put('.runtime/external-startup.sh', 'node() { if [[ "${1:-}" == scripts/fixture-config.cjs ]]; then echo synthetic-startup-failure >&2; return 13; fi; command node "$@"; }\n')
  const result = f.gateWithEnv({ BASH_ENV: file })
  assert.notEqual(result.status, 0, 'changed external startup content must not be hidden by a cache hit\n' + result.stdout + result.stderr)
  assert.match(result.stdout, /external-input/)
  assert.match(result.stdout, /synthetic-startup-failure/)
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
  evidence('configuration-external-startup', f.events(), { exitCode: result.status, commitProofAbsent: !f.success(), cacheDisabled: true })
})

test('shared revocation invalidates another worktree stamp and cached stages at the same SHA', t => {
  const components = ['frontend-photo-study', 'frontend-wrongbook']
  const f = fixture(t, components)
  f.assertPass(f.gate())
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'xiangyang-ci-focused-peer-')))
  t.after(() => rmSync(other, { recursive: true, force: true }))
  f.git('worktree', 'add', '--detach', other, 'HEAD')
  const gate = (...args) => spawnSync('bash', ['scripts/local-ci.sh', ...args], {
    cwd: other, encoding: 'utf8', timeout: 30000,
    env: { ...fixtureEnv, PATH: `${join(other, 'bin')}:${fixtureEnv.PATH}`,
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', XDG_CONFIG_HOME: '/dev/null', TMPDIR: other },
  })
  const events = () => readFileSync(join(other, '.runtime/events.jsonl'), 'utf8')
    .trim().split('\n').map(line => JSON.parse(line))
  const success = () => existsSync(join(other, '.runtime/local-ci/success'))
  const proofFile = join(f.root, '.git/local-ci-proofs', `${f.git('rev-parse', 'HEAD')}.json`)
  const proof = () => JSON.parse(readFileSync(proofFile, 'utf8'))

  // Both worktrees first acquire their own real stage evidence and local stamp.
  f.assertPass(gate('--partial', components.join(','), '--reason', 'same-SHA worktree fixture'))
  assert.deepEqual(events().map(event => event.phase), ['install', 'unit', 'build', 'browser'])
  assert.equal(f.success(), true)
  assert.equal(success(), true)
  f.assertPass(gate('--verify'))
  f.put('.runtime/fail-browser', 'fail\n')
  assert.equal(f.git('status', '--porcelain'), '')
  const diagnosed = f.gate('--check', 'frontend-wrongbook')
  assert.equal(diagnosed.status, 1, diagnosed.stdout + diagnosed.stderr)
  assert.equal(proof().state, 'revoked')

  // The peer still has its old success and stage cache, but neither may override
  // the shared failure. An ignored marker exposes any accidental cache reuse.
  writeFileSync(join(other, '.runtime/fail-browser'), 'fail\n')
  assert.notEqual(gate('--verify').status, 0)
  const failed = gate()
  assert.equal(failed.status, 1, failed.stdout + failed.stderr)
  assert.match(failed.stdout, /FAIL student-learning-browser/)
  assert.deepEqual(events().slice(4).map(event => event.phase), ['unit', 'browser'])
  assert.deepEqual(events().at(-1).components, components)
  assert.equal(success(), false)
  assert.equal(proof().state, 'revoked')

  rmSync(join(other, '.runtime/fail-browser'))
  f.assertPass(gate())
  assert.deepEqual(events().slice(6).map(event => event.phase), ['unit', 'browser'])
  assert.equal(success(), true)
  assert.equal(proof().state, 'success')
  assert.deepEqual(proof().components, components, 'revalidation must retain both required groups')
  f.assertPass(gate('--verify'))
})

test('a clean diagnostic prerequisite failure revokes old success before stage execution', t => {
  const f = fixture(t, ['frontend-wrongbook'])
  f.assertPass(f.gate())
  const proofFile = join(f.root, '.git/local-ci-proofs', `${f.git('rev-parse', 'HEAD')}.json`)
  const proof = () => JSON.parse(readFileSync(proofFile, 'utf8'))
  assert.equal(f.success(), true)
  assert.equal(proof().state, 'success')
  f.put('.runtime/fail-env', 'fail\n')
  assert.equal(f.git('status', '--porcelain'), '')
  const failed = f.gate('--check', 'frontend-wrongbook')
  assert.equal(failed.status, 1, failed.stdout + failed.stderr)
  assert.match(failed.stderr, /synthetic prerequisite failure/)
  assert.equal(f.events().length, 4, 'prerequisite failure must occur before any new stage execution')
  assert.equal(f.success(), false)
  assert.equal(proof().state, 'revoked')
  assert.notEqual(f.gate('--verify').status, 0)

  rmSync(join(f.root, '.runtime/fail-env'))
  f.assertPass(f.gate())
  assert.deepEqual(f.events().slice(4).map(event => event.phase), ['unit', 'browser'])
  assert.equal(f.success(), true)
  assert.equal(proof().state, 'success')
  assert.deepEqual(proof().components, ['frontend-wrongbook'])
  f.assertPass(f.gate('--verify'))
})

test('a later configuration failure cannot be overwritten by an in-flight business gate', async t => {
  const f = fixture(t, ['frontend-wrongbook'])
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'xiangyang-ci-focused-concurrent-')))
  t.after(() => rmSync(other, { recursive: true, force: true }))
  f.git('worktree', 'add', '--detach', other, 'HEAD')
  const peerEnv = { ...fixtureEnv, PATH: `${join(other, 'bin')}:${fixtureEnv.PATH}`,
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', XDG_CONFIG_HOME: '/dev/null', TMPDIR: f.root }
  const peerGate = (...args) => spawnSync('bash', ['scripts/local-ci.sh', ...args], {
    cwd: other, encoding: 'utf8', timeout: 30000, env: peerEnv,
  })
  const proofFile = join(f.root, '.git/local-ci-proofs', `${f.git('rev-parse', 'HEAD')}.json`)
  const proof = () => JSON.parse(readFileSync(proofFile, 'utf8'))
  f.put('.runtime/browser-hold', 'hold\n')
  mkdirSync(join(other, '.runtime'), { recursive: true })
  writeFileSync(join(other, '.runtime/fail-config'), 'fail\n')
  assert.equal(f.git('status', '--porcelain'), '')
  const running = spawn('bash', ['scripts/local-ci.sh'], {
    cwd: f.root, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...fixtureEnv, PATH: `${join(f.root, 'bin')}:${fixtureEnv.PATH}`,
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', XDG_CONFIG_HOME: '/dev/null', TMPDIR: f.root },
  })
  let stdout = '', stderr = ''
  running.stdout.on('data', chunk => { stdout += chunk })
  running.stderr.on('data', chunk => { stderr += chunk })
  const completion = new Promise(resolve => {
    const timer = setTimeout(() => running.kill('SIGTERM'), 30000)
    running.once('error', error => { clearTimeout(timer); resolve({ status: null, stdout, stderr: stderr + error.message }) })
    running.once('close', status => { clearTimeout(timer); resolve({ status, stdout, stderr }) })
  })
  let peerRunning, peerCompletion = Promise.resolve(null)
  try {
    // The peer may finish concurrently or queue behind a same-SHA lock. Observe
    // either event before releasing the business latch; no sleep chooses order.
    await new Promise((resolve, reject) => {
      const ready = join(f.root, '.runtime/browser-ready')
      let watcher, timer
      const finish = error => {
        watcher?.close()
        clearTimeout(timer)
        running.off('close', exited)
        error ? reject(error) : resolve()
      }
      const check = () => { if (existsSync(ready)) finish() }
      const exited = () => finish(Error('business gate exited before ready latch: ' + stdout + stderr))
      watcher = watch(join(f.root, '.runtime'), check)
      timer = setTimeout(() => finish(Error('business ready latch timed out: ' + stdout + stderr)), 20000)
      running.once('close', exited)
      if (running.exitCode !== null || running.signalCode !== null) exited()
      else check()
    })
    assert.deepEqual(f.events().map(event => event.phase), ['install', 'unit', 'build', 'browser'])
    peerRunning = spawn('bash', ['scripts/local-ci.sh', '--check', 'config'], {
      cwd: other, stdio: ['ignore', 'pipe', 'pipe'], env: peerEnv,
    })
    let peerStdout = '', peerStderr = ''
    const peerObserved = new Promise(resolve => {
      peerRunning.stdout.on('data', chunk => {
        peerStdout += chunk
        if (/等待[^\n]*CI/.test(peerStdout)) resolve('queued')
      })
      peerRunning.stderr.on('data', chunk => { peerStderr += chunk })
      peerRunning.once('close', () => resolve('completed'))
      peerRunning.once('error', () => resolve('completed'))
    })
    peerCompletion = new Promise(resolve => {
      const timer = setTimeout(() => peerRunning.kill('SIGTERM'), 30000)
      peerRunning.once('error', error => { clearTimeout(timer); resolve({ status: null, stdout: peerStdout, stderr: peerStderr + error.message }) })
      peerRunning.once('close', status => { clearTimeout(timer); resolve({ status, stdout: peerStdout, stderr: peerStderr }) })
    })
    const ordering = await peerObserved
    f.put('.runtime/browser-release', 'release\n')
    const [stale, configuration] = await Promise.all([completion, peerCompletion])
    assert.equal(configuration.status, 1, configuration.stdout + configuration.stderr)
    assert.match(configuration.stdout, /synthetic configuration failure/)
    if (ordering === 'queued') assert.equal(stale.status, 0, stale.stdout + stale.stderr)
    const revokedState = proof().state
    assert.equal(revokedState, 'revoked', 'older completion must not overwrite the later shared failure')
    assert.notEqual(f.gate('--verify').status, 0)
    assert.notEqual(peerGate('--verify').status, 0)

    for (const marker of ['browser-hold', 'browser-ready', 'browser-release']) rmSync(join(f.root, '.runtime', marker))
    rmSync(join(other, '.runtime/fail-config'))
    const requiredComponents = f.plan().components
    assert.deepEqual(requiredComponents, ['config', 'frontend-wrongbook'])
    const recovered = f.gate()
    f.assertPass(recovered)
    assert.deepEqual(f.events().slice(4).map(event => event.phase), ['install', 'config', 'unit', 'browser'])
    assert.equal(proof().state, 'success')
    assert.deepEqual(proof().components, requiredComponents)
    f.assertPass(f.gate('--verify'))
    const peerEvents = readFileSync(join(other, '.runtime/events.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line))
    evidence('concurrent-failure-dominates-older-completion', f.events(), {
      peerEvents: peerEvents.map(({ phase, components }) => ({ phase, components })),
      ordering, configurationExit: configuration.status, businessGateExit: stale.status, revokedState, requiredComponents,
      cacheExecutions: { inFlight: cacheResults(f.root, stale), recovered: cacheResults(f.root, recovered) },
      proof: { state: proof().state, components: proof().components },
    })
  } finally {
    if (running.exitCode === null && running.signalCode === null) {
      f.put('.runtime/browser-release', 'release\n')
      running.kill('SIGTERM')
    }
    if (peerRunning && peerRunning.exitCode === null && peerRunning.signalCode === null) peerRunning.kill('SIGTERM')
    await Promise.all([completion, peerCompletion])
  }
})

for (const mode of ['verify', 'default']) test(`concurrent ${mode} identity failure preserves the later configuration failure`, async t => {
  const f = fixture(t, ['frontend-wrongbook']), machine = machineControl(f)
  machine.write('synthetic-machine', '11111111-1111-4111-8111-111111111111')
  f.assertPass(f.gateWithEnv(machine.env))
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'xiangyang-identity-peer-')))
  t.after(() => rmSync(other, { recursive: true, force: true }))
  f.git('worktree', 'add', '--detach', other, 'HEAD')
  mkdirSync(join(other, '.runtime'), { recursive: true })
  writeFileSync(join(other, '.runtime/fail-config'), 'fail\n')
  const commonEnv = { ...fixtureEnv, ...machine.env, TMPDIR: f.root,
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', XDG_CONFIG_HOME: '/dev/null' }
  const start = (root, args, env) => {
    const child = spawn('bash', ['scripts/local-ci.sh', ...args], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = '', stderr = '', observed
    const ordering = new Promise(resolve => { observed = resolve })
    child.stdout.on('data', chunk => { stdout += chunk; if (/等待[^\n]*CI/.test(stdout)) observed('queued') })
    child.stderr.on('data', chunk => { stderr += chunk })
    const done = new Promise(resolve => {
      const timer = setTimeout(() => child.kill('SIGTERM'), 30000)
      child.once('error', error => { clearTimeout(timer); observed('completed'); resolve({ status: null, stdout, stderr: stderr + error.message }) })
      child.once('close', status => { clearTimeout(timer); observed('completed'); resolve({ status, stdout, stderr }) })
    })
    return { child, done, ordering }
  }
  const a = start(f.root, mode === 'verify' ? ['--verify'] : [], { ...commonEnv, SYNTHETIC_IDENTITY_HOLD: '1' })
  let b
  try {
    await new Promise((resolve, reject) => {
      let watcher, timer
      const finish = error => { watcher?.close(); clearTimeout(timer); error ? reject(error) : resolve() }
      const check = () => { if (existsSync(machine.ready)) finish() }
      watcher = watch(dirname(machine.ready), check)
      timer = setTimeout(() => finish(Error('identity ready latch timeout')), 20000)
      a.done.then(result => { if (!existsSync(machine.ready)) finish(Error(result.stdout + result.stderr)) })
      check()
    })
    b = start(other, ['--check', 'config'], { ...commonEnv,
      PATH: `${join(f.root, '.runtime/machine-tools')}:${join(other, 'bin')}:${fixtureEnv.PATH}` })
    const ordering = await b.ordering
    machine.release()
    const [identity, configuration] = await Promise.all([a.done, b.done])
    assert.notEqual(identity.status, 0, identity.stdout + identity.stderr)
    assert.notEqual(configuration.status, 0, configuration.stdout + configuration.stderr)
    assert.match(configuration.stdout, /synthetic configuration failure/)
    const path = join(f.root, '.git/local-ci-proofs', f.git('rev-parse', 'HEAD') + '.json')
    const revoked = JSON.parse(readFileSync(path))
    evidence('identity-failure-concurrency-' + mode, f.events(), { ordering,
      identityExit: identity.status, configurationExit: configuration.status, state: revoked.state, components: revoked.components })
    assert.equal(revoked.state, 'revoked')
    assert.ok(revoked.components.includes('config'), 'identity failure must not erase the peer configuration failure')
    assert.ok(revoked.components.includes('frontend-wrongbook'))
    assert.notEqual(f.gateWithEnv(machine.env, '--verify').status, 0)
    const before = f.events().length, recovered = f.gateWithEnv(machine.env)
    f.assertPass(recovered)
    const executed = f.events().slice(before).map(event => event.phase)
    for (const phase of ['config', 'unit', 'browser']) assert.ok(executed.includes(phase), phase + ' must actually recover')
    const proof = JSON.parse(readFileSync(path))
    assert.deepEqual(proof.components, ['config', 'frontend-wrongbook'])
    f.assertPass(f.gateWithEnv(machine.env, '--verify'))
    evidence('identity-failure-concurrency-recovered-' + mode, f.events(), { executed, state: proof.state, components: proof.components })
  } finally {
    machine.release()
    for (const running of [a, b]) if (running && running.child.exitCode === null && running.child.signalCode === null) running.child.kill('SIGTERM')
    await Promise.all([a.done, b?.done])
  }
})

test('a lost worktree stamp recovers the same shared proof without rerunning checks', t => {
  const f = fixture(t, ['frontend-photo-study'])
  const first = f.gate(); f.assertPass(first)
  const count = f.events().length
  for (const name of ['coverage.json', 'scope', 'success']) rmSync(join(f.root, '.runtime/local-ci', name))
  const recovered = f.gate(); f.assertPass(recovered)
  assert.match(recovered.stdout, /恢复当前提交的 CI 通过记录/)
  assert.equal(f.events().length, count, 'restoring a proof must not rerun test stages')
  f.assertPass(f.gate('--verify'))
  const revoked = f.run(process.execPath, ['scripts/local-ci-proof.mjs', 'revoke'], { LOCAL_CI_SCOPE:'partial', LOCAL_CI_COMPONENTS:'frontend-photo-study' })
  assert.equal(revoked.status, 0, revoked.stderr)
  assert.notEqual(f.gate('--restore-proof').status, 0, 'a revoked proof must not be restored')
  assert.equal(f.success(), true, 'a failed restore must not erase an existing stamp')
  rmSync(join(f.root, '.runtime/local-ci/success'), { force:true })
  assert.notEqual(f.gate('--restore-proof').status, 0, 'a revoked proof must remain unavailable')
  assert.equal(f.success(), false)
})
