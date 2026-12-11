import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { issueAttestation } from '../local-ci-attestation.mjs'

const scripts = fileURLToPath(new URL('..', import.meta.url))
const repository = 'qshanx/xiangyang'
const gitEnv = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' }
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' }).trim()
const json = (path, value) => writeFileSync(path, JSON.stringify(value))

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'xiangyang-release-batch-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const checkout = join(root, 'checkout')
  const bins = join(root, 'bin')
  mkdirSync(join(checkout, 'scripts'), { recursive: true })
  mkdirSync(bins)
  for (const name of ['prepare-release-ci.sh', 'local-ci-serial.mjs', 'local-ci-attestation.mjs', 'publish-local-ci.sh']) {
    copyFileSync(join(scripts, name), join(checkout, 'scripts', name))
  }
  writeFileSync(join(checkout, '.gitignore'), '.runtime/\n')
  copyFileSync(join(scripts, 'publish-ci-terminal.sh'), join(checkout, 'scripts/publish-ci-terminal-real.sh'))
  writeFileSync(join(checkout, 'scripts/require-successful-ci.sh'), `#!/usr/bin/env bash
printf '已确认可信本地 CI：SHA %s，范围 %s，签发人 fixture\\n' "$1" "$FIXTURE_SIGNED_SCOPE"
`)
  writeFileSync(join(checkout, 'scripts/publish-ci-terminal.sh'), `#!/usr/bin/env bash
[[ -f "$2" ]] || exit 2
printf 'relay %s %s\\n' "$1" "$3" >> "$FIXTURE/events"
[[ "$FIXTURE_RELAY_FAIL" != 1 ]]
`)
  writeFileSync(join(checkout, 'scripts/local-ci.sh'), `#!/usr/bin/env bash
set -e
if [[ "$1" == --verify ]]; then
  grep -qx "$LOCAL_CI_RELEASE_BASE" .runtime/local-ci/verified-base
  exit
fi
recheck=$LOCAL_CI_RELEASE_RECHECK
[[ -n "$recheck" ]] || recheck=0
printf 'test %s %s\\n' "$LOCAL_CI_RELEASE_BASE" "$recheck" >> "$FIXTURE/events"
sleep 0.2
if [[ "$FIXTURE_RELAY" == 1 ]]; then
  mkdir -p .runtime/local-ci/20261202-214124-46413
  printf 'FAIL configuration (1s)\\n' > .runtime/local-ci/20261202-214124-46413/summary.txt
  printf '%s\\n' .runtime/local-ci/20261202-214124-46413/summary.txt > "$LOCAL_CI_TERMINAL_POINTER"
fi
[[ "$FIXTURE_FAIL" != 1 ]] || exit 8
if [[ "$FIXTURE_ADVANCE" == 1 ]]; then printf '%040d' 1 > "$FIXTURE/main"; fi
mkdir -p .runtime/local-ci
printf '%s\\n' "$LOCAL_CI_RELEASE_BASE" > .runtime/local-ci/verified-base
printf 'partial\\n' > .runtime/local-ci/scope
printf '{}\\n' > .runtime/local-ci/coverage.json
`)
  writeFileSync(join(bins, 'gh'), `#!/usr/bin/env node
const fs=require('node:fs'), root=process.env.FIXTURE, args=process.argv.slice(2)
if (args[0]==='repo') { console.log('qshanx/xiangyang'); process.exit(0) }
if (args.join(' ')==='auth token') { console.log('fixture-token'); process.exit(0) }
const route=args.find(value => value.startsWith('repos/'))
if (route.includes('/ci-terminal-relay.yml/runs?')) {
  console.log(fs.readFileSync(root+'/runs.json','utf8')); process.exit(0)
}
if (route.endsWith('/dispatches')) {
  fs.writeFileSync(root+'/relay.json', fs.readFileSync(0)); process.exit(0)
}
if (route.endsWith('/commits/main')) {
  if (process.env.FIXTURE_OFFLINE==='1') process.exit(9)
  console.log(fs.readFileSync(root+'/main','utf8')); process.exit(0)
}
if (route.includes('/statuses?')) {
  const sha=route.split('/')[4]
  console.log(fs.readFileSync(root+'/'+sha+'.json','utf8')); process.exit(0)
}
if (route.includes('/commits/')) { console.log(route.split('/').at(-1)); process.exit(0) }
if (route.includes('/statuses/')) {
  const sha=route.split('/').at(-1), target_url=args.find(value=>value.startsWith('target_url=')).slice(11)
  const status={context:'local-ci',state:'success',target_url,created_at:new Date().toISOString()}
  fs.appendFileSync(root+'/events','publish '+sha+'\\n')
  fs.writeFileSync(root+'/'+sha+'.json', JSON.stringify([status]))
  console.log(JSON.stringify(status)); process.exit(0)
}
process.exit(9)
`, { mode: 0o700 })

  git(checkout, 'init', '-q', '-b', 'main')
  git(checkout, 'config', 'user.name', 'Release fixture')
  git(checkout, 'config', 'user.email', 'release-fixture@example.invalid')
  git(checkout, 'add', '.')
  git(checkout, 'commit', '-qm', 'shipped baseline')
  const base = git(checkout, 'rev-parse', 'HEAD')
  for (const component of ['backend', 'frontend']) {
    mkdirSync(join(checkout, component, 'src'), { recursive: true })
    writeFileSync(join(checkout, component, 'src/example.ts'), 'export const example = 1\n')
    git(checkout, 'add', '.')
    git(checkout, 'commit', '-qm', component)
  }
  const sha = git(checkout, 'rev-parse', 'HEAD')
  writeFileSync(join(root, 'main'), sha)
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const privatePem = privateKey.export({ format: 'pem', type: 'pkcs8' })
  const now = Math.floor(Date.now() / 1000)
  const registry = { version: 1, signers: [{
    id: 'fixture', runners: ['fixture'], repositories: [repository], scopes: ['partial'],
    publicKey: publicKey.export({ format: 'pem', type: 'spki' }),
    notBefore: new Date((now - 3600) * 1000).toISOString(), notAfter: new Date((now + 864000) * 1000).toISOString(),
  }] }
  json(join(root, 'signers.json'), registry)
  writeFileSync(join(root, 'key.pem'), privatePem, { mode: 0o600 })
  const issuedAt = now - 120
  const { targetUrl } = issueAttestation({ repository, sha: base, tree: git(checkout, 'rev-parse', `${base}^{tree}`),
    scope: 'partial', runner: 'fixture', keyId: 'fixture', issuedAt, expiresAt: now - 60, privateKey: privatePem, registry })
  json(join(root, `${base}.json`), [{ context: 'local-ci', state: 'success', target_url: targetUrl, created_at: new Date(issuedAt * 1000).toISOString() }])
  json(join(root, `${sha}.json`), [])
  writeFileSync(join(root, 'events'), '')

  const env = { PATH: `${bins}:${process.env.PATH}`, HOME: root, TMPDIR: root, FIXTURE: root,
    LOCAL_CI_TRUSTED_SIGNERS_FILE: join(root, 'signers.json'), LOCAL_CI_SIGNING_KEY_FILE: join(root, 'key.pem'),
    LOCAL_CI_RUNNER_ID: 'fixture', LOCAL_CI_SIGNER_ID: 'fixture', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
  }
  function start(cwd = checkout, overrides = {}) {
    const child = spawn('bash', ['scripts/prepare-release-ci.sh', base, sha], { cwd, env: { ...env, ...overrides } })
    let output = ''
    for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { output += data })
    return new Promise(resolve => child.once('exit', code => resolve({ code, output })))
  }
  return { root, checkout, base, sha, start, env, events: () => readFileSync(join(root, 'events'), 'utf8') }
}

