import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { beginOperation, finishOperation, stagingConfig, readOccupancy, formatOccupancy, assertOperation } from '../local-staging-lease.mjs'

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'staging-lease-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const root = join(directory, 'checkout'), registry = join(directory, 'leases')
  mkdirSync(join(root, '.local-staging/runtime'), { recursive: true })
  writeFileSync(join(root, '.local-staging/runtime/database-snapshot.json'), JSON.stringify(snapshot))
  return { directory, root, registry, config: stagingConfig(root, join(root, '.local-staging'), 'fixture', [55433, 3011, 5181, 3091], 'issue:1012') }
}
const inactive = () => []
const postgresOnly = config => [`port:${config.ports[0]}`]
const snapshot = { snapshot: 'production-fixture.dump', sha256: 'a'.repeat(64), restoredAt: '2026-10-02T00:00:00Z' }
function preparedSource(root) {
  const staging = join(root, '.local-staging')
  mkdirSync(join(staging, 'runtime'), { recursive: true })
  writeFileSync(join(staging, 'runtime/database-snapshot.json'), JSON.stringify(snapshot))
  return staging
}

test('missing or unreadable restored-source metadata cannot allow ordinary start or inherited start', t => {
  const f = fixture(t)
  rmSync(join(f.config.staging, 'runtime/database-snapshot.json'))
  assert.throws(() => beginOperation(f.config, 'start', { registry: f.registry, probe: inactive }), /快照身份/)
  writeFileSync(join(f.config.staging, 'runtime/database-snapshot.json'), '{')
  assert.throws(() => beginOperation(f.config, 'start', { registry: f.registry, probe: inactive, inherit: true }), /快照身份/)
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease, null)
  const g = releasedEnvironment(t)
  rmSync(join(g.config.staging, 'runtime/database-snapshot.json'))
  assert.throws(() => beginOperation(g.config, 'start', { registry: g.registry, probe: postgresOnly, inherit: true }), /快照身份/)
})

test('another task and another overlapping worktree cannot take or stop a live lease', t => {
  const f = fixture(t), owner = beginOperation(f.config, 'start', { registry: f.registry, probe: inactive })
  finishOperation(f.config, owner.token, 'start', 0, { registry: f.registry, probe: postgresOnly })
  for (const command of ['start', 'sync', 'stop']) {
    assert.throws(() => beginOperation({ ...f.config, task: 'issue:9999' }, command, { registry: f.registry, probe: postgresOnly }), /issue:1012/)
    assert.throws(() => beginOperation({ ...f.config, root: '/different/worktree', staging: '/different/worktree/.local-staging' }, command, { registry: f.registry, probe: postgresOnly }), /issue:1012/)
  }
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease.task, 'issue:1012')
})

test('unknown active environment is read-only until explicit metadata-only claim', t => {
  const f = fixture(t), probe = () => ['port:3011']
  for (const command of ['start', 'sync', 'stop']) assert.throws(() => beginOperation(f.config, command, { registry: f.registry, probe }), /未归属/)
  assert.match(formatOccupancy(readOccupancy(f.config, { registry: f.registry }), ['port:3011']), /未归属/)
  const claim = beginOperation(f.config, 'claim', { registry: f.registry, probe, claimUnowned: true })
  finishOperation(f.config, claim.token, 'claim', 0, { registry: f.registry, probe })
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease.state, 'claimed-unverified')
})

test('same Issue can be reused serially and forged or concurrent operation tokens are refused', t => {
  const f = fixture(t), first = beginOperation(f.config, 'sync', { registry: f.registry, probe: inactive })
  assert.throws(() => beginOperation(f.config, 'start', { registry: f.registry, probe: inactive }), /正在执行/)
  assert.throws(() => assertOperation(f.config, 'sync', 'forged', { registry: f.registry }), /占用凭证/)
  assert.throws(() => assertOperation({ ...f.config, ports: [55433, 3021, 5181, 3091] }, 'sync', first.token, { registry: f.registry }), /占用凭证/)
  assertOperation(f.config, 'sync', first.token, { registry: f.registry })
  finishOperation(f.config, first.token, 'sync', 1, { registry: f.registry, probe: inactive })
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease.state, 'failed')
  const retry = beginOperation(f.config, 'start', { registry: f.registry, probe: inactive })
  assert.notEqual(first.token, retry.token)
})

