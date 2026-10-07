#!/usr/bin/env node
'use strict';

// This recovery tool deliberately has no application or database dependency.
// It can only restore the one teacher-only sidecar written by the fixed
// Grade 7, 1-1 ingress when a later deployment step fails.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { acquireFixedIngressAssetLocks, releaseFixedIngressAssetLocks, privateCandidateAssetReferences } = require('./fixed-ingress-immutable-asset-lock.cjs');
const { acquirePrivateTextbookCandidateLock, releasePrivateTextbookCandidateLock } = require('./private-textbook-candidate-lock.cjs');

const PACKAGE_REF = 'grade7-upper-math-1-1-triangle-review-candidate-v1';
// Keep a durable, non-candidate record while a rollback has removed the
// sidecar but still needs to reclaim immutable source objects. The candidate
// scanner ignores this non-JSON file.
const RECOVERY_STATE = `.${PACKAGE_REF}.rollback-state`;
const PDF_SHA256 = '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea';
const MANIFEST_SHA256 = 'f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f';
const HASH = /^[a-f0-9]{64}$/;
const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
const MAX_RECEIPT_BYTES = 64 * 1024;
const MAX_RECOVERY_BYTES = 16 * 1024;
const RECOVERY_PHASES = ['candidate_absent', 'prepared', 'candidate_removing', 'candidate_restored', 'assets_cleaned'];

