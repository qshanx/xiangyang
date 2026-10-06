import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync, promises as fs } from 'node:fs'
import { hostname } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

const PACKAGE_REF = /^[a-z0-9][a-z0-9-]{0,191}$/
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

export type PrivateTextbookCandidateLock = {
  candidateRoot: string
  lockPath: string
  nonce: string
  codePrefix: string
}

type LockPaths = { lock: string; owner: string; recovery: string }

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

function paths(candidateRoot: string, packageRef: string, codePrefix: string): LockPaths {
  if (!PACKAGE_REF.test(packageRef)) fail(`${codePrefix}_IMPORT_LOCK_PATH_INVALID`)
  const base = `.${packageRef}.lock`
  const lock = join(candidateRoot, base)
  const owner = `${lock}${OWNER_SUFFIX}`
  const recovery = `${lock}${RECOVERY_SUFFIX}`
  for (const value of [lock, owner, recovery]) {
    if (!inside(candidateRoot, value) || dirname(value) !== candidateRoot) fail(`${codePrefix}_IMPORT_LOCK_PATH_INVALID`)
  }
  return { lock, owner, recovery }
}

function pendingPath(lock: string, nonce: string, codePrefix: string) {
  const pending = `${lock}.${nonce}.pending`
  if (!inside(dirname(lock), pending) || dirname(pending) !== dirname(lock)) fail(`${codePrefix}_IMPORT_LOCK_PATH_INVALID`)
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
  // A restricted runtime may not permit `ps`; this token is only accepted for
  // this very process. Any other live PID without an inspectable birth record
  // remains locked rather than being guessed dead.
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
  const value = await readMetadata(file, `${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`)
  if (!validOwner(value)) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`)
  return value
}

async function readRecovery(file: string, codePrefix: string) {
  const value = await readMetadata(file, `${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`)
  if (!validRecovery(value)) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`)
  return value
}

async function metadataExists(file: string, codePrefix: string) {
  const stat = await fs.lstat(file).catch((error: any) => error?.code === 'ENOENT' ? null : fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`))
  if (!stat) return false
  if (!stat.isFile() || stat.isSymbolicLink()) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`)
  return true
}

async function regularEmptyDirectory(directory: string, codePrefix: string) {
  const stat = await fs.lstat(directory).catch((error: any) => error?.code === 'ENOENT' ? null : fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`))
  if (!stat) return false
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`)
  const entries = await fs.readdir(directory).catch(() => fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`))
  if (entries.length) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`)
  return true
}

function ownerState(owner: LockOwner): 'alive' | 'dead' | 'foreign' {
  if (owner.hostname !== hostname()) return 'foreign'
  try {
    process.kill(owner.pid, 0)
  } catch (error: any) {
    // EPERM and unexpected errors are deliberately treated as live: only a
    // same-host ESRCH result proves that taking over the directory is safe.
    return error?.code === 'ESRCH' ? 'dead' : 'alive'
  }
  if ((owner.processStartIdentity.startsWith('darwin:self:') || owner.processStartIdentity.startsWith('local:self:'))
    && owner.pid !== process.pid) return 'alive'
  const current = owner.pid === process.pid
    ? currentProcessStartIdentity()
    : processStartIdentityForPid(owner.pid)
  // A live PID whose creation identity cannot be verified may be a reused PID.
  // Holding the lock is safer than treating it as recoverable.
  if (!current) return 'alive'
  return current === owner.processStartIdentity ? 'alive' : 'dead'
}

async function syncDirectory(directory: string, codePrefix: string) {
  const handle = await fs.open(directory, 'r').catch(() => fail(`${codePrefix}_IMPORT_LOCK_DURABILITY_FAILED`))
  try { await handle.sync().catch(() => fail(`${codePrefix}_IMPORT_LOCK_DURABILITY_FAILED`)) }
  finally { await handle.close().catch(() => fail(`${codePrefix}_IMPORT_LOCK_DURABILITY_FAILED`)) }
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
  const temporary = join(directory, `.${randomBytes(16).toString('hex')}.candidate-lock.tmp`)
  if (!inside(directory, temporary) || dirname(temporary) !== directory) fail(`${codePrefix}_IMPORT_LOCK_PATH_INVALID`)
  try {
    const handle = await fs.open(temporary, 'wx', 0o600)
    try {
      await handle.writeFile(JSON.stringify(value), 'utf8')
      await handle.sync()
    } finally { await handle.close() }
    await fs.link(temporary, file)
    // The owner envelope is durable before `.lock` can become visible.
    await syncDirectory(directory, codePrefix)
  } finally {
    await removeFileAndSync(temporary, codePrefix).catch((error: any) => {
      if (error?.code !== 'ENOENT') throw error
    })
  }
}

