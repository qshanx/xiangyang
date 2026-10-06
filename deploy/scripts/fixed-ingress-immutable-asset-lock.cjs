'use strict';

const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const { hostname } = require('node:os');
const path = require('node:path');

const HASH = /^[a-f0-9]{64}$/;
const LOCK_DIRECTORY = '.fixed-ingress-asset-locks';
const OWNER_SUFFIX = '.owner.json';
const RECOVERY_SUFFIX = '.recovery.json';
const NONCE = /^[a-f0-9]{32}$/;
const PROCESS_START_IDENTITY = /^(?:linux:[0-9a-f-]{36}:[0-9]+|darwin:boot:[0-9]+\.[0-9]+:lstart:[ -~]{1,200}|darwin:self:[a-f0-9]{32}|local:self:[a-f0-9]{32})$/;
const MAX_LOCK_METADATA_BYTES = 4096;

function fail(code) { throw new Error(code); }
function inside(root, candidate) {
  const part = path.relative(root, candidate);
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
function childDirectory(parent, name, code) {
  const requested = path.resolve(parent, name);
  if (!inside(parent, requested) || path.dirname(requested) !== parent) fail(code);
  fs.mkdirSync(requested, { recursive: true, mode: 0o700 });
  let stat;
  try { stat = fs.lstatSync(requested); } catch { fail(code); }
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code);
  const actual = fs.realpathSync(requested);
  if (!inside(parent, actual)) fail(code);
  return actual;
}
function lockPaths(lockRoot, hash, codePrefix) {
  const lock = path.join(lockRoot, `${hash}.lock`);
  const owner = path.join(lockRoot, `${hash}.lock${OWNER_SUFFIX}`);
  const recovery = path.join(lockRoot, `${hash}.lock${RECOVERY_SUFFIX}`);
  for (const value of [lock, owner, recovery]) {
    if (!inside(lockRoot, value) || path.dirname(value) !== lockRoot) fail(`${codePrefix}_ASSET_LOCK_PATH_INVALID`);
  }
  return { lock, owner, recovery };
}
function pendingPath(lock, nonce, codePrefix) {
  const pending = `${lock}.${nonce}.pending`;
  if (!inside(path.dirname(lock), pending) || path.dirname(pending) !== path.dirname(lock)) fail(`${codePrefix}_ASSET_LOCK_PATH_INVALID`);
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
  const value = readMetadata(file, `${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
  if (!validOwner(value)) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
  return value;
}
function readRecovery(file, codePrefix) {
  const value = readMetadata(file, `${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
  if (!validRecovery(value)) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
  return value;
}
function metadataExists(file, codePrefix) {
  let stat;
  try { stat = fs.lstatSync(file); }
  catch (error) {
    if (error && error.code === 'ENOENT') return false;
    fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
  }
  if (!stat.isFile() || stat.isSymbolicLink()) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
  return true;
}
function regularEmptyDirectory(directory, codePrefix) {
  let stat;
  try { stat = fs.lstatSync(directory); }
  catch (error) {
    if (error && error.code === 'ENOENT') return false;
    fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
  }
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
  if (fs.readdirSync(directory).length) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
  return true;
}
function ownerState(owner) {
  if (owner.hostname !== hostname()) return 'foreign';
  try {
    process.kill(owner.pid, 0);
  } catch (error) {
    if (error && error.code === 'ESRCH') return 'dead';
    // EPERM is an active process we are not permitted to inspect. All other
    // failures fail closed as an active lock rather than guessing ownership.
    return 'alive';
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
  catch { fail(`${codePrefix}_ASSET_LOCK_DURABILITY_FAILED`); }
  try { fs.fsyncSync(descriptor); }
  catch { fail(`${codePrefix}_ASSET_LOCK_DURABILITY_FAILED`); }
  finally {
    try { fs.closeSync(descriptor); }
    catch { fail(`${codePrefix}_ASSET_LOCK_DURABILITY_FAILED`); }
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
  const temporary = path.join(directory, `.${randomBytes(16).toString('hex')}.fixed-ingress-lock.tmp`);
  if (!inside(directory, temporary) || path.dirname(temporary) !== directory) fail(`${codePrefix}_ASSET_LOCK_PATH_INVALID`);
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
function removeMetadataIfOwned(file, nonce, codePrefix) {
  const owner = readOwner(file, codePrefix);
  if (owner.nonce !== nonce) fail(`${codePrefix}_ASSET_LOCK_OWNERSHIP_LOST`);
  removeFileAndSync(file, codePrefix);
}
function removeRecoveryIfOwned(file, nonce, codePrefix) {
  const recovery = readRecovery(file, codePrefix);
  if (recovery.nonce !== nonce) fail(`${codePrefix}_ASSET_LOCK_OWNERSHIP_LOST`);
  removeFileAndSync(file, codePrefix);
}

// A lock directory by itself has no durable identity after a process is
// killed. The companion owner envelope is linked into place before the
// directory is created, so an interrupted acquire or release remains
// attributable. We only recover an envelope whose same-host PID is observed
// gone; legacy empty directories and foreign/malformed envelopes stay closed.
function recoverDeadOwner(lock, ownerPath, recoveryPath, expected, codePrefix) {
  if (metadataExists(recoveryPath, codePrefix)) {
    const recovery = readRecovery(recoveryPath, codePrefix);
    const current = readOwner(ownerPath, codePrefix);
    if (recovery.expectedOwnerNonce !== expected.nonce || current.nonce !== expected.nonce
      || ownerState(recovery) !== 'dead' || ownerState(current) !== 'dead') fail(`${codePrefix}_ASSET_LOCKED`);
    // A recovery handoff is also owned by a PID and nonce. Its dead owner can
    // be replaced only while the original dead owner envelope is unchanged.
    removeRecoveryIfOwned(recoveryPath, recovery.nonce, codePrefix);
  }
  const recovery = { ...newOwner(), expectedOwnerNonce: expected.nonce };
  try { writeNewMetadata(recoveryPath, recovery, codePrefix); }
  catch (error) {
    if (error && error.code === 'EEXIST') fail(`${codePrefix}_ASSET_LOCKED`);
    throw error;
  }
  try {
    const current = readOwner(ownerPath, codePrefix);
    if (current.nonce !== expected.nonce || ownerState(current) !== 'dead') fail(`${codePrefix}_ASSET_LOCKED`);
    const pending = pendingPath(lock, expected.nonce, codePrefix);
    const hasPending = regularEmptyDirectory(pending, codePrefix);
    const hasLock = regularEmptyDirectory(lock, codePrefix);
    if (hasPending && hasLock) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
    if (hasPending) {
      fs.rmdirSync(pending);
      syncDirectory(path.dirname(pending), codePrefix);
    }
    if (hasLock) {
      fs.rmdirSync(lock);
      syncDirectory(path.dirname(lock), codePrefix);
    }
    removeMetadataIfOwned(ownerPath, expected.nonce, codePrefix);
  } finally {
    let currentRecovery = null;
    try { currentRecovery = readRecovery(recoveryPath, codePrefix); } catch { /* preserve malformed evidence */ }
    if (currentRecovery && currentRecovery.nonce === recovery.nonce) {
      removeFileAndSync(recoveryPath, codePrefix);
    }
  }
}
function acquireOne(lockRoot, hash, codePrefix) {
  const { lock, owner, recovery } = lockPaths(lockRoot, hash, codePrefix);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (metadataExists(owner, codePrefix)) {
      const existing = readOwner(owner, codePrefix);
      if (ownerState(existing) !== 'dead') fail(`${codePrefix}_ASSET_LOCKED`);
      recoverDeadOwner(lock, owner, recovery, existing, codePrefix);
      continue;
    }
    if (metadataExists(recovery, codePrefix)) {
      // A recovery that died after deleting the original owner can be removed
      // only when its same-host process identity is provably gone.
      const strandedRecovery = readRecovery(recovery, codePrefix);
      if (ownerState(strandedRecovery) !== 'dead') fail(`${codePrefix}_ASSET_LOCKED`);
      removeRecoveryIfOwned(recovery, strandedRecovery.nonce, codePrefix);
      continue;
    }
    if (regularEmptyDirectory(lock, codePrefix)) fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
    const ownership = newOwner();
    try { writeNewMetadata(owner, ownership, codePrefix); }
    catch (error) {
      if (error && error.code === 'EEXIST') continue;
      throw error;
    }
    const pending = pendingPath(lock, ownership.nonce, codePrefix);
    try {
      fs.mkdirSync(pending, { mode: 0o700 });
      syncDirectory(path.dirname(pending), codePrefix);
    } catch (error) {
      if (regularEmptyDirectory(pending, codePrefix)) {
        fs.rmdirSync(pending);
        syncDirectory(path.dirname(pending), codePrefix);
      }
      try { removeMetadataIfOwned(owner, ownership.nonce, codePrefix); } catch { /* preserve contested ownership */ }
      throw error;
    }
    try {
      fs.renameSync(pending, lock);
      syncDirectory(path.dirname(lock), codePrefix);
    } catch (error) {
      const pendingStillExists = regularEmptyDirectory(pending, codePrefix);
      const lockExists = regularEmptyDirectory(lock, codePrefix);
      if (!pendingStillExists && lockExists) {
        syncDirectory(path.dirname(lock), codePrefix);
        return { lock, nonce: ownership.nonce };
      }
      if (pendingStillExists) {
        fs.rmdirSync(pending);
        syncDirectory(path.dirname(pending), codePrefix);
      }
      try { removeMetadataIfOwned(owner, ownership.nonce, codePrefix); } catch { /* preserve contested ownership */ }
      if (error && error.code === 'EEXIST') fail(`${codePrefix}_ASSET_LOCK_UNRECOVERABLE`);
      throw error;
    }
    return { lock, nonce: ownership.nonce };
  }
  fail(`${codePrefix}_ASSET_LOCKED`);
}
function acquireFixedIngressAssetLocks(sourceRoot, hashes, codePrefix) {
  const root = realDirectory(sourceRoot, `${codePrefix}_SOURCE_ROOT_INVALID`);
  const unique = [...new Set(hashes)].sort();
  if (!unique.length || unique.some(hash => !HASH.test(hash))) fail(`${codePrefix}_ASSET_LOCK_HASH_INVALID`);
  const lockRoot = childDirectory(root, LOCK_DIRECTORY, `${codePrefix}_ASSET_LOCK_ROOT_INVALID`);
  const lockPaths = [];
  const lockNonces = {};
  try {
    for (const hash of unique) {
      const acquired = acquireOne(lockRoot, hash, codePrefix);
      lockPaths.push(acquired.lock);
      lockNonces[acquired.lock] = acquired.nonce;
    }
    return { sourceRoot: root, lockPaths, lockNonces, codePrefix };
  } catch (error) {
    releaseFixedIngressAssetLocks({ sourceRoot: root, lockPaths, lockNonces, codePrefix });
    throw error;
  }
}
function releaseFixedIngressAssetLocks(locks) {
  let releaseFailure = null;
  for (const lock of [...locks.lockPaths].reverse()) {
    try {
      const nonce = locks.lockNonces && locks.lockNonces[lock];
      if (!nonce) continue;
      const owner = `${lock}${OWNER_SUFFIX}`;
      const current = readOwner(owner, locks.codePrefix);
      if (current.nonce !== nonce) fail(`${locks.codePrefix}_ASSET_LOCK_OWNERSHIP_LOST`);
      let stat;
      try { stat = fs.lstatSync(lock); }
      catch (error) {
        if (!error || error.code !== 'ENOENT') fail(`${locks.codePrefix}_ASSET_LOCK_OWNERSHIP_LOST`);
        stat = null;
      }
      if (stat) {
        if (!stat.isDirectory() || stat.isSymbolicLink()) fail(`${locks.codePrefix}_ASSET_LOCK_OWNERSHIP_LOST`);
        fs.rmdirSync(lock);
        syncDirectory(path.dirname(lock), locks.codePrefix);
      }
      removeMetadataIfOwned(owner, nonce, locks.codePrefix);
    } catch (error) {
      if (!releaseFailure) releaseFailure = error;
    }
  }
  if (releaseFailure) throw releaseFailure;
}

// A source object may be shared by another fixed private candidate. Under the
// matching hash lock, scan valid sidecar envelopes before deleting it.
function privateCandidateAssetReferences(sourceRoot, hashes, codePrefix) {
  const root = realDirectory(sourceRoot, `${codePrefix}_SOURCE_ROOT_INVALID`);
  const requested = path.join(root, 'teacher-structure-candidates');
  let candidateStat;
  try { candidateStat = fs.lstatSync(requested); }
  catch (error) {
    if (error && error.code === 'ENOENT') return new Set();
    fail(`${codePrefix}_CANDIDATE_ROOT_INVALID`);
  }
  if (!candidateStat.isDirectory() || candidateStat.isSymbolicLink()) fail(`${codePrefix}_CANDIDATE_ROOT_INVALID`);
  const candidateRoot = realDirectory(requested, `${codePrefix}_CANDIDATE_ROOT_INVALID`);
  if (!inside(root, candidateRoot)) fail(`${codePrefix}_CANDIDATE_ROOT_INVALID`);
  const wanted = new Set(hashes);
  const found = new Set();
  const walk = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`);
      const item = path.join(directory, entry.name);
      if (!inside(candidateRoot, item)) fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.')) walk(item);
        continue;
      }
      if (!entry.name.endsWith('.json') || entry.name.endsWith('.commit.json')) continue;
      const stat = fs.lstatSync(item);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > 20 * 1024 * 1024) fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`);
      let value;
      try { value = JSON.parse(fs.readFileSync(item, 'utf8')); } catch { fail(`${codePrefix}_CANDIDATE_SCAN_INVALID`); }
      const source = value?.payload?.source;
      if (wanted.has(source?.pdfHash)) found.add(source.pdfHash);
      if (wanted.has(source?.manifestHash)) found.add(source.manifestHash);
    }
  };
  walk(candidateRoot);
  return found;
}

module.exports = { acquireFixedIngressAssetLocks, releaseFixedIngressAssetLocks, privateCandidateAssetReferences };
