// One business CI and one configuration-only CI at a time per user.
// Same-commit runs also serialize across lanes so a later failure wins.
// Per-worktree locking in local-ci.sh still prevents overlapping installations.
import { mkdirSync, writeFileSync, rmSync, readFileSync, realpathSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawn, execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'

const verifyOnly = process.argv[3] === 'scripts/local-ci.sh' && process.argv.includes('--verify')
const scope = process.env.LOCAL_CI_SCOPE || 'full'
const components = (process.env.LOCAL_CI_COMPONENTS || scope).split(',')
const configurationOnly = ['config', 'docs', 'partial', 'pr-entry', 'ci-queue', 'release-cache', 'release-flow', 'tree-reuse'].includes(scope)
  && components.every(component => ['config', 'docs', 'pr-entry', 'ci-queue', 'release-cache', 'release-flow', 'tree-reuse'].includes(component))
const desktopSmoke = scope === 'desktop-smoke' && components.length === 1 && components[0] === 'desktop-smoke'
const frontendBuildOnly = process.argv[3] === 'scripts/local-ci.sh' && process.argv[4] === '--build' && process.argv[5] === 'frontend' && process.argv.length === 6
const releasePreparation = scope === 'release-prepare' && process.argv[3] === 'scripts/prepare-release-ci.sh'
// local-release builds an already verified commit in its own checkout. No
// tests, database, staging service or other worktree's dependencies run here.
const cacheRoot = process.env.LOCAL_CI_BUILD_CACHE_ROOT
const releaseBuild = process.argv[2] === 'bash' && process.argv[3] === 'scripts/local-ci.sh' && process.argv[4] === '--build'
  && ['backend', 'frontend'].includes(process.argv[5]) && process.argv.length === 6
  && process.cwd().endsWith('/.runtime/local-release/source')
  && existsSync(resolve('../lock')) && cacheRoot?.endsWith('/.runtime/build-cache') && existsSync(resolve(cacheRoot, '..'))
  && realpathSync(resolve(cacheRoot, '..')) === resolve(process.cwd(), '../..')
const lane = releasePreparation ? '-release-prepare' : releaseBuild ? '-release-build' : configurationOnly ? '-config' : desktopSmoke ? '-desktop' : frontendBuildOnly ? '-frontend-build' : ''
const lock = join(tmpdir(), `xiangyang-ci-${process.getuid()}${lane}.lock`)
let child
let ownsLock = false
const heldLocks = []
let lockedHead = null
let stopping = false
let forceTimer
let childReaped = false
let diagnosticHead = null
let dirtyDiagnostic = false
let obsolete = false
let prMonitor
let monitorBusy = false
let monitorActive = false

const pr = process.env.LOCAL_CI_PR || ''
const get = promisify(execFile)
async function readPrHead() {
  const { stdout } = await get('gh', ['pr', 'view', pr, '--repo', 'qshanx/xiangyang',
    '--json', 'headRefOid,state,baseRefName,isCrossRepository'], { timeout: 5000, maxBuffer: 8192 })
  const metadata = JSON.parse(stdout)
  if (metadata.state !== 'OPEN' || metadata.baseRefName !== 'main' || metadata.isCrossRepository !== false
    || !/^[a-f0-9]{40}$/.test(metadata.headRefOid || '')) {
    throw Error(`PR #${pr} 不是本仓库指向 main 的开放 PR`)
  }
  return metadata.headRefOid
}
let selectedPrHead
async function checkIfSuperseded() {
  try {
    const remoteHead = await readPrHead()
    if (monitorActive && !stopping && remoteHead !== selectedPrHead) {
      obsolete = true
      console.log(`已取消 PR #${pr} 的旧版诊断：${selectedPrHead} → ${remoteHead}`)
      stop(75)
    }
  } catch {
    // A transient lookup failure is no evidence that a newer head exists.
  }
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const alive = pid => {
  try { process.kill(pid, 0); return true } catch (error) {
    if (error.code === 'ESRCH') return false
    // macOS can deny probing an already-reaped process group. Confirm absence
    // from the process table; a real permission failure must still fail closed.
    if (error.code === 'EPERM' && pid < 0) {
      return execFileSync('ps', ['-axo', 'pgid='], { encoding: 'utf8' })
        .trim().split(/\s+/).some(value => Number(value) === -pid)
    }
    throw error
  }
}
const signalGroup = signal => {
  if (!child?.pid) return
  try { process.kill(-child.pid, signal) } catch (error) {
    if (error.code !== 'ESRCH' && !(error.code === 'EPERM' && !alive(-child.pid))) throw error
  }
}
function stop(code) {
  stopping = true
  process.exitCode = code
  signalGroup('SIGTERM')
  if (child?.pid && !forceTimer) forceTimer = setTimeout(() => signalGroup('SIGKILL'), 5000)
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop(signal === 'SIGINT' ? 130 : 143))

async function acquire(lock) {
  let lastNotice = 0
  const started = performance.now()
  while (!stopping) {
    try {
      mkdirSync(lock, { mode: 0o700 })
      ownsLock = true
      heldLocks.push(lock)
      writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, cwd: process.cwd() }))
      if (lastNotice || releaseBuild) console.error(`CI 排队耗时 ${Math.round(performance.now() - started)}ms（${lock}）`)
      break
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      let owner
      try { owner = JSON.parse(readFileSync(join(lock, 'owner.json'), 'utf8')) } catch {}
      if (owner && !alive(owner.pid)) throw Error(`CI 锁拥有者已退出；请先检查残留测试进程再清理 ${lock}`)
      if (Date.now() - lastNotice > 15000) {
        console.log(`等待本机其他 CI 结束：${owner?.cwd || lock}`)
        lastNotice = Date.now()
      }
      await delay(250)
    }
  }
}
try {
  if (pr) {
    if (!/^[1-9][0-9]*$/.test(pr) || process.argv[3] !== 'scripts/local-ci.sh'
      || !['--check', '--check-browser-file'].includes(process.argv[4])
      || git('status', '--porcelain', '--untracked-files=normal')) {
      throw Error('PR 诊断要求使用干净的 PR 提交，只能绑定到单组件或单浏览器文件')
    }
    selectedPrHead = git('rev-parse', 'HEAD')
    const remoteHead = await readPrHead()
    if (remoteHead !== selectedPrHead) {
      console.log(`已跳过 PR #${pr} 的旧版诊断：${selectedPrHead} → ${remoteHead}`)
      stop(75)
    } else {
      monitorActive = true
      prMonitor = setInterval(async () => {
        if (monitorBusy || stopping) return
        monitorBusy = true
        try { await checkIfSuperseded() } finally { monitorBusy = false }
      }, 15000).unref()
    }
  }
  if (!stopping && !verifyOnly) await acquire(lock)
  if (!stopping && process.argv[3] === 'scripts/local-ci.sh') {
    lockedHead = git('rev-parse', 'HEAD')
    // Dirty diagnostics cannot sign or revoke the clean base commit.
    dirtyDiagnostic = (process.argv.includes('--check') || process.argv.includes('--check-browser-file')) && !!git('status', '--porcelain', '--untracked-files=normal')
    if (!dirtyDiagnostic) await acquire(join(resolve(git('rev-parse', '--git-common-dir')), `local-ci-run-${lockedHead}.lock`))
    // A same-tree merge reuse must also exclude concurrent changes/revocations
    // to the source parent proof until the promoted proof is recorded.
    if (!dirtyDiagnostic && (process.argv.length === 4 || verifyOnly)) {
      let parent
      try {
        const candidate = git('rev-parse', '--verify', 'HEAD^2')
        if (git('rev-parse', `${candidate}^{tree}`) === git('rev-parse', 'HEAD^{tree}')) parent = candidate
      } catch { /* Non-merge commits use ordinary CI. */ }
      if (parent) await acquire(join(resolve(git('rev-parse', '--git-common-dir')), `local-ci-run-${parent}.lock`))
    }
  }
  if (monitorActive && !stopping) await checkIfSuperseded()
  if (!stopping) {
    if (selectedPrHead && (selectedPrHead !== git('rev-parse', 'HEAD') || git('status', '--porcelain', '--untracked-files=normal'))) {
      throw Error('排队期间 PR 工作区已变化')
    }
    if (lockedHead && lockedHead !== git('rev-parse', 'HEAD')) throw Error('排队期间提交变化，请重新运行本地 CI。')
    if (!dirtyDiagnostic && process.argv[3] === 'scripts/local-ci.sh' && (process.argv.includes('--check') || process.argv.includes('--check-browser-file'))
      && !git('status', '--porcelain', '--untracked-files=normal')) diagnosticHead = git('rev-parse', 'HEAD')
    const started = performance.now()
    child = spawn(process.argv[2], process.argv.slice(3), {
      stdio: 'inherit', detached: true,
      env: { ...process.env, LOCAL_CI_PR: '', LOCAL_CI_SERIALIZED: String(process.pid) },
    })
    const result = new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('exit', (code, signal) => resolve(code ?? (signal === 'SIGINT' ? 130 : 143)))
    })
    // Cancel the whole process group, including npm, test workers and browsers.
    const childCode = await result
    if (releaseBuild) console.error(`发布构建执行耗时 ${process.argv[5]} ${Math.round(performance.now() - started)}ms（不含排队）`)
    monitorActive = false
    if (!stopping) process.exitCode = childCode
    // Cancellation already signalled the group; do not kill cleanup it started.
    if (!stopping) signalGroup('SIGTERM')
    for (let i = 0; i < 50 && alive(-child.pid); i++) await delay(100)
    if (alive(-child.pid)) signalGroup('SIGKILL')
    for (let i = 0; i < 30 && alive(-child.pid); i++) await delay(100)
    if (alive(-child.pid)) {
      ownsLock = false // Fail closed: never admit another CI over live descendants.
      throw Error(`CI 子进程未退出，保留锁 ${heldLocks.join(', ')}`)
    }
    childReaped = true
    if (forceTimer) { clearTimeout(forceTimer); forceTimer = undefined }
    if (stopping && process.exitCode === 0) process.exitCode = 143
    if (!process.exitCode && process.argv[3] === 'scripts/local-ci.sh' && !(process.argv.includes('--check') || process.argv.includes('--check-browser-file')) && !process.argv.includes('--build') && !process.argv.includes('--restore-proof') && !verifyOnly) {
      execFileSync(process.execPath, ['scripts/local-ci-proof.mjs', 'record'], { stdio: 'inherit' })
    }
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  monitorActive = false
  clearInterval(prMonitor)
  if (forceTimer) clearTimeout(forceTimer)
  try {
    if (!obsolete && process.exitCode && child?.pid && process.argv[3] === 'scripts/local-ci.sh' && !process.argv.includes('--build') && !process.argv.includes('--restore-proof')) {
      rmSync('.runtime/local-ci/success', { force: true })
      // A clean diagnostic failure/cancellation invalidates earlier HEAD proof.
      // Dirty experiments must not revoke another worktree's clean base commit.
      if (diagnosticHead && diagnosticHead === git('rev-parse', 'HEAD')
        && !git('status', '--porcelain', '--untracked-files=normal')) {
        execFileSync(process.execPath, ['scripts/local-ci-proof.mjs', 'revoke'], { stdio: 'inherit' })
      }
    }
  } finally {
    if (ownsLock && (!child?.pid || childReaped)) {
      for (const held of heldLocks.reverse()) rmSync(held, { recursive: true, force: true })
    }
  }
}
