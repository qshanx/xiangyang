import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync, promises as fs } from 'node:fs'
import { hostname } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

const HASH = /^[a-f0-9]{64}$/
const LOCK_DIRECTORY = '.fixed-ingress-asset-locks'
const OWNER_SUFFIX = '.owner.json'
const RECOVERY_SUFFIX = '.recovery.json'
const NONCE = /^[a-f0-9]{32}$/
const PROCESS_START_IDENTITY = /^(?:linux:[0-9a-f-]{36}:[0-9]+|darwin:boot:[0-9]+\.[0-9]+:lstart:[ -~]{1,200}|darwin:self:[a-f0-9]{32}|local:self:[a-f0-9]{32})$/
const MAX_LOCK_METADATA_BYTES = 4096

type LockOwner = {
  schemaVersion: 1
  nonce: string
  pid: number
  hostname: string
  createdAtMs: number
  processStartIdentity: string
}

type LockRecovery = LockOwner & { expectedOwnerNonce: string }

export type FixedIngressAssetLocks = {
  sourceRoot: string
  lockPaths: string[]
  lockNonces: Record<string, string>
  codePrefix: string
}

const fail = (code: string): never => { throw new Error(code) }
const inside = (root: string, target: string) => {
  const part = relative(root, target)
  return part === '' || (!part.startsWith(`..${sep}`) && part !== '..' && !part.startsWith(sep))
}

async function realDirectory(value: string, code: string) {
  if (!value || !isAbsolute(value)) fail(code)
  const requested = resolve(value)
  const stat = await fs.lstat(requested).catch(() => fail(code))
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code)
  const actual = await fs.realpath(requested).catch(() => fail(code))
  const actualStat = await fs.lstat(actual).catch(() => fail(code))
  if (!actualStat.isDirectory() || actualStat.isSymbolicLink()) fail(code)
  return actual
}

async function childDirectory(root: string, name: string, code: string) {
  const requested = resolve(root, name)
  if (!inside(root, requested) || dirname(requested) !== root) fail(code)
  await fs.mkdir(requested, { recursive: true, mode: 0o700 })
  const stat = await fs.lstat(requested).catch(() => fail(code))
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code)
  const actual = await fs.realpath(requested).catch(() => fail(code))
  if (!inside(root, actual)) fail(code)
  return actual
}

function lockPaths(lockRoot: string, hash: string, codePrefix: string) {
  const lock = join(lockRoot, `${hash}.lock`)
  const owner = join(lockRoot, `${hash}.lock${OWNER_SUFFIX}`)
  const recovery = join(lockRoot, `${hash}.lock${RECOVERY_SUFFIX}`)
  for (const value of [lock, owner, recovery]) {
    if (!inside(lockRoot, value) || dirname(value) !== lockRoot) fail(`${codePrefix}_ASSET_LOCK_PATH_INVALID`)
  }
  return { lock, owner, recovery }
}

function pendingPath(lock: string, nonce: string, codePrefix: string) {
  const pending = `${lock}.${nonce}.pending`
  if (!inside(dirname(lock), pending) || dirname(pending) !== dirname(lock)) fail(`${codePrefix}_ASSET_LOCK_PATH_INVALID`)
  return pending
}

let ownProcessStartIdentity: string | null = null

function processStartIdentityForPid(pid: number): string | null {
  if (process.platform === 'linux') {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8')
      const bootId = readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim().toLowerCase()
      const closing = stat.lastIndexOf(')')
      const fields = closing >= 0 ? stat.slice(closing + 1).trim().split(/\s+/) : []
      // /proc/<pid>/stat field 22 is starttime; fields begins at field 3.
      const startTime = fields[19]
      return startTime && /^[0-9]+$/.test(startTime) && /^[0-9a-f-]{36}$/.test(bootId) ? `linux:${bootId}:${startTime}` : null
    } catch { return null }
  }
  if (process.platform === 'darwin') {
    try {
      const boot = String(execFileSync('/usr/sbin/sysctl', ['-n', 'kern.boottime'], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      })).match(/sec\s*=\s*([0-9]+),\s*usec\s*=\s*([0-9]+)/)
      const value = String(execFileSync('/bin/ps', ['-o', 'lstart=', '-p', String(pid)], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      })).trim().replace(/\s+/g, ' ')
      return boot && value && /^[ -~]{1,200}$/.test(value) ? `darwin:boot:${boot[1]}.${boot[2]}:lstart:${value}` : null
    } catch { return null }
  }
  return null
}