test('stop preserves ownership while PostgreSQL lives; explicit release requires stopped apps and recorded data', t => {
  const f = fixture(t), start = beginOperation(f.config, 'start', { registry: f.registry, probe: inactive })
  finishOperation(f.config, start.token, 'start', 0, { registry: f.registry, probe: postgresOnly })
  rmSync(join(f.config.staging, 'runtime/database-snapshot.json'))
  const stop = beginOperation(f.config, 'stop', { registry: f.registry, probe: postgresOnly })
  finishOperation(f.config, stop.token, 'stop', 0, { registry: f.registry, probe: postgresOnly })
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease.task, 'issue:1012')
  const release = beginOperation(f.config, 'stop', { registry: f.registry, probe: postgresOnly })
  assert.throws(() => finishOperation(f.config, release.token, 'stop', 0, { registry: f.registry, probe: postgresOnly, release: true }), /快照身份/)
  const rejected = readOccupancy(f.config, { registry: f.registry }).lease
  assert.equal(rejected.operation, null); assert.equal(rejected.state, 'failed'); assert.match(rejected.lastError, /快照身份/)
  writeFileSync(join(f.config.staging, 'runtime/database-snapshot.json'), JSON.stringify(snapshot))
  const busyRelease = beginOperation(f.config, 'stop', { registry: f.registry, probe: postgresOnly })
  assert.throws(() => finishOperation(f.config, busyRelease.token, 'stop', 0, { registry: f.registry, probe: () => ['port:3011'], release: true }), /仍在运行/)
  const finalRelease = beginOperation(f.config, 'stop', { registry: f.registry, probe: postgresOnly })
  finishOperation(f.config, finalRelease.token, 'stop', 0, { registry: f.registry, probe: postgresOnly, release: true })
  const released = readOccupancy(f.config, { registry: f.registry }).lease
  assert.equal(released.state, 'released'); assert.deepEqual(released.snapshot, snapshot)
  const next = { ...f.config, task: 'issue:1013' }
  assert.throws(() => beginOperation(next, 'start', { registry: f.registry, probe: postgresOnly }), /--inherit/)
  const inherited = beginOperation(next, 'start', { registry: f.registry, probe: postgresOnly, inherit: true })
  assert.deepEqual(inherited.lease.snapshot, snapshot)
  assert.equal(inherited.lease.task, 'issue:1013')
})

test('stopped resources can be released without reserving unused ports forever', t => {
  const f = fixture(t), owner = beginOperation(f.config, 'start', { registry: f.registry, probe: inactive })
  finishOperation(f.config, owner.token, 'start', 0, { registry: f.registry, probe: inactive })
  const stop = beginOperation(f.config, 'stop', { registry: f.registry, probe: inactive })
  assert.equal(finishOperation(f.config, stop.token, 'stop', 0, { registry: f.registry, probe: inactive, release: true }), null)
  const otherRoot = join(f.directory, 'another-checkout')
  const other = { ...f.config, root: otherRoot, staging: preparedSource(otherRoot), task: 'issue:1013' }
  assert.equal(beginOperation(other, 'start', { registry: f.registry, probe: inactive }).lease.task, 'issue:1013')
})

test('empty environment without historical source can still stop and explicitly release its unused reservation', t => {
  for (const release of [false, true]) {
    const f = fixture(t)
    rmSync(join(f.config.staging, 'runtime/database-snapshot.json'))
    const failed = beginOperation(f.config, 'sync', { registry: f.registry, probe: inactive })
    finishOperation(f.config, failed.token, 'sync', 1, { registry: f.registry, probe: inactive })
    const stop = beginOperation(f.config, 'stop', { registry: f.registry, probe: inactive })
    assert.equal(finishOperation(f.config, stop.token, 'stop', 0, { registry: f.registry, probe: inactive, release }), null)
    assert.equal(readOccupancy(f.config, { registry: f.registry }).lease, null)
  }
})

