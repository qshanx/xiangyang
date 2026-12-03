// Share completed CI evidence across worktrees; never infer success from progress logs.
import { execFileSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { release } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { moduleComponents, normalizeComponents } from './local-ci-modules.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const scopes = new Set(['full', 'partial', 'docs', 'config', 'frontend', 'backend', 'ocr', 'gateway', 'coach-prompts', 'read-aloud', 'frontend-browser-files', ...moduleComponents])
const componentScopes = new Set([...scopes].filter(scope => !['full', 'partial', 'docs'].includes(scope)))
export const desktopModeDeclared = () => process.env.LOCAL_CI_DESKTOP_ONLY === '1'
export function desktopProofMode(scope, checks) {
  if (checks !== undefined && (!Array.isArray(checks) || checks.some(check => typeof check !== 'string'))) return 'invalid'
  const desktop = checks?.includes('desktop-only') || false, excluded = checks?.includes('mobile-not-run') || false
  if (desktop !== excluded || desktop && scope !== 'partial') return 'invalid'
  return desktop ? 'desktop-only' : 'standard'
}
function allowedProofMode(scope, checks) {
  const mode = desktopProofMode(scope, checks)
  return mode !== 'invalid' && (mode !== 'desktop-only' || desktopModeDeclared())
}
// Git proof records are shared by every worktree.  Checking each record with a
// subprocess makes planning grow linearly forever, while skipping an older
// valid receipt only asks the normal fallback gate to run again.  Keep the
// recent candidates bounded and retain the safe fallback for everything else.
const MAX_RECENT_PROOFS = 8
let machineIdentity
export function hostIdentity() {
  if (machineIdentity) return machineIdentity
  let value
  try {
    if (process.platform === 'darwin') {
      const data = execFileSync('/usr/sbin/ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], {
        encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'],
      })
      value = data.match(/"IOPlatformUUID"\s*=\s*"([0-9a-f-]+)"/i)?.[1]?.replaceAll('-', '')
    } else if (process.platform === 'linux') value = readFileSync('/etc/machine-id', 'utf8').trim()
    if (!/^[0-9a-f]{32}$/i.test(value || '') || /^0+$/.test(value)) throw new Error('invalid identity')
  } catch { throw new Error('无法取得稳定本机标识，拒绝复用本地证明。') }
  machineIdentity = 'host-v1:' + createHmac('sha256', 'xiangyang-local-ci-host-v1')
    .update(`${process.platform}\0${value.toLowerCase()}`).digest('hex')
  return machineIdentity
}
export const proofEnvironment = () => ['v3', process.version, process.platform, process.arch, hostIdentity(), release()].join('|')
const directory = () => join(resolve(git('rev-parse', '--git-common-dir')), 'local-ci-proofs')
const location = sha => join(directory(), `${sha}.json`)
function read(path) { try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return null } }
function save(proof) {
  mkdirSync(directory(), { recursive: true })
  const target = location(proof.sha)
  const temporary = `${target}.${process.pid}.tmp`
  writeFileSync(temporary, JSON.stringify(proof))
  renameSync(temporary, target)
}
function localCommitTrees() {
  const entries = git('log', '--all', '--max-count=5000', '--format=%H %T').split('\n').filter(Boolean)
  return new Map(entries.map(entry => {
    const [sha, tree] = entry.split(' ')
    return [sha, tree]
  }))
}
function validReuse(proof, requireIdle = false) {
  if (!proof?.reusedFrom) return true
  // A desktop-only run cannot be promoted as an equivalent full-tree proof.
  if (desktopProofMode(proof.scope, proof.checks) !== 'standard') return false
  if (requireIdle && existsSync(join(resolve(git('rev-parse', '--git-common-dir')), `local-ci-run-${proof.reusedFrom}.lock`))) return false
  const source = read(location(proof.reusedFrom))
  return !!source && desktopProofMode(source.scope, source.checks) === 'standard' && source.state === 'success' && !source.reusedFrom && source.sha === proof.reusedFrom
    && source.tree === proof.tree && source.environment === proof.environment
    && source.reuseContext === proof.reuseContext && /^[a-f0-9]{64}$/.test(proof.reuseContext || '')
}
function fromStamp(root, trees = localCommitTrees(), requireIdle = false) {
  try {
    const [sha, node] = readFileSync(join(root, '.runtime/local-ci/success'), 'utf8').trim().split(/\s+/)
    const scope = readFileSync(join(root, '.runtime/local-ci/scope'), 'utf8').trim()
    if (!/^[a-f0-9]{40}$/.test(sha) || node !== process.version || !scopes.has(scope)) return null
    const tree = trees.get(sha)
    if (!tree) return null
    const coverage = read(join(root, '.runtime/local-ci/coverage.json'))
    if (!coverage || coverage.sha !== sha || coverage.tree !== tree || coverage.node !== node
      || coverage.scope !== scope || !Array.isArray(coverage.components) || coverage.environment !== proofEnvironment()) return null
    if (!allowedProofMode(scope, coverage.checks)) return null
    // Legacy partial stamps do not establish which components were tested.
    if (scope !== 'full' && (!coverage?.base || !Array.isArray(coverage.components))) return null
    const proof = { sha, tree, scope, components: coverage?.components || ['full'], base: coverage?.base,
      environment: proofEnvironment(), state: 'success', source: root, checks: coverage?.checks, browserFiles: coverage?.browserFiles, reuseContext: coverage?.reuseContext, reusedFrom: coverage?.reusedFrom }
    return validReuse(proof, requireIdle) ? proof : null
  } catch { return null }
}
export function localProofs() {
  // Import existing successful gates before a later run removes their single-SHA stamp.
  // A failed/aborted rerun tombstone always takes precedence over an old stamp.
  const trees = localCommitTrees()
  const proofDirectory = directory()
  const roots = git('worktree', 'list', '--porcelain', '-z').split('\0')
    .filter(value => value.startsWith('worktree ')).map(value => value.slice(9))
  for (const root of roots) {
    const proof = fromStamp(root, trees, true)
    if (!proof) continue
    mkdirSync(proofDirectory, { recursive: true })
    // Planning runs outside the CI queue. Import only if absent atomically,
    // never replace a tombstone written between an existence check and save.
    try { writeFileSync(join(proofDirectory, `${proof.sha}.json`), JSON.stringify(proof), { flag: 'wx' }) }
    catch (error) { if (error.code !== 'EEXIST') throw error }
  }
  if (!existsSync(proofDirectory)) return []
  // Some historical receipts refer to commits that have been pruned locally.
  // Asking Git to resolve those SHA values can trigger slow promisor-remote
  // lookups. Only validate receipts for commits already reachable from a local
  // ref; any skipped receipt safely falls back to normal CI planning.
  const names = readdirSync(proofDirectory)
    .filter(name => /^[a-f0-9]{40}\.json$/.test(name))
    .filter(name => trees.has(name.slice(0, -'.json'.length)))
    .map(name => ({ name, modifiedAt: statSync(join(proofDirectory, name)).mtimeMs }))
    .sort((left, right) => right.modifiedAt - left.modifiedAt)
    .slice(0, MAX_RECENT_PROOFS)
    .map(entry => entry.name)
  return names.flatMap(name => {
    const proof = read(join(proofDirectory, name))
    if (!proof || name !== `${proof.sha}.json` || proof.state !== 'success' || proof.environment !== proofEnvironment() || !scopes.has(proof.scope) || !allowedProofMode(proof.scope, proof.checks) || !validReuse(proof, true)) return []
    if (proof.scope !== 'full' && (!proof.base || !Array.isArray(proof.components))) return []
    return trees.get(proof.sha) === proof.tree ? [proof] : []
  })
}
export function partialComponents(value) {
  const values = Array.isArray(value) ? value : String(value || '').split(',')
  if (!values.length || values.some(component => !componentScopes.has(component))) return []
  return [...new Set(values)]
}
export function failedComponents(scope, components) {
  if (scope === 'full') return ['full']
  if (scope === 'docs') return []
  if (scope === 'partial') {
    const selected = partialComponents(components)
    // Older tombstones did not record actual components, so their failed
    // coverage cannot safely be narrowed during a later retry.
    return selected.length ? selected : ['full']
  }
  return componentScopes.has(scope) ? [scope] : ['full']
}
export function revoke() {
  const sha = git('rev-parse', 'HEAD')
  let scope = process.env.LOCAL_CI_SCOPE || 'full'
  let components = scope === 'partial' ? partialComponents(process.env.LOCAL_CI_COMPONENTS) : [scope]
  const previous = read(location(sha))
  let context, unavailable = false
  try { context = proofEnvironment() } catch { context = previous?.environment || null; unavailable = true }
  let source = process.cwd()
  if (previous?.state === 'revoked' && (previous.source !== source || previous.environment !== context)) source = undefined
  if (previous?.state === 'revoked' && (previous.environmentUnavailable || previous.environment === context)) {
    components = normalizeComponents([...failedComponents(previous.scope, previous.components), ...failedComponents(scope, components)])
    scope = components.includes('full') ? 'full' : 'partial'
  }
  save({ sha, state: 'revoked', scope, components, environment: context, source,
    ...(unavailable ? { environmentUnavailable: true } : {}) })
  if (unavailable) throw Error('无法取得稳定本机标识，已撤销旧证明。')
}
function currentRevocation() {
  const proof = read(location(git('rev-parse', 'HEAD')))
  return proof?.state === 'revoked' && (proof.environmentUnavailable || proof.environment === proofEnvironment())
    ? proof : null
}
export function revokedComponents() {
  const proof = currentRevocation()
  return proof ? failedComponents(proof.scope, proof.components) : null
}
export function retryMode() {
  const proof = read(location(git('rev-parse', 'HEAD')))
  if (proof?.state !== 'revoked') return 'none'
  return !proof.environmentUnavailable && proof.source === process.cwd()
    && proof.environment === proofEnvironment()
    && proof.scope === 'partial' && partialComponents(proof.components).length
    ? 'partial' : 'forced'
}
export function record() {
  proofEnvironment() // Identity failures must not silently look like an absent diagnostic stamp.
  const proof = fromStamp(process.cwd())
  // Dirty diagnostic runs have no certificate. Only the completed supervisor records.
  if (!proof) {
    if (existsSync(join(process.cwd(), '.runtime/local-ci/success'))) throw Error('成功凭据缺少有效的本机环境或覆盖元数据。')
    return
  }
  if (proof.sha !== git('rev-parse', 'HEAD') || git('status', '--porcelain', '--untracked-files=normal')) throw Error('工作区变化，拒绝保存 CI 基线')
  save(proof)
}
export function verifyCurrentProof() {
  const sha = git('rev-parse', 'HEAD'), proof = read(location(sha))
  let context
  try { context = proofEnvironment() } catch (error) {
    if (proof?.state === 'success') save({ ...proof, state: 'revoked', environmentUnavailable: true })
    throw error
  }
  if (!proof || proof.state !== 'success' || proof.environmentUnavailable || proof.sha !== sha
    || proof.tree !== git('rev-parse', 'HEAD^{tree}') || proof.environment !== context) {
    throw Error('共享成功凭据与当前本机、提交或代码树不一致。')
  }
  if (!allowedProofMode(proof.scope, proof.checks)) throw Error('桌面 CI 证明仅能用于明确声明的桌面模式，不能替代全量或未声明范围。')
  if (!validReuse(proof)) throw Error('原始 CI 证明已撤销或变化，复用证明失效。')
  return proof
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const actions = { record, revoke }
  if (!actions[process.argv[2]]) throw Error('Use record or revoke')
  actions[process.argv[2]]()
}