function currentProcessStartIdentity() {
  if (ownProcessStartIdentity) return ownProcessStartIdentity
  const detected = processStartIdentityForPid(process.pid)
  ownProcessStartIdentity = detected
    ?? `${process.platform === 'darwin' ? 'darwin' : 'local'}:self:${randomBytes(16).toString('hex')}`
  return ownProcessStartIdentity
}

function newOwner(): LockOwner {
  return {
    schemaVersion: 1,
    nonce: randomBytes(16).toString('hex'),
    pid: process.pid,
    hostname: hostname(),
    createdAtMs: Date.now(),
    processStartIdentity: currentProcessStartIdentity(),
  }
}

function validOwner(value: any): value is LockOwner {
  return value?.schemaVersion === 1
    && typeof value.nonce === 'string' && NONCE.test(value.nonce)
    && Number.isSafeInteger(value.pid) && value.pid > 0
    && typeof value.hostname === 'string' && value.hostname.length > 0 && value.hostname.length <= 255
    && Number.isSafeInteger(value.createdAtMs) && value.createdAtMs > 0
    && typeof value.processStartIdentity === 'string' && PROCESS_START_IDENTITY.test(value.processStartIdentity)
}

function validRecovery(value: any): value is LockRecovery {
  if (!validOwner(value)) return false
  const recovery = value as unknown as { expectedOwnerNonce?: unknown }
  return typeof recovery.expectedOwnerNonce === 'string' && NONCE.test(recovery.expectedOwnerNonce)
}

async function readMetadata(file: string, code: string): Promise<any> {
  const before = await fs.lstat(file).catch(() => fail(code))
  if (!before.isFile() || before.isSymbolicLink() || before.size < 2 || before.size > MAX_LOCK_METADATA_BYTES) fail(code)
  let value: any
  try { value = JSON.parse(await fs.readFile(file, 'utf8')) } catch { fail(code) }
  const after = await fs.lstat(file).catch(() => fail(code))
  if (!after.isFile() || after.isSymbolicLink() || after.size !== before.size) fail(code)
  return value
}

async function readOwner(file: string, codePrefix: string) {
  const value = await readMetadata(file, `${codePrefix}_ASSET_LOCK_UNRECOVERABLE`)
  if (!validOwner(value)) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`)
  return value
}

async function readRecovery(file: string, codePrefix: string) {
  const value = await readMetadata(file, `${codePrefix}_ASSET_LOCK_UNRECOVERABLE`)
  if (!validRecovery(value)) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`)
  return value
}

async function metadataExists(file: string, codePrefix: string) {
  const stat = await fs.lstat(file).catch((error: any) => error?.code === 'ENOENT' ? null : fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`))
  if (!stat) return false
  if (!stat.isFile() || stat.isSymbolicLink()) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`)
  return true
}

async function regularEmptyDirectory(directory: string, codePrefix: string) {
  const stat = await fs.lstat(directory).catch((error: any) => error?.code === 'ENOENT' ? null : fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`))
  if (!stat) return false
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`)
  const entries = await fs.readdir(directory).catch(() => fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`))
  if (entries.length) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`)
  return true
}

function ownerState(owner: LockOwner): 'alive' | 'dead' | 'foreign' {
  if (owner.hostname !== hostname()) return 'foreign'
  try {
    process.kill(owner.pid, 0)
  } catch (error: any) {
    if (error?.code === 'ESRCH') return 'dead'
    // EPERM is an active process we are not permitted to inspect. All other
    // failures fail closed as an active lock rather than guessing ownership.
    return 'alive'
  }
  if ((owner.processStartIdentity.startsWith('darwin:self:') || owner.processStartIdentity.startsWith('local:self:'))
    && owner.pid !== process.pid) return 'alive'
  const current = owner.pid === process.pid
    ? currentProcessStartIdentity()
    : processStartIdentityForPid(owner.pid)
  if (!current) return 'alive'
  return current === owner.processStartIdentity ? 'alive' : 'dead'
}