function fail(code) { throw new Error(code); }
function hash(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
function inside(root, candidate) {
  const part = path.relative(root, candidate);
  return part === '' || (!part.startsWith(`..${path.sep}`) && part !== '..' && !path.isAbsolute(part));
}
function flag(name, argv = process.argv.slice(2)) {
  const prefix = `--${name}=`;
  const inline = argv.find(value => value.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = argv.indexOf(`--${name}`);
  const value = index < 0 ? undefined : argv[index + 1];
  return value && !value.startsWith('--') ? value : undefined;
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
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) fail(code);
  const requested = path.join(parent, name);
  if (!inside(parent, requested) || path.dirname(requested) !== parent) fail(code);
  let stat;
  try { stat = fs.lstatSync(requested); } catch { fail(code); }
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code);
  let actual;
  try { actual = fs.realpathSync(requested); stat = fs.lstatSync(actual); } catch { fail(code); }
  if (!stat.isDirectory() || stat.isSymbolicLink() || !inside(parent, actual)) fail(code);
  return actual;
}
function regularFile(value, maximumBytes, code) {
  if (!value || !path.isAbsolute(value)) fail(code);
  const requested = path.resolve(value);
  const parent = realDirectory(path.dirname(requested), code);
  const name = path.basename(requested);
  if (!name || name === '.' || name === '..' || name.includes('..')) fail(code);
  const actual = path.join(parent, name);
  let stat;
  try { stat = fs.lstatSync(actual); } catch { fail(code); }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > maximumBytes) fail(code);
  return actual;
}
function childFile(root, relative, maximumBytes, code) {
  const requested = path.resolve(root, relative);
  if (!inside(root, requested)) fail(code);
  const stat = fs.lstatSync(requested);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > maximumBytes) fail(code);
  const actual = fs.realpathSync(requested);
  if (!inside(root, actual)) fail(code);
  return actual;
}
function strictBase64(value) {
  if (typeof value !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) fail('GRADE7_MATH_TRIANGLE_BACKUP_INVALID');
  const bytes = Buffer.from(value, 'base64');
  if (bytes.toString('base64') !== value) fail('GRADE7_MATH_TRIANGLE_BACKUP_INVALID');
  return bytes;
}
function parseBackup(value) {
  if (!value || value.schemaVersion !== 1 || value.packageRef !== PACKAGE_REF
    || !Number.isSafeInteger(value.courseId) || value.courseId < 1
    || !Number.isSafeInteger(value.lessonId) || value.lessonId < 1
    || value.candidateRelativePath !== `${value.courseId}/${value.lessonId}.json`
    || typeof value.appliedEnvelopeHash !== 'string' || !HASH.test(value.appliedEnvelopeHash)
    || (value.previousEnvelopeBase64 === null) !== (value.previousEnvelopeHash === null)
    || (value.previousEnvelopeHash !== null && (typeof value.previousEnvelopeHash !== 'string' || !HASH.test(value.previousEnvelopeHash)))) {
    fail('GRADE7_MATH_TRIANGLE_BACKUP_INVALID');
  }
  const previous = value.previousEnvelopeBase64 === null ? null : strictBase64(value.previousEnvelopeBase64);
  if (previous && hash(previous) !== value.previousEnvelopeHash) fail('GRADE7_MATH_TRIANGLE_BACKUP_HASH_INVALID');
  return { ...value, previous };
}
function parseAsset(value, expectedHash) {
  const expectedRef = `sha256/${expectedHash.slice(0, 2)}/${expectedHash}`;
  if (!value || value.sha256 !== expectedHash || value.storageObjectRef !== expectedRef
    || !Number.isSafeInteger(value.sizeBytes) || value.sizeBytes < 1 || typeof value.createdByThisRun !== 'boolean') {
    fail('GRADE7_MATH_TRIANGLE_ROLLBACK_RECEIPT_INVALID');
  }
  return value;
}
function parseReceipt(value, backup) {
  if (!value || value.action !== 'grade7_math_triangle_review_candidate_import' || value.packageRef !== PACKAGE_REF
    || value.applied !== true || !['applied', 'already_applied'].includes(value.candidateWrite) || value.databaseWrites !== 0
    || value.target?.courseId !== backup.courseId || value.target?.lessonId !== backup.lessonId
    || typeof value.target?.contentDocumentVersionRef !== 'string' || !value.target.contentDocumentVersionRef
    || typeof value.target?.bindingDocumentVersionRef !== 'string' || !value.target.bindingDocumentVersionRef
    || typeof value.target?.bindingSectionVersionRef !== 'string' || !value.target.bindingSectionVersionRef
    || value.backup?.appliedEnvelopeHash !== backup.appliedEnvelopeHash
    || value.backup?.previousEnvelopeHash !== backup.previousEnvelopeHash) {
    fail('GRADE7_MATH_TRIANGLE_ROLLBACK_RECEIPT_INVALID');
  }
  return { ...value, source: { pdf: parseAsset(value.source?.pdf, PDF_SHA256), manifest: parseAsset(value.source?.manifest, MANIFEST_SHA256) } };
}
function readJsonBytes(bytes, code) {
  try { return JSON.parse(bytes.toString('utf8')); } catch { fail(code); }
}
function readCandidate(file) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) fail('GRADE7_MATH_TRIANGLE_EXISTING_CANDIDATE_INVALID');
    return fs.readFileSync(file);
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}
function atomicReplace(file, bytes) {
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.rollback-${crypto.randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    try { fs.unlinkSync(temporary); } catch (error) { if (!error || error.code !== 'ENOENT') throw error; }
  }
}
function atomicCreate(file, bytes) {
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.create-${crypto.randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 });
    fs.linkSync(temporary, file);
  } finally {
    try { fs.unlinkSync(temporary); } catch (error) { if (!error || error.code !== 'ENOENT') throw error; }
  }
}
function acquireLock(candidateRoot) {
  return acquirePrivateTextbookCandidateLock(candidateRoot, PACKAGE_REF, 'GRADE7_MATH_TRIANGLE');
}