test('released running database accepts an explicit sync; unexpected app occupation blocks takeover', t => {
  const f = fixture(t)
  writeFileSync(join(f.config.staging, 'runtime/database-snapshot.json'), JSON.stringify(snapshot))
  const owner = beginOperation(f.config, 'start', { registry: f.registry, probe: inactive })
  finishOperation(f.config, owner.token, 'start', 0, { registry: f.registry, probe: postgresOnly })
  const stop = beginOperation(f.config, 'stop', { registry: f.registry, probe: postgresOnly })
  finishOperation(f.config, stop.token, 'stop', 0, { registry: f.registry, probe: postgresOnly, release: true })
  const next = { ...f.config, task: 'issue:1013' }
  assert.throws(() => beginOperation(next, 'sync', { registry: f.registry, probe: () => ['port:3011'] }), /出现新的/)
  const sync = beginOperation(next, 'sync', { registry: f.registry, probe: postgresOnly })
  assert.equal(sync.lease.task, 'issue:1013'); assert.deepEqual(sync.lease.snapshot, snapshot)
})

function releasedEnvironment(t, configChange = {}) {
  const f = fixture(t), config = { ...f.config, sharedGateway: true, ...configChange }
  writeFileSync(join(config.staging, 'runtime/database-snapshot.json'), JSON.stringify(snapshot))
  const start = beginOperation(config, 'start', { registry: f.registry, probe: inactive })
  finishOperation(config, start.token, 'start', 1, { registry: f.registry, probe: postgresOnly })
  const stop = beginOperation(config, 'stop', { registry: f.registry, probe: postgresOnly })
  finishOperation(config, stop.token, 'stop', 0, { registry: f.registry, probe: postgresOnly, release: true })
  return { ...f, config }
}

test('explicit same-owner frontend migration inherits data and leaves a reused old frontend port alone', t => {
  const f = releasedEnvironment(t), next = { ...f.config, ports: [55433, 3011, 5184, 3091] }, probed = []
  const operation = beginOperation(next, 'start', { registry: f.registry, inherit: true, rebindFrontend: true, probe: config => {
    probed.push(config)
    return ['port:55433', ...(config.ports.includes(5181) ? ['port:5181'] : [])]
  } })
  assert.deepEqual(operation.lease.snapshot, snapshot)
  assert.deepEqual(operation.lease.businessPorts, next.ports)
  assert.equal(operation.lease.task, f.config.task)
  assert.equal(operation.lease.frontendTransition.authorizedBy, 'start --inherit --rebind-frontend')
  assert.ok(probed.every(config => !config.ports.includes(5181)))
  assertOperation(next, 'start', operation.token, { registry: f.registry })
})

test('frontend migration rejects implicit inheritance, other owners and changes to other resources', t => {
  const f = releasedEnvironment(t), next = { ...f.config, ports: [55433, 3011, 5184, 3091] }
  const options = { registry: f.registry, probe: inactive, inherit: true, rebindFrontend: true }
  assert.throws(() => beginOperation(next, 'start', { ...options, inherit: false }))
  assert.throws(() => beginOperation(next, 'start', { ...options, rebindFrontend: false }))
  for (const changed of [
    { ...next, task: 'issue:9999' }, { ...next, root: '/other', staging: '/other/.local-staging' },
    { ...next, label: 'another.label' }, { ...next, ports: [55441, 3011, 5184, 3091] },
    { ...next, ports: [55433, 3021, 5184, 3091] }, { ...next, ports: [55433, 3011, 5184, 3101] },
    { ...next, sharedGateway: false }, { ...next, ports: [...next.ports, 33107] }, f.config,
  ]) assert.throws(() => beginOperation(changed, 'start', options))
  for (const action of ['sync', 'stop', 'claim']) assert.throws(() => beginOperation(next, action, options))
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease.state, 'released')
})

test('frontend migration rejects occupied new resources and changed snapshot identity', t => {
  const f = releasedEnvironment(t), next = { ...f.config, ports: [55433, 3011, 5184, 3091] }
  const options = { registry: f.registry, inherit: true, rebindFrontend: true }
  for (const occupied of ['port:5184', 'port:3011', 'launchd:fixture']) {
    assert.throws(() => beginOperation(next, 'start', { ...options, probe: () => ['port:55433', occupied] }))
  }
  writeFileSync(join(f.config.staging, 'runtime/database-snapshot.json'), JSON.stringify({ ...snapshot, sha256: 'b'.repeat(64) }))
  assert.throws(() => beginOperation(next, 'start', { ...options, probe: inactive }))
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease.state, 'released')
})

