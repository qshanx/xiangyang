import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { createRequire } from 'node:module'
import { loadConfig, validateLocalFiles, runOperation, quote } from '../textbook-upload.mjs'
const require = createRequire(import.meta.url)
const C = require('../textbook-upload-contract.cjs')
const S = require('../textbook-upload-server.cjs')
const temp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'textbook-upload-')))
function fixture(root = temp()) {
  const pdf = Buffer.from('%PDF-1.7 test source'); const sourceSHA = C.hash(pdf)
  const pkg = { schema: 'textbook-maintenance-v1', sourceSHA, batchId: 'book-test', serverBatchRoot: `${C.BASE}/${sourceSHA}/book-test`, sourcePages: 2, sourceSizeBytes: pdf.length, sourceFileName: 'book.pdf', grade: { id: 6, code: 'grade_7' }, subject: { id: 1, code: 'chinese' }, humanReview: 'pending', retrievalMode: 'lexical', localBundleSHA: 'b'.repeat(64), assetInventory: [], blocks: [{ key: 'b1', role: 'lesson_body', text: '第一课正文①', sourceRefs: [{ sourceSHA, physicalPage: 1, bbox: [1, 2, 3, 4] }] }, { key: 'b2', role: 'lesson_body', text: '第二页全文', sourceRefs: [{ sourceSHA, physicalPage: 2 }] }], entities: [{ key: 'e1', name: '课文', type: 'work', blockKeys: ['b1', 'b2'] }], chunks: [{ key: 'c1', text: '第一课正文①\n第二页全文', blockKeys: ['b1', 'b2'], physicalPages: [1, 2] }], relations: [{ key: 'r1', fromKey: 'e1', toKey: 'b1', type: 'body' }], figures: [], issues: [{ key: 'i1', type: 'human_pending' }], directory: { book: '测试教材', sourceSHA, units: [{ unit: 1, physicalStart: 1, physicalEnd: 2 }], sections: [{ key: 'u1-s1', unit: 1, title: '第一课', physicalPageStart: 1, order: 1, blockKeys: ['b1', 'b2'], entityKeys: ['e1'], figureKeys: [] }] } }
  const bytes = Buffer.from(JSON.stringify(pkg)); const packageSHA = C.hash(bytes)
  const r = { operation: 'preflight', sourceSHA, packageSHA, batchId: pkg.batchId, candidateBatchId: pkg.batchId, serverBatchRoot: pkg.serverBatchRoot, sourcePages: 2, grade: pkg.grade, subject: pkg.subject, actorId: 1, candidateName: '测试教材【人工待核】', expectedDatabase: 'xiangyang_db', expectedDatabaseUser: 'xiangyang_db', idempotencyPrefix: 'textbook-upload-v1', targetDocumentId: null, expectedCurrentVersionRef: null, files: [{ path: 'book-package.json', sizeBytes: bytes.length, sha256: packageSHA }, { path: 'original.pdf', sizeBytes: pdf.length, sha256: sourceSHA }] }
  fs.writeFileSync(path.join(root, 'book-package.json'), bytes); fs.writeFileSync(path.join(root, 'original.pdf'), pdf)
  return { root, pkg, r, pdf, bytes }
}
test('package contract rejects missing pages, foreign relations, approval and escaped assets', () => {
  const { pkg, r } = fixture(); C.validatePackage(pkg, r)
  for (const edit of [p => p.blocks.pop(), p => p.relations[0].toKey = 'foreign', p => p.humanReview = 'approved', p => p.blocks[0].sourceRefs[0].sourceSHA = 'f'.repeat(64)]) {
    const copy = structuredClone(pkg); edit(copy); assert.throws(() => C.validatePackage(copy, r))
  }
  assert.throws(() => C.validateRequest({ ...r, files: [...r.files, { path: 'assets/../escape', sizeBytes: 1, sha256: r.sourceSHA }] }), /UNSAFE_FILE_PATH/)
  assert.throws(() => C.validateRequest({ ...r, serverBatchRoot: '/tmp/other' }), /SERVER_ROOT_MISMATCH/)
})
test('schema length constraints block before artifact writing', () => {
  const { pkg, r } = fixture(); pkg.entities[0].name = 'x'.repeat(501)
  assert.throws(() => C.artifacts(pkg, r, 'document-version:1:1', { structureContentHash: () => '', assertArtifactInput: () => {} }), /CONTENT_FIELD_LENGTH/)
})
test('bbox tolerance does not normalize text, other numbers or page identity', () => {
  assert.deepEqual(C.semantic({ bbox: [483.19371524310117] }), C.semantic({ bbox: [483.1937152431012] }))
  assert.notDeepEqual(C.semantic({ text: '正文①' }), C.semantic({ text: '正文' }))
  assert.notDeepEqual(C.semantic({ number: 1.000000001 }), C.semantic({ number: 1 }))
})
test('local source checksum and realpath checks reject modified files', async () => {
  const { root, pkg, r } = fixture()
  const config = { schemaVersion: 1, serverHost: '47.104.247.126', serverPort: 22, serverUser: 'root', expectedDatabase: 'xiangyang_db', expectedDatabaseUser: 'xiangyang_db', credentialsFile: 'backend/.env.local', packagePath: 'book-package.json', sourcePath: 'original.pdf', assetDirectory: '.', receiptDirectory: 'receipts', packageSHA: r.packageSHA, actorId: 1, candidateName: '测试教材' }
  const file = path.join(root, 'config.json'); fs.writeFileSync(file, JSON.stringify(config))
  const c = loadConfig(file); await validateLocalFiles(c)
  fs.writeFileSync(path.join(root, 'original.pdf'), Buffer.alloc(pkg.sourceSizeBytes))
  await assert.rejects(validateLocalFiles(c), /LOCAL_FILE_HASH_MISMATCH/)
})
test('file transfer publishes only verified files and resumes after interruption', async () => {
  const root = temp(); const a = Buffer.from('first'); const b = Buffer.from('second')
  const files = [{ path: 'assets/a.bin', sizeBytes: a.length, sha256: C.hash(a) }, { path: 'assets/b.bin', sizeBytes: b.length, sha256: C.hash(b) }]
  const r = { serverBatchRoot: root, files, transferFiles: files.map(f => f.path) }
  await assert.rejects(S.receiveFiles(r, new S.Reader(Readable.from([a, b.subarray(0, 2)]))), /TRANSFER_INTERRUPTED/)
  assert.equal(fs.readFileSync(path.join(root, 'assets/a.bin'), 'utf8'), 'first')
  assert.equal(fs.existsSync(path.join(root, 'assets/b.bin')), false)
  assert.equal(fs.readdirSync(path.join(root, 'assets')).some(x => x.includes('.part-')), false)
  const result = await S.receiveFiles({ ...r, transferFiles: ['assets/b.bin'] }, new S.Reader(Readable.from([b])))
  assert.equal(result.receivedFiles, 1); assert.equal(fs.readFileSync(path.join(root, 'assets/b.bin'), 'utf8'), 'second')
  await assert.rejects(S.receiveFiles({ ...r, transferFiles: ['assets/a.bin'] }, new S.Reader(Readable.from([a]))), /EXISTING_ASSET_CONFLICT/)
})
test('transfer hash mismatch and symlink paths never publish bad input', async () => {
  const root = temp(); const bytes = Buffer.from('bad')
  const r = { serverBatchRoot: root, files: [{ path: 'assets/a', sizeBytes: 3, sha256: C.hash('good') }], transferFiles: ['assets/a'] }
  await assert.rejects(S.receiveFiles(r, new S.Reader(Readable.from([bytes]))), /TRANSFER_HASH_MISMATCH/)
  assert.equal(fs.existsSync(path.join(root, 'assets/a')), false)
  fs.symlinkSync(temp(), path.join(root, 'link'))
  assert.throws(() => S.safeFile(root, 'link/file', true), /SYMLINK_PATH_REJECTED/)
})
test('request framing handles arbitrary boundaries and rejects trailing bytes', async () => {
  const reader = new S.Reader(Readable.from([Buffer.from('{"a":'), Buffer.from('1}\nabc')]))
  assert.equal(await reader.line(), '{"a":1}'); assert.equal((await reader.read(3)).toString(), 'abc'); await reader.eof()
  const trailing = new S.Reader(Readable.from([Buffer.from('extra')]))
  await assert.rejects(trailing.eof(), /TRAILING_TRANSFER_DATA/)
})
test('ready replay goes straight to verify with zero transfers or writes', async () => {
  const { r } = fixture(); const calls = []
  const result = await runOperation('upload', { request: r }, async q => { calls.push(q.operation); return q.operation === 'preflight' ? { phase: 'ready', missingFiles: [] } : { documentId: 521, versionRef: 'document-version:521:1' } })
  assert.deepEqual(calls, ['preflight', 'verify']); assert.equal(result.transferredFiles, 0); assert.equal(result.replayed, true)
})
test('retry transfers only missing assets and fences runtime and target snapshot', async () => {
  const { r } = fixture(); const calls = []
  await runOperation('upload', { request: r }, async (q, files) => { calls.push({ q, files }); return q.operation === 'preflight' ? { phase: 'building', missingFiles: ['assets/b'], runtimeFingerprint: 'runtime', targetSnapshot: 'target' } : { phase: 'verified' } })
  assert.deepEqual(calls.map(c => c.q.operation), ['preflight', 'receive', 'write'])
  assert.deepEqual(calls[1].files, ['assets/b']); assert.equal(calls[2].q.expectedRuntimeFingerprint, 'runtime'); assert.equal(calls[2].q.expectedTargetSnapshot, 'target')
})
test('concurrent/busy and failed transfer stop without a database write', async () => {
  const { r } = fixture(); const calls = []
  await assert.rejects(runOperation('upload', { request: r }, async q => { calls.push(q.operation); if (q.operation === 'preflight') return { phase: 'awaiting_files', missingFiles: ['original.pdf'] }; throw Error('BOOK_UPLOAD_BUSY') }), /BOOK_UPLOAD_BUSY/)
  assert.deepEqual(calls, ['preflight', 'receive'])
})
test('diagnostics redact arbitrary ORM errors and credentials', () => {
  assert.deepEqual(S.failure(Error('postgresql://user:password@host/db raw textbook'), 'write'), { phase: 'write', status: 'failed', code: 'MAINTENANCE_FAILED' })
  assert.equal(S.failure(Error('TARGET_SCOPE_CHANGED'), 'write').code, 'TARGET_SCOPE_CHANGED')
  assert.equal(quote("safe'path"), "'safe'\\''path'")
})