function recoveryPath(courseRoot) {
  const file = path.join(courseRoot, RECOVERY_STATE);
  if (!inside(courseRoot, file) || path.dirname(file) !== courseRoot) fail('GRADE7_MATH_TRIANGLE_RECOVERY_PATH_INVALID');
  return file;
}
function validAssetRefs(values, receipt) {
  if (!Array.isArray(values) || new Set(values).size !== values.length) return false;
  const expected = new Set([receipt.source.manifest.storageObjectRef, receipt.source.pdf.storageObjectRef]);
  const created = new Set([receipt.source.manifest, receipt.source.pdf].filter(asset => asset.createdByThisRun).map(asset => asset.storageObjectRef));
  return values.every(value => typeof value === 'string' && expected.has(value) && created.has(value));
}
function recoveryRecord(backup, receipt, backupHash, receiptHash, phase = 'prepared') {
  return {
    schemaVersion: 1,
    action: 'grade7_math_triangle_review_candidate_rollback_recovery',
    packageRef: PACKAGE_REF,
    courseId: backup.courseId,
    lessonId: backup.lessonId,
    backupSha256: backupHash,
    receiptSha256: receiptHash,
    phase,
    removingAssetRefs: [],
    removedAssetRefs: [],
    retainedSharedAssetRefs: [],
  };
}
function parseRecovery(value, backup, receipt, backupHash, receiptHash) {
  if (!value || value.schemaVersion !== 1 || value.action !== 'grade7_math_triangle_review_candidate_rollback_recovery'
    || value.packageRef !== PACKAGE_REF || value.courseId !== backup.courseId || value.lessonId !== backup.lessonId
    || value.backupSha256 !== backupHash || value.receiptSha256 !== receiptHash || !RECOVERY_PHASES.includes(value.phase)
    || !validAssetRefs(value.removingAssetRefs, receipt) || !validAssetRefs(value.removedAssetRefs, receipt)
    || !validAssetRefs(value.retainedSharedAssetRefs, receipt)
    // A write-ahead record may exist before the sidecar does, but only for a
    // fresh receipt with no previous candidate. It cannot claim any asset
    // cleanup progress until the sidecar state has been fenced and observed.
    || (value.phase === 'candidate_absent' && (receipt.candidateWrite !== 'applied' || backup.previousEnvelopeHash !== null
      || value.removingAssetRefs.length !== 0 || value.removedAssetRefs.length !== 0 || value.retainedSharedAssetRefs.length !== 0))) {
    fail('GRADE7_MATH_TRIANGLE_RECOVERY_INVALID');
  }
  const groups = [value.removingAssetRefs, value.removedAssetRefs, value.retainedSharedAssetRefs];
  if (new Set(groups.flat()).size !== groups.flat().length) fail('GRADE7_MATH_TRIANGLE_RECOVERY_INVALID');
  return value;
}
function readRecovery(file, backup, receipt, backupHash, receiptHash) {
  let stat;
  try { stat = fs.lstatSync(file); }
  catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > MAX_RECOVERY_BYTES) fail('GRADE7_MATH_TRIANGLE_RECOVERY_INVALID');
  return parseRecovery(readJsonBytes(fs.readFileSync(file), 'GRADE7_MATH_TRIANGLE_RECOVERY_INVALID'), backup, receipt, backupHash, receiptHash);
}
function ensureRecovery(file, backup, receipt, backupHash, receiptHash, phase = 'prepared') {
  const existing = readRecovery(file, backup, receipt, backupHash, receiptHash);
  if (existing) return { recovery: existing, resumed: true };
  const recovery = recoveryRecord(backup, receipt, backupHash, receiptHash, phase);
  try { atomicCreate(file, Buffer.from(JSON.stringify(recovery))); }
  catch (error) {
    if (!error || error.code !== 'EEXIST') throw error;
    return { recovery: readRecovery(file, backup, receipt, backupHash, receiptHash) || fail('GRADE7_MATH_TRIANGLE_RECOVERY_INVALID'), resumed: true };
  }
  return { recovery, resumed: false };
}
function updateRecovery(file, recovery, patch) {
  const next = { ...recovery, ...patch };
  atomicReplace(file, Buffer.from(JSON.stringify(next)));
  return next;
}
function recoveryPhaseAtLeast(recovery, phase) {
  return RECOVERY_PHASES.indexOf(recovery.phase) >= RECOVERY_PHASES.indexOf(phase);
}

