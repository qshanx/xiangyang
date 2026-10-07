#!/usr/bin/env node
'use strict';

// Database-independent compensation for the fixed private Grade 7 recap
// ingress. It restores only sidecars marked "applied" by this receipt, removes
// a commit marker created by this receipt before those restores, and removes
// immutable source objects only when this receipt created them.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { acquireFixedIngressAssetLocks, releaseFixedIngressAssetLocks, privateCandidateAssetReferences } = require('./fixed-ingress-immutable-asset-lock.cjs');
const { acquirePrivateTextbookCandidateLock, releasePrivateTextbookCandidateLock } = require('./private-textbook-candidate-lock.cjs');

const PACKAGE_REF = 'grade7-upper-math-recaps-review-candidate-v1';
const MARKER = 'offline-1-6-2-5-3-4-5-4.commit.json';
// This is deliberately not a JSON sidecar. Candidate-source scanners only
// inspect candidate JSON envelopes, while this durable transaction record lets
// the same backup/receipt resume after the visibility marker is already gone.
const RECOVERY_STATE = `.${PACKAGE_REF}.rollback-state`;
const SECTIONS = ['1-6', '2-5', '3-4', '5-4'];
const PDF_SHA256 = '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea';
const MANIFEST_SHA256 = 'f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f';
const HASH = /^[a-f0-9]{64}$/;
const MAX_BACKUP_BYTES = 32 * 1024 * 1024;
const MAX_RECEIPT_BYTES = 2 * 1024 * 1024;
const MAX_RECOVERY_BYTES = 16 * 1024;
const RECOVERY_PHASES = ['prepared', 'marker_absent', 'marker_validated', 'marker_removed', 'candidates_restored', 'assets_cleaned'];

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
  if (typeof value !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) fail('GRADE7_MATH_RECAPS_BACKUP_INVALID');
  const bytes = Buffer.from(value, 'base64');
  if (bytes.toString('base64') !== value) fail('GRADE7_MATH_RECAPS_BACKUP_INVALID');
  return bytes;
}
function readJson(file, code) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { fail(code); }
}
function readJsonBytes(bytes, code) {
  try { return JSON.parse(bytes.toString('utf8')); } catch { fail(code); }
}
function parseBackup(value) {
  if (!value || value.schemaVersion !== 1 || value.packageRef !== PACKAGE_REF
    || !Number.isSafeInteger(value.courseId) || value.courseId < 1
    || !Number.isSafeInteger(value.anchorLessonId) || value.anchorLessonId < 1
    || !Array.isArray(value.entries) || value.entries.length !== SECTIONS.length) fail('GRADE7_MATH_RECAPS_BACKUP_INVALID');
  const entries = value.entries.map((entry, index) => {
    const sectionCode = SECTIONS[index];
    if (!entry || entry.sectionCode !== sectionCode || entry.candidateRelativePath !== `${value.courseId}/offline-${sectionCode}.json`
      || !HASH.test(entry.appliedEnvelopeHash || '')
      || (entry.previousEnvelopeBase64 === null) !== (entry.previousEnvelopeHash === null)
      || (entry.previousEnvelopeHash !== null && !HASH.test(entry.previousEnvelopeHash))) fail('GRADE7_MATH_RECAPS_BACKUP_INVALID');
    const previous = entry.previousEnvelopeBase64 === null ? null : strictBase64(entry.previousEnvelopeBase64);
    if (previous && hash(previous) !== entry.previousEnvelopeHash) fail('GRADE7_MATH_RECAPS_BACKUP_HASH_INVALID');
    return { ...entry, previous };
  });
  return { ...value, entries };
}
function parseAsset(value, expectedHash) {
  const expectedRef = `sha256/${expectedHash.slice(0, 2)}/${expectedHash}`;
  if (!value || value.sha256 !== expectedHash || value.storageObjectRef !== expectedRef
    || !Number.isSafeInteger(value.sizeBytes) || value.sizeBytes < 1 || typeof value.createdByThisRun !== 'boolean') {
    fail('GRADE7_MATH_RECAPS_ROLLBACK_RECEIPT_INVALID');
  }
  return value;
}
function parseReceipt(value, backup = null) {
  if (!value || value.action !== 'grade7_math_recaps_review_candidate_import' || value.packageRef !== PACKAGE_REF
    || value.applied !== true || value.databaseWrites !== 0 || !Number.isSafeInteger(value.target?.courseId) || value.target.courseId < 1
    || !Number.isSafeInteger(value.target?.anchorLessonId) || value.target.anchorLessonId < 1
    || (backup && (value.target.courseId !== backup.courseId || value.target.anchorLessonId !== backup.anchorLessonId))
    || typeof value.target?.contentDocumentVersionRef !== 'string' || !value.target.contentDocumentVersionRef
    || typeof value.target?.bindingDocumentVersionRef !== 'string' || !value.target.bindingDocumentVersionRef
    || typeof value.target?.bindingSectionVersionRef !== 'string' || !value.target.bindingSectionVersionRef
    || !Array.isArray(value.candidateWrites) || value.candidateWrites.length !== SECTIONS.length
    || !Array.isArray(value.backup?.entries) || value.backup.entries.length !== SECTIONS.length
    || !value.commit || value.commit.candidateRelativePath !== `${value.target.courseId}/${MARKER}` || !HASH.test(value.commit.commitHash || '')
    || !['applied', 'already_applied'].includes(value.commit.commitMarkerWrite)) fail('GRADE7_MATH_RECAPS_ROLLBACK_RECEIPT_INVALID');
  const candidateWrites = value.candidateWrites.map((write, index) => {
    const sectionCode = SECTIONS[index], receiptBackup = value.backup.entries[index], entry = backup?.entries[index];
    if (!write || write.sectionCode !== sectionCode || !['applied', 'already_applied'].includes(write.candidateWrite)
      || !HASH.test(write.appliedEnvelopeHash || '') || !receiptBackup || receiptBackup.sectionCode !== sectionCode
      || receiptBackup.appliedEnvelopeHash !== write.appliedEnvelopeHash
      || (receiptBackup.previousEnvelopeHash !== null && !HASH.test(receiptBackup.previousEnvelopeHash))
      || (entry && (write.appliedEnvelopeHash !== entry.appliedEnvelopeHash || receiptBackup.previousEnvelopeHash !== entry.previousEnvelopeHash))) {
      fail('GRADE7_MATH_RECAPS_ROLLBACK_RECEIPT_INVALID');
    }
    return write;
  });
  const pdf = parseAsset(value.source?.pdf, PDF_SHA256);
  const manifest = parseAsset(value.source?.manifest, MANIFEST_SHA256);
  const identity = value.source?.identity;
  if (!identity || identity.pdfSha256 !== PDF_SHA256 || identity.manifestSha256 !== MANIFEST_SHA256
    || identity.contentDocumentVersionRef !== value.target.contentDocumentVersionRef
    || identity.bindingDocumentVersionRef !== value.target.bindingDocumentVersionRef
    || identity.bindingSectionVersionRef !== value.target.bindingSectionVersionRef
    || !['manifest', 'registered_pdf'].includes(identity.sourceMode)) fail('GRADE7_MATH_RECAPS_ROLLBACK_RECEIPT_INVALID');
  return { ...value, candidateWrites, source: { pdf, manifest, identity } };
}
function readCandidate(file) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) fail('GRADE7_MATH_RECAPS_EXISTING_CANDIDATE_INVALID');
    return fs.readFileSync(file);
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}
function candidateState(current, entry) {
  const currentHash = current ? hash(current) : null;
  if (entry.previousEnvelopeHash === entry.appliedEnvelopeHash && currentHash === entry.appliedEnvelopeHash) return 'unchanged';
  if (currentHash === entry.appliedEnvelopeHash) return 'applied';
  if (currentHash === entry.previousEnvelopeHash) return 'unchanged';
  return 'conflict';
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
  return acquirePrivateTextbookCandidateLock(candidateRoot, PACKAGE_REF, 'GRADE7_MATH_RECAPS');
}
function recoveryPath(courseRoot) {
  const file = path.join(courseRoot, RECOVERY_STATE);
  if (!inside(courseRoot, file) || path.dirname(file) !== courseRoot) fail('GRADE7_MATH_RECAPS_RECOVERY_PATH_INVALID');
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
    action: 'grade7_math_recaps_review_candidate_rollback_recovery',
    packageRef: PACKAGE_REF,
    courseId: backup.courseId,
    anchorLessonId: backup.anchorLessonId,
    backupSha256: backupHash,
    receiptSha256: receiptHash,
    commitHash: receipt.commit.commitHash,
    phase,
    removingAssetRefs: [],
    removedAssetRefs: [],
    retainedSharedAssetRefs: [],
  };
}
function parseRecovery(value, backup, receipt, backupHash, receiptHash) {
  if (!value || value.schemaVersion !== 1 || value.action !== 'grade7_math_recaps_review_candidate_rollback_recovery'
    || value.packageRef !== PACKAGE_REF || value.courseId !== backup.courseId || value.anchorLessonId !== backup.anchorLessonId
    || value.backupSha256 !== backupHash || value.receiptSha256 !== receiptHash || value.commitHash !== receipt.commit.commitHash
    || !RECOVERY_PHASES.includes(value.phase) || !validAssetRefs(value.removingAssetRefs, receipt)
    || !validAssetRefs(value.removedAssetRefs, receipt) || !validAssetRefs(value.retainedSharedAssetRefs, receipt)) {
    fail('GRADE7_MATH_RECAPS_RECOVERY_INVALID');
  }
  const groups = [value.removingAssetRefs, value.removedAssetRefs, value.retainedSharedAssetRefs];
  if (new Set(groups.flat()).size !== groups.flat().length) fail('GRADE7_MATH_RECAPS_RECOVERY_INVALID');
  return value;
}
function readRecovery(file, backup, receipt, backupHash, receiptHash) {
  let stat;
  try { stat = fs.lstatSync(file); }
  catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > MAX_RECOVERY_BYTES) fail('GRADE7_MATH_RECAPS_RECOVERY_INVALID');
  return parseRecovery(readJsonBytes(fs.readFileSync(file), 'GRADE7_MATH_RECAPS_RECOVERY_INVALID'), backup, receipt, backupHash, receiptHash);
}
function ensureRecovery(file, backup, receipt, backupHash, receiptHash, phase = 'prepared') {
  const existing = readRecovery(file, backup, receipt, backupHash, receiptHash);
  if (existing) return { recovery: existing, resumed: true };
  const recovery = recoveryRecord(backup, receipt, backupHash, receiptHash, phase);
  try { atomicCreate(file, Buffer.from(JSON.stringify(recovery))); }
  catch (error) {
    if (!error || error.code !== 'EEXIST') throw error;
    return { recovery: readRecovery(file, backup, receipt, backupHash, receiptHash) || fail('GRADE7_MATH_RECAPS_RECOVERY_INVALID'), resumed: true };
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
function validateCommit(bytes, backup, receipt) {
  if (hash(bytes) !== receipt.commit.commitHash) fail('GRADE7_MATH_RECAPS_ROLLBACK_COMMIT_CONFLICT');
  let marker;
  try { marker = JSON.parse(bytes.toString('utf8')); } catch { fail('GRADE7_MATH_RECAPS_ROLLBACK_COMMIT_INVALID'); }
  const identity = receipt.source.identity;
  if (!marker || marker.schemaVersion !== 1 || marker.action !== 'grade7_math_recaps_review_candidate_commit' || marker.packageRef !== PACKAGE_REF
    || marker.courseId !== backup.courseId || marker.anchorLessonId !== backup.anchorLessonId
    || JSON.stringify(marker.source) !== JSON.stringify(identity) || !Array.isArray(marker.entries) || marker.entries.length !== SECTIONS.length) {
    fail('GRADE7_MATH_RECAPS_ROLLBACK_COMMIT_INVALID');
  }
  marker.entries.forEach((entry, index) => {
    const expected = backup.entries[index];
    if (!entry || entry.sectionCode !== expected.sectionCode || entry.candidateFilename !== `offline-${expected.sectionCode}.json` || entry.envelopeSha256 !== expected.appliedEnvelopeHash) {
      fail('GRADE7_MATH_RECAPS_ROLLBACK_COMMIT_INVALID');
    }
  });
}
function validateImmutable(root, asset) {
  const file = childFile(root, asset.storageObjectRef, asset.sizeBytes, 'GRADE7_MATH_RECAPS_ROLLBACK_IMMUTABLE_INVALID');
  const bytes = fs.readFileSync(file);
  if (bytes.length !== asset.sizeBytes || hash(bytes) !== asset.sha256) fail('GRADE7_MATH_RECAPS_ROLLBACK_IMMUTABLE_HASH_MISMATCH');
  return file;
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
  const references = privateCandidateAssetReferences(root, created.map(asset => asset.sha256), 'GRADE7_MATH_RECAPS');
  if (!observed.every(({ asset, present }) => present ? references.has(asset.sha256) : !references.has(asset.sha256))) {
    fail('GRADE7_MATH_RECAPS_RECOVERY_ASSET_CONFLICT');
  }
  return 'complete';
}

function cleanupReceiptCreatedAssets(root, receipt, recoveryFile, recovery) {
  if (recovery.phase === 'assets_cleaned') {
    for (const ref of recovery.removedAssetRefs) {
      const asset = [receipt.source.manifest, receipt.source.pdf].find(value => value.storageObjectRef === ref);
      if (!asset || immutableFileOrMissing(root, asset)) fail('GRADE7_MATH_RECAPS_RECOVERY_ASSET_CONFLICT');
    }
    return { recovery, removedAssets: [...recovery.removedAssetRefs], retainedSharedAssets: [...recovery.retainedSharedAssetRefs] };
  }
  const references = privateCandidateAssetReferences(root, [PDF_SHA256, MANIFEST_SHA256], 'GRADE7_MATH_RECAPS');
  let currentRecovery = recovery;
  for (const asset of [receipt.source.manifest, receipt.source.pdf]) {
    if (!asset.createdByThisRun) continue;
    if (currentRecovery.removedAssetRefs.includes(asset.storageObjectRef)) {
      if (immutableFileOrMissing(root, asset)) fail('GRADE7_MATH_RECAPS_RECOVERY_ASSET_CONFLICT');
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
    if (!immutable && !currentRecovery.removingAssetRefs.includes(asset.storageObjectRef)) fail('GRADE7_MATH_RECAPS_RECOVERY_ASSET_CONFLICT');
    if (immutable) fs.unlinkSync(immutable);
    currentRecovery = updateRecovery(recoveryFile, currentRecovery, {
      removingAssetRefs: currentRecovery.removingAssetRefs.filter(ref => ref !== asset.storageObjectRef),
      removedAssetRefs: [...currentRecovery.removedAssetRefs, asset.storageObjectRef],
    });
  }
  currentRecovery = updateRecovery(recoveryFile, currentRecovery, { phase: 'assets_cleaned' });
  return { recovery: currentRecovery, removedAssets: [...currentRecovery.removedAssetRefs], retainedSharedAssets: [...currentRecovery.retainedSharedAssetRefs] };
}

function validatePrivateRecapCandidates({ sourceRoot, receiptPath }) {
  const receipt = parseReceipt(readJson(regularFile(receiptPath, MAX_RECEIPT_BYTES, 'GRADE7_MATH_RECAPS_RECEIPT_INVALID'), 'GRADE7_MATH_RECAPS_RECEIPT_INVALID'));
  const root = realDirectory(sourceRoot, 'GRADE7_MATH_RECAPS_SOURCE_ROOT_INVALID');
  const candidateRoot = childDirectory(root, 'teacher-structure-candidates', 'GRADE7_MATH_RECAPS_CANDIDATE_ROOT_INVALID');
  const courseRoot = childDirectory(candidateRoot, String(receipt.target.courseId), 'GRADE7_MATH_RECAPS_COURSE_DIRECTORY_INVALID');
  const markerPath = path.join(courseRoot, MARKER);
  if (!inside(courseRoot, markerPath) || path.dirname(markerPath) !== courseRoot) fail('GRADE7_MATH_RECAPS_COMMIT_PATH_INVALID');
  const marker = readCandidate(markerPath);
  if (!marker) fail('GRADE7_MATH_RECAPS_COMMIT_MISSING');
  const backup = {
    courseId: receipt.target.courseId,
    anchorLessonId: receipt.target.anchorLessonId,
    entries: receipt.backup.entries.map(entry => ({
      ...entry,
      candidateRelativePath: `${receipt.target.courseId}/offline-${entry.sectionCode}.json`,
      previousEnvelopeBase64: null,
    })),
  };
  validateCommit(marker, backup, receipt);
  receipt.candidateWrites.forEach((write, index) => {
    const sectionCode = SECTIONS[index];
    const candidatePath = path.join(courseRoot, `offline-${sectionCode}.json`);
    if (!inside(courseRoot, candidatePath) || path.dirname(candidatePath) !== courseRoot) fail('GRADE7_MATH_RECAPS_CANDIDATE_PATH_INVALID');
    const bytes = readCandidate(candidatePath);
    if (!bytes || hash(bytes) !== write.appliedEnvelopeHash) fail('GRADE7_MATH_RECAPS_CANDIDATE_RECEIPT_MISMATCH');
    let envelope;
    try { envelope = JSON.parse(bytes.toString('utf8')); } catch { fail('GRADE7_MATH_RECAPS_CANDIDATE_INVALID'); }
    if (envelope?.schemaVersion !== 1 || envelope.courseId !== receipt.target.courseId || envelope.lessonId !== null
      || envelope.anchorLessonId !== receipt.target.anchorLessonId || envelope.sectionCode !== sectionCode
      || envelope.payload?.lessonId !== null || envelope.payload?.status !== 'pending_human_review'
      || envelope.payload?.source?.bindingScope !== 'course_source_anchor'
      || envelope.payloadHash !== hash(JSON.stringify(envelope.payload))
      || envelope.payload?.source?.pdfHash !== PDF_SHA256 || envelope.payload?.source?.manifestHash !== MANIFEST_SHA256
      || envelope.payload?.source?.contentDocumentVersionRef !== receipt.target.contentDocumentVersionRef
      || envelope.payload?.source?.bindingDocumentVersionRef !== receipt.target.bindingDocumentVersionRef
      || envelope.payload?.source?.bindingSectionVersionRef !== receipt.target.bindingSectionVersionRef) {
      fail('GRADE7_MATH_RECAPS_CANDIDATE_RECEIPT_MISMATCH');
    }
  });
  validateImmutable(root, receipt.source.pdf);
  validateImmutable(root, receipt.source.manifest);
  return { action: 'grade7_math_recaps_review_candidate_validate', courseId: receipt.target.courseId, anchorLessonId: receipt.target.anchorLessonId, sections: SECTIONS, databaseWrites: 0 };
}

function rollbackPrivateRecapCandidates({ sourceRoot, backupPath, receiptPath }) {
  const backupBytes = fs.readFileSync(regularFile(backupPath, MAX_BACKUP_BYTES, 'GRADE7_MATH_RECAPS_ROLLBACK_BACKUP_INVALID'));
  const backup = parseBackup(readJsonBytes(backupBytes, 'GRADE7_MATH_RECAPS_ROLLBACK_BACKUP_INVALID'));
  const receiptBytes = fs.readFileSync(regularFile(receiptPath, MAX_RECEIPT_BYTES, 'GRADE7_MATH_RECAPS_ROLLBACK_RECEIPT_INVALID'));
  const receipt = parseReceipt(readJsonBytes(receiptBytes, 'GRADE7_MATH_RECAPS_ROLLBACK_RECEIPT_INVALID'), backup);
  const root = realDirectory(sourceRoot, 'GRADE7_MATH_RECAPS_SOURCE_ROOT_INVALID');
  const assetLocks = acquireFixedIngressAssetLocks(root, [PDF_SHA256, MANIFEST_SHA256], 'GRADE7_MATH_RECAPS');
  let lock;
  try {
    const candidateRoot = childDirectory(root, 'teacher-structure-candidates', 'GRADE7_MATH_RECAPS_CANDIDATE_ROOT_INVALID');
    const courseRoot = childDirectory(candidateRoot, String(backup.courseId), 'GRADE7_MATH_RECAPS_COURSE_DIRECTORY_INVALID');
    lock = acquireLock(candidateRoot);
    const recoveryFile = recoveryPath(courseRoot);
    const markerPath = path.join(courseRoot, MARKER);
    if (!inside(courseRoot, markerPath) || path.dirname(markerPath) !== courseRoot) fail('GRADE7_MATH_RECAPS_COMMIT_PATH_INVALID');
    if (receipt.commit.commitMarkerWrite === 'already_applied') {
      // A replay owns neither the visible marker nor any candidate or source
      // asset. Its write-ahead recovery record can remain after an interrupted
      // best-effort cleanup. Consume only that exact, untouched marker-absent
      // record; a different receipt or a record which suggests a destructive
      // step remains fail-closed.
      if (receipt.candidateWrites.some(write => write.candidateWrite !== 'already_applied')
        || backup.entries.some(entry => entry.previousEnvelopeHash !== entry.appliedEnvelopeHash)) {
        fail('GRADE7_MATH_RECAPS_ROLLBACK_RECEIPT_INVALID');
      }
      const unchanged = backup.entries.map((entry, index) => {
        const candidatePath = path.join(courseRoot, `offline-${entry.sectionCode}.json`);
        if (!inside(courseRoot, candidatePath) || path.dirname(candidatePath) !== courseRoot) fail('GRADE7_MATH_RECAPS_CANDIDATE_PATH_INVALID');
        const state = candidateState(readCandidate(candidatePath), entry);
        if (state === 'conflict') fail('GRADE7_MATH_RECAPS_ROLLBACK_CONFLICT');
        return entry.sectionCode;
      });
      const marker = readCandidate(markerPath);
      if (!marker) fail('GRADE7_MATH_RECAPS_ROLLBACK_COMMIT_MISSING');
      validateCommit(marker, backup, receipt);
      const recovery = readRecovery(recoveryFile, backup, receipt, hash(backupBytes), hash(receiptBytes));
      if (recovery) {
        if (recovery.phase !== 'marker_absent' || recovery.removingAssetRefs.length || recovery.removedAssetRefs.length || recovery.retainedSharedAssetRefs.length) {
          fail('GRADE7_MATH_RECAPS_RECOVERY_INVALID');
        }
        fs.unlinkSync(recoveryFile);
      }
      return { action: 'grade7_math_recaps_review_candidate_rollback', removedCommit: false, restored: [], unchanged, removedAssets: [], retainedSharedAssets: [], resumed: Boolean(recovery), databaseWrites: 0, fileWrites: 0 };
    }
    const candidateStates = backup.entries.map((entry, index) => {
      const candidatePath = path.join(courseRoot, `offline-${entry.sectionCode}.json`);
      if (!inside(courseRoot, candidatePath) || path.dirname(candidatePath) !== courseRoot) fail('GRADE7_MATH_RECAPS_CANDIDATE_PATH_INVALID');
      const current = readCandidate(candidatePath);
      const state = candidateState(current, entry);
      if (state === 'conflict') fail('GRADE7_MATH_RECAPS_ROLLBACK_CONFLICT');
      return { entry, candidatePath, state, candidateWrite: receipt.candidateWrites[index].candidateWrite };
    });
    const marker = readCandidate(markerPath);
    let recovery = readRecovery(recoveryFile, backup, receipt, hash(backupBytes), hash(receiptBytes));
    let resumed = Boolean(recovery);
    // A fresh receipt can become durable immediately before its write-ahead
    // recovery record. Recover that exact window only when none of the four
    // sidecars or the group marker became visible and every receipt-created
    // immutable object is still present. A partial asset set stays fail-closed.
    if (!recovery && !marker && candidateStates.every(item => item.state === 'unchanged')) {
      if (receipt.commit.commitMarkerWrite !== 'applied'
        || receipt.candidateWrites.some(write => write.candidateWrite !== 'applied')
        || backup.entries.some(entry => entry.previousEnvelopeHash !== null)
        || receiptCreatedAssetRecoveryState(root, receipt) !== 'recover') {
        return { action: 'grade7_math_recaps_review_candidate_rollback', removedCommit: false, restored: [], unchanged: candidateStates.map(item => item.entry.sectionCode), removedAssets: [], retainedSharedAssets: [], resumed: false, databaseWrites: 0, fileWrites: 0 };
      }
      const created = ensureRecovery(recoveryFile, backup, receipt, hash(backupBytes), hash(receiptBytes), 'marker_absent');
      recovery = created.recovery;
      resumed = created.resumed;
    }
    if (!recovery) {
      const created = ensureRecovery(recoveryFile, backup, receipt, hash(backupBytes), hash(receiptBytes));
      recovery = created.recovery;
      resumed = created.resumed;
    }
    let removedCommit = false;
    if (marker) {
      validateCommit(marker, backup, receipt);
      // Rehash every immutable input before hiding the group or deleting an
      // object. A later release cannot trust an existence check alone.
      validateImmutable(root, receipt.source.pdf);
      validateImmutable(root, receipt.source.manifest);
      if (!recoveryPhaseAtLeast(recovery, 'marker_validated')) recovery = updateRecovery(recoveryFile, recovery, { phase: 'marker_validated' });
      fs.unlinkSync(markerPath);
      removedCommit = true;
      if (!recoveryPhaseAtLeast(recovery, 'marker_removed')) recovery = updateRecovery(recoveryFile, recovery, { phase: 'marker_removed' });
    } else if (recovery.phase !== 'marker_absent' && !recoveryPhaseAtLeast(recovery, 'marker_validated')) {
      fail('GRADE7_MATH_RECAPS_ROLLBACK_COMMIT_MISSING');
    }

    let fileWrites = removedCommit ? 1 : 0;
    const restored = [];
    const unchanged = [];
    for (const item of candidateStates) {
      if (item.candidateWrite !== 'applied') { unchanged.push(item.entry.sectionCode); continue; }
      if (item.state === 'unchanged') { unchanged.push(item.entry.sectionCode); continue; }
      if (item.entry.previous === null) fs.unlinkSync(item.candidatePath);
      else atomicReplace(item.candidatePath, item.entry.previous);
      restored.push(item.entry.sectionCode);
      fileWrites += 1;
    }

    if (!recoveryPhaseAtLeast(recovery, 'candidates_restored')) recovery = updateRecovery(recoveryFile, recovery, { phase: 'candidates_restored' });
    const cleanup = cleanupReceiptCreatedAssets(root, receipt, recoveryFile, recovery);
    const cleaned = { removedAssets: cleanup.removedAssets, retainedSharedAssets: cleanup.retainedSharedAssets };
    fileWrites += cleaned.removedAssets.filter(ref => !recovery.removedAssetRefs.includes(ref)).length;
    try { fs.unlinkSync(recoveryFile); }
    catch (error) { if (!error || error.code !== 'ENOENT') throw error; }
    return { action: 'grade7_math_recaps_review_candidate_rollback', removedCommit, restored, unchanged, ...cleaned, resumed, databaseWrites: 0, fileWrites };
  } finally {
    try {
      if (lock) releasePrivateTextbookCandidateLock(lock);
    } finally {
      releaseFixedIngressAssetLocks(assetLocks);
    }
  }
}

module.exports = { rollbackPrivateRecapCandidates, validatePrivateRecapCandidates };

if (require.main === module) {
  try {
    const result = process.argv.includes('--validate')
      ? validatePrivateRecapCandidates({ sourceRoot: flag('source-root'), receiptPath: flag('receipt') })
      : rollbackPrivateRecapCandidates({ sourceRoot: flag('source-root'), backupPath: flag('backup'), receiptPath: flag('receipt') });
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE7_MATH_RECAPS_ROLLBACK_FAILED'}\n`);
    process.exitCode = 1;
  }
}