test('wrong DB and incompatible runtime are rejected before file inspection', async () => {
  const { r } = fixture()
  const p = { $queryRawUnsafe: async () => [{ database: 'staging', username: 'xiangyang_db' }] }
  await assert.rejects(S.preflight({ p }, r), /DATABASE_IDENTITY_MISMATCH/)
  p.$queryRawUnsafe = async () => [{ database: 'xiangyang_db', username: 'xiangyang_db' }]
  p.grade = { findUnique: async () => ({ code: 'grade_7' }) }; p.subject = { findUnique: async () => ({ code: 'chinese' }) }; p.user = { findUnique: async () => ({ status: 1 }) }
  await assert.rejects(S.preflight({ p, service: {}, fingerprint: 'changed' }, r), /INCOMPATIBLE_VERSIONING_SERVICE/)
  await assert.rejects(S.preflight({ p, service: { resumeBuilding() {}, assertArtifactInput() {}, promoteDocument(input, callback) {} }, fingerprint: 'changed' }, { ...r, expectedRuntimeFingerprint: 'expected' }), /RUNTIME_CHANGED_SINCE_PREFLIGHT/)
})
test('existing manual edits in an unsealed candidate cannot be overwritten', async () => {
  const f = fixture(); const ctx = databaseHarness(f)
  ctx.state.pages = [{ content: '教师输入' }]
  await assert.rejects(S.write(ctx, { ...f.r, serverBatchRoot: f.root }, f.pkg, { missingFiles: [] }), /UNSEALED_PAGE_PROJECTION_EXISTS/)
  assert.deepEqual(ctx.calls, []); assert.equal(ctx.state.pages[0].content, '教师输入')
})
// A transactional harness verifies orchestration failures; it is not a real-DB acceptance claim.
function databaseHarness(f) {
  const state = { docs: [], versions: [], pages: [], content: [], blocks: [], chunks: [], outlines: [], sections: [] }
  const clone = v => JSON.parse(JSON.stringify(v))
  const kb = { id: 154, description: `[book-batch:${f.r.candidateBatchId}:${f.r.sourceSHA}]`, status: 0, isActive: 0, gradeId: 6, subjectId: 1 }
  const doc = { id: 521, knowledgeBaseId: 154, fileHash: f.r.sourceSHA, currentReadyVersionId: null, nextVersionGeneration: 0, updatedAt: 'before', knowledgeBase: kb }; state.docs.push(doc)
  const p = {
    knowledgeDocument: { findMany: async () => clone(state.docs), findUnique: async () => clone(state.docs[0]) },
    knowledgeDocumentVersion: { findFirst: async ({ where }) => clone(state.versions.find(v => v.idempotencyKey === where.idempotencyKey) || null) },
    course: { count: async () => 0 },
    courseContentScopeBinding: { count: async () => 0 },
    documentContent: { findMany: async () => clone(state.pages), deleteMany: async () => { state.pages = [] }, createMany: async ({ data }) => { state.pages = clone(data) } },
    $executeRawUnsafe: async () => 1,
    $transaction: async fn => { const before = clone(state); try { return await fn(p) } catch (e) { Object.assign(state, before); throw e } },
  }
  const names = ['documentVersionContent', 'documentVersionBlock', 'documentVersionChunk', 'documentOutlineVersion', 'documentSectionVersion']
  const arrays = ['content', 'blocks', 'chunks', 'outlines', 'sections']
  names.forEach((name, i) => { p[name] = { findMany: async () => clone(state[arrays[i]].map(row => name === 'documentSectionVersion' ? { ...row, outlineVersion: { outlineRef: row.outlineRef } } : row)) } })
  const calls = []; let failPromotion = true
  const service = {
    structureContentHash: (...rows) => C.hash(C.stable(rows.map(group => group.map(x => [x.contentRef || x.blockRef || x.chunkRef || x.outlineRef || x.sectionRef, x.contentHash]).sort()))),
    assertArtifactInput: () => {},
    begin: async input => { calls.push('begin'); state.docs[0].nextVersionGeneration++; state.docs[0].updatedAt = 'after-allocation'; const v = { id: 16, documentId: 521, versionRef: 'document-version:521:1', status: 'building', stateVersion: 1, structureContentHash: null, idempotencyKey: input.idempotencyKey, retrievalMode: 'lexical', source: { storageObjectRef: 'test-source' } }; state.versions.push(v); return { ...clone(v), attemptToken: 'attempt' } },
    resumeBuilding: async () => { calls.push('resume'); return { ...clone(state.versions[0]), attemptToken: 'resumed' } },
    writeArtifacts: async input => { calls.push('writeArtifacts'); names.forEach((name, i) => state[arrays[i]] = clone(input[['contents', 'blocks', 'chunks', 'outlines', 'sections'][i]])); Object.assign(state.versions[0], { artifactManifest: clone(input.manifest), structureContentHash: input.structureContentHash }); return { stateVersion: 1 } },
    promoteDocument: async (input, work) => { calls.push('promote'); return p.$transaction(async t => { await work(t, input.versionRef); if (failPromotion) { failPromotion = false; throw Error('SIMULATED_PROMOTION_FAILURE') }; state.versions[0].status = 'ready'; state.docs[0].currentReadyVersionId = 16 }) },
  }
  const storage = { acceptStaging: async () => ({ sha256: f.r.sourceSHA }), openImmutableRead: async () => ({ stream: Readable.from([f.pdf]) }) }
  return { p, service, storage, cfg: { DOCUMENT_VERSION_SOURCE_INCOMING_ROOT: f.root }, fingerprint: 'test-runtime', state, calls }
}
test('promotion failure rolls back pages; retry resumes same version and ready replay is read-only', async () => {
  const f = fixture(); const ctx = databaseHarness(f); const r = { ...f.r, serverBatchRoot: f.root }
  await assert.rejects(S.write(ctx, r, f.pkg, { missingFiles: [] }), /SIMULATED_PROMOTION_FAILURE/)
  assert.equal(ctx.state.pages.length, 0); assert.equal(ctx.state.docs[0].currentReadyVersionId, null); assert.equal(ctx.state.versions.length, 1)
  const result = await S.write(ctx, r, f.pkg, { missingFiles: [] })
  assert.equal(result.versionRef, 'document-version:521:1'); assert.equal(ctx.state.pages.length, 2)
  assert.equal(ctx.calls.filter(c => c === 'begin').length, 1); assert.equal(ctx.calls.filter(c => c === 'writeArtifacts').length, 1); assert.equal(ctx.calls.filter(c => c === 'resume').length, 1)
  const calls = ctx.calls.length; const replay = await S.write(ctx, r, f.pkg, { missingFiles: [] })
  assert.equal(replay.replayed, true); assert.equal(ctx.calls.length, calls)
})
test('changed teacher text, source or active target prevents successful readback/write', async () => {
  const f = fixture(); const ctx = databaseHarness(f); const r = { ...f.r, serverBatchRoot: f.root }
  await assert.rejects(S.write(ctx, r, f.pkg, { missingFiles: [] }))
  await S.write(ctx, r, f.pkg, { missingFiles: [] })
  ctx.state.pages[0].content += '教师修订'
  await assert.rejects(S.verify(ctx, r, f.pkg, ctx.state.docs[0]), /READBACK_PAGE_MISMATCH/)
  ctx.state.docs[0].knowledgeBase.isActive = 1
  await assert.rejects(S.write(ctx, r, f.pkg, { missingFiles: [] }), /TARGET_SCOPE_CHANGED/)
})
test('readback detects altered private body even if its stored content hash was not updated', async () => {
  const f = fixture(); const ctx = databaseHarness(f); const r = { ...f.r, serverBatchRoot: f.root }
  await assert.rejects(S.write(ctx, r, f.pkg, { missingFiles: [] }))
  await S.write(ctx, r, f.pkg, { missingFiles: [] })
  ctx.state.blocks[0].content += '篡改'
  await assert.rejects(S.verify(ctx, r, f.pkg, ctx.state.docs[0]), /READBACK_BODY_MISMATCH/)
})
test('version-level course binding is protected even when course default KB is unset', async () => {
  const f = fixture(); const ctx = databaseHarness(f)
  ctx.p.courseContentScopeBinding.count = async () => 1
  await assert.rejects(S.write(ctx, { ...f.r, serverBatchRoot: f.root }, f.pkg, { missingFiles: [] }), /TARGET_HAS_VERSION_BINDINGS/)
  assert.deepEqual(ctx.calls, [])
})