function validateImmutable(root, asset) {
  const immutable = childFile(root, asset.storageObjectRef, asset.sizeBytes, 'GRADE7_MATH_TRIANGLE_ROLLBACK_IMMUTABLE_INVALID');
  const bytes = fs.readFileSync(immutable);
  if (bytes.length !== asset.sizeBytes || hash(bytes) !== asset.sha256) fail('GRADE7_MATH_TRIANGLE_ROLLBACK_IMMUTABLE_HASH_MISMATCH');
  return immutable;
}

function immutableFileOrMissing(root, asset) {
  try { return validateImmutable(root, asset); }
  catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}

function receiptCreatedAssetRecoveryState(root, receipt) {
  const created = [receipt.source.manifest, receipt.source.pdf].filter(asset => asset.createdByThisRun);
  if (created.length === 0) return 'none';
  const observed = created.map(asset => ({ asset, present: Boolean(immutableFileOrMissing(root, asset)) }));
  if (observed.every(item => !item.present)) return 'none';
  if (observed.every(item => item.present)) return 'recover';

  // A completed rollback removes only receipt-owned, unshared assets. Once
  // its recovery record has been cleaned up, a retained shared PDF plus a
  // removed unshared manifest is therefore a valid idempotent final state.
  // Any other mixed state could be partial cleanup or tampering, so verify
  // every asset independently against the remaining valid sidecars.
  const references = privateCandidateAssetReferences(root, created.map(asset => asset.sha256), 'GRADE7_MATH_TRIANGLE');
  if (!observed.every(({ asset, present }) => present ? references.has(asset.sha256) : !references.has(asset.sha256))) {
    fail('GRADE7_MATH_TRIANGLE_RECOVERY_ASSET_CONFLICT');
  }
  return 'complete';
}

function cleanupReceiptCreatedAssets(root, receipt, recoveryFile, recovery) {
  if (recovery.phase === 'assets_cleaned') {
    for (const ref of recovery.removedAssetRefs) {
      const asset = [receipt.source.manifest, receipt.source.pdf].find(value => value.storageObjectRef === ref);
      if (!asset || immutableFileOrMissing(root, asset)) fail('GRADE7_MATH_TRIANGLE_RECOVERY_ASSET_CONFLICT');
    }
    return { recovery, removedAssets: [...recovery.removedAssetRefs], retainedSharedAssets: [...recovery.retainedSharedAssetRefs] };
  }
  const references = privateCandidateAssetReferences(root, [PDF_SHA256, MANIFEST_SHA256], 'GRADE7_MATH_TRIANGLE');
  let currentRecovery = recovery;
  for (const asset of [receipt.source.manifest, receipt.source.pdf]) {
    if (!asset.createdByThisRun) continue;
    if (currentRecovery.removedAssetRefs.includes(asset.storageObjectRef)) {
      if (immutableFileOrMissing(root, asset)) fail('GRADE7_MATH_TRIANGLE_RECOVERY_ASSET_CONFLICT');
      continue;
    }
    if (currentRecovery.retainedSharedAssetRefs.includes(asset.storageObjectRef)) continue;
    if (references.has(asset.sha256)) {
      currentRecovery = updateRecovery(recoveryFile, currentRecovery, {
        removingAssetRefs: currentRecovery.removingAssetRefs.filter(ref => ref !== asset.storageObjectRef),
        retainedSharedAssetRefs: [...currentRecovery.retainedSharedAssetRefs, asset.storageObjectRef],
      });
      continue;
    }
    if (!currentRecovery.removingAssetRefs.includes(asset.storageObjectRef)) {
      currentRecovery = updateRecovery(recoveryFile, currentRecovery, {
        removingAssetRefs: [...currentRecovery.removingAssetRefs, asset.storageObjectRef],
      });
    }
    const immutable = immutableFileOrMissing(root, asset);
    if (!immutable && !currentRecovery.removingAssetRefs.includes(asset.storageObjectRef)) fail('GRADE7_MATH_TRIANGLE_RECOVERY_ASSET_CONFLICT');
    if (immutable) fs.unlinkSync(immutable);
    currentRecovery = updateRecovery(recoveryFile, currentRecovery, {
      removingAssetRefs: currentRecovery.removingAssetRefs.filter(ref => ref !== asset.storageObjectRef),
      removedAssetRefs: [...currentRecovery.removedAssetRefs, asset.storageObjectRef],
    });
  }
  currentRecovery = updateRecovery(recoveryFile, currentRecovery, { phase: 'assets_cleaned' });
  return { recovery: currentRecovery, removedAssets: [...currentRecovery.removedAssetRefs], retainedSharedAssets: [...currentRecovery.retainedSharedAssetRefs] };
}