test('explicitly released environment can change only gateway mode before inherit or sync without stopping PG', t => {
  for (const action of ['start', 'sync']) {
    const f = releasedEnvironment(t), next = { ...f.config, sharedGateway: false }
    const probed = []
    const operation = beginOperation(next, action, { registry: f.registry, inherit: action === 'start', probe: config => { probed.push(config); return ['port:55433'] } })
    assert.equal(operation.lease.sharedGateway, false); assert.deepEqual(operation.lease.snapshot, snapshot)
    assert.ok(probed.some(config => config.sharedGateway === true)); assert.ok(probed.some(config => config.sharedGateway === false))
    assertOperation(next, action, operation.token, { registry: f.registry })
  }
})

test('gateway mode transfer rejects implicit start, business port changes, other checkout and absent data identity', t => {
  const f = releasedEnvironment(t), next = { ...f.config, sharedGateway: false }
  assert.throws(() => beginOperation(next, 'start', { registry: f.registry, probe: postgresOnly }), /--inherit/)
  for (const changed of [{ ...next, ports: [55441, 3011, 5181, 3091] }, { ...next, ports: [3011, 55433, 5181, 3091] }, { ...next, root: '/different/checkout' }, { ...next, staging: '/different/staging' }, { ...next, label: 'another.label' }]) assert.throws(() => beginOperation(changed, 'start', { registry: f.registry, probe: inactive, inherit: true }), /不能.*(?:抢占|改变)/)
  rmSync(join(f.config.staging, 'runtime/database-snapshot.json'))
  assert.throws(() => beginOperation(next, 'sync', { registry: f.registry, probe: postgresOnly }), /快照身份/)
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease.state, 'released')
})

test('gateway mode transfer probes old and new gateway resources and rejects either occupied set', t => {
  const f = releasedEnvironment(t, { sharedGateway: false, ports: [55433, 3011, 5181, 3091, 33107] }), next = { ...f.config, sharedGateway: true, ports: [55433, 3011, 5181, 3091] }
  assert.throws(() => beginOperation(next, 'start', { registry: f.registry, inherit: true, probe: config => config.sharedGateway ? ['port:55433'] : ['port:55433', 'port:33107'] }), /出现新的/)
  const g = releasedEnvironment(t), managed = { ...g.config, sharedGateway: false, ports: [...g.config.ports, 33107] }
  assert.throws(() => beginOperation(managed, 'sync', { registry: g.registry, probe: config => config.sharedGateway ? ['port:55433'] : ['port:55433', 'launchd:fixture.gateway'] }), /出现新的/)
})

test('owner and instance resource definitions reject empty identity and ambiguous ports', t => {
  const f = fixture(t)
  assert.throws(() => stagingConfig(f.root, f.config.staging, 'fixture', [55433, 3011, 5181, 3091], '  '), /身份非法/)
  for (const ports of [[55433, 3011, 5181, 3011], [55433, 3011, 5181, 99999], [55433, 3011, 5181, 'NaN']]) assert.throws(() => stagingConfig(f.root, f.config.staging, 'fixture', ports, 'issue:1012'), /端口/)
})

test('independent instances using the same managed gateway port cannot overlap', t => {
  const f = fixture(t), managed = { ...f.config, ports: [...f.config.ports, 33107] }
  const owner = beginOperation(managed, 'start', { registry: f.registry, probe: inactive })
  finishOperation(managed, owner.token, 'start', 0, { registry: f.registry, probe: inactive })
  const other = stagingConfig('/isolated', '/isolated/.local-staging', 'fixture.isolated', [55434, 3012, 5182, 3092, 33107], 'issue:1013')
  assert.throws(() => beginOperation(other, 'start', { registry: f.registry, probe: inactive }), /issue:1012/)
})

