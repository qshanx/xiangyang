import { readFile, realpath } from 'node:fs/promises'
import { readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const e2eRoot = fileURLToPath(new URL('../', import.meta.url))
const defaultBackendEnv = join(e2eRoot, '../../.local-staging/backend.env')

export const defaultLocalStagingPorts = Object.freeze({ postgres: 55433, backend: 3011, frontend: 5181 })

const portKeys = Object.freeze({
  LOCAL_STAGING_PG_PORT: 'postgres',
  LOCAL_STAGING_BACKEND_PORT: 'backend',
  LOCAL_STAGING_FRONTEND_PORT: 'frontend',
})

function unquote(value) {
  const trimmed = value.trim()
  if (!trimmed) return trimmed
  const first = trimmed[0]
  if (first !== '"' && first !== "'") return trimmed
  if (trimmed.length < 2 || trimmed.at(-1) !== first) throw new Error('Invalid local staging value')
  return trimmed.slice(1, -1)
}

function port(value) {
  if (!/^\d{1,5}$/.test(value)) throw new Error('Invalid isolated staging port')
  const numeric = Number(value)
  if (numeric < 1024 || numeric > 65535) throw new Error('Invalid isolated staging port')
  return numeric
}

export function managedStagingPaths(env = process.env, backendEnv = defaultBackendEnv) {
  const selected = resolve(env.E2E_STAGING_ENV || backendEnv)
  if (basename(selected) !== 'backend.env' || basename(dirname(selected)) !== '.local-staging') {
    throw new Error('E2E_STAGING_ENV must reference a managed .local-staging/backend.env')
  }
  return { backendEnv: selected, instanceEnv: join(dirname(selected), 'instance.env') }
}

export function parseLocalStagingPorts(source = '') {
  const ports = { ...defaultLocalStagingPorts }
  const seen = new Set()
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const match = /^(?:export\s+)?(LOCAL_STAGING_(?:PG|BACKEND|FRONTEND)_PORT)\s*=\s*(.*)$/.exec(line)
    if (!match) continue
    const [, key, rawValue] = match
    if (seen.has(key)) throw new Error(`Duplicate local staging port: ${key}`)
    seen.add(key)
    ports[portKeys[key]] = port(unquote(rawValue))
  }
  return ports
}

function databaseValue(source) {
  let value = null
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim()
    const match = /^(?:export\s+)?DATABASE_URL\s*=\s*(.*)$/.exec(line)
    if (!match) continue
    if (value !== null) throw new Error('Duplicate DATABASE_URL in managed staging environment')
    value = unquote(match[1])
  }
  if (!value) throw new Error('Managed staging environment has no DATABASE_URL')
  return value
}

export function verifyManagedStagingDatabase(source, ports) {
  let database
  try {
    database = new URL(databaseValue(source))
  } catch {
    throw new Error('Managed staging DATABASE_URL is invalid')
  }
  if (
    database.protocol !== 'postgresql:'
    || database.hostname !== '127.0.0.1'
    || database.port !== String(ports.postgres)
    || database.pathname !== '/xiangyang_staging'
  ) {
    throw new Error('Refusing account setup: expected isolated staging database')
  }
  return database
}

export function localStagingTarget(env = process.env, options = {}) {
  const paths = managedStagingPaths(env, options.backendEnv)
  const resolvePath = options.realpathSync || realpathSync
  const read = options.readFileSync || readFileSync
  const backendEnv = resolvePath(paths.backendEnv)
  if (basename(backendEnv) !== 'backend.env' || basename(dirname(backendEnv)) !== '.local-staging') {
    throw new Error('E2E_STAGING_ENV must resolve to a managed .local-staging/backend.env')
  }
  const instanceEnv = join(dirname(backendEnv), 'instance.env')
  let instanceSource = ''
  try {
    const resolvedInstanceEnv = resolvePath(instanceEnv)
    if (dirname(resolvedInstanceEnv) !== dirname(backendEnv)) throw new Error('instance.env must stay beside managed backend.env')
    instanceSource = read(resolvedInstanceEnv, 'utf8')
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }
  const ports = options.ports || parseLocalStagingPorts(instanceSource)
  const source = options.backendSource || read(backendEnv, 'utf8')
  verifyManagedStagingDatabase(source, ports)
  return {
    baseURL: `http://127.0.0.1:${ports.frontend}`,
    apiURL: `http://127.0.0.1:${ports.backend}`,
    ports,
  }
}

export async function managedLocalStaging(env = process.env, options = {}) {
  const paths = managedStagingPaths(env, options.backendEnv)
  const resolvePath = options.realpath || realpath
  const read = options.readFile || readFile
  const backendEnv = await resolvePath(paths.backendEnv)
  if (basename(backendEnv) !== 'backend.env' || basename(dirname(backendEnv)) !== '.local-staging') {
    throw new Error('E2E_STAGING_ENV must resolve to a managed .local-staging/backend.env')
  }
  const instanceEnv = join(dirname(backendEnv), 'instance.env')
  let instanceSource = ''
  try {
    const resolvedInstanceEnv = await resolvePath(instanceEnv)
    if (dirname(resolvedInstanceEnv) !== dirname(backendEnv)) throw new Error('instance.env must stay beside managed backend.env')
    instanceSource = await read(resolvedInstanceEnv, 'utf8')
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }
  const ports = parseLocalStagingPorts(instanceSource)
  const source = await read(backendEnv, 'utf8')
  verifyManagedStagingDatabase(source, ports)
  return { backendEnv, instanceEnv, ...localStagingTarget(env, { ports }) }
}