function rollbackPrivateTriangleCandidate({ sourceRoot, backupPath, receiptPath }) {
  const backupBytes = fs.readFileSync(regularFile(backupPath, MAX_BACKUP_BYTES, 'GRADE7_MATH_TRIANGLE_ROLLBACK_BACKUP_INVALID'));
  const backup = parseBackup(readJsonBytes(backupBytes, 'GRADE7_MATH_TRIANGLE_ROLLBACK_BACKUP_INVALID'));
  const receiptBytes = fs.readFileSync(regularFile(receiptPath, MAX_RECEIPT_BYTES, 'GRADE7_MATH_TRIANGLE_ROLLBACK_RECEIPT_INVALID'));
  const receipt = parseReceipt(readJsonBytes(receiptBytes, 'GRADE7_MATH_TRIANGLE_ROLLBACK_RECEIPT_INVALID'), backup);
  const root = realDirectory(sourceRoot, 'GRADE7_MATH_TRIANGLE_SOURCE_ROOT_INVALID');
  const assetLocks = acquireFixedIngressAssetLocks(root, [PDF_SHA256, MANIFEST_SHA256], 'GRADE7_MATH_TRIANGLE');
  let lock;
  try {
    const candidateRoot = childDirectory(root, 'teacher-structure-candidates', 'GRADE7_MATH_TRIANGLE_CANDIDATE_ROOT_INVALID');
    const courseRoot = childDirectory(candidateRoot, String(backup.courseId), 'GRADE7_MATH_TRIANGLE_COURSE_DIRECTORY_INVALID');
    const candidatePath = path.join(courseRoot, `${backup.lessonId}.json`);
    if (!inside(courseRoot, candidatePath) || path.dirname(candidatePath) !== courseRoot) fail('GRADE7_MATH_TRIANGLE_CANDIDATE_PATH_INVALID');
    lock = acquireLock(candidateRoot);
    if (receipt.candidateWrite === 'already_applied') {
      return { action: 'grade7_math_triangle_review_candidate_rollback', restored: false, unchanged: true, removedAssets: [], retainedSharedAssets: [], resumed: false, databaseWrites: 0, fileWrites: 0 };
    }
    const recoveryFile = recoveryPath(courseRoot);
    let recovery = readRecovery(recoveryFile, backup, receipt, hash(backupBytes), hash(receiptBytes));
    let resumed = Boolean(recovery);
    const current = readCandidate(candidatePath);
    const currentHash = current ? hash(current) : null;
    const state = currentHash === backup.appliedEnvelopeHash ? 'applied'
      : currentHash === backup.previousEnvelopeHash ? 'unchanged' : 'conflict';
    if (state === 'conflict') fail('GRADE7_MATH_TRIANGLE_ROLLBACK_CONFLICT');
    // A receipt can become durable immediately before its recovery record.
    // Recover that precise window only for a fresh write whose candidate is
    // still absent and whose receipt-owned immutable asset still exists. If
    // both assets are gone, this is indistinguishable from a completed older
    // rollback and stays a no-op.
    if (!recovery && state === 'unchanged') {
      if (receipt.candidateWrite !== 'applied' || backup.previousEnvelopeHash !== null || receiptCreatedAssetRecoveryState(root, receipt) !== 'recover') {
        return { action: 'grade7_math_triangle_review_candidate_rollback', restored: false, unchanged: true, removedAssets: [], retainedSharedAssets: [], resumed: false, databaseWrites: 0, fileWrites: 0 };
      }
      const created = ensureRecovery(recoveryFile, backup, receipt, hash(backupBytes), hash(receiptBytes), 'candidate_absent');
      recovery = created.recovery;
      resumed = created.resumed;
    }
    if (!recovery) {
      const created = ensureRecovery(recoveryFile, backup, receipt, hash(backupBytes), hash(receiptBytes));
      recovery = created.recovery;
      resumed = created.resumed;
    }
    const initiallyRemovedAssets = new Set(recovery.removedAssetRefs);
    let restored = false;
    if (state === 'applied') {
      if (recoveryPhaseAtLeast(recovery, 'candidate_restored')) fail('GRADE7_MATH_TRIANGLE_RECOVERY_CANDIDATE_CONFLICT');
      validateImmutable(root, receipt.source.pdf);
      validateImmutable(root, receipt.source.manifest);
      if (!recoveryPhaseAtLeast(recovery, 'candidate_removing')) recovery = updateRecovery(recoveryFile, recovery, { phase: 'candidate_removing' });
      if (backup.previous === null) fs.unlinkSync(candidatePath);
      else atomicReplace(candidatePath, backup.previous);
      restored = true;
      recovery = updateRecovery(recoveryFile, recovery, { phase: 'candidate_restored' });
    } else if (!recoveryPhaseAtLeast(recovery, 'candidate_restored')) {
      // `candidate_absent` is the importer’s write-ahead state: a crash can
      // leave it with no sidecar at all, while the same receipt still owns any
      // immutable inputs it created. Do not treat a receipt-less candidate as
      // a completed import; only this hash-bound recovery may take this path.
      if (recovery.phase !== 'candidate_removing' && recovery.phase !== 'candidate_absent') fail('GRADE7_MATH_TRIANGLE_RECOVERY_CANDIDATE_STATE_INVALID');
      recovery = updateRecovery(recoveryFile, recovery, { phase: 'candidate_restored' });
    }
    const cleanup = cleanupReceiptCreatedAssets(root, receipt, recoveryFile, recovery);
    const cleaned = { removedAssets: cleanup.removedAssets, retainedSharedAssets: cleanup.retainedSharedAssets };
    try { fs.unlinkSync(recoveryFile); }
    catch (error) { if (!error || error.code !== 'ENOENT') throw error; }
    return {
      action: 'grade7_math_triangle_review_candidate_rollback',
      restored, unchanged: !restored, resumed, databaseWrites: 0,
      fileWrites: (restored ? 1 : 0) + cleaned.removedAssets.filter(ref => !initiallyRemovedAssets.has(ref)).length,
      ...cleaned,
    };
  } finally {
    try {
      if (lock) releasePrivateTextbookCandidateLock(lock);
    } finally {
      releaseFixedIngressAssetLocks(assetLocks);
    }
  }
}

module.exports = { rollbackPrivateTriangleCandidate };

if (require.main === module) {
  try {
    const result = rollbackPrivateTriangleCandidate({
      sourceRoot: flag('source-root'), backupPath: flag('backup'), receiptPath: flag('receipt'),
    });
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE7_MATH_TRIANGLE_ROLLBACK_FAILED'}\n`);
    process.exitCode = 1;
  }
}