test('two independent checkouts prepare and publish once, then honor a new failure', async t => {
  const f = fixture(t)
  const second = join(f.root, 'other')
  git(f.root, 'clone', '-q', f.checkout, second)
  const results = await Promise.all([f.start(), f.start(second)])
  for (const result of results) assert.equal(result.code, 0, result.output)
  assert.ok(results.some(result => result.output.includes('已复用本批发布 CI 证明')))
  assert.equal(f.events(), `test ${f.base} 0\npublish ${f.sha}\n`)
  json(join(f.root, `${f.sha}.json`), [{ context: 'local-ci', state: 'failure' }])
  const rerun = await f.start(second)
  assert.equal(rerun.code, 0, rerun.output)
  assert.ok(f.events().endsWith(`test ${f.base} 1\npublish ${f.sha}\n`))
})

test('a failed CI, unavailable main, and main moving during CI prevent publication', async t => {
  const f = fixture(t)
  const offline = await f.start(f.checkout, { FIXTURE_OFFLINE: '1' })
  assert.notEqual(offline.code, 0)
  assert.equal(f.events(), '')
  assert.equal((await f.start(f.checkout, { FIXTURE_FAIL: '1' })).code, 8)
  const advanced = await f.start(f.checkout, { FIXTURE_ADVANCE: '1' })
  assert.notEqual(advanced.code, 0)
  assert.match(advanced.output, /main 已变化/)
  assert.equal(f.events(), `test ${f.base} 0\ntest ${f.base} 0\n`)
})

