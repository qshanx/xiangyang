// Share completed CI evidence across worktrees; never infer success from progress logs.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { hostname, release } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const scopes = new Set(['full', 'partial', 'docs', 'config', 'frontend', 'backend', 'ocr', 'gateway', 'coach-prompts', 'read-aloud', 'backend-textbook', 'backend-student-learning', 'frontend-student-learning'])
const componentScopes = new Set([...scopes].filter(scope => !['full', 'partial', 'docs'].includes(scope)))
const environment = () => [process.version, process.platform, process.arch, hostname(), release()].join('|')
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
function fromStamp(root) {
  try {
    const [sha, node] = readFileSync(join(root, '.runtime/local-ci/success'), 'utf8').trim().split(/\s+/)
    const scope = readFileSync(join(root, '.runtime/local-ci/scope'), 'utf8').trim()
    if (!/^[a-f0-9]{40}$/.test(sha) || node !== process.version || !scopes.has(scope)) return null
    const tree = git('rev-parse', `${sha}^{tree}`)
    const coverage = read(join(root, '.runtime/local-ci/coverage.json'))
    if (coverage && (coverage.sha !== sha || coverage.tree !== tree || coverage.node !== node || coverage.scope !== scope)) return null
    // Legacy partial stamps do not establish which components were tested.
    if (scope !== 'full' && (!coverage?.base || !Array.isArray(coverage.components))) return null
    return { sha, tree, scope, components: coverage?.components || ['full'], base: coverage?.base,
      environment: environment(), state: 'success', source: root }
  } catch { return null }
}
export function localProofs() {
  // Import existing successful gates before a later run removes their single-SHA stamp.
  // A failed/aborted rerun tombstone always takes precedence over an old stamp.
  const roots = git('worktree', 'list', '--porcelain', '-z').split('\0')
    .filter(value => value.startsWith('worktree ')).map(value => value.slice(9))
  for (const root of roots) {
    const proof = fromStamp(root)
    if (proof && !existsSync(location(proof.sha))) save(proof)
  }
  if (!existsSync(directory())) return []
  return readdirSync(directory()).filter(name => /^[a-f0-9]{40}\.json$/.test(name)).flatMap(name => {
    const proof = read(join(directory(), name))
    if (!proof || name !== `${proof.sha}.json` || proof.state !== 'success' || proof.environment !== environment() || !scopes.has(proof.scope)) return []
    if (proof.scope !== 'full' && (!proof.base || !Array.isArray(proof.components))) return []
    try { return git('rev-parse', `${proof.sha}^{tree}`) === proof.tree ? [proof] : [] } catch { return [] }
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
  const scope = process.env.LOCAL_CI_SCOPE || 'full'
  save({ sha, state: 'revoked', scope,
    components: scope === 'partial' ? partialComponents(process.env.LOCAL_CI_COMPONENTS) : [scope],
    environment: environment() })
}
export function revokedComponents() {
  const proof = read(location(git('rev-parse', 'HEAD')))
  return proof?.state === 'revoked' && proof.environment === environment()
    ? failedComponents(proof.scope, proof.components)
    : null
}
export function record() {
  const proof = fromStamp(process.cwd())
  // Dirty diagnostic runs have no certificate. Only the completed supervisor records.
  if (!proof) return
  if (proof.sha !== git('rev-parse', 'HEAD') || git('status', '--porcelain', '--untracked-files=normal')) throw Error('工作区变化，拒绝保存 CI 基线')
  save(proof)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const actions = { record, revoke }
  if (!actions[process.argv[2]]) throw Error('Use record or revoke')
  actions[process.argv[2]]()
}