test('preflight contract rejects duplicate/empty section keys, illegal order and oversized book title', () => {
  const { pkg, r } = fixture()
  for (const edit of [p => p.directory.sections.push(structuredClone(p.directory.sections[0])), p => p.directory.sections[0].key = '', p => p.directory.sections[0].order = '1', p => p.directory.sections[0].order = -1, p => p.directory.sections[0].order = 2147483648, p => p.directory.book = 'x'.repeat(501)]) {
    const changed = structuredClone(pkg); edit(changed)
    assert.throws(() => C.validatePackage(changed, r))
  }
})
test('readback rejects source, display and relationship drift with unchanged body hashes', async () => {
  const f = fixture(); const ctx = databaseHarness(f); const r = { ...f.r, serverBatchRoot: f.root }
  await assert.rejects(S.write(ctx, r, f.pkg, { missingFiles: [] }))
  await S.write(ctx, r, f.pkg, { missingFiles: [] })
  for (const [table, field, value] of [['content', 'pageNumber', 2], ['content', 'metadata', { sourceRefs: [] }], ['blocks', 'source', { sourceRefs: [] }], ['blocks', 'normalizedContent', 'changed'], ['blocks', 'isRagEligible', false], ['chunks', 'blockIdRange', [999]], ['outlines', 'pageEnd', 1], ['sections', 'pageNumber', 2], ['pages', 'metadata', { versionRef: 'document-version:521:1', sourceSHA: 'f'.repeat(64) }]]) {
    const row = ctx.state[table][0]; const previous = row[field]; row[field] = value
    await assert.rejects(S.verify(ctx, r, f.pkg, ctx.state.docs[0]), /READBACK_(ARTIFACT|PAGE)_MISMATCH/)
    row[field] = previous
  }
})