test('the release planner includes earlier changes beyond the last commit', t => {
  const f = fixture(t)
  const output = execFileSync(process.execPath, [join(scripts, 'local-ci-plan.mjs')], {
    cwd: f.checkout, env: { ...f.env, LOCAL_CI_RELEASE_BASE: f.base }, encoding: 'utf8',
  })
  const plan = JSON.parse(output)
  assert.equal(plan.base, f.base)
  assert.deepEqual(plan.components, ['backend', 'frontend'])
  assert.deepEqual(plan.files, ['backend/src/example.ts', 'frontend/src/example.ts'])
})

test('formal failure attempts one terminal relay and preserves the failure when relay is unavailable', async t => {
  const f = fixture(t)
  const result = await f.start(f.checkout, { FIXTURE_FAIL: '1', FIXTURE_RELAY: '1', FIXTURE_RELAY_FAIL: '1' })
  assert.equal(result.code, 8, result.output)
  assert.match(result.output, /CI 终态回执投递失败/)
  assert.equal(f.events(), `test ${f.base} 0\nrelay ${f.sha} 8\n`)
})

test('configured release batches relay matching signed scope and early failures; diagnostics cannot publish', t => {
  const f = fixture(t)
  const report = join(f.checkout, '.runtime/local-ci/20261202-214124-46413')
  mkdirSync(report, { recursive: true })
  const summary = join(report, 'summary.txt')
  const delivered = join(f.root, 'relay.json')
  writeFileSync(summary, 'PASS configuration (1s)\n')
  const env = { ...f.env, LC_ALL: 'en_US.UTF-8', FIXTURE_SIGNED_SCOPE: 'config' }
  const publish = (exitCode = '0') => execFileSync('bash', ['scripts/publish-ci-terminal-real.sh', f.sha, summary, exitCode],
    { cwd: f.checkout, env })
  json(join(report, 'plan.json'), { scope: 'config', base: f.base, source: 'diagnostic' })
  assert.throws(publish)
  assert.equal(existsSync(delivered), false)
  json(join(report, 'plan.json'), { scope: 'config', base: f.base, source: 'release-batch' })
  publish()
  assert.deepEqual(JSON.parse(readFileSync(delivered)), {
    event_type: 'xiangyang-ci-terminal-v1',
    client_payload: { sha: f.sha, run: '20261202-214124-46413', result: 'verified' },
  })
  env.FIXTURE_SIGNED_SCOPE = 'partial'
  publish()
  assert.equal(JSON.parse(readFileSync(delivered)).client_payload.result, 'unverified')
  writeFileSync(summary, 'FAIL chrome-startup (1s)\n')
  publish('1')
  assert.deepEqual(JSON.parse(readFileSync(delivered)), {
    event_type: 'xiangyang-ci-terminal-v1',
    client_payload: { sha: f.sha, run: '20261202-214124-46413', result: 'failed' },
  })
})

test('terminal reader selects the newest relay for each main run, even when it failed', t => {
  const f = fixture(t)
  const relay = (id, pid, result, sha = f.sha) => ({
    id, event: 'repository_dispatch', conclusion: 'success',
    display_title: `ci-terminal ${sha} 20261202-214124-${pid} ${result}`,
  })
  json(join(f.root, 'runs.json'), { workflow_runs: [
    relay(11, 1, 'verified'), relay(9, 1, 'unverified'), relay(10, 2, 'verified'),
    relay(12, 2, 'failed'), relay(13, 1, 'failed', f.base),
  ] })
  const rows = JSON.parse(execFileSync('bash', [join(scripts, 'read-ci-terminal.sh')], { cwd: f.checkout, env: f.env }))
  assert.deepEqual(rows.map(row => [row.action_run_id, row.result]), [[11, 'verified'], [12, 'failed']])
})