test('explicit shared gateway mode holds only its independent app resources', t => {
  const f = fixture(t), managed = { ...f.config, ports: [...f.config.ports, 33107] }
  const owner = beginOperation(managed, 'start', { registry: f.registry, probe: inactive })
  finishOperation(managed, owner.token, 'start', 0, { registry: f.registry, probe: inactive })
  const sharedRoot = join(f.directory, 'isolated')
  const shared = stagingConfig(sharedRoot, preparedSource(sharedRoot), 'fixture.isolated', [55441, 3021, 5191, 3101], 'issue:1012', true)
  const second = beginOperation(shared, 'start', { registry: f.registry, probe: inactive })
  assert.equal(second.lease.sharedGateway, true)
  assert.deepEqual(second.lease.resources, ['launchd:fixture.isolated', 'port:3021', 'port:3101', 'port:5191', 'port:55441'])
})

test('shared gateway shell checks health without starting, claiming or stopping its forwarding', t => {
  const f = fixture(t), prefix = readFileSync(new URL('../local-staging.sh', import.meta.url), 'utf8').split('case "${1:-}" in')[0]
  const output = execFileSync('bash', ['-c', prefix + `\nroot="${f.root}"; staging="${f.config.staging}"; runtime="$staging/runtime"; label=fixture; domain=gui/fixture; shared_gateway=1\ngateway_loopback_configured(){ return 0; }\nremote_config(){ printf 'unexpected remote_config\\n'; }; need(){ printf 'unexpected need\\n'; }\nlaunchctl(){ printf 'launch %s\\n' "$*" >> "$runtime/launch.log"; }\nwait_url(){ printf 'ready %s\\n' "$*"; }; status_url(){ printf 'status %s\\n' "$*"; }\nlease_ports; printf '\\n'; gateway_start; gateway_status; stop\n`], { cwd: f.directory, encoding: 'utf8' })
  assert.match(output, /^55433,3011,5181,3091\n/)
  assert.match(output, /shared external dependency/); assert.match(output, /ready gateway http:\/\/127\.0\.0\.1:33107\/health/)
  assert.equal(readFileSync(join(f.config.staging, 'runtime/launch.log'), 'utf8'), 'launch bootout gui/fixture/fixture\n')
  assert.doesNotMatch(output, /unexpected|bootstrap|kickstart|fixture\.gateway|33107,/)
  const unavailable = spawnSync('bash', ['-c', prefix + `\nshared_gateway=1\ngateway_loopback_configured(){ return 0; }; wait_url(){ printf 'shared gateway unavailable\\n' >&2; return 1; }\ngateway_start\n`], { cwd: f.directory, encoding: 'utf8' })
  assert.notEqual(unavailable.status, 0); assert.match(unavailable.stderr, /shared gateway unavailable/)
})

test('shell reserves the managed gateway port and blocks unreadable config before mutations', t => {
  const f = fixture(t), prefix = readFileSync(new URL('../local-staging.sh', import.meta.url), 'utf8').split('case "${1:-}" in')[0]
  mkdirSync(join(f.root, 'backend'))
  const environment = join(f.root, 'backend/.env')
  const script = prefix + `\nroot="${f.root}"; env_file="${environment}"\nnode(){ "${process.execPath}" "$@"; }\nlease_ports\n`
  writeFileSync(environment, 'AI_GATEWAY_URL=http://127.0.0.1:33107\n')
  assert.equal(execFileSync('bash', ['-c', script], { cwd: f.directory, encoding: 'utf8' }).trim(), '55433,3011,5181,3091,33107')
  writeFileSync(environment, 'AI_GATEWAY_URL=https://fixture.invalid\n')
  assert.equal(execFileSync('bash', ['-c', script], { cwd: f.directory, encoding: 'utf8' }).trim(), '55433,3011,5181,3091')
  const failure = spawnSync('bash', ['-c', prefix + `\nroot="${f.root}"; env_file="${environment}"\nnode(){ return 1; }\nlease_ports\n`], { cwd: f.directory, encoding: 'utf8' })
  assert.notEqual(failure.status, 0); assert.match(failure.stderr, /无法读取 gateway 配置/)
})

