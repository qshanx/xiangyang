// Reuse only unchanged, fully recorded CI for a narrowly scoped exact-tree merge.
import { createHmac, randomBytes } from 'node:crypto'
import { accessSync, constants, existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync, writeFileSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { delimiter, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { proofEnvironment } from './local-ci-proof.mjs'
import { changes } from './local-ci-plan.mjs'
import { componentCovers } from './local-ci-modules.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore','pipe','pipe'] }).trim()
const read = file => JSON.parse(readFileSync(file, 'utf8'))
const transient = new Set(['_', 'OLDPWD', 'SHLVL', 'CODEX_TOOL_CALL_ID', 'LOCAL_CI_SERIALIZED', 'LOCAL_CI_SCOPE', 'LOCAL_CI_COMPONENTS', 'LOCAL_CI_REPORT', 'LOCAL_CI_FORCE_RUN', 'LOCAL_CI_TREE_REUSE_CONTEXT', 'LOCAL_CI_TEST_FILES', 'LOCAL_CI_BUSINESS_MODULE', 'LOCAL_CI_MODULE_COMPONENTS'])
const forbidden = /^(?:BASH_ENV|ENV|NODE_OPTIONS|NODE_PATH|NODE_EXTRA_CA_CERTS|PYTHONPATH|PYTHONHOME|TS_NODE_.*|LD_PRELOAD|DYLD_INSERT_LIBRARIES|GIT_CONFIG_(?:GLOBAL|SYSTEM|COUNT|PARAMETERS|KEY_\d+|VALUE_\d+)|NPM_CONFIG_.*|npm_config_.*)$/
const allowedPaths = new Set(['CODEX_APP_RUNTIME_CLI_PATH','CODEX_APP_TOOLS_PIPE_PATH','CODEX_MCP_NODE_PATH','CODEX_TECTONIC_PATH'])

export function runtimeContext(root = process.cwd(), env = process.env, kind = 'backend') {
  if (!['backend', 'config'].includes(kind)) throw Error('unknown reuse context')
  root = realpathSync(root)
  // Never inspect private local data or external fixture/config file contents.
  for (const dir of ['.', 'backend', 'frontend']) {
    const folder = join(root, dir)
    if (existsSync(folder) && readdirSync(folder).some(n => /^\.env(?:\.|$)/.test(n) && !/\.(?:example|sample)$/.test(n))) throw Error('local environment file present')
  }
  if (existsSync(join(root, 'backend/reports'))) throw Error('external backend evidence present')
  for (const [name, value] of Object.entries(env)) {
    if (!value || transient.has(name) || allowedPaths.has(name) || (name === 'DATABASE_URL' && value === 'postgresql://codex@127.0.0.1:1/local_ci_unavailable')) continue
    if (forbidden.test(name) || name === 'CORE_CI_ARTIFACTS'
      || /(?:_ACCEPTANCE|_REAL_SERVICE|_DATABASE_URL|_FILE|_PATH|_DIR|_ROOT|_SCRIPT|_URL|_BASE|_IMAGE|_API_KEY|_SECRET)$/.test(name)) throw Error('external input override present')
  }
  // Git include files can change without changing the main config metadata.
  const included = spawnSync('git', ['config', '--global', '--includes', '--name-only', '--get-regexp', '^include'], { stdio: 'ignore', env })
  const noGlobalConfig = !existsSync(join(env.HOME || '', '.gitconfig')) && !existsSync(join(env.HOME || '', '.config/git/config'))
  if (included.error || (included.status !== 1 && !(included.status === 128 && noGlobalConfig))) throw Error('external Git include present')
  const localIncludes = spawnSync('git', ['config', '--local', '--includes', '--name-only', '--get-regexp', '^include'], { cwd: root, stdio: 'ignore', env })
  if (localIncludes.error || localIncludes.status !== 1) throw Error('local Git include present')
  const keyPath = join(root, '.runtime/local-ci/tree-reuse-hmac-key')
  try { writeFileSync(keyPath, randomBytes(32), { flag: 'wx', mode: 0o600 }) }
  catch (error) { if (error.code !== 'EEXIST') throw error }
  const key = readFileSync(keyPath)
  if (key.length !== 32) throw Error('invalid reuse key')
  const hash = createHmac('sha256', key)
  const add = value => hash.update(JSON.stringify(value) + '\n')
  add(['v1', root, proofEnvironment()])
  if (kind === 'config') add(['kind', kind])
  add(Object.entries(env).filter(([name]) => !transient.has(name)).sort(([a], [b]) => a.localeCompare(b)))
  for (const name of ['node', 'npm', 'git', 'pg_ctl', 'initdb', 'createdb', 'psql']) {
    const file = (env.PATH || '').split(delimiter).map(dir => resolve(dir, name)).find(p => { try { accessSync(p, constants.X_OK); return lstatSync(realpathSync(p)).isFile() } catch { return false } })
    if (!file) throw Error('required tool missing')
    const real = realpathSync(file), st = lstatSync(real, { bigint: true })
    add(['tool', name, real, String(st.ino), String(st.size), String(st.mtimeNs), String(st.ctimeNs)])
  }
  const common = resolve(root, git('rev-parse', '--git-common-dir')), gitDir = resolve(root, git('rev-parse', '--git-dir'))
  for (const file of [join(env.HOME || '', '.npmrc'), join(env.HOME || '', '.gitconfig'), join(env.HOME || '', '.config/git/config'), join(env.HOME || '', '.config/git/attributes'), '/etc/gitconfig', '/etc/npmrc', join(common, 'config'), join(gitDir, 'config.worktree'), join(common, 'info/attributes')]) {
    if (!existsSync(file)) { add(['config', file, 'absent']); continue }
    const st = lstatSync(file, { bigint: true })
    if (!st.isFile() || st.isSymbolicLink()) throw Error('external config is not a regular file')
    add(['config', file, String(st.ino), String(st.size), String(st.mtimeNs), String(st.ctimeNs)])
  }
  function walk(relative) {
    const full = join(root, relative), st = lstatSync(full, { bigint: true })
    add([relative, String(st.mode), String(st.ino), String(st.size), String(st.mtimeNs), String(st.ctimeNs)])
    if (st.isSymbolicLink()) {
      const target = realpathSync(full)
      if (!target.startsWith(root + '/')) throw Error('external dependency link')
      add(['link', readlinkSync(full), target]); return
    }
    if (st.isDirectory()) for (const name of readdirSync(full).sort()) walk(`${relative}/${name}`)
    else if (!st.isFile()) throw Error('unsupported dependency file')
  }
  for (const dir of ['backend/node_modules', 'frontend/node_modules']) {
    if (!existsSync(join(root, dir, '.package-lock.json'))) {
      if (kind !== 'config' || existsSync(join(root, dir))) throw Error('locked dependencies missing')
      add(['dependencies', dir, 'absent']); continue
    }
    walk(dir)
  }
  return hash.digest('hex')
}