async function syncDirectory(directory: string, codePrefix: string) {
  const handle = await fs.open(directory, 'r').catch(() => fail(`${codePrefix}_ASSET_LOCK_DURABILITY_FAILED`))
  try { await handle.sync().catch(() => fail(`${codePrefix}_ASSET_LOCK_DURABILITY_FAILED`)) }
  finally { await handle.close().catch(() => fail(`${codePrefix}_ASSET_LOCK_DURABILITY_FAILED`)) }
}

async function removeFileAndSync(file: string, codePrefix: string) {
  let removed = false
  await fs.unlink(file).then(() => { removed = true }).catch((error: any) => {
    if (error?.code !== 'ENOENT') throw error
  })
  if (removed) await syncDirectory(dirname(file), codePrefix)
}

async function writeNewMetadata(file: string, value: object, codePrefix: string) {
  const directory = dirname(file)
  const temporary = join(directory, `.${randomBytes(16).toString('hex')}.fixed-ingress-lock.tmp`)
  if (!inside(directory, temporary) || dirname(temporary) !== directory) fail(`${codePrefix}_ASSET_LOCK_PATH_INVALID`)
  const body = JSON.stringify(value)
  try {
    const handle = await fs.open(temporary, 'wx', 0o600)
    try {
      await handle.writeFile(body, 'utf8')
      await handle.sync()
    } finally { await handle.close() }
    await fs.link(temporary, file)
    // A durable owner always precedes the visible lock directory.
    await syncDirectory(directory, codePrefix)
  } finally {
    await removeFileAndSync(temporary, codePrefix).catch((error: any) => {
      if (error?.code !== 'ENOENT') throw error
    })
  }
}

async function removeMetadataIfOwned(file: string, nonce: string, codePrefix: string) {
  const owner = await readOwner(file, codePrefix)
  if (owner.nonce !== nonce) fail(`${codePrefix}_ASSET_LOCK_OWNERSHIP_LOST`)
  await removeFileAndSync(file, codePrefix)
}

async function removeRecoveryIfOwned(file: string, nonce: string, codePrefix: string) {
  const recovery = await readRecovery(file, codePrefix)
  if (recovery.nonce !== nonce) fail(`${codePrefix}_ASSET_LOCK_OWNERSHIP_LOST`)
  await removeFileAndSync(file, codePrefix)
}

/**
 * A lock directory by itself has no durable identity after a process is
 * killed. The companion owner envelope is linked into place before the
 * directory is created, so an interrupted acquire or release remains
 * attributable. We only recover an envelope whose same-host PID is observed
 * gone; legacy empty directories and foreign/malformed envelopes stay closed.
 */