function cliFixture(t) {
  const f = fixture(t), binaries = join(f.directory, 'bin'), active = join(f.directory, 'active.json')
  mkdirSync(binaries); mkdirSync(join(f.root, 'scripts'))
  writeFileSync(active, '[]')
  const executable = (name, source) => { const path = join(binaries, name); writeFileSync(path, `#!${process.execPath}\n${source}`); chmodSync(path, 0o755) }
  executable('launchctl', `process.stderr.write('Could not find service\\n');process.exit(113)`)
  executable('lsof', `const fs=require('node:fs');const port=Number(process.argv.find(a=>a.startsWith('-iTCP:')).split(':')[1]);process.exit(JSON.parse(fs.readFileSync(${JSON.stringify(active)},'utf8')).includes(port)?0:1)`)
  for (const filename of ['local-staging-lease.mjs', 'local-staging-provenance.mjs']) copyFileSync(new URL(`../${filename}`, import.meta.url), join(f.root, 'scripts', filename))
  const calls = join(f.directory, 'calls.jsonl')
  writeFileSync(join(f.root, 'scripts/local-staging.sh'), `#!/usr/bin/env bash\nset -eu\n"${process.execPath}" "${f.root}/scripts/local-staging-lease.mjs" assert "${f.root}" "${f.config.staging}" fixture 55433,3011,5181,3091 -- "$1"\nprintf '%s:%s\\n' "$LOCAL_STAGING_OWNER" "$1" >> "${calls}"\n`)
  const env = { ...process.env, HOME: f.directory, LOCAL_STAGING_SHARED_GATEWAY: '0', PATH: `${binaries}:${process.env.PATH}` }
  const invoke = (mode, action, ...flags) => spawnSync(process.execPath, [join(f.root, 'scripts/local-staging-lease.mjs'), mode, f.root, f.config.staging, 'fixture', '55433,3011,5181,3091', '--', action, '--owner', 'issue:1012', ...flags], { encoding: 'utf8', env })
  return { ...f, binaries, active, executable, calls, env, invoke, registry: join(f.directory, '.codex/local-staging-leases') }
}

test('CLI wrapper authenticates its child, blocks other owners and releases then explicitly inherits preserved data', t => {
  const f = cliFixture(t)
  let result = f.invoke('run', 'start'); assert.equal(result.status, 0, result.stderr)
  assert.match(readFileSync(f.calls, 'utf8'), /issue:1012:start/)
  writeFileSync(f.active, '[55433]'); writeFileSync(join(f.config.staging, 'runtime/database-snapshot.json'), JSON.stringify(snapshot))
  result = f.invoke('run', 'stop', '--owner', 'issue:1013'); assert.notEqual(result.status, 0); assert.match(result.stderr, /issue:1012/)
  result = f.invoke('run', 'stop', '--release'); assert.equal(result.status, 0, result.stderr)
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease.state, 'released')
  result = f.invoke('run', 'start', '--owner', 'issue:1013'); assert.notEqual(result.status, 0); assert.match(result.stderr, /--inherit/)
  result = f.invoke('run', 'start', '--owner', 'issue:1013', '--inherit'); assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /继承数据库来源: production-fixture.dump/)
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease.task, 'issue:1013')
})

test('CLI frontend migration retains child authentication and does not touch the old port occupant', t => {
  const f = cliFixture(t)
  assert.equal(f.invoke('run', 'start').status, 0)
  writeFileSync(f.active, '[55433]')
  assert.equal(f.invoke('run', 'stop', '--release').status, 0)
  writeFileSync(f.active, '[55433,5181]')
  const hook = join(f.root, 'scripts/local-staging.sh')
  writeFileSync(hook, readFileSync(hook, 'utf8').replace('55433,3011,5181,3091', '55433,3011,5184,3091'))
  const result = spawnSync(process.execPath, [join(f.root, 'scripts/local-staging-lease.mjs'), 'run', f.root, f.config.staging, 'fixture', '55433,3011,5184,3091', '--', 'start', '--owner', 'issue:1012', '--inherit', '--rebind-frontend'], { encoding: 'utf8', env: f.env })
  assert.equal(result.status, 0, result.stderr)
  const lease = readOccupancy({ ...f.config, ports: [55433, 3011, 5184, 3091] }, { registry: f.registry }).lease
  assert.equal(lease.state, 'running'); assert.deepEqual(lease.snapshot, snapshot)
  assert.equal(lease.frontendTransition.toPort, 5184)
  assert.equal(readFileSync(f.active, 'utf8'), '[55433,5181]')
})

