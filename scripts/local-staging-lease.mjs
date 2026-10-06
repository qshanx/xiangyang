// Per-user staging reservations survive command completion. They never expire into takeover.
import { execFileSync, spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { assertSnapshotRestored, formatIdentity, readSnapshotIdentity, snapshotNeedsRecovery, stagingIdentity } from './local-staging-provenance.mjs'

const defaultRegistry = join(homedir(), '.codex', 'local-staging-leases')
const alive = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code === 'EPERM' } }
export function stagingConfig(root, staging, label, ports, task = process.env.LOCAL_STAGING_OWNER || process.env.CODEX_THREAD_ID || `worktree:${resolve(root)}`, sharedGateway = process.env.LOCAL_STAGING_SHARED_GATEWAY === '1') {
  if (typeof task !== 'string' || !task.trim() || task.length > 240 || /[\r\n\0]/.test(task)) throw new Error('任务身份非法，请使用 --owner issue:编号 或 LOCAL_STAGING_OWNER')
  if (typeof label !== 'string' || !/^[a-zA-Z0-9.-]+$/.test(label)) throw new Error('staging launchd label 非法')
  if (!Array.isArray(ports) || ports.length < 4 || ports.some(port => !/^\d+$/.test(String(port)) || Number(port) < 1024 || Number(port) > 65535) || new Set(ports.map(Number)).size !== ports.length) throw new Error('staging 端口非法或重复')
  return { root: resolve(root), staging: resolve(staging), label, ports: ports.map(Number), task, sharedGateway }
}
const resources = config => [`launchd:${config.label}`, ...(config.sharedGateway ? [] : [`launchd:${config.label}.gateway`]), ...config.ports.map(port => `port:${port}`)].sort()
function probeConfig(lease) {
  const label = lease.resources.find(resource => resource.startsWith('launchd:') && !resource.endsWith('.gateway'))?.slice('launchd:'.length)
  return { label, ports: lease.resources.filter(resource => resource.startsWith('port:')).map(resource => Number(resource.slice('port:'.length))), sharedGateway: !lease.resources.includes(`launchd:${label}.gateway`) }
}
function gatewayOnlyChange(lease, config) {
  const gatewayResources = [`launchd:${config.label}.gateway`, 'port:33107']
  const withoutGateway = values => values.filter(value => !gatewayResources.includes(value))
  if (config.ports.slice(0, 4).includes(33107) || config.ports.slice(4).some(port => port !== 33107)) return false
  if (lease.businessPorts && JSON.stringify(lease.businessPorts) !== JSON.stringify(config.ports.slice(0, 4))) return false
  return JSON.stringify(withoutGateway(lease.resources)) === JSON.stringify(withoutGateway(resources(config)))
}
function frontendOnlyChange(lease, config) {
  const before = lease.businessPorts, after = config.ports.slice(0, 4)
  if (!Array.isArray(before) || before.length !== 4 || before[2] === after[2] || [0, 1, 3].some(index => before[index] !== after[index])) return false
  return JSON.stringify(lease.resources.filter(value => value !== `port:${before[2]}`)) === JSON.stringify(resources(config).filter(value => value !== `port:${after[2]}`))
}
const validSnapshot = value => value && typeof value.snapshot === 'string' && value.snapshot && /^[a-f0-9]{64}$/.test(value.sha256) && Number.isFinite(Date.parse(value.restoredAt))
const recordPath = (registry, config) => join(registry, createHash('sha256').update(JSON.stringify(resources(config))).digest('hex') + '.json')
function writeRecord(path, value) {
  const temporary = `${path}.${randomUUID()}.tmp`
  writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 })
  renameSync(temporary, path)
}
function records(registry) {
  if (!existsSync(registry)) return []
  return readdirSync(registry).filter(name => name.endsWith('.json')).map(name => {
    const path = join(registry, name)
    try {
      const lease = JSON.parse(readFileSync(path, 'utf8'))
      if (lease.schema !== 1 || !Array.isArray(lease.resources) || lease.resources.some(resource => typeof resource !== 'string') || !lease.resources.some(resource => resource.startsWith('launchd:') && !resource.endsWith('.gateway')) || !lease.root || !lease.staging || !lease.state || (lease.state !== 'released' && !lease.task)) throw new Error('schema')
      return { path, lease }
    } catch { throw new Error(`staging 租约记录损坏，保留环境并先核对：${path}`) }
  })
}
export function readOccupancy(config, { registry = defaultRegistry } = {}) {
  const wanted = resources(config)
  const matches = records(registry).filter(({ lease }) => lease.resources.some(value => wanted.includes(value)) || lease.root === config.root)
  if (matches.length > 1) throw new Error('多个 staging 租约发生资源重叠，保留环境并先核对登记')
  return matches[0] || { path: recordPath(registry, config), lease: null }
}
function transaction(registry, operation) {
  mkdirSync(registry, { recursive: true, mode: 0o700 })
  const lock = join(registry, '.transaction')
  try { mkdirSync(lock, { mode: 0o700 }) } catch (error) {
    if (error.code !== 'EEXIST') throw error
    throw new Error(`staging 登记正在被其他命令修改；若命令已退出，先核对再清理锁：${lock}`)
  }
  try { return operation() } finally { rmSync(lock, { recursive: true }) }
}
export function probeResources(config) {
  const active = []
  for (const label of [config.label, ...(config.sharedGateway ? [] : [`${config.label}.gateway`])]) {
    try { execFileSync('launchctl', ['print', `gui/${process.getuid()}/${label}`], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' }); active.push(`launchd:${label}`) } catch (error) {
      if (error.code === 'ENOENT') throw new Error('缺少 launchctl，无法确认 staging 资源归属')
      if (!/Could not find (?:specified )?service/i.test(error.stderr || '')) throw new Error(`无法确认 staging launchd ${label} 状态，保留环境`)
    }
  }
  for (const port of config.ports) {
    try { execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { stdio: 'ignore' }); active.push(`port:${port}`) } catch (error) {
      if (error.code === 'ENOENT') throw new Error('缺少 lsof，无法确认 staging 端口占用')
      if (error.status !== 1) throw new Error(`无法确认 staging 端口 ${port} 状态，保留环境`)
    }
  }
  return active
}
export function beginOperation(config, action, { registry = defaultRegistry, probe = probeResources, claimUnowned = false, inherit = false, rebindFrontend = false } = {}) {
  return transaction(registry, () => {
    const occupancy = readOccupancy(config, { registry }), previous = occupancy.lease
    if (previous && previous.operation && alive(previous.operation.pid)) throw new Error(`持有任务 ${previous.task} 正在执行 ${previous.operation.action}，不能重叠运行`)
    const scopeError = () => new Error(`资源属于任务 ${previous.task || previous.previousTask} 的 ${previous.root}；不能从其他 worktree 抢占或改变业务实例配置`)
    if (previous && (previous.root !== config.root || previous.staging !== config.staging)) throw scopeError()
    if (previous && previous.state !== 'released' && previous.task !== config.task) throw new Error(`资源由任务 ${previous.task} 持有；先由该任务 stop --release 明确释放，禁止抢占`)
    if (previous?.state === 'released' && action !== 'sync' && !inherit) throw new Error('环境已释放且数据库保留；start --inherit 明确继承已记录数据，或由新持有者主动 sync')
    const gatewayChange = previous && JSON.stringify(previous.resources) !== JSON.stringify(resources(config))
    const frontendChange = rebindFrontend && previous?.state === 'released' && previous.previousTask === config.task && action === 'start' && inherit && frontendOnlyChange(previous, config)
    if (rebindFrontend && !frontendChange) throw new Error('前端端口迁移要求原任务已释放的同一实例、start --inherit，且仅改变前端端口')
    if (gatewayChange && !frontendChange && (previous.state !== 'released' || !['start', 'sync'].includes(action) || !gatewayOnlyChange(previous, config))) throw scopeError()
    if (gatewayChange) {
      const current = snapshotIdentity(config)
      if (!validSnapshot(previous.snapshot) || !current || ['snapshot', 'sha256', 'restoredAt'].some(key => current[key] !== previous.snapshot[key])) throw new Error('资源交接要求完整且一致的快照身份，保留原环境')
    }
    const oldConfig = gatewayChange ? probeConfig(previous) : null
    if (oldConfig) oldConfig.ports = [...config.ports.slice(0, 4), ...oldConfig.ports.filter(port => !config.ports.slice(0, 4).includes(port) && !(frontendChange && port === previous.businessPorts[2]))]
    const active = [...new Set([...probe(config), ...(oldConfig ? probe(oldConfig) : [])])]
    if (!previous && active.length && !claimUnowned) throw new Error(`运行环境未归属（${active.join(', ')}）；先 status 核对，再显式 status --claim-unowned 只登记占用`)
    if (action === 'start') assertSnapshotRestored(join(config.staging, 'runtime'))
    if (previous?.state === 'released' && active.some(resource => resource !== `port:${config.ports[0]}`)) throw new Error('已释放环境出现新的应用或 gateway 占用，保留环境并先核对来源')
    if (previous?.state === 'released' && action === 'start' && active.length && !previous.snapshot) throw new Error('继承的运行数据库缺少快照身份；请主动 sync，不能直接 start')
    const token = randomUUID(), now = new Date().toISOString()
    const lease = { ...previous, schema: 1, root: config.root, staging: config.staging, resources: resources(config), businessPorts: config.ports.slice(0, 4), sharedGateway: config.sharedGateway, snapshot: snapshotIdentity(config), task: config.task, acquiredAt: previous && previous.task === config.task ? previous.acquiredAt : now, updatedAt: now, state: 'operating', operation: { token, pid: process.pid, action, startedAt: now } }
    if (frontendChange) lease.frontendTransition = { fromPort: previous.businessPorts[2], toPort: config.ports[2], authorizedBy: 'start --inherit --rebind-frontend', at: now }
    else if (gatewayChange) lease.gatewayTransition = { fromResources: previous.resources, toResources: lease.resources, authorizedBy: action === 'start' ? 'start --inherit' : 'sync', at: now }
    writeRecord(occupancy.path, lease)
    return { token, lease, path: occupancy.path }
  })
}
export function assertOperation(config, action, token, { registry = defaultRegistry } = {}) {
  const { lease } = readOccupancy(config, { registry })
  if (!token || lease?.task !== config.task || lease?.root !== config.root || lease?.staging !== config.staging || JSON.stringify(lease?.resources) !== JSON.stringify(resources(config)) || lease?.operation?.token !== token || lease?.operation?.action !== action || !alive(lease.operation.pid)) throw new Error('staging 占用凭证无效，必须从正常命令入口登记')
}
function snapshotIdentity(config) {
  return readSnapshotIdentity(join(config.staging, 'runtime'))
}
export function finishOperation(config, token, action, code, { registry = defaultRegistry, probe = probeResources, release = false } = {}) {
  return transaction(registry, () => {
    assertOperation(config, action, token, { registry })
    const { lease, path } = readOccupancy(config, { registry }), active = probe(config)
    const value = { ...lease, operation: null, updatedAt: new Date().toISOString(), state: code === 0 ? action === 'claim' ? 'claimed-unverified' : action === 'stop' ? 'stopped' : 'running' : 'failed', lastAction: action, lastExitCode: code, snapshot: snapshotIdentity(config) }
    const recoveryRequired = snapshotNeedsRecovery(join(config.staging, 'runtime'))
    if (code === 0 && action === 'stop' && !active.length && !recoveryRequired) { rmSync(path); return null }
    if (code === 0 && action === 'stop' && release && (recoveryRequired || !value.snapshot)) {
      const failure = recoveryRequired ? '数据库恢复未完成，不能释放；必须由原持有任务重新 sync' : '数据库快照身份未记录，不能释放；保留原持有任务'
      value.state = 'failed'; value.lastExitCode = 1; value.lastError = failure; writeRecord(path, value); throw new Error(failure)
    }
    if (code === 0 && action === 'stop' && release) {
      const failure = active.some(resource => resource !== `port:${config.ports[0]}`) ? '应用或 gateway 仍在运行，不能释放占用；保留原持有任务' : null
      if (failure) { value.state = 'failed'; value.lastExitCode = 1; value.lastError = failure; writeRecord(path, value); throw new Error(failure) }
      value.state = 'released'; value.previousTask = lease.task; value.task = null
    }
    delete value.lastError
    writeRecord(path, value)
    return value
  })
}
export function formatOccupancy({ lease }, active = []) {
  if (!lease) return `staging 持有任务: 未归属${active.length ? '（检测到运行资源，禁止直接 start/sync/stop）' : '（无运行资源，可由首次 start/sync 登记）'}`
  return [
    `staging 持有任务: ${lease.task || `已明确释放（原任务 ${lease.previousTask}）`}`,
    `占用来源: ${lease.root} · 状态 ${lease.state} · 更新 ${lease.updatedAt}`,
    lease.operation ? `执行中: ${lease.operation.action} · PID ${lease.operation.pid} · ${alive(lease.operation.pid) ? '进程存活' : '进程已退出，占用仍保留'}` : '执行中: 无',
    `运行资源: ${active.length ? active.join(', ') : '未检测到'}`,
    ...(lease.lastError ? [`上次操作未完成: ${lease.lastError}`] : []),
  ].join('\n')
}
function argumentsFor(argv) {
  const [root, staging, label, ports, separator, action, ...flags] = argv
  if (separator !== '--' || !['start', 'sync', 'stop', 'status'].includes(action)) throw new Error('用法：local-staging-lease.mjs <run|assert|status> root staging label ports -- action [--owner 身份] [--release|--inherit|--claim-unowned]')
  let owner, release = false, inherit = false, claimUnowned = false, rebindFrontend = false
  for (let index = 0; index < flags.length; index++) {
    if (flags[index] === '--owner' && flags[index + 1]) owner = flags[++index]
    else if (flags[index] === '--release' && action === 'stop') release = true
    else if (flags[index] === '--inherit' && action === 'start') inherit = true
    else if (flags[index] === '--rebind-frontend' && action === 'start') rebindFrontend = true
    else if (flags[index] === '--claim-unowned' && action === 'status') claimUnowned = true
    else throw new Error(`不支持的 staging 参数：${flags[index]}`)
  }
  return { config: stagingConfig(root, staging, label, ports.split(','), owner), action, release, inherit, claimUnowned, rebindFrontend }
}
async function main() {
  const [mode, ...argv] = process.argv.slice(2), options = argumentsFor(argv), { config, action } = options
  if (mode === 'assert') { assertOperation(config, action, process.env.LOCAL_STAGING_LEASE_TOKEN); return }
  if (mode === 'status') {
    if (options.claimUnowned) {
      const operation = beginOperation(config, 'claim', options)
      finishOperation(config, operation.token, 'claim', 0, options)
      process.stdout.write('只登记环境归属；未启动/停止服务，未验证历史版本或恢复快照。\n')
    }
    const occupancy = readOccupancy(config), active = probeResources(occupancy.lease ? probeConfig(occupancy.lease) : config)
    process.stdout.write(formatOccupancy(occupancy, active) + '\n')
    const source = occupancy.lease || config
    if (source.root !== config.root) process.stdout.write(`当前请求 checkout: ${config.root}（下面显示持有环境的来源）\n`)
    try { process.stdout.write(formatIdentity(stagingIdentity(source.root, join(source.staging, 'runtime'))) + '\n') } catch { process.stdout.write('代码/构建/快照来源: 无法读取持有环境，不能确认版本\n') }
    return
  }
  if (mode !== 'run') throw new Error(`不支持的租约操作：${mode}`)
  const operation = beginOperation(config, action, options)
  process.stdout.write(`staging 持有任务: ${config.task}\n`)
  if (operation.lease.snapshot) process.stdout.write(`继承数据库来源: ${operation.lease.snapshot.snapshot} · SHA256 ${operation.lease.snapshot.sha256} · 恢复时间 ${operation.lease.snapshot.restoredAt}（不保证恢复后数据未变）\n`)
  const child = spawn('bash', [join(config.root, 'scripts/local-staging.sh'), action], { stdio: 'inherit', env: { ...process.env, LOCAL_STAGING_OWNER: config.task, LOCAL_STAGING_LEASE_TOKEN: operation.token, LOCAL_STAGING_SHARED_GATEWAY: config.sharedGateway ? '1' : '0' } })
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
  const result = await new Promise(resolveResult => {
    child.once('error', () => resolveResult(1))
    child.once('exit', (code, signal) => resolveResult(code ?? (signal === 'SIGINT' ? 130 : 143)))
  })
  finishOperation(config, operation.token, action, result, options)
  process.exitCode = result
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main().catch(error => { process.stderr.write(`错误：${error.message}\n`); process.exitCode = 1 })