async function removeOwnerIfOwned(file: string, nonce: string, codePrefix: string) {
  const owner = await readOwner(file, codePrefix)
  if (owner.nonce !== nonce) fail(`${codePrefix}_IMPORT_LOCK_OWNERSHIP_LOST`)
  await removeFileAndSync(file, codePrefix)
}

async function removeRecoveryIfOwned(file: string, nonce: string, codePrefix: string) {
  const recovery = await readRecovery(file, codePrefix)
  if (recovery.nonce !== nonce) fail(`${codePrefix}_IMPORT_LOCK_OWNERSHIP_LOST`)
  await removeFileAndSync(file, codePrefix)
}

/**
 * A lock directory has no owner after SIGKILL. The companion envelope is
 * atomically linked before mkdir, so recovery can prove that the holder was
 * local and has exited. A recovery envelope serializes takeover; its own
 * dead holder may be replaced, while a live, foreign, malformed, or legacy
 * lock always remains closed.
 */
async function recoverDeadOwner(lockPaths: LockPaths, expected: LockOwner, codePrefix: string) {
  if (await metadataExists(lockPaths.recovery, codePrefix)) {
    const recovery = await readRecovery(lockPaths.recovery, codePrefix)
    const current = await readOwner(lockPaths.owner, codePrefix)
    if (recovery.expectedOwnerNonce !== expected.nonce || current.nonce !== expected.nonce
      || ownerState(recovery) !== 'dead' || ownerState(current) !== 'dead') fail(`${codePrefix}_IMPORT_LOCKED`)
    await removeRecoveryIfOwned(lockPaths.recovery, recovery.nonce, codePrefix)
  }

  const recovery: LockRecovery = { ...newOwner(), expectedOwnerNonce: expected.nonce }
  try {
    await writeNewMetadata(lockPaths.recovery, recovery, codePrefix)
  } catch (error: any) {
    if (error?.code === 'EEXIST') fail(`${codePrefix}_IMPORT_LOCKED`)
    throw error
  }

  try {
    const current = await readOwner(lockPaths.owner, codePrefix)
    if (current.nonce !== expected.nonce || ownerState(current) !== 'dead') fail(`${codePrefix}_IMPORT_LOCKED`)
    const pending = pendingPath(lockPaths.lock, expected.nonce, codePrefix)
    const hasPending = await regularEmptyDirectory(pending, codePrefix)
    const hasLock = await regularEmptyDirectory(lockPaths.lock, codePrefix)
    // Both names after an interrupted transition cannot be attributed without
    // guessing which directory another writer created.
    if (hasPending && hasLock) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`)
    if (hasPending) {
      await fs.rmdir(pending)
      await syncDirectory(dirname(pending), codePrefix)
    }
    if (hasLock) {
      await fs.rmdir(lockPaths.lock)
      await syncDirectory(dirname(lockPaths.lock), codePrefix)
    }
    await removeOwnerIfOwned(lockPaths.owner, expected.nonce, codePrefix)
  } finally {
    const currentRecovery = await readRecovery(lockPaths.recovery, codePrefix).catch(() => null)
    if (currentRecovery?.nonce === recovery.nonce) await removeFileAndSync(lockPaths.recovery, codePrefix).catch(() => undefined)
  }
}

async function acquireOne(candidateRoot: string, packageRef: string, codePrefix: string): Promise<PrivateTextbookCandidateLock> {
  const lockPaths = paths(candidateRoot, packageRef, codePrefix)
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (await metadataExists(lockPaths.owner, codePrefix)) {
      const existing = await readOwner(lockPaths.owner, codePrefix)
      if (ownerState(existing) !== 'dead') fail(`${codePrefix}_IMPORT_LOCKED`)
      await recoverDeadOwner(lockPaths, existing, codePrefix)
      continue
    }

    if (await metadataExists(lockPaths.recovery, codePrefix)) {
      const recovery = await readRecovery(lockPaths.recovery, codePrefix)
      // This occurs only if a recovering process died after deleting the old
      // owner envelope. A live or foreign recovery process still owns it.
      if (ownerState(recovery) !== 'dead') fail(`${codePrefix}_IMPORT_LOCKED`)
      await removeRecoveryIfOwned(lockPaths.recovery, recovery.nonce, codePrefix)
      continue
    }

    if (await regularEmptyDirectory(lockPaths.lock, codePrefix)) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`)

    const ownership = newOwner()
    try {
      await writeNewMetadata(lockPaths.owner, ownership, codePrefix)
    } catch (error: any) {
      if (error?.code === 'EEXIST') continue
      throw error
    }
    const pending = pendingPath(lockPaths.lock, ownership.nonce, codePrefix)
    try {
      await fs.mkdir(pending, { mode: 0o700 })
      await syncDirectory(dirname(pending), codePrefix)
    } catch (error) {
      // A mkdir can report failure after creating its entry. The nonce-bound
      // staging name is safe to remove; the stable `.lock` was never exposed.
      if (await regularEmptyDirectory(pending, codePrefix)) {
        await fs.rmdir(pending)
        await syncDirectory(dirname(pending), codePrefix)
      }
      await removeOwnerIfOwned(lockPaths.owner, ownership.nonce, codePrefix).catch(() => undefined)
      throw error
    }
    try {
      await fs.rename(pending, lockPaths.lock)
      await syncDirectory(dirname(lockPaths.lock), codePrefix)
    } catch (error: any) {
      // If rename's result was lost, its unique source vanished and the final
      // directory exists. This is the only state that proves this nonce owns
      // the stable name; a pre-existing bare lock keeps its pending source.
      const pendingStillExists = await regularEmptyDirectory(pending, codePrefix)
      const lockExists = await regularEmptyDirectory(lockPaths.lock, codePrefix)
      if (!pendingStillExists && lockExists) {
        await syncDirectory(dirname(lockPaths.lock), codePrefix)
        return { candidateRoot, lockPath: lockPaths.lock, nonce: ownership.nonce, codePrefix }
      }
      if (pendingStillExists) {
        await fs.rmdir(pending)
        await syncDirectory(dirname(pending), codePrefix)
      }
      await removeOwnerIfOwned(lockPaths.owner, ownership.nonce, codePrefix).catch(() => undefined)
      if (error?.code === 'EEXIST') fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`)
      throw error
    }
    return { candidateRoot, lockPath: lockPaths.lock, nonce: ownership.nonce, codePrefix }
  }
  return fail(`${codePrefix}_IMPORT_LOCKED`)
}

export async function acquirePrivateTextbookCandidateLock(candidateRoot: string, packageRef: string, codePrefix: string): Promise<PrivateTextbookCandidateLock> {
  const root = await realDirectory(candidateRoot, `${codePrefix}_CANDIDATE_ROOT_INVALID`)
  return acquireOne(root, packageRef, codePrefix)
}

export async function releasePrivateTextbookCandidateLock(lock: PrivateTextbookCandidateLock) {
  const ownerPath = `${lock.lockPath}${OWNER_SUFFIX}`
  const owner = await readOwner(ownerPath, lock.codePrefix)
  if (owner.nonce !== lock.nonce) fail(`${lock.codePrefix}_IMPORT_LOCK_OWNERSHIP_LOST`)
  const stat = await fs.lstat(lock.lockPath).catch((error: any) => error?.code === 'ENOENT' ? null : fail(`${lock.codePrefix}_IMPORT_LOCK_OWNERSHIP_LOST`))
  if (stat) {
    if (!stat.isDirectory() || stat.isSymbolicLink()) fail(`${lock.codePrefix}_IMPORT_LOCK_OWNERSHIP_LOST`)
    await fs.rmdir(lock.lockPath)
    await syncDirectory(dirname(lock.lockPath), lock.codePrefix)
  }
  await removeOwnerIfOwned(ownerPath, lock.nonce, lock.codePrefix)
}

/**
 * The importer may reuse a lock it already acquired for its whole transaction,
 * but callers cannot bypass acquisition with a directory string. This proves
 * the nonce still belongs to this process and to the exact package directory.
 */
export async function assertPrivateTextbookCandidateLockHeld(
  lock: PrivateTextbookCandidateLock,
  candidateRoot: string,
  packageRef: string,
  codePrefix: string,
) {
  const failHeld = () => fail(`${codePrefix}_HELD_LOCK_INVALID`)
  const root = await realDirectory(candidateRoot, `${codePrefix}_HELD_LOCK_INVALID`).catch(failHeld)
  const expected = paths(root, packageRef, codePrefix)
  if (lock.candidateRoot !== root || lock.lockPath !== expected.lock || lock.codePrefix !== codePrefix || !NONCE.test(lock.nonce)) failHeld()
  const owner = await readOwner(expected.owner, codePrefix).catch(failHeld)
  if (owner.nonce !== lock.nonce || owner.pid !== process.pid || owner.hostname !== hostname()
    || owner.processStartIdentity !== currentProcessStartIdentity()) failHeld()
  const heldDirectory = await regularEmptyDirectory(expected.lock, codePrefix).catch(failHeld)
  if (!heldDirectory) failHeld()
}
