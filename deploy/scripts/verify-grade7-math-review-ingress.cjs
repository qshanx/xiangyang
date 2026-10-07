#!/usr/bin/env node
'use strict';

// This preflight runs before a domestic release creates an archive, installs
// dependencies, backs up PostgreSQL, or starts a migration. It reads only the
// two fixed teacher-review packages and never writes application or database
// state. The later import and rollback validators remain authoritative for the
// private candidate sidecars.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_INGRESS_PARENT = '/home/xiangyang-deploy/.xiangyang-textbook-ingress';
const DEFAULT_MARKER_PARENT = '/data';
const HASH = /^[a-f0-9]{64}$/;
const RECAP_SECTIONS = ['1-6', '2-5', '3-4', '5-4'];

const CONTRACTS = Object.freeze([
  Object.freeze({
    kind: 'triangle',
    packageRef: 'grade7-upper-math-1-1-triangle-review-candidate-v1',
    ingressDir: '20261006-grade7-upper-math-1-1-triangle-review-candidate-v1',
    marker: 'xiangyang-grade7-upper-math-1-1-triangle-review-candidate-v1.applied.json',
    maximumReceiptBytes: 64 * 1024,
    files: Object.freeze([
      Object.freeze({ name: 'candidate.json', sha256: '2e4db3fcdfe4f268b7a4cc043eed2fa7342657ded854e4735c1fcef1650ed2c4' }),
      Object.freeze({ name: 'manifest.json', sha256: 'f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f', sizeBytes: 293724 }),
      Object.freeze({ name: 'source.pdf', sha256: '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea', sizeBytes: 156873941 }),
    ]),
  }),
  Object.freeze({
    kind: 'recaps',
    packageRef: 'grade7-upper-math-recaps-review-candidate-v1',
    ingressDir: '20261006-grade7-upper-math-recaps-review-candidate-v1',
    marker: 'xiangyang-grade7-upper-math-recaps-review-candidate-v1.applied.json',
    maximumReceiptBytes: 2 * 1024 * 1024,
    files: Object.freeze([
      Object.freeze({ name: 'manifest.json', sha256: 'f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f', sizeBytes: 293724 }),
      Object.freeze({ name: 'recaps.json', sha256: '79118e5929a489e4ac6d888e8cb0044a9594aeb7c892dbe650cd4456d80ca5f6' }),
      Object.freeze({ name: 'source.pdf', sha256: '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea', sizeBytes: 156873941 }),
    ]),
  }),
]);

function fail(code) { throw new Error(code); }
function digest(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); }
function isRecord(value) { return Boolean(value) && typeof value === 'object' && !Array.isArray(value); }
function nonEmpty(value) { return typeof value === 'string' && value.length > 0; }
function positiveInteger(value) { return Number.isSafeInteger(value) && value > 0; }
function fixedChild(parent, name, code) {
  if (!path.isAbsolute(parent) || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) fail(code);
  const root = path.resolve(parent);
  const child = path.resolve(root, name);
  if (path.dirname(child) !== root) fail(code);
  return child;
}
function lstat(pathname, code) {
  try { return fs.lstatSync(pathname); } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    fail(code);
  }
}
function realDirectory(pathname, code) {
  if (!path.isAbsolute(pathname)) fail(code);
  const requested = path.resolve(pathname);
  const stat = lstat(requested, code);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink()) fail(code);
  let actual;
  try { actual = fs.realpathSync(requested); } catch { fail(code); }
  const actualStat = lstat(actual, code);
  if (!actualStat || !actualStat.isDirectory() || actualStat.isSymbolicLink()) fail(code);
  return actual;
}
function requiredRegularFile(pathname, maximumBytes, code) {
  const stat = lstat(pathname, code);
  if (!stat || !stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > maximumBytes) fail(code);
  return stat;
}
function readBytes(pathname, code) {
  try { return fs.readFileSync(pathname); } catch { fail(code); }
}
function directoryEntries(pathname, code) {
  try { return fs.readdirSync(pathname).sort(); } catch { fail(code); }
}
function readReceipt(pathname, maximumBytes, code) {
  if (!positiveInteger(maximumBytes)) fail(code);
  requiredRegularFile(pathname, maximumBytes, code);
  try { return JSON.parse(fs.readFileSync(pathname, 'utf8')); } catch { fail(code); }
}
function sourceReference(hash) { return `sha256/${hash.slice(0, 2)}/${hash}`; }
function hashValue(value) { return typeof value === 'string' && HASH.test(value); }
function receiptAssetMatches(value, file) {
  return isRecord(value) && positiveInteger(file?.sizeBytes)
    && value.sha256 === file.sha256 && value.storageObjectRef === sourceReference(file.sha256)
    && value.sizeBytes === file.sizeBytes && typeof value.createdByThisRun === 'boolean';
}

