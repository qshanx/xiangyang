import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, execFileSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

const runner = fileURLToPath(new URL('../local-ci-serial.mjs', import.meta.url))
const startCommand = (root, command, args, cwd = root, environment = {}) => {
  const child = spawn(process.execPath, [runner, command, ...args], {
    cwd, env: { ...process.env, LOCAL_CI_SCOPE: 'full', LOCAL_CI_COMPONENTS: 'full', ...environment, TMPDIR: root }, stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  child.stdout.on('data', data => { output += data })
  child.stderr.on('data', data => { output += data })
  return { child, get output() { return output }, done: new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal, output }))) }
}
const start = (root, script, cwd = root) => startCommand(root, process.execPath, ['-e', script], cwd)
async function until(check, attempts = 100) {
  for (let i = 0; i < attempts; i++) { if (check()) return; await delay(50) }
  throw Error('timed out waiting for fixture')
}
const assertGone = pid => assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' })
test('different work directories serialize and release the shared lock', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-serial-test-'))
  try {
    mkdirSync(join(root, 'other'))
    const log = join(root, 'events')
    const script = name => `const fs=require('fs'); fs.appendFileSync(${JSON.stringify(log)},'${name}-start\\n'); setTimeout(()=>fs.appendFileSync(${JSON.stringify(log)},'${name}-end\\n'),400)`
    const first = start(root, script('first'))
    await until(() => existsSync(log))
    const second = start(root, script('second'), join(root, 'other'))
    for (const result of await Promise.all([first.done, second.done])) assert.equal(result.code, 0, result.output)
    assert.equal(readFileSync(log, 'utf8'), 'first-start\nfirst-end\nsecond-start\nsecond-end\n')
    assert.equal(existsSync(join(root, `xiangyang-ci-${process.getuid()}.lock`)), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('only the isolated release build can proceed while the business queue is busy', {timeout: 15000}, async t => {
  const root = mkdtempSync(join(tmpdir(), 'release-priority-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const source = join(root, '.runtime/local-release/source')
  mkdirSync(join(root, '.runtime/local-release/lock'), { recursive: true })
  mkdirSync(join(source, 'scripts'), { recursive: true })
  writeFileSync(join(source, 'scripts/local-ci.sh'), 'echo "built $2"')
  for (const args of [['init', '-q'], ['add', '.'], ['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture']]) {
    execFileSync('git', args, { cwd: source })
  }
  const owner = start(root, "require('fs').writeFileSync('busy','1');setInterval(()=>{},1000)")
  await until(() => existsSync(join(root, 'busy')))
  const build = cache => startCommand(root, 'bash', ['scripts/local-ci.sh', '--build', 'backend'], source,
    { LOCAL_CI_BUILD_CACHE_ROOT: cache, LOCAL_CI_SCOPE: 'backend', LOCAL_CI_COMPONENTS: 'backend' })
  const ordinary = build(join(root, 'another-cache'))
  const release = build(join(root, '.runtime/build-cache'))
  try {
    await until(() => ordinary.output.includes('等待本机其他 CI'))
    await until(() => release.child.exitCode !== null || release.output.includes('等待本机其他 CI'))
    assert.match(release.output, /built backend/)
    assert.match(release.output, /发布构建执行耗时 backend \d+ms/)
    assert.equal((await release.done).code, 0)
    assert.equal(owner.child.exitCode, null)
    assert.doesNotMatch(ordinary.output, /built backend/)
  } finally {
    owner.child.kill('SIGTERM')
    await Promise.all([owner.done, ordinary.done, release.done])
  }
  assert.match(ordinary.output, /built backend/)
  assert.match(ordinary.output, /排队耗时.*ms/)
})

test('cancellation reaps the worker before admitting the next run', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-serial-cancel-'))
  try {
    const marker = join(root, 'pid')
    const first = start(root, `require('fs').writeFileSync(${JSON.stringify(marker)}, String(process.pid)); setInterval(()=>{},1000)`)
    await until(() => existsSync(marker))
    const pid = Number(readFileSync(marker, 'utf8'))
    first.child.kill('SIGTERM')
    assert.notEqual((await first.done).code, 0)
    assertGone(pid)
    assert.equal((await start(root, 'process.exit(0)').done).code, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('Ctrl+C reaps the worker and releases the lock', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-serial-sigint-'))
  try {
    const marker = join(root, 'pid')
    const running = start(root, `require('fs').writeFileSync(${JSON.stringify(marker)}, String(process.pid)); setInterval(()=>{},1000)`)
    await until(() => existsSync(marker))
    const pid = Number(readFileSync(marker, 'utf8'))
    running.child.kill('SIGINT')
    assert.notEqual((await running.done).code, 0)
    assertGone(pid)
    assert.equal(existsSync(join(root, `xiangyang-ci-${process.getuid()}.lock`)), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('cancellation reaps a descendant that ignores TERM before releasing the lock', { timeout: 10_000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-serial-descendant-'))
  try {
    const parentMarker = join(root, 'parent-pid')
    const descendantMarker = join(root, 'descendant-pid')
    const secondMarker = join(root, 'second-started')
    const descendant = `process.on('SIGTERM',()=>{}); require('fs').writeFileSync(${JSON.stringify(descendantMarker)}, String(process.pid)); setInterval(()=>{},1000)`
    const parent = `
      const {spawn}=require('child_process');
      require('fs').writeFileSync(${JSON.stringify(parentMarker)}, String(process.pid));
      spawn(process.execPath,['-e',${JSON.stringify(descendant)}],{stdio:'ignore'});
      setInterval(()=>{},1000);
    `
    const running = start(root, parent)
    await until(() => existsSync(parentMarker) && existsSync(descendantMarker))
    const parentPid = Number(readFileSync(parentMarker, 'utf8'))
    const descendantPid = Number(readFileSync(descendantMarker, 'utf8'))
    running.child.kill('SIGTERM')
    const second = start(root, `require('fs').writeFileSync(${JSON.stringify(secondMarker)}, 'started')`)
    await until(() => second.output.includes('等待本机其他 CI 结束'))
    assert.doesNotThrow(() => process.kill(descendantPid, 0))
    assert.equal(existsSync(secondMarker), false, 'the next run must wait while a prior descendant is alive')
    assert.notEqual((await running.done).code, 0)
    assertGone(parentPid)
    assertGone(descendantPid)
    assert.equal((await second.done).code, 0)
    assert.equal(existsSync(secondMarker), true)
    assert.equal(existsSync(join(root, `xiangyang-ci-${process.getuid()}.lock`)), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('failed workers release the lock for a later run', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-serial-failure-'))
  try {
    assert.equal((await start(root, 'process.exit(7)').done).code, 7)
    assert.equal(existsSync(join(root, `xiangyang-ci-${process.getuid()}.lock`)), false)
    assert.equal((await start(root, 'process.exit(0)').done).code, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('cancellation revokes a pending local-ci success credential', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-serial-proof-'))
  try {
    execFileSync('git', ['init', '-q'], { cwd: root })
    execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture'], { cwd: root })
    mkdirSync(join(root, 'scripts'), { recursive: true })
    mkdirSync(join(root, '.runtime/local-ci'), { recursive: true })
    const marker = join(root, 'pid')
    writeFileSync(join(root, '.runtime/local-ci/success'), 'must-be-revoked\n')
    writeFileSync(join(root, 'scripts/local-ci.sh'), `require('fs').writeFileSync(${JSON.stringify(marker)}, String(process.pid)); setInterval(()=>{},1000)\n`)
    const running = startCommand(root, process.execPath, ['scripts/local-ci.sh'])
    await until(() => existsSync(marker))
    running.child.kill('SIGTERM')
    assert.notEqual((await running.done).code, 0)
    assert.equal(existsSync(join(root, '.runtime/local-ci/success')), false)
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
    assert.equal(existsSync(join(root, '.git', `local-ci-run-${head}.lock`)), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('a stale lock is retained instead of starting another heavy run', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-serial-stale-'))
  try {
    const ended = start(root, 'process.exit(0)')
    await ended.done
    const lock = join(root, `xiangyang-ci-${process.getuid()}.lock`)
    mkdirSync(lock)
    writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: ended.child.pid }))
    const result = await start(root, 'process.exit(0)').done
    assert.equal(result.code, 1)
    assert.match(result.output, /锁拥有者已退出/)
    assert.equal(existsSync(lock), true)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('configuration checks use their own serial queue; mixed business checks still wait', {timeout: 10_000}, async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-config-queue-'))
  const runs = []
  try {
    const heavyMarker = join(root, 'heavy')
    const release = join(root, 'release')
    const log = join(root, 'config-events')
    const mixedMarker = join(root, 'mixed')
    const heavy = start(root, `const fs=require('fs');fs.writeFileSync(${JSON.stringify(heavyMarker)},'1');const timer=setInterval(()=>{if(fs.existsSync(${JSON.stringify(release)}))clearInterval(timer)},20)`)
    runs.push(heavy)
    await until(() => existsSync(heavyMarker))
    const desktopMarker = join(root, 'desktop')
    const desktop = startCommand(root, process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(desktopMarker)},'1')`], root, {LOCAL_CI_SCOPE:'desktop-smoke', LOCAL_CI_COMPONENTS:'desktop-smoke'})
    runs.push(desktop)
    await until(() => existsSync(desktopMarker))
    assert.equal((await desktop.done).code, 0, 'isolated desktop smoke does not wait for business CI')
    execFileSync('git', ['init', '-q'], { cwd: root })
    execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture'], { cwd: root })
    mkdirSync(join(root, 'scripts'))
    const built = join(root, 'built')
    writeFileSync(join(root, 'scripts/local-ci.sh'), `require('fs').writeFileSync(${JSON.stringify(built)},'1')`)
    const frontend = startCommand(root, process.execPath, ['scripts/local-ci.sh', '--build', 'frontend'])
    runs.push(frontend)
    await until(() => existsSync(built))
    assert.equal((await frontend.done).code, 0, 'build-only frontend does not wait for business CI')
    assert.equal(heavy.child.exitCode, null)

    const configEnv = {LOCAL_CI_SCOPE:'partial', LOCAL_CI_COMPONENTS:'config'}
    const script = name => `const fs=require('fs');fs.appendFileSync(${JSON.stringify(log)},'${name}-start\\n');setTimeout(()=>fs.appendFileSync(${JSON.stringify(log)},'${name}-end\\n'),200)`
    const first = startCommand(root, process.execPath, ['-e', script('first')], root, configEnv)
    runs.push(first)
    await until(() => existsSync(log))
    const second = startCommand(root, process.execPath, ['-e', script('second')], root, configEnv)
    const mixed = startCommand(root, process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(mixedMarker)},'1')`], root, {LOCAL_CI_SCOPE:'partial', LOCAL_CI_COMPONENTS:'config,frontend'})
    runs.push(second, mixed)
    for (const result of await Promise.all([first.done, second.done])) assert.equal(result.code, 0, result.output)
    assert.equal(readFileSync(log,'utf8'), 'first-start\nfirst-end\nsecond-start\nsecond-end\n')
    assert.equal(existsSync(mixedMarker), false, 'business checks cannot use the short queue')
    writeFileSync(release,'1')
    for (const result of await Promise.all([heavy.done, mixed.done])) assert.equal(result.code, 0, result.output)
    assert.equal(existsSync(join(root, `xiangyang-ci-${process.getuid()}-config.lock`)), false)
  } finally {
    for (const run of runs) if (run.child.exitCode === null) run.child.kill('SIGTERM')
    await Promise.all(runs.map(run => run.done))
    rmSync(root, {recursive:true, force:true})
  }
})

// Build-only work must not revoke a previously earned test certificate.
test('failed and cancelled builds preserve existing CI proof files', async () => {
  for (const cancel of [false, true]) {
    const root = mkdtempSync(join(tmpdir(), 'ci-build-proof-'))
    try {
      execFileSync('git', ['init', '-q'], { cwd: root })
      execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture'], { cwd: root })
      mkdirSync(join(root, 'scripts'), { recursive: true })
      mkdirSync(join(root, '.runtime/local-ci'), { recursive: true })
      for (const file of ['success', 'scope', 'coverage.json']) writeFileSync(join(root, '.runtime/local-ci', file), `existing-${file}`)
      const marker = join(root, 'pid')
      writeFileSync(join(root, 'scripts/local-ci.sh'), cancel
        ? `require('fs').writeFileSync(${JSON.stringify(marker)}, String(process.pid)); setInterval(()=>{},1000)`
        : 'process.exit(7)')
      const running = startCommand(root, process.execPath, ['scripts/local-ci.sh', '--build', 'backend'])
      if (cancel) { await until(() => existsSync(marker)); running.child.kill('SIGTERM') }
      assert.notEqual((await running.done).code, 0)
      for (const file of ['success', 'scope', 'coverage.json']) assert.equal(readFileSync(join(root, '.runtime/local-ci', file), 'utf8'), `existing-${file}`)
    } finally { rmSync(root, { recursive: true, force: true }) }
  }
})

test('dirty configuration diagnostic does not wait for a business check of its base commit', { timeout: 10000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-dirty-diagnostic-'))
  const other = `${root}-other`
  const runs = []
  try {
    execFileSync('git', ['init', '-q'], { cwd: root })
    mkdirSync(join(root, 'scripts'))
    writeFileSync(join(root, 'scripts/local-ci.sh'), `const fs=require('fs');fs.writeFileSync(process.env.TEST_MARKER,'1');if(process.env.TEST_HOLD==='1'){const t=setInterval(()=>{if(fs.existsSync(process.env.TEST_RELEASE))clearInterval(t)},20)}\n`)
    execFileSync('git', ['add', '.'], { cwd: root })
    execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture'], { cwd: root })
    execFileSync('git', ['worktree', 'add', '--detach', other, 'HEAD'], { cwd: root, stdio: 'pipe' })
    writeFileSync(join(other, 'dirty.txt'), 'uncommitted')
    const heavyMarker = join(root, 'heavy'), diagnosticMarker = join(root, 'diagnostic'), release = join(root, 'release')
    const heavy = startCommand(root, process.execPath, ['scripts/local-ci.sh', '--build', 'frontend'], root, { TEST_MARKER: heavyMarker, TEST_HOLD: '1', TEST_RELEASE: release })
    runs.push(heavy)
    await until(() => existsSync(heavyMarker))
    const diagnostic = startCommand(root, process.execPath, ['scripts/local-ci.sh', '--check', 'config'], other, { LOCAL_CI_SCOPE: 'config', LOCAL_CI_COMPONENTS: 'config', TEST_MARKER: diagnosticMarker })
    runs.push(diagnostic)
    await until(() => existsSync(diagnosticMarker))
    assert.equal((await diagnostic.done).code, 0)
    writeFileSync(release, '1')
    assert.equal((await heavy.done).code, 0)
  } finally {
    for (const run of runs) if (run.child.exitCode === null) run.child.kill('SIGTERM')
    await Promise.all(runs.map(run => run.done))
    rmSync(other, { recursive: true, force: true })
    rmSync(root, { recursive: true, force: true })
  }
})

test('same-tree merge waits for the source commit lock before checking or recording reuse', { timeout: 15000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-tree-source-lock-')), source = `${root}-source`
  const runs = []
  const git = (...args) => execFileSync('git', args, { cwd:root, encoding:'utf8', stdio:['ignore','pipe','pipe'] }).trim()
  try {
    git('init', '-q'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid')
    mkdirSync(join(root, 'scripts'))
    writeFileSync(join(root, 'scripts/local-ci.sh'), `const fs=require('fs');fs.writeFileSync(process.env.TEST_MARKER,'1');if(process.env.TEST_HOLD==='1'){const t=setInterval(()=>{if(fs.existsSync(process.env.TEST_RELEASE))clearInterval(t)},20)}\n`)
    writeFileSync(join(root, 'scripts/local-ci-proof.mjs'), 'process.exit(0)\n')
    git('add', '.'); git('commit', '-qm', 'base')
    const base=git('rev-parse','HEAD')
    git('checkout','-qb','feature'); writeFileSync(join(root,'change.txt'),'change'); git('add','.'); git('commit','-qm','feature')
    git('worktree','add','--detach',source,'HEAD')
    git('checkout','-qb','integration-fixture',base); git('merge','--no-ff','feature','-m','merge')
    const held=join(root,'..',`source-held-${process.pid}`), entered=join(root,'..',`target-entered-${process.pid}`), release=join(root,'..',`release-${process.pid}`)
    for(const f of [held,entered,release]) rmSync(f,{force:true})
    const first=startCommand(root,process.execPath,['scripts/local-ci.sh','--check','config'],source,{LOCAL_CI_SCOPE:'config',LOCAL_CI_COMPONENTS:'config',TEST_MARKER:held,TEST_HOLD:'1',TEST_RELEASE:release});runs.push(first)
    await until(()=>existsSync(held))
    const second=startCommand(root,process.execPath,['scripts/local-ci.sh'],root,{LOCAL_CI_SCOPE:'partial',LOCAL_CI_COMPONENTS:'backend-student-learning',TEST_MARKER:entered});runs.push(second)
    await delay(400); assert.equal(existsSync(entered),false,'target must wait for source proof lock')
    writeFileSync(release,'1')
    for(const run of runs) assert.equal((await run.done).code,0)
    assert.equal(existsSync(entered),true)
    for(const f of [held,entered,release]) rmSync(f,{force:true})
  } finally {
    for(const run of runs) if(run.child.exitCode===null) run.child.kill('SIGTERM')
    await Promise.all(runs.map(run=>run.done)); rmSync(source,{recursive:true,force:true}); rmSync(root,{recursive:true,force:true})
  }
})

test('cancellation gives the owned isolated postgres runner time to stop its cluster', {timeout:25000}, async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-postgres-cancel-'))
  let running
  try {
    const bin = join(root, 'bin'), ready = join(root, 'createdb-ready'), stopped = join(root, 'stopped')
    mkdirSync(bin)
    writeFileSync(join(bin, 'initdb'), '#!/bin/sh\nmkdir -p "$2"\n', {mode:0o755})
    writeFileSync(join(bin, 'pg_ctl'), '#!/bin/sh\ncase "$*" in *start*) touch "$2/postmaster.pid" ;; *stop*) sleep 3; echo stopped > "$CI_FAKE_STOPPED" ;; esac\n', {mode:0o755})
    writeFileSync(join(bin, 'createdb'), '#!/bin/sh\necho ready > "$CI_FAKE_READY"\nsleep 30\n', {mode:0o755})
    const script = fileURLToPath(new URL('../../backend/scripts/test-with-isolated-postgres.sh', import.meta.url))
    running = startCommand(root, 'bash', ['-c', 'bash "$1" --ci & wait', 'fixture', script], root, {PATH:`${bin}:${process.env.PATH}`,CI_FAKE_READY:ready,CI_FAKE_STOPPED:stopped})
    await until(() => existsSync(ready) || running.child.exitCode !== null, 300)
    if (!existsSync(ready)) assert.fail(`isolated PostgreSQL fixture exited before readiness: ${(await running.done).output}`)
    await delay(2500) // Cancellation can arrive midway between timer ticks.
    running.child.kill('SIGTERM')
    const result = await running.done
    assert.notEqual(result.code, 0, result.output)
    assert.equal(existsSync(stopped), true, 'the owned temporary cluster is stopped on cancellation')
  } finally {
    if (running && running.child.exitCode === null) running.child.kill('SIGTERM')
    if (running) await running.done
    rmSync(root, { recursive: true, force: true })
  }
})

test('new head cancels only that PR diagnostic and preserves its previous proof', { timeout: 25000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-pr-serial-'))
  let old
  try {
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
    git('init', '-q')
    mkdirSync(join(root, 'scripts'))
    mkdirSync(join(root, '.runtime/local-ci'), { recursive: true })
    mkdirSync(join(root, '.runtime/bin'))
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    writeFileSync(join(root, 'scripts/local-ci.sh'), `
const fs = require('node:fs')
fs.writeFileSync(process.env.FIXTURE_MARKER, String(process.pid))
if (process.env.FIXTURE_HOLD === '1') setInterval(() => {}, 500)
`)
    git('add', '.')
    git('-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture')
    const sha = git('rev-parse', 'HEAD')
    const change = pr => join(root, '.runtime', 'head-' + pr)
    const committed = join(root, '.runtime/local-ci/success')
    for (const pr of ['111', '222']) writeFileSync(change(pr), sha)
    writeFileSync(committed, sha)
    writeFileSync(join(root, '.runtime/bin/gh'), `#!/bin/bash
head=$(cat "$FIXTURE_RUNTIME/head-$3")
printf '{"headRefOid":"%s","state":"OPEN","baseRefName":"main","isCrossRepository":false}' "$head"
`, { mode: 0o755 })
    function diagnostic(pr, hold) {
      const marker = join(root, '.runtime', 'started-' + pr)
      const run = startCommand(join(root, '.runtime'), process.execPath, ['scripts/local-ci.sh', '--check', 'backend'], root, {
        PATH: `${root}/.runtime/bin:${process.env.PATH}`, LOCAL_CI_SCOPE: 'backend', LOCAL_CI_COMPONENTS: 'backend',
        LOCAL_CI_PR: pr, FIXTURE_RUNTIME: join(root, '.runtime'), FIXTURE_MARKER: marker, FIXTURE_HOLD: hold ? '1' : '0',
      })
      return { ...run, marker }
    }
    old = diagnostic('111', true)
    await until(() => existsSync(old.marker))
    const other = diagnostic('222', false)
    writeFileSync(change('111'), 'f'.repeat(40))
    const skipped = await diagnostic('111', false).done
    assert.equal(skipped.code, 75, skipped.output)
    assert.match(skipped.output, /已跳过 PR #111/)
    assert.equal(existsSync(other.marker), false)
    const cancelled = await old.done
    assert.equal(cancelled.code, 75, cancelled.output)
    assert.match(cancelled.output, /已取消 PR #111/)
    assertGone(Number(readFileSync(old.marker, 'utf8')))
    const completed = await other.done
    assert.equal(completed.code, 0, completed.output)
    assert.equal(existsSync(other.marker), true)
    assert.equal(readFileSync(committed, 'utf8'), sha)
  } finally {
    if (old?.child.exitCode === null) old.child.kill('SIGTERM')
    rmSync(root, { recursive: true, force: true })
  }
})