test('CLI status claim only writes ownership metadata and leaves external services untouched', t => {
  const f = cliFixture(t); writeFileSync(f.active, '[3011]')
  let result = f.invoke('run', 'start'); assert.notEqual(result.status, 0); assert.match(result.stderr, /未归属/)
  result = f.invoke('status', 'status', '--claim-unowned'); assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /未验证历史版本/); assert.match(result.stdout, /claimed-unverified/)
  assert.equal(readFileSync(f.active, 'utf8'), '[3011]')
  assert.throws(() => readFileSync(f.calls), /ENOENT/)
})

test('status from another checkout probes the registered environment labels and shows its actual source', t => {
  const f = cliFixture(t)
  assert.equal(f.invoke('run', 'start').status, 0)
  const probes = join(f.directory, 'launch-probes.jsonl')
  f.executable('launchctl', `require('node:fs').appendFileSync(${JSON.stringify(probes)}, process.argv.slice(2).join(' ')+'\\n');process.stderr.write('Could not find service\\n');process.exit(113)`)
  const result = spawnSync(process.execPath, [join(f.root, 'scripts/local-staging-lease.mjs'), 'status', '/another/checkout', '/another/staging', 'different.label', '55433,3011,5181,3091', '--', 'status', '--owner', 'issue:1013'], { encoding: 'utf8', env: f.env })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /当前请求 checkout: \/another\/checkout/)
  assert.match(result.stdout, new RegExp(f.root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.doesNotMatch(readFileSync(probes, 'utf8'), /different\.label/)
  assert.match(readFileSync(probes, 'utf8'), /\/fixture\.gateway/)
})

test('probe failures do not classify inaccessible services as absent', t => {
  const f = cliFixture(t)
  f.executable('launchctl', `process.stderr.write('Operation not permitted\\n');process.exit(1)`)
  const result = f.invoke('run', 'start')
  assert.notEqual(result.status, 0); assert.match(result.stderr, /无法确认 staging launchd/)
  assert.equal(readOccupancy(f.config, { registry: f.registry }).lease, null)
  assert.throws(() => readFileSync(f.calls), /ENOENT/)
})

test('expired or unreadable records never allow takeover; isolated resource sets can coexist', t => {
  const f = fixture(t), first = beginOperation(f.config, 'start', { registry: f.registry, probe: inactive })
  finishOperation(f.config, first.token, 'start', 0, { registry: f.registry, probe: inactive })
  const otherRoot = join(f.directory, 'isolated')
  const other = stagingConfig(otherRoot, preparedSource(otherRoot), 'fixture.isolated', [55434, 3012, 5182, 3092], 'issue:1013')
  const isolated = beginOperation(other, 'start', { registry: f.registry, probe: inactive })
  assert.equal(isolated.lease.task, 'issue:1013')
  assert.throws(() => beginOperation({ ...f.config, task: 'issue:1014' }, 'start', { registry: f.registry, probe: inactive }), /issue:1012/)
  writeFileSync(join(f.registry, 'broken.json'), '{')
  assert.throws(() => beginOperation(f.config, 'start', { registry: f.registry, probe: inactive }), /损坏/)
})

test('shell hook blocks unowned active services before postgres or stop is invoked', t => {
  const f = fixture(t)
  const source = readFileSync(new URL('../local-staging.sh', import.meta.url), 'utf8')
  // Extract real hook definitions and dispatch, replacing only external service functions.
  const prefix = source.split('case "${1:-}" in')[0]
  const dispatch = source.slice(source.lastIndexOf('case "${1:-}" in'))
  const marker = join(f.directory, 'mutated')
  const result = spawnSync('bash', ['-c', prefix + `\nroot="${f.root}"; staging="${f.config.staging}"; runtime="$staging/runtime"\nnode(){ if [[ "$2" == run ]]; then printf 'unowned service blocked\\n' >&2; return 1; fi; }\npostgres(){ touch "${marker}"; }; stop(){ touch "${marker}"; }; start(){ touch "${marker}"; }; sync(){ touch "${marker}"; }\n` + dispatch, 'fixture', 'start'], { cwd: f.directory, encoding: 'utf8' })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /unowned service blocked/)
  assert.throws(() => readFileSync(marker), /ENOENT/)
})