async function recoverDeadOwner(lock: string, ownerPath: string, recoveryPath: string, expected: LockOwner, codePrefix: string) {
  const existingRecovery = await metadataExists(recoveryPath, codePrefix)
  if (existingRecovery) {
    const recovery = await readRecovery(recoveryPath, codePrefix)
    const current = await readOwner(ownerPath, codePrefix)
    if (recovery.expectedOwnerNonce !== expected.nonce || current.nonce !== expected.nonce
      || ownerState(recovery) !== 'dead' || ownerState(current) !== 'dead') fail(`${codePrefix}_ASSET_LOCKED`)
    // A recovery handoff is also owned by a PID and nonce. Its dead owner can
    // be replaced only while the original dead owner envelope is unchanged.
    await removeRecoveryIfOwned(recoveryPath, recovery.nonce, codePrefix)
  }

  const recovery: LockRecovery = { ...newOwner(), expectedOwnerNonce: expected.nonce }
  try {
    await writeNewMetadata(recoveryPath, recovery, codePrefix)
  } catch (error: any) {
    if (error?.code === 'EEXIST') fail(`${codePrefix}_ASSET_LOCKED`)
    throw error
  }

  try {
    const current = await readOwner(ownerPath, codePrefix)
    if (current.nonce !== expected.nonce || ownerState(current) !== 'dead') fail(`${codePrefix}_ASSET_LOCKED`)
    const pending = pendingPath(lock, expected.nonce, codePrefix)
    const hasPending = await regularEmptyDirectory(pending, codePrefix)
    const hasLock = await regularEmptyDirectory(lock, codePrefix)
    if (hasPending && hasLock) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`)
    if (hasPending) {
      await fs.rmdir(pending)
      await syncDirectory(dirname(pending), codePrefix)
    }
    if (hasLock) {
      await fs.rmdir(lock)
      await syncDirectory(dirname(lock), codePrefix)
    }
    await removeMetadataIfOwned(ownerPath, expected.nonce, codePrefix)
  } finally {
    const currentRecovery = await readRecovery(recoveryPath, codePrefix).catch(() => null)
    if (currentRecovery?.nonce === recovery.nonce) await removeFileAndSync(recoveryPath, codePrefix).catch(() => undefined)
  }
}

async function acquireOne(lockRoot: string, hash: string, codePrefix: string): Promise<{ lock: string; nonce: string }> {
  const { lock, owner, recovery } = lockPaths(lockRoot, hash, codePrefix)
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const hasOwner = await metadataExists(owner, codePrefix)
    if (hasOwner) {
      const existing = await readOwner(owner, codePrefix)
      if (ownerState(existing) !== 'dead') fail(`${codePrefix}_ASSET_LOCKED`)
      await recoverDeadOwner(lock, owner, recovery, existing, codePrefix)
      continue
    }
    if (await metadataExists(recovery, codePrefix)) {
      // A prior recovery may have removed the dead owner's directory and
      // envelope, then crashed before deleting its own handoff envelope. Its
      // nonce and birth identity still let us safely distinguish that narrow
      // state from a live or foreign recovery process.
      const strandedRecovery = await readRecovery(recovery, codePrefix)
      if (ownerState(strandedRecovery) !== 'dead') fail(`${codePrefix}_ASSET_LOCKED`)
      await removeRecoveryIfOwned(recovery, strandedRecovery.nonce, codePrefix)
      continue
    }
    if (await regularEmptyDirectory(lock, codePrefix)) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`)

    const ownership = newOwner()
    try {
      await writeNewMetadata(owner, ownership, codePrefix)
    } catch (error: any) {
      if (error?.code === 'EEXIST') continue
      throw error
    }
    const pending = pendingPath(lock, ownership.nonce, codePrefix)
    try {
      await fs.mkdir(pending, { mode: 0o700 })
      await syncDirectory(dirname(pending), codePrefix)
    } catch (error) {
      if (await regularEmptyDirectory(pending, codePrefix)) {
        await fs.rmdir(pending)
        await syncDirectory(dirname(pending), codePrefix)
      }
      await removeMetadataIfOwned(owner, ownership.nonce, codePrefix).catch(() => undefined)
      throw error
    }
    try {
      await fs.rename(pending, lock)
      await syncDirectory(dirname(lock), codePrefix)
    } catch (error: any) {
      const pendingStillExists = await regularEmptyDirectory(pending, codePrefix)
      const lockExists = await regularEmptyDirectory(lock, codePrefix)
      if (!pendingStillExists && lockExists) {
        await syncDirectory(dirname(lock), codePrefix)
        return { lock, nonce: ownership.nonce }
      }
      if (pendingStillExists) {
        await fs.rmdir(pending)
        await syncDirectory(dirname(pending), codePrefix)
      }
      await removeMetadataIfOwned(owner, ownership.nonce, codePrefix).catch(() => undefined)
      if (error?.code === 'EEXIST') fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`)
      throw error
    }
    return { lock, nonce: ownership.nonce }
  }
  return fail(`${codePrefix}_ASSET_LOCKED`)
}

/**
 * Narrow locks shared by every fixed-ingress package that uses the same
 * immutable hash. Callers keep them from absence probe through stage, private
 * candidate commit, and any cleanup; this prevents one package from claiming
 * or deleting another package's in-flight source object.
 */
export async function acquireFixedIngressAssetLocks(sourceRoot: string, hashes: string[], codePrefix: string): Promise<FixedIngressAssetLocks> {
  const root = await realDirectory(sourceRoot, `${codePrefix}_SOURCE_ROOT_INVALID`)
  const unique = [...new Set(hashes)].sort()
  if (!unique.length || unique.some(hash => !HASH.test(hash))) fail(`${codePrefix}_ASSET_LOCK_HASH_INVALID`)
  const lockRoot = await childDirectory(root, LOCK_DIRECTORY, `${codePrefix}_ASSET_LOCK_ROOT_INVALID`)
  const lockPaths: string[] = []
  const lockNonces: Record<string, string> = {}
  try {
    for (const hash of unique) {
      const acquired = await acquireOne(lockRoot, hash, codePrefix)
      lockPaths.push(acquired.lock)
      lockNonces[acquired.lock] = acquired.nonce
    }
    return { sourceRoot: root, lockPaths, lockNonces, codePrefix }
  } catch (error) {
    await releaseFixedIngressAssetLocks({ sourceRoot: root, lockPaths, lockNonces, codePrefix })
    throw error
  }
}

export async function releaseFixedIngressAssetLocks(locks: FixedIngressAssetLocks) {
  let releaseFailure: unknown
  for (const lock of [...locks.lockPaths].reverse()) {
    try {
      const nonce = locks.lockNonces[lock]
      if (!nonce) continue
      const owner = `${lock}${OWNER_SUFFIX}`
      const current = await readOwner(owner, locks.codePrefix)
      if (current.nonce !== nonce) fail(`${locks.codePrefix}_ASSET_LOCK_OWNERSHIP_LOST`)
      const stat = await fs.lstat(lock).catch((error: any) => error?.code === 'ENOENT' ? null : fail(`${locks.codePrefix}_ASSET_LOCK_OWNERSHIP_LOST`))
      if (stat) {
        if (!stat.isDirectory() || stat.isSymbolicLink()) fail(`${locks.codePrefix}_ASSET_LOCK_OWNERSHIP_LOST`)
        await fs.rmdir(lock)
        await syncDirectory(dirname(lock), locks.codePrefix)
      }
      await removeMetadataIfOwned(owner, nonce, locks.codePrefix)
    } catch (error) {
      releaseFailure ??= error
    }
  }
  if (releaseFailure) throw releaseFailure
}

/**
 * Before deleting a newly staged immutable object, callers holding its hash
 * lock check every private sidecar for a live reference. This protects a
 * different fixed ingress package that already committed the same source
 * object. A malformed private JSON sidecar fails closed: keeping an orphan is
 * safer than deleting a source object whose ownership cannot be proved.
 */
export async function privateCandidateAssetReferences(sourceRoot: string, hashes: string[], codePrefix: string): Promise<Set<string>> {
  const root = await realDirectory(sourceRoot, `${codePrefix}_SOURCE_ROOT_INVALID`)
  const wanted = new Set(hashes)
  if (!wanted.size || [...wanted].some(hash => !HASH.test(hash))) fail(`${codePrefix}_ASSET_LOCK_HASH_INVALID`)
  const requested = join(root, 'teacher-structure-candidates')
  const candidateStat = await fs.lstat(requested).catch((error: any) => error?.code === 'ENOENT' ? null : fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`))
  if (!candidateStat) return new Set()
  if (!candidateStat.isDirectory() || candidateStat.isSymbolicLink()) fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`)
  const candidateRoot = await fs.realpath(requested).catch(() => fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`))
  if (!inside(root, candidateRoot)) fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`)
  const found = new Set<string>()
  const walk = async (directory: string): Promise<void> => {
    const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`))
    for (const entry of entries) {
      if (entry.isSymbolicLink()) fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`)
      const item = join(directory, entry.name)
      if (!inside(candidateRoot, item)) fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`)
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.')) await walk(item)
        continue
      }
      if (!entry.isFile() || !entry.name.endsWith('.json') || entry.name.endsWith('.commit.json')) continue
      const stat = await fs.lstat(item).catch(() => fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`))
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > 20 * 1024 * 1024) fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`)
      let value: any
      try { value = JSON.parse(await fs.readFile(item, 'utf8')) } catch { fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`) }
      const source = value?.payload?.source
      if (wanted.has(source?.pdfHash)) found.add(source.pdfHash)
      if (wanted.has(source?.manifestHash)) found.add(source.manifestHash)
    }
  }
  await walk(candidateRoot)
  return found
}