export function promote(root = process.cwd(), env = process.env) {
  root = realpathSync(root)
  if (git('status', '--porcelain', '--untracked-files=normal')) return false
  let parents
  try { parents = git('rev-list', '--parents', '-n', '1', 'HEAD').split(' ') } catch { return false }
  if (parents.length !== 3) return false
  const [sha, first, source] = parents, tree = git('rev-parse', 'HEAD^{tree}')
  if (git('rev-parse', `${source}^{tree}`) !== tree) return false
  try { execFileSync('git', ['merge-base', '--is-ancestor', first, source], { stdio: 'ignore' }) } catch { return false }
  const common = resolve(git('rev-parse', '--git-common-dir')), path = join(common, 'local-ci-proofs')
  let proof, coverage, stamp, scope
  try {
    if (existsSync(join(path, `${sha}.json`))) return false // Never override an existing success or failure.
    proof = read(join(path, `${source}.json`))
    coverage = read(join(root, '.runtime/local-ci/coverage.json'))
    stamp = readFileSync(join(root, '.runtime/local-ci/success'), 'utf8').trim()
    scope = readFileSync(join(root, '.runtime/local-ci/scope'), 'utf8').trim()
  } catch { return false }
  const backend = JSON.stringify(proof.components) === JSON.stringify(['backend-student-learning'])
  const config = JSON.stringify(proof.components) === JSON.stringify(['config']) && JSON.stringify(proof.checks) === JSON.stringify(['release-flow']) && JSON.stringify(coverage.checks) === JSON.stringify(proof.checks)
  if (proof.state !== 'success' || proof.sha !== source || proof.tree !== tree || proof.source !== root
      || proof.environment !== proofEnvironment() || proof.scope !== 'partial' || proof.reusedFrom
      || (!backend && !config)
      || !/^[a-f0-9]{64}$/.test(proof.reuseContext || '') || coverage.reuseContext !== proof.reuseContext
      || coverage.sha !== source || coverage.tree !== tree || coverage.base !== proof.base
      || coverage.node !== process.version || coverage.scope !== proof.scope || coverage.environment !== proof.environment
      || JSON.stringify(coverage.components) !== JSON.stringify(proof.components)
      || scope !== proof.scope || stamp !== `${source} ${process.version}`) return false
  try { execFileSync('git', ['merge-base', '--is-ancestor', proof.base, first], { stdio: 'ignore' }) } catch { return false }
  const required = changes(proof.base, 'tree-reuse')
  if (required.blocked || (config && !required.releaseFlow) || required.components.some(component => component !== 'docs' && !proof.components.some(selected => componentCovers(selected, component)))) return false
  if (runtimeContext(root, env, config ? 'config' : 'backend') !== proof.reuseContext) return false
  writeFileSync(join(root, '.runtime/local-ci/coverage.json'), JSON.stringify({ ...coverage, sha, tree, reusedFrom: source }))
  writeFileSync(join(root, '.runtime/local-ci/scope'), `${scope}\n`)
  writeFileSync(join(root, '.runtime/local-ci/success'), `${sha} ${process.version}\n`)
  console.log(`复用相同代码树的 CI 检查：${source} → ${sha}；范围不扩大。`)
  return true
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv[2] === 'fingerprint') console.log(runtimeContext(process.cwd(), process.env, process.argv[3] || 'backend'))
    else if (process.argv[2] === 'promote') process.exitCode = promote() ? 0 : 1
    else throw Error('Use fingerprint or promote')
  } catch { process.exitCode = 1 } // Fallback to normal checks without exposing environment values.
}
