'use strict';

const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const { hostname } = require('node:os');
const path = require('node:path');

const PACKAGE_REF = /^[a-z0-9][a-z0-9-]{0,191}$/;
const OWNER_SUFFIX = '.owner.json';
const RECOVERY_SUFFIX = '.recovery.json';
const NONCE = /^[a-f0-9]{32}$/;
const PROCESS_START_IDENTITY = /^(?:linux:[0-9a-f-]{36}:[0-9]+|darwin:boot:[0-9]+\.[0-9]+:lstart:[ -~]{1,200}|darwin:self:[a-f0-9]{32}|local:self:[a-f0-9]{32})$/;
const MAX_LOCK_METADATA_BYTES = 4096;

function fail(code) { throw new Error(code); }
function inside(root, target) {
  const part = path.relative(root, target);
  return part === '' || (!part.startsWith(`..${path.sep}`) && part !== '..' && !path.isAbsolute(part));
}
function realDirectory(value, code) {
  if (!value || !path.isAbsolute(value)) fail(code);
  const requested = path.resolve(value);
  let stat;
  try { stat = fs.lstatSync(requested); } catch { fail(code); }
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code);
  let actual;
  try { actual = fs.realpathSync(requested); stat = fs.lstatSync(actual); } catch { fail(code); }
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code);
  return actual;
}
function lockPaths(candidateRoot, packageRef, codePrefix) {
  if (!PACKAGE_REF.test(packageRef)) fail(`${codePrefix}_IMPORT_LOCK_PATH_INVALID`);
  const lock = path.join(candidateRoot, `.${packageRef}.lock`);
  const owner = `${lock}${OWNER_SUFFIX}`;
  const recovery = `${lock}${RECOVERY_SUFFIX}`;
  for (const value of [lock, owner, recovery]) {
    if (!inside(candidateRoot, value) || path.dirname(value) !== candidateRoot) fail(`${codePrefix}_IMPORT_LOCK_PATH_INVALID`);
  }
  return { lock, owner, recovery };
}
function pendingPath(lock, nonce, codePrefix) {
  const pending = `${lock}.${nonce}.pending`;
  if (!inside(path.dirname(lock), pending) || path.dirname(pending) !== path.dirname(lock)) fail(`${codePrefix}_IMPORT_LOCK_PATH_INVALID`);
  return pending;
}
let ownProcessStartIdentity = null;
function processStartIdentityForPid(pid) {
  if (process.platform === 'linux') {
    try {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
      const bootId = fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim().toLowerCase();
      const closing = stat.lastIndexOf(')');
      const fields = closing >= 0 ? stat.slice(closing + 1).trim().split(/\s+/) : [];
      const startTime = fields[19];
      return startTime && /^[0-9]+$/.test(startTime) && /^[0-9a-f-]{36}$/.test(bootId) ? `linux:${bootId}:${startTime}` : null;
    } catch { return null; }
  }
  if (process.platform === 'darwin') {
    try {
      const boot = String(execFileSync('/usr/sbin/sysctl', ['-n', 'kern.boottime'], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      })).match(/sec\s*=\s*([0-9]+),\s*usec\s*=\s*([0-9]+)/);
      const value = String(execFileSync('/bin/ps', ['-o', 'lstart=', '-p', String(pid)], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      })).trim().replace(/\s+/g, ' ');
      return boot && value && /^[ -~]{1,200}$/.test(value) ? `darwin:boot:${boot[1]}.${boot[2]}:lstart:${value}` : null;
    } catch { return null; }
  }
  return null;
}
function currentProcessStartIdentity() {
  if (ownProcessStartIdentity) return ownProcessStartIdentity;
  ownProcessStartIdentity = processStartIdentityForPid(process.pid)
    || `${process.platform === 'darwin' ? 'darwin' : 'local'}:self:${randomBytes(16).toString('hex')}`;
  return ownProcessStartIdentity;
}
function newOwner() {
  return {
    schemaVersion: 1,
    nonce: randomBytes(16).toString('hex'),
    pid: process.pid,
    hostname: hostname(),
    createdAtMs: Date.now(),
    processStartIdentity: currentProcessStartIdentity(),
  };
}
function validOwner(value) {
  return value?.schemaVersion === 1
    && typeof value.nonce === 'string' && NONCE.test(value.nonce)
    && Number.isSafeInteger(value.pid) && value.pid > 0
    && typeof value.hostname === 'string' && value.hostname.length > 0 && value.hostname.length <= 255
    && Number.isSafeInteger(value.createdAtMs) && value.createdAtMs > 0
    && typeof value.processStartIdentity === 'string' && PROCESS_START_IDENTITY.test(value.processStartIdentity);
}
function validRecovery(value) {
  return validOwner(value) && typeof value.expectedOwnerNonce === 'string' && NONCE.test(value.expectedOwnerNonce);
}
function readMetadata(file, code) {
  let before;
  try { before = fs.lstatSync(file); } catch { fail(code); }
  if (!before.isFile() || before.isSymbolicLink() || before.size < 2 || before.size > MAX_LOCK_METADATA_BYTES) fail(code);
  let value;
  try { value = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { fail(code); }
  let after;
  try { after = fs.lstatSync(file); } catch { fail(code); }
  if (!after.isFile() || after.isSymbolicLink() || after.size !== before.size) fail(code);
  return value;
}
function readOwner(file, codePrefix) {
  const value = readMetadata(file, `${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
  if (!validOwner(value)) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
  return value;
}
function readRecovery(file, codePrefix) {
  const value = readMetadata(file, `${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
  if (!validRecovery(value)) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
  return value;
}
function metadataExists(file, codePrefix) {
  let stat;
  try { stat = fs.lstatSync(file); }
  catch (error) {
    if (error && error.code === 'ENOENT') return false;
    fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
  }
  if (!stat.isFile() || stat.isSymbolicLink()) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
  return true;
}
function regularEmptyDirectory(directory, codePrefix) {
  let stat;
  try { stat = fs.lstatSync(directory); }
  catch (error) {
    if (error && error.code === 'ENOENT') return false;
    fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
  }
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
  if (fs.readdirSync(directory).length) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
  return true;
}
function ownerState(owner) {
  if (owner.hostname !== hostname()) return 'foreign';
  try {
    process.kill(owner.pid, 0);
  } catch (error) {
    // EPERM and unexpected errors are deliberately treated as live: only a
    // same-host ESRCH result proves that taking over the directory is safe.
    return error && error.code === 'ESRCH' ? 'dead' : 'alive';
  }
  if ((owner.processStartIdentity.startsWith('darwin:self:') || owner.processStartIdentity.startsWith('local:self:'))
    && owner.pid !== process.pid) return 'alive';
  const current = owner.pid === process.pid ? currentProcessStartIdentity() : processStartIdentityForPid(owner.pid);
  if (!current) return 'alive';
  return current === owner.processStartIdentity ? 'alive' : 'dead';
}

function syncDirectory(directory, codePrefix) {
  let descriptor;
  try { descriptor = fs.openSync(directory, 'r'); }
  catch { fail(`${codePrefix}_IMPORT_LOCK_DURABILITY_FAILED`); }
  try { fs.fsyncSync(descriptor); }
  catch { fail(`${codePrefix}_IMPORT_LOCK_DURABILITY_FAILED`); }
  finally {
    try { fs.closeSync(descriptor); }
    catch { fail(`${codePrefix}_IMPORT_LOCK_DURABILITY_FAILED`); }
  }
}
function removeFileAndSync(file, codePrefix) {
  let removed = false;
  try { fs.unlinkSync(file); removed = true; }
  catch (error) { if (!error || error.code !== 'ENOENT') throw error; }
  if (removed) syncDirectory(path.dirname(file), codePrefix);
}
function writeNewMetadata(file, value, codePrefix) {
  const directory = path.dirname(file);
  const temporary = path.join(directory, `.${randomBytes(16).toString('hex')}.candidate-lock.tmp`);
  if (!inside(directory, temporary) || path.dirname(temporary) !== directory) fail(`${codePrefix}_IMPORT_LOCK_PATH_INVALID`);
  try {
    let descriptor;
    try {
      descriptor = fs.openSync(temporary, 'wx', 0o600);
      fs.writeFileSync(descriptor, JSON.stringify(value), 'utf8');
      fs.fsyncSync(descriptor);
    } finally {
      if (descriptor !== undefined) fs.closeSync(descriptor);
    }
    fs.linkSync(temporary, file);
    syncDirectory(directory, codePrefix);
  } finally { removeFileAndSync(temporary, codePrefix); }
}
function removeOwnerIfOwned(file, nonce, codePrefix) {
  const owner = readOwner(file, codePrefix);
  if (owner.nonce !== nonce) fail(`${codePrefix}_IMPORT_LOCK_OWNERSHIP_LOST`);
  removeFileAndSync(file, codePrefix);
}
function removeRecoveryIfOwned(file, nonce, codePrefix) {
  const recovery = readRecovery(file, codePrefix);
  if (recovery.nonce !== nonce) fail(`${codePrefix}_IMPORT_LOCK_OWNERSHIP_LOST`);
  removeFileAndSync(file, codePrefix);
}

// A lock directory has no owner after SIGKILL. The companion envelope is
// atomically linked before mkdir, so recovery can prove that the holder was
// local and has exited. A recovery envelope serializes takeover; its own
// dead holder may be replaced, while a live, foreign, malformed, or legacy
// lock always remains closed.
function recoverDeadOwner(lockPaths, expected, codePrefix) {
  if (metadataExists(lockPaths.recovery, codePrefix)) {
    const recovery = readRecovery(lockPaths.recovery, codePrefix);
    const current = readOwner(lockPaths.owner, codePrefix);
    if (recovery.expectedOwnerNonce !== expected.nonce || current.nonce !== expected.nonce
      || ownerState(recovery) !== 'dead' || ownerState(current) !== 'dead') fail(`${codePrefix}_IMPORT_LOCKED`);
    removeRecoveryIfOwned(lockPaths.recovery, recovery.nonce, codePrefix);
  }

  const recovery = { ...newOwner(), expectedOwnerNonce: expected.nonce };
  try {
    writeNewMetadata(lockPaths.recovery, recovery, codePrefix);
  } catch (error) {
    if (error && error.code === 'EEXIST') fail(`${codePrefix}_IMPORT_LOCKED`);
    throw error;
  }

  try {
    const current = readOwner(lockPaths.owner, codePrefix);
    if (current.nonce !== expected.nonce || ownerState(current) !== 'dead') fail(`${codePrefix}_IMPORT_LOCKED`);
    const pending = pendingPath(lockPaths.lock, expected.nonce, codePrefix);
    const hasPending = regularEmptyDirectory(pending, codePrefix);
    const hasLock = regularEmptyDirectory(lockPaths.lock, codePrefix);
    if (hasPending && hasLock) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
    if (hasPending) {
      fs.rmdirSync(pending);
      syncDirectory(path.dirname(pending), codePrefix);
    }
    if (hasLock) {
      fs.rmdirSync(lockPaths.lock);
      syncDirectory(path.dirname(lockPaths.lock), codePrefix);
    }
    removeOwnerIfOwned(lockPaths.owner, expected.nonce, codePrefix);
  } finally {
    try {
      const currentRecovery = readRecovery(lockPaths.recovery, codePrefix);
      if (currentRecovery.nonce === recovery.nonce) removeFileAndSync(lockPaths.recovery, codePrefix);
    } catch (error) {
      if (!error || error.code !== 'ENOENT') {
        // Keep an uncertain recovery record rather than deleting it.
      }
    }
  }
}
function acquireOne(candidateRoot, packageRef, codePrefix) {
  const paths = lockPaths(candidateRoot, packageRef, codePrefix);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (metadataExists(paths.owner, codePrefix)) {
      const existing = readOwner(paths.owner, codePrefix);
      if (ownerState(existing) !== 'dead') fail(`${codePrefix}_IMPORT_LOCKED`);
      recoverDeadOwner(paths, existing, codePrefix);
      continue;
    }

    if (metadataExists(paths.recovery, codePrefix)) {
      const recovery = readRecovery(paths.recovery, codePrefix);
      // This occurs only if a recovering process died after deleting the old
      // owner envelope. A live or foreign recovery process still owns it.
      if (ownerState(recovery) !== 'dead') fail(`${codePrefix}_IMPORT_LOCKED`);
      removeRecoveryIfOwned(paths.recovery, recovery.nonce, codePrefix);
      continue;
    }

    if (regularEmptyDirectory(paths.lock, codePrefix)) fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
    const ownership = newOwner();
    try {
      writeNewMetadata(paths.owner, ownership, codePrefix);
    } catch (error) {
      if (error && error.code === 'EEXIST') continue;
      throw error;
    }
    const pending = pendingPath(paths.lock, ownership.nonce, codePrefix);
    try {
      fs.mkdirSync(pending, { mode: 0o700 });
      syncDirectory(path.dirname(pending), codePrefix);
    } catch (error) {
      if (regularEmptyDirectory(pending, codePrefix)) {
        fs.rmdirSync(pending);
        syncDirectory(path.dirname(pending), codePrefix);
      }
      try { removeOwnerIfOwned(paths.owner, ownership.nonce, codePrefix); } catch { /* preserve uncertain state */ }
      throw error;
    }
    try {
      fs.renameSync(pending, paths.lock);
      syncDirectory(path.dirname(paths.lock), codePrefix);
    } catch (error) {
      const pendingStillExists = regularEmptyDirectory(pending, codePrefix);
      const lockExists = regularEmptyDirectory(paths.lock, codePrefix);
      if (!pendingStillExists && lockExists) {
        syncDirectory(path.dirname(paths.lock), codePrefix);
        return { candidateRoot, lockPath: paths.lock, nonce: ownership.nonce, codePrefix };
      }
      if (pendingStillExists) {
        fs.rmdirSync(pending);
        syncDirectory(path.dirname(pending), codePrefix);
      }
      try { removeOwnerIfOwned(paths.owner, ownership.nonce, codePrefix); } catch { /* preserve uncertain state */ }
      if (error && error.code === 'EEXIST') fail(`${codePrefix}_IMPORT_LOCK_UNRECOVERABLE`);
      throw error;
    }
    return { candidateRoot, lockPath: paths.lock, nonce: ownership.nonce, codePrefix };
  }
  return fail(`${codePrefix}_IMPORT_LOCKED`);
}
function acquirePrivateTextbookCandidateLock(candidateRoot, packageRef, codePrefix) {
  const root = realDirectory(candidateRoot, `${codePrefix}_CANDIDATE_ROOT_INVALID`);
  return acquireOne(root, packageRef, codePrefix);
}
function releasePrivateTextbookCandidateLock(lock) {
  const ownerPath = `${lock.lockPath}${OWNER_SUFFIX}`;
  const owner = readOwner(ownerPath, lock.codePrefix);
  if (owner.nonce !== lock.nonce) fail(`${lock.codePrefix}_IMPORT_LOCK_OWNERSHIP_LOST`);
  let stat;
  try { stat = fs.lstatSync(lock.lockPath); }
  catch (error) {
    if (!error || error.code !== 'ENOENT') fail(`${lock.codePrefix}_IMPORT_LOCK_OWNERSHIP_LOST`);
    stat = null;
  }
  if (stat) {
    if (!stat.isDirectory() || stat.isSymbolicLink()) fail(`${lock.codePrefix}_IMPORT_LOCK_OWNERSHIP_LOST`);
    fs.rmdirSync(lock.lockPath);
    syncDirectory(path.dirname(lock.lockPath), lock.codePrefix);
  }
  removeOwnerIfOwned(ownerPath, lock.nonce, lock.codePrefix);
}

function assertPrivateTextbookCandidateLockHeld(lock, candidateRoot, packageRef, codePrefix) {
  const heldFail = () => fail(`${codePrefix}_HELD_LOCK_INVALID`);
  let root;
  try { root = realDirectory(candidateRoot, `${codePrefix}_HELD_LOCK_INVALID`); } catch { heldFail(); }
  const expected = lockPaths(root, packageRef, codePrefix);
  if (!lock || lock.candidateRoot !== root || lock.lockPath !== expected.lock || lock.codePrefix !== codePrefix || !NONCE.test(lock.nonce)) heldFail();
  let owner;
  try { owner = readOwner(expected.owner, codePrefix); } catch { heldFail(); }
  if (owner.nonce !== lock.nonce || owner.pid !== process.pid || owner.hostname !== hostname()
    || owner.processStartIdentity !== currentProcessStartIdentity()) heldFail();
  let heldDirectory;
  try { heldDirectory = regularEmptyDirectory(expected.lock, codePrefix); } catch { heldFail(); }
  if (!heldDirectory) heldFail();
}

module.exports = { acquirePrivateTextbookCandidateLock, releasePrivateTextbookCandidateLock, assertPrivateTextbookCandidateLockHeld };