function validateTriangleReceipt(value, contract) {
  const pdf = contract.files.find(file => file.name === 'source.pdf');
  const manifest = contract.files.find(file => file.name === 'manifest.json');
  if (!pdf || !manifest || !isRecord(value)
    || value.action !== 'grade7_math_triangle_review_candidate_import'
    || value.packageRef !== contract.packageRef
    || value.applied !== true || value.databaseWrites !== 0
    || !['applied', 'already_applied'].includes(value.candidateWrite)
    || !positiveInteger(value.target?.courseId) || !positiveInteger(value.target?.lessonId) || !positiveInteger(value.target?.knowledgeBaseId)
    || !nonEmpty(value.target?.contentDocumentVersionRef) || !nonEmpty(value.target?.bindingDocumentVersionRef) || !nonEmpty(value.target?.bindingSectionVersionRef)
    || value.structure?.sectionCode !== '1-1' || value.structure?.title !== '认识三角形'
    || value.structure?.themes !== 5 || value.structure?.knowledgePoints !== 18 || value.structure?.questions !== 34
    || value.structure?.status !== 'pending_human_review'
    || !receiptAssetMatches(value.source?.pdf, pdf)
    || !receiptAssetMatches(value.source?.manifest, manifest)
    || !hashValue(value.backup?.appliedEnvelopeHash)
    || (value.backup?.previousEnvelopeHash !== null && !hashValue(value.backup?.previousEnvelopeHash))) {
    fail('GRADE7_MATH_TRIANGLE_REVIEW_RECEIPT_INVALID');
  }
}

function validateRecapsReceipt(value, contract) {
  const pdf = contract.files.find(file => file.name === 'source.pdf');
  const manifest = contract.files.find(file => file.name === 'manifest.json');
  if (!pdf || !manifest || !isRecord(value)
    || value.action !== 'grade7_math_recaps_review_candidate_import'
    || value.packageRef !== contract.packageRef
    || value.applied !== true || value.databaseWrites !== 0
    || !positiveInteger(value.target?.courseId) || !positiveInteger(value.target?.anchorLessonId)
    || !nonEmpty(value.target?.contentDocumentVersionRef) || !nonEmpty(value.target?.bindingDocumentVersionRef) || !nonEmpty(value.target?.bindingSectionVersionRef)
    || !Array.isArray(value.candidateWrites) || value.candidateWrites.length !== RECAP_SECTIONS.length
    || !Array.isArray(value.backup?.entries) || value.backup.entries.length !== RECAP_SECTIONS.length
    || !isRecord(value.commit) || value.commit.candidateRelativePath !== `${value.target.courseId}/offline-1-6-2-5-3-4-5-4.commit.json`
    || !hashValue(value.commit.commitHash) || !['applied', 'already_applied'].includes(value.commit.commitMarkerWrite)
    || !receiptAssetMatches(value.source?.pdf, pdf)
    || !receiptAssetMatches(value.source?.manifest, manifest)
    || value.source?.identity?.pdfSha256 !== pdf.sha256 || value.source?.identity?.manifestSha256 !== manifest.sha256
    || value.source?.identity?.contentDocumentVersionRef !== value.target.contentDocumentVersionRef
    || value.source?.identity?.bindingDocumentVersionRef !== value.target.bindingDocumentVersionRef
    || value.source?.identity?.bindingSectionVersionRef !== value.target.bindingSectionVersionRef
    || !['manifest', 'registered_pdf'].includes(value.source?.identity?.sourceMode)) {
    fail('GRADE7_MATH_RECAPS_REVIEW_RECEIPT_INVALID');
  }
  for (const [index, sectionCode] of RECAP_SECTIONS.entries()) {
    const candidate = value.candidateWrites[index];
    const backup = value.backup.entries[index];
    if (!isRecord(candidate) || candidate.sectionCode !== sectionCode || !['applied', 'already_applied'].includes(candidate.candidateWrite)
      || !hashValue(candidate.appliedEnvelopeHash)
      || !isRecord(backup) || backup.sectionCode !== sectionCode || backup.appliedEnvelopeHash !== candidate.appliedEnvelopeHash
      || (backup.previousEnvelopeHash !== null && !hashValue(backup.previousEnvelopeHash))) {
      fail('GRADE7_MATH_RECAPS_REVIEW_RECEIPT_INVALID');
    }
  }
}

