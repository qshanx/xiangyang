'use strict'
// Book-scoped maintenance entry: no application server, arbitrary SQL or shell input.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { BASE, hash, stable, assert, safeRelative, validateRequest, validatePackage, semantic, artifacts, pageRows } = require('./textbook-upload-contract.cjs')
const RUNTIME = '/data/xiangyang/backend'
function safeFile(root, relative, create = false) {
  safeRelative(relative)
  // Resolve the configured trusted storage anchor once; reject links below it.
  // The deployment alias /data/xiangyang and macOS /tmp may themselves be links.
  const anchor = root.startsWith(BASE + '/') ? BASE : root
  const canonicalAnchor = fs.realpathSync(anchor)
  const parts = [...path.relative(anchor, root).split('/').filter(Boolean), ...relative.split('/')]
  const absolute = path.join(canonicalAnchor, ...parts)
  let cursor = canonicalAnchor
  for (let i = 0; i < parts.length; i++) {
    cursor = path.join(cursor, parts[i])
    let info
    try { info = fs.lstatSync(cursor) } catch (e) {
      if (e.code !== 'ENOENT') throw e
      if (create && i < parts.length - 1) { fs.mkdirSync(cursor, { mode: 0o700 }); info = fs.lstatSync(cursor) }
    }
    assert(!info?.isSymbolicLink(), 'SYMLINK_PATH_REJECTED')
    if (info) assert(i === parts.length - 1 ? info.isFile() : info.isDirectory(), 'UNEXPECTED_FILE_TYPE')
  }
  return absolute
}
async function fileMatches(file, descriptor) {
  let info
  try { info = fs.statSync(file) } catch (e) { if (e.code === 'ENOENT') return false; throw e }
  assert(info.isFile(), 'UNEXPECTED_FILE_TYPE')
  if (info.size !== descriptor.sizeBytes) return false
  const digest = crypto.createHash('sha256')
  for await (const chunk of fs.createReadStream(file)) digest.update(chunk)
  return digest.digest('hex') === descriptor.sha256
}
class Reader {
  constructor(stream) { this.iterator = stream[Symbol.asyncIterator](); this.buffer = Buffer.alloc(0); this.done = false }
  async fill() { const next = await this.iterator.next(); this.done = !!next.done; if (!next.done) this.buffer = Buffer.from(next.value) }
  async line() {
    const rows = []; let length = 0
    while (true) {
      if (!this.buffer.length) { await this.fill(); assert(!this.done, 'INCOMPLETE_REQUEST') }
      const end = this.buffer.indexOf(10)
      const chunk = end < 0 ? this.buffer : this.buffer.subarray(0, end)
      rows.push(chunk); length += chunk.length; assert(length <= 4 * 1024 ** 2, 'REQUEST_TOO_LARGE')
      this.buffer = end < 0 ? Buffer.alloc(0) : this.buffer.subarray(end + 1)
      if (end >= 0) return Buffer.concat(rows).toString('utf8')
    }
  }
  async read(size) {
    if (!this.buffer.length) { await this.fill(); assert(!this.done, 'TRANSFER_INTERRUPTED') }
    const bytes = this.buffer.subarray(0, Math.min(size, this.buffer.length))
    this.buffer = this.buffer.subarray(bytes.length)
    return bytes
  }
  async eof() { if (!this.buffer.length && !this.done) await this.fill(); assert(this.done && !this.buffer.length, 'TRAILING_TRANSFER_DATA') }
}
async function receiveFiles(r, reader) {
  const inventory = new Map(r.files.map(f => [f.path, f]))
  assert(Array.isArray(r.transferFiles) && new Set(r.transferFiles).size === r.transferFiles.length, 'INVALID_TRANSFER_SELECTION')
  let received = 0
  for (const relative of r.transferFiles) {
    const descriptor = inventory.get(relative); assert(descriptor, 'UNEXPECTED_TRANSFER_FILE')
    const destination = safeFile(r.serverBatchRoot, relative, true)
    assert(!fs.existsSync(destination), 'EXISTING_ASSET_CONFLICT')
    const temporary = destination + '.part-' + crypto.randomUUID()
    const handle = await fs.promises.open(temporary, 'wx', 0o600)
    const digest = crypto.createHash('sha256')
    let remaining = descriptor.sizeBytes
    try {
      while (remaining > 0) {
        const bytes = await reader.read(Math.min(remaining, 64 * 1024)); digest.update(bytes)
        let offset = 0
        while (offset < bytes.length) offset += (await handle.write(bytes, offset, bytes.length - offset)).bytesWritten
        remaining -= bytes.length
      }
      assert(digest.digest('hex') === descriptor.sha256, 'TRANSFER_HASH_MISMATCH')
      await handle.sync(); await handle.close()
      // link is no-clobber, unlike rename; only a fully verified file becomes visible.
      fs.linkSync(temporary, destination); fs.unlinkSync(temporary); received++
    } finally { await handle.close().catch(() => {}); fs.rmSync(temporary, { force: true }) }
  }
  await reader.eof()
  return { phase: 'transferred', receivedFiles: received, sourceSHA: r.sourceSHA, packageSHA: r.packageSHA }
}
function failure(error, phase) {
  const raw = String(error?.message || '')
  return { phase, status: 'failed', code: /^[A-Z][A-Z0-9_]{0,100}$/.test(raw) ? raw : /^P\d{4}$/.test(error?.code || '') ? error.code : 'MAINTENANCE_FAILED' }
}
function atomicReceipt(root, value) {
  const file = safeFile(root, 'upload-receipt.json', true)
  const temp = file + '.tmp-' + crypto.randomUUID()
  fs.writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(temp, file)
}
function runtime() {
  const { parse } = require(RUNTIME + '/node_modules/dotenv')
  const cfg = parse(fs.readFileSync(RUNTIME + '/.env', 'utf8').split(/\r?\n/).filter(l => /^\s*(DATABASE_URL|DOCUMENT_VERSION_SOURCE_(ROOT|STAGING_ROOT|INCOMING_ROOT))\s*=/.test(l)).join('\n'))
  process.env.DATABASE_URL = cfg.DATABASE_URL
  const { PrismaClient } = require(RUNTIME + '/node_modules/@prisma/client')
  const { DocumentVersioningService } = require(RUNTIME + '/dist/knowledge-admin/document-versioning.service')
  const { LocalDocumentVersionSourceStorage } = require(RUNTIME + '/dist/knowledge-admin/local-document-version-source-storage')
  const p = new PrismaClient({ log: [] })
  const storage = new LocalDocumentVersionSourceStorage({ sourceRoot: cfg.DOCUMENT_VERSION_SOURCE_ROOT, stagingRoot: cfg.DOCUMENT_VERSION_SOURCE_STAGING_ROOT, incomingRoot: cfg.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT })
  const fingerprint = hash(stable(['document-versioning.service', 'local-document-version-source-storage'].map(name => hash(fs.readFileSync(RUNTIME + '/dist/knowledge-admin/' + name + '.js')))))
  return { p, storage, service: new DocumentVersioningService(p, storage), cfg, fingerprint }
}
const marker = r => `[book-batch:${r.candidateBatchId}:${r.sourceSHA}]`
const key = r => `${r.idempotencyPrefix}:${r.packageSHA}`
async function target(p, r) {
  const docs = await p.knowledgeDocument.findMany({ where: r.targetDocumentId ? { id: r.targetDocumentId } : { fileHash: r.sourceSHA, knowledgeBase: { description: { contains: marker(r) } } }, include: { knowledgeBase: true } })
  assert(docs.length <= 1 && (!r.targetDocumentId || docs.length === 1), 'AMBIGUOUS_OR_MISSING_TARGET')
  const doc = docs[0]
  if (!doc) return null
  assert(doc.fileHash === r.sourceSHA && doc.knowledgeBase.description?.includes(marker(r)) && doc.knowledgeBase.status === 0 && doc.knowledgeBase.isActive === 0 && doc.knowledgeBase.gradeId === r.grade.id && doc.knowledgeBase.subjectId === r.subject.id, 'TARGET_SCOPE_CHANGED')
  assert(await p.course.count({ where: { defaultKnowledgeBaseId: doc.knowledgeBaseId } }) === 0, 'TARGET_HAS_COURSE_BINDINGS')
  assert(await p.courseContentScopeBinding.count({ where: { documentVersion: { documentId: doc.id } } }) === 0, 'TARGET_HAS_VERSION_BINDINGS')
  return doc
}
async function snapshot(p, doc) {
  const root = await p.knowledgeDocument.findUnique({ where: { id: doc.id }, include: { knowledgeBase: true } })
  const pages = await p.documentContent.findMany({ where: { documentId: doc.id }, orderBy: { sortOrder: 'asc' } })
  // begin() legitimately allocates a generation and updates the root timestamp.
  // Compare protected metadata/pointer and body, not the lifecycle-owned counter.
  const { nextVersionGeneration, updatedAt, ...protectedRoot } = root
  return hash(stable({ root: protectedRoot, pages }))
}
async function assertProjectionUntouched(p, doc, r) {
  const pages = await p.documentContent.findMany({ where: { documentId: doc.id }, orderBy: { sortOrder: 'asc' } })
  if (!doc.currentReadyVersionId) { assert(pages.length === 0, 'UNSEALED_PAGE_PROJECTION_EXISTS'); return }
  const v = await p.knowledgeDocumentVersion.findUnique({ where: { id: doc.currentReadyVersionId } })
  const blocks = await p.documentVersionBlock.findMany({ where: { documentVersionId: v.id }, orderBy: { blockIndex: 'asc' } })
  assert(v.status === 'ready' && v.artifactManifest.sourceSHA === r.sourceSHA && pages.length === r.sourcePages && pages.every((row, i) => row.pageNumber === i + 1 && row.metadata?.versionRef === v.versionRef && row.content === blocks.filter(b => b.source?.sourceRefs?.[0]?.physicalPage === i + 1).map(b => b.content).join('\n')), 'PAGE_PROJECTION_WAS_EDITED')
}
async function preflight(ctx, r) {
  const identity = (await ctx.p.$queryRawUnsafe('SELECT current_database() AS database, current_user AS username'))[0]
  assert(identity.database === r.expectedDatabase && identity.username === r.expectedDatabaseUser, 'DATABASE_IDENTITY_MISMATCH')
  const [grade, subject, actor] = await Promise.all([ctx.p.grade.findUnique({ where: { id: r.grade.id } }), ctx.p.subject.findUnique({ where: { id: r.subject.id } }), ctx.p.user.findUnique({ where: { id: r.actorId }, select: { id: true, status: true } })])
  assert(grade?.code === r.grade.code && subject?.code === r.subject.code && actor?.status === 1, 'CLASSIFICATION_OR_ACTOR_MISMATCH')
  assert(typeof ctx.service.resumeBuilding === 'function' && typeof ctx.service.assertArtifactInput === 'function' && ctx.service.promoteDocument?.length === 2, 'INCOMPATIBLE_VERSIONING_SERVICE')
  if (r.expectedRuntimeFingerprint) assert(r.expectedRuntimeFingerprint === ctx.fingerprint, 'RUNTIME_CHANGED_SINCE_PREFLIGHT')
  const missingFiles = []
  for (const f of r.files) {
    const location = safeFile(r.serverBatchRoot, f.path)
    const matches = await fileMatches(location, f)
    assert(matches || !fs.existsSync(location), 'EXISTING_ASSET_CONFLICT')
    if (!matches) missingFiles.push(f.path)
  }
  const doc = await target(ctx.p, r)
  const v = doc && await ctx.p.knowledgeDocumentVersion.findFirst({ where: { documentId: doc.id, idempotencyKey: key(r) } })
  if (v) assert(['building', 'ready'].includes(v.status) && v.sourceFileHash === r.sourceSHA && v.retrievalMode === 'lexical', 'VERSION_NOT_RESUMABLE')
  if (doc && !v && doc.currentReadyVersionId) {
    const current = await ctx.p.knowledgeDocumentVersion.findUnique({ where: { id: doc.currentReadyVersionId } })
    assert(r.expectedCurrentVersionRef === current?.versionRef, 'EXPECTED_CURRENT_VERSION_REQUIRED')
  }
  if (!missingFiles.length) {
    const bytes = fs.readFileSync(safeFile(r.serverBatchRoot, 'book-package.json'))
    assert(hash(bytes) === r.packageSHA, 'PACKAGE_HASH_MISMATCH')
    const pkg = validatePackage(JSON.parse(bytes), r)
    artifacts(pkg, r, v?.versionRef || 'document-version:999999:1', ctx.service)
  }
  return { phase: v?.status === 'ready' ? 'ready' : v ? 'building' : missingFiles.length ? 'awaiting_files' : 'validated', database: identity.database, databaseUser: identity.username, runtimeFingerprint: ctx.fingerprint, sourceSHA: r.sourceSHA, packageSHA: r.packageSHA, missingFiles, knowledgeBaseId: doc?.knowledgeBaseId || null, documentId: doc?.id || null, versionRef: v?.versionRef || null, targetSnapshot: doc ? await snapshot(ctx.p, doc) : null }
}
async function verify(ctx, r, pkg, doc) {
  assert(doc, 'DOCUMENT_MISSING')
  const v = await ctx.p.knowledgeDocumentVersion.findFirst({ where: { documentId: doc.id, idempotencyKey: key(r) }, include: { source: true } })
  assert(v?.status === 'ready' && doc.currentReadyVersionId === v.id, 'VERSION_NOT_CURRENT_READY')
  const tables = ['documentVersionContent', 'documentVersionBlock', 'documentVersionChunk', 'documentOutlineVersion', 'documentSectionVersion']
  const rows = await Promise.all(tables.map(name => ctx.p[name].findMany({ where: { documentVersionId: v.id }, ...(name === 'documentSectionVersion' ? { include: { outlineVersion: { select: { outlineRef: true } } } } : {}) })))
  const expected = artifacts(pkg, r, v.versionRef, ctx.service)
  assert(v.structureContentHash === expected.structureContentHash && ctx.service.structureContentHash(...rows) === expected.structureContentHash, 'READBACK_STRUCTURE_MISMATCH')
  for (const [index, name, refField] of [[0, 'contents', 'contentRef'], [1, 'blocks', 'blockRef'], [2, 'chunks', 'chunkRef']]) {
    const byRef = new Map(expected[name].map(row => [row[refField], row]))
    assert(rows[index].length === byRef.size && rows[index].every(row => byRef.has(row[refField]) && row.content === byRef.get(row[refField]).content && hash(row.content) === row.contentHash), 'READBACK_BODY_MISMATCH')
  }
  // The native digest covers ordering/body hashes, not source and display fields.
  // Compare every field supplied by this adapter against the actual private rows.
  for (const [index, name, refField] of [[0, 'contents', 'contentRef'], [1, 'blocks', 'blockRef'], [2, 'chunks', 'chunkRef'], [3, 'outlines', 'outlineRef'], [4, 'sections', 'sectionRef']]) {
    const byRef = new Map(JSON.parse(JSON.stringify(expected[name])).map(row => [row[refField], row]))
    assert(rows[index].length === byRef.size && rows[index].every(row => {
      const wanted = byRef.get(row[refField]); if (!wanted) return false
      return Object.entries(wanted).every(([field, value]) => stable(semantic(name === 'sections' && field === 'outlineRef' ? row.outlineVersion?.outlineRef : row[field])) === stable(semantic(value)))
    }), 'READBACK_ARTIFACT_MISMATCH')
  }
  for (const name of ['directory', 'entities', 'relations', 'figures', 'issues', 'assetInventory']) assert(stable(semantic(v.artifactManifest[name])) === stable(semantic(pkg[name])), 'READBACK_SEMANTIC_MISMATCH')
  assert(v.artifactManifest.packageSHA === r.packageSHA && v.artifactManifest.humanReview === 'pending' && v.retrievalMode === 'lexical', 'READBACK_POLICY_MISMATCH')
  const pages = await ctx.p.documentContent.findMany({ where: { documentId: doc.id }, orderBy: { sortOrder: 'asc' } })
  const expectedPages = pageRows(pkg, doc.id, doc.knowledgeBaseId, v.versionRef)
  assert(pages.length === pkg.sourcePages && pages.every((p, i) => p.pageNumber === i + 1 && p.content === expectedPages[i].content && Object.entries(expectedPages[i]).every(([field, value]) => stable(semantic(p[field])) === stable(semantic(value)))), 'READBACK_PAGE_MISMATCH')
  const source = await ctx.storage.openImmutableRead(v.source.storageObjectRef)
  const digest = crypto.createHash('sha256'); for await (const bytes of source.stream) digest.update(bytes)
  assert(digest.digest('hex') === r.sourceSHA, 'READBACK_SOURCE_MISMATCH')
  return { phase: 'verified', status: 'production_draft_data_verified', knowledgeBaseId: doc.knowledgeBaseId, documentId: doc.id, versionRef: v.versionRef, sourceSHA: r.sourceSHA, packageSHA: r.packageSHA, runtimeFingerprint: ctx.fingerprint, counts: { contents: rows[0].length, blocks: rows[1].length, chunks: rows[2].length, units: rows[3].length, sections: rows[4].length, entities: pkg.entities.length, relations: pkg.relations.length, figures: pkg.figures.length, pages: pages.length }, humanReview: 'pending', isActive: 0, vectors: 'not_generated', browserAcceptance: 'not_performed', bboxPrecision: '0.000001 PDF point; original package bytes unchanged', display: { managerPage: 'https://xiangyang.rippa.com/teacher/knowledge-base', contentAPI: `/api/knowledge-admin/documents/${doc.id}/content`, semanticUI: 'not_verified', sourcePDFHTTP: 'not_verified' } }
}
async function write(ctx, r, pkg, before) {
  assert(before.missingFiles.length === 0, 'FILES_INCOMPLETE')
  let doc = await target(ctx.p, r)
  if (doc) assert(!r.expectedTargetSnapshot || await snapshot(ctx.p, doc) === r.expectedTargetSnapshot, 'TARGET_CHANGED_SINCE_PREFLIGHT')
  if (!doc) doc = await ctx.p.$transaction(async t => {
    await t.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', marker(r))
    const existing = await target(t, r); if (existing) return existing
    const kb = await t.knowledgeBase.create({ data: { name: r.candidateName, description: marker(r) + '\n词法结构候选；人工待核；未启用。', gradeId: r.grade.id, subjectId: r.subject.id, status: 0, isActive: 0, version: 'upload-v1', createdById: r.actorId } })
    return t.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: pkg.sourceFileName, fileType: 'application/pdf', fileSizeBytes: pkg.sourceSizeBytes, filePath: r.serverBatchRoot + '/original.pdf', fileHash: r.sourceSHA, uploadedById: r.actorId, totalPages: pkg.sourcePages } })
  })
  const existing = await ctx.p.knowledgeDocumentVersion.findFirst({ where: { documentId: doc.id, idempotencyKey: key(r) } })
  if (existing?.status === 'ready') return { ...await verify(ctx, r, pkg, await target(ctx.p, r)), replayed: true }
  await assertProjectionUntouched(ctx.p, doc, r)
  const rootSnapshot = await snapshot(ctx.p, doc)
  atomicReceipt(r.serverBatchRoot, { phase: 'building', documentId: doc.id, sourceSHA: r.sourceSHA, packageSHA: r.packageSHA, beforeSnapshot: rootSnapshot })
  let attempt
  if (existing) attempt = await ctx.service.resumeBuilding(existing.versionRef, existing.stateVersion)
  else {
    const incoming = path.join(ctx.cfg.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT, 'upload-' + crypto.randomUUID() + '.pdf')
    fs.copyFileSync(safeFile(r.serverBatchRoot, 'original.pdf'), incoming, fs.constants.COPYFILE_EXCL)
    let staged
    try { staged = await ctx.storage.acceptStaging({ incomingPath: incoming, receiptScope: 'textbook_upload_' + r.packageSHA }) } finally { fs.rmSync(incoming, { force: true }) }
    assert(staged.sha256 === r.sourceSHA, 'STAGING_HASH_MISMATCH')
    attempt = await ctx.service.begin({ documentId: doc.id, createdById: r.actorId, idempotencyKey: key(r), documentKind: 'textbook', retrievalMode: 'lexical', parserVersion: 'agent-original-page-reading-v1', displayTitleSnapshot: pkg.directory.book, policyFingerprint: hash(stable({ source: r.sourceSHA, subject: r.subject.code, grade: r.grade.code, humanReview: 'pending', retrieval: 'lexical' })), source: { ...staged, fileName: pkg.sourceFileName, mediaType: 'application/pdf' } })
  }
  assert(attempt.status === 'building' && attempt.attemptToken, 'ATTEMPT_NOT_OWNED')
  const a = JSON.parse(JSON.stringify(artifacts(pkg, r, attempt.versionRef, ctx.service)))
  const written = existing?.structureContentHash ? { stateVersion: attempt.stateVersion } : await ctx.service.writeArtifacts({ ...a, versionRef: attempt.versionRef, attemptToken: attempt.attemptToken, expectedStateVersion: attempt.stateVersion })
  if (existing?.structureContentHash) assert(existing.structureContentHash === a.structureContentHash, 'RESUME_STRUCTURE_CHANGED')
  await ctx.service.promoteDocument({ versionRef: attempt.versionRef, attemptToken: attempt.attemptToken, expectedStateVersion: written.stateVersion, expectedCurrentVersionRef: r.expectedCurrentVersionRef || null }, async (t, ref) => {
    await t.$executeRawUnsafe('SELECT id FROM rag.knowledge_documents WHERE id = $1 FOR UPDATE', doc.id)
    await target(t, { ...r, targetDocumentId: doc.id })
    assert(await snapshot(t, doc) === rootSnapshot, 'TARGET_CHANGED_DURING_WRITE')
    // The page projection and ready pointer commit together. Never write pages after promotion.
    await t.documentContent.deleteMany({ where: { documentId: doc.id } })
    await t.documentContent.createMany({ data: pageRows(pkg, doc.id, doc.knowledgeBaseId, ref) })
  })
  return { ...await verify(ctx, r, pkg, await target(ctx.p, { ...r, targetDocumentId: doc.id })), replayed: false }
}
async function main(input = process.stdin) {
  const reader = new Reader(input)
  let r, ctx
  try {
    r = validateRequest(JSON.parse(await reader.line()))
    assert(['preflight', 'status', 'receive', 'write', 'verify'].includes(r.operation), 'UNSUPPORTED_OPERATION')
    if (r.operation === 'receive') return await receiveFiles(r, reader)
    await reader.eof(); ctx = runtime()
    const before = await preflight(ctx, r)
    if (['preflight', 'status'].includes(r.operation)) return before
    assert(before.missingFiles.length === 0, 'FILES_INCOMPLETE')
    const pkg = validatePackage(JSON.parse(fs.readFileSync(safeFile(r.serverBatchRoot, 'book-package.json'), 'utf8')), r)
    const result = r.operation === 'verify' ? await verify(ctx, r, pkg, await target(ctx.p, r)) : await write(ctx, r, pkg, before)
    atomicReceipt(r.serverBatchRoot, result)
    return result
  } finally { await ctx?.p.$disconnect() }
}
if (require.main === module) main().then(value => console.log(JSON.stringify(value))).catch(error => { console.error(JSON.stringify(failure(error, 'server_operation'))); process.exitCode = 1 })
module.exports = { Reader, safeFile, fileMatches, receiveFiles, failure, preflight, target, snapshot, assertProjectionUntouched, verify, write, main }