test('default course binding and stale expected ready pointer block before promotion', async () => {
  const f = fixture(); const ctx = databaseHarness(f); const r = { ...f.r, serverBatchRoot: f.root }
  ctx.p.course.count = async () => 1
  await assert.rejects(S.write(ctx, r, f.pkg, { missingFiles: [] }), /TARGET_HAS_COURSE_BINDINGS/)
  assert.deepEqual(ctx.calls, [])
  ctx.p.course.count = async () => 0
  ctx.p.$queryRawUnsafe = async () => [{ database: 'xiangyang_db', username: 'xiangyang_db' }]
  ctx.p.grade = { findUnique: async () => ({ code: 'grade_7' }) }; ctx.p.subject = { findUnique: async () => ({ code: 'chinese' }) }; ctx.p.user = { findUnique: async () => ({ status: 1 }) }
  ctx.state.docs[0].currentReadyVersionId = 99
  ctx.p.knowledgeDocumentVersion.findUnique = async () => ({ versionRef: 'document-version:521:2' })
  await assert.rejects(S.preflight({ ...ctx }, { ...r, expectedCurrentVersionRef: 'document-version:521:1' }), /EXPECTED_CURRENT_VERSION_REQUIRED/)
  assert.deepEqual(ctx.calls, [])
})

test('metadata owners reject orphan figure/entity refs, foreign source pages and oversized unit before writes', () => {
  const { pkg, r } = fixture()
  const range = structuredClone(pkg); range.entities[0].sourceRefs = [{ sourceSHA: r.sourceSHA, physicalPageStart: 1, physicalPageEnd: 2 }]; C.validatePackage(range, r)
  for (const edit of [p => p.blocks[0].figureKeys = ['missing'], p => p.blocks[0].entityKeys = ['missing'], p => p.chunks[0].physicalPages = [3], p => p.chunks[0].physicalPages = [0], p => p.entities[0].sourceRefs = [{ sourceSHA: r.sourceSHA, physicalPage: 3 }], p => p.figures.push({ key: 'figure-1', blockKeys: ['missing'] }), p => p.issues[0].blockKeys = ['missing'], p => p.blocks[0].figureKeys = null, p => p.entities[0].sourceRefs = [{ sourceSHA: r.sourceSHA, physicalPageStart: 2, physicalPageEnd: 1 }], p => { p.directory.units[0].unit = p.directory.sections[0].unit = 2147483648 }]) {
    const changed = structuredClone(pkg); edit(changed)
    assert.throws(() => C.validatePackage(changed, r))
  }
})