function validateReceipt(value, contract) {
  if (contract.kind === 'triangle') return validateTriangleReceipt(value, contract);
  if (contract.kind === 'recaps') return validateRecapsReceipt(value, contract);
  fail('TEXTBOOK_REVIEW_CONTRACT_INVALID');
}

function validateIngress(ingressPath, contract) {
  const root = lstat(ingressPath, 'TEXTBOOK_REVIEW_INGRESS_UNAVAILABLE');
  if (!root) fail('TEXTBOOK_REVIEW_INGRESS_UNAVAILABLE');
  if (!root.isDirectory() || root.isSymbolicLink()) fail('TEXTBOOK_REVIEW_INGRESS_INVALID');
  const expected = [...contract.files].map(file => file.name).sort();
  const actual = directoryEntries(ingressPath, 'TEXTBOOK_REVIEW_INGRESS_INVALID');
  if (actual.length !== expected.length || actual.some((name, index) => name !== expected[index])) fail('TEXTBOOK_REVIEW_INGRESS_LAYOUT_INVALID');
  for (const file of contract.files) {
    if (!hashValue(file.sha256)) fail('TEXTBOOK_REVIEW_CONTRACT_INVALID');
    const filePath = fixedChild(ingressPath, file.name, 'TEXTBOOK_REVIEW_INGRESS_PATH_INVALID');
    requiredRegularFile(filePath, 512 * 1024 * 1024, 'TEXTBOOK_REVIEW_INGRESS_FILE_INVALID');
    if (digest(readBytes(filePath, 'TEXTBOOK_REVIEW_INGRESS_FILE_INVALID')) !== file.sha256) fail('TEXTBOOK_REVIEW_INGRESS_HASH_MISMATCH');
  }
}

function verifyPackage({ ingressParent, markerParent, contract }) {
  const verifiedMarkerParent = realDirectory(markerParent, 'TEXTBOOK_REVIEW_MARKER_PARENT_INVALID');
  const markerPath = fixedChild(verifiedMarkerParent, contract.marker, 'TEXTBOOK_REVIEW_MARKER_PATH_INVALID');
  const marker = lstat(markerPath, 'TEXTBOOK_REVIEW_MARKER_INVALID');
  if (marker) {
    if (!marker.isFile() || marker.isSymbolicLink()) fail('TEXTBOOK_REVIEW_MARKER_INVALID');
    validateReceipt(readReceipt(markerPath, contract.maximumReceiptBytes, 'TEXTBOOK_REVIEW_MARKER_INVALID'), contract);
    return { packageRef: contract.packageRef, source: 'marker' };
  }
  const verifiedIngressParent = realDirectory(ingressParent, 'TEXTBOOK_REVIEW_INGRESS_PARENT_INVALID');
  const ingressPath = fixedChild(verifiedIngressParent, contract.ingressDir, 'TEXTBOOK_REVIEW_INGRESS_PATH_INVALID');
  validateIngress(ingressPath, contract);
  return { packageRef: contract.packageRef, source: 'ingress' };
}

function verifyTextbookReviewIngress({ ingressParent = DEFAULT_INGRESS_PARENT, markerParent = DEFAULT_MARKER_PARENT, contracts = CONTRACTS } = {}) {
  if (!Array.isArray(contracts) || contracts.length === 0) fail('TEXTBOOK_REVIEW_CONTRACT_INVALID');
  const packages = contracts.map(contract => verifyPackage({ ingressParent, markerParent, contract }));
  return { event: 'textbook_review_ingress_preflight', packages };
}

module.exports = { CONTRACTS, validateRecapsReceipt, validateTriangleReceipt, verifyTextbookReviewIngress };

if (require.main === module) {
  try {
    process.stdout.write(`${JSON.stringify(verifyTextbookReviewIngress())}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : 'TEXTBOOK_REVIEW_INGRESS_PREFLIGHT_FAILED'}\n`);
    process.exitCode = 1;
  }
}
