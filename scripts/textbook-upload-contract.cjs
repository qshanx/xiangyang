'use strict'
const crypto = require('node:crypto')
const path = require('node:path')
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex')
const stable = v => typeof v === 'bigint' ? JSON.stringify(String(v)) : v instanceof Date ? JSON.stringify(v.toISOString()) : Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v)
const assert = (ok, code) => { if (!ok) throw new Error(code) }
const sha = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
const id = v => Number.isSafeInteger(v) && v > 0
const batch = v => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(v)
const BASE = '/data/xiangyang/private-learning-assets/textbook-batches'
function safeRelative(value) {
  assert(typeof value === 'string' && value.length <= 500 && !/[\x00-\x1f\\]/.test(value) && !path.posix.isAbsolute(value) && value.split('/').every(p => p && p !== '.' && p !== '..'), 'UNSAFE_FILE_PATH')
  return value
}
function validateRequest(r) {
  assert(r && sha(r.sourceSHA) && sha(r.packageSHA) && batch(r.batchId) && batch(r.candidateBatchId), 'INVALID_BATCH_IDENTITY')
  assert(r.serverBatchRoot === `${BASE}/${r.sourceSHA}/${r.batchId}`, 'SERVER_ROOT_MISMATCH')
  assert(id(r.sourcePages) && r.sourcePages <= 5000 && id(r.actorId), 'INVALID_PAGE_OR_ACTOR')
  for (const v of [r.grade, r.subject]) assert(v && id(v.id) && batch(v.code), 'INVALID_CLASSIFICATION')
  assert(typeof r.candidateName === 'string' && r.candidateName.length > 0 && r.candidateName.length <= 200, 'INVALID_CANDIDATE_NAME')
  assert(batch(r.idempotencyPrefix) && r.expectedDatabase === 'xiangyang_db' && r.expectedDatabaseUser === 'xiangyang_db', 'DATABASE_SCOPE_MISMATCH')
  assert(!r.targetDocumentId || id(r.targetDocumentId), 'INVALID_TARGET_DOCUMENT')
  assert(!r.expectedCurrentVersionRef || new RegExp(`^document-version:${r.targetDocumentId}:[1-9]\\d*$`).test(r.expectedCurrentVersionRef), 'INVALID_EXPECTED_VERSION')
  assert(Array.isArray(r.files) && r.files.length >= 2 && r.files.length <= 20000, 'INVALID_FILE_INVENTORY')
  const seen = new Set()
  for (const f of r.files) {
    safeRelative(f.path)
    assert(!seen.has(f.path) && sha(f.sha256) && Number.isSafeInteger(f.sizeBytes) && f.sizeBytes >= 0 && f.sizeBytes <= 1024 ** 3, 'INVALID_FILE_DESCRIPTOR')
    assert(['book-package.json', 'original.pdf'].includes(f.path) || f.path.startsWith('assets/'), 'UNEXPECTED_FILE')
    seen.add(f.path)
  }
  assert(r.files.find(f => f.path === 'book-package.json')?.sha256 === r.packageSHA && r.files.find(f => f.path === 'original.pdf')?.sha256 === r.sourceSHA, 'MISSING_SOURCE_OR_PACKAGE')
  return r
}
function validatePackage(p, r) {
  validateRequest(r)
  assert(['grade7-chinese-maintenance-v1', 'textbook-maintenance-v1'].includes(p.schema), 'UNSUPPORTED_PACKAGE_SCHEMA')
  assert(p.sourceSHA === r.sourceSHA && p.batchId === r.batchId && p.serverBatchRoot === r.serverBatchRoot && p.sourcePages === r.sourcePages && p.humanReview === 'pending' && p.retrievalMode === 'lexical', 'PACKAGE_SCOPE_MISMATCH')
  assert(p.grade.id === r.grade.id && p.grade.code === r.grade.code && p.subject.id === r.subject.id && p.subject.code === r.subject.code, 'PACKAGE_CLASSIFICATION_MISMATCH')
  assert(typeof p.sourceFileName === 'string' && p.sourceFileName.length <= 500 && p.sourceSizeBytes === r.files.find(f => f.path === 'original.pdf').sizeBytes, 'INVALID_SOURCE_METADATA')
  assert(stable(p.assetInventory) === stable(r.files.filter(f => f.path.startsWith('assets/'))), 'ASSET_INVENTORY_MISMATCH')
  const sets = {}
  for (const k of ['blocks', 'entities', 'chunks', 'figures', 'relations', 'issues']) {
    assert(Array.isArray(p[k]), 'MISSING_' + k.toUpperCase())
    sets[k] = new Set()
    for (const row of p[k]) {
      assert(typeof row.key === 'string' && row.key.length > 0 && row.key.length <= 240 && !sets[k].has(row.key), 'DUPLICATE_OR_INVALID_' + k.toUpperCase() + '_KEY')
      sets[k].add(row.key)
    }
  }
  assert(p.blocks.length > 0 && p.chunks.length > 0 && p.directory && Array.isArray(p.directory.units) && Array.isArray(p.directory.sections), 'EMPTY_STRUCTURE')
  const pages = new Set()
  const source = s => { assert(s && s.sourceSHA === r.sourceSHA && id(s.physicalPage) && s.physicalPage <= r.sourcePages, 'INVALID_PAGE_SOURCE'); pages.add(s.physicalPage) }
  for (const b of p.blocks) {
    assert(typeof b.text === 'string' && typeof b.role === 'string' && b.role.length <= 30 && Array.isArray(b.sourceRefs) && b.sourceRefs.length > 0, 'INVALID_BLOCK')
    b.sourceRefs.forEach(source)
  }
  assert(pages.size === r.sourcePages, 'INCOMPLETE_PAGE_COVERAGE')
  const references = row => {
    if (row.blockKeys !== undefined) assert(Array.isArray(row.blockKeys) && row.blockKeys.every(k => sets.blocks.has(k)), 'INVALID_BLOCK_REFERENCE')
    if (row.entityKeys !== undefined) assert(Array.isArray(row.entityKeys) && row.entityKeys.every(k => sets.entities.has(k)), 'INVALID_ENTITY_REFERENCE')
    if (row.figureKeys !== undefined) assert(Array.isArray(row.figureKeys) && row.figureKeys.every(k => sets.figures.has(k)), 'INVALID_FIGURE_REFERENCE')
  }
  p.entities.forEach(references)
  for (const c of p.chunks) { references(c); assert(typeof c.text === 'string' && c.text.length > 0 && c.blockKeys?.length > 0, 'INVALID_CHUNK') }
  for (const f of p.figures) if (f.figureKey) sets.figures.add(f.figureKey)
  // Validate references on every metadata owner, not only entities/chunks.
  const metadata = v => {
    if (Array.isArray(v)) return v.forEach(metadata)
    if (!v || typeof v !== 'object') return
    references(v)
    if (v.sourceRefs !== undefined) { assert(Array.isArray(v.sourceRefs), 'INVALID_SOURCE_REFERENCES'); v.sourceRefs.forEach(ref => {
      if (ref?.physicalPage !== undefined) source(ref)
      else assert(ref?.sourceSHA === r.sourceSHA && id(ref.physicalPageStart) && id(ref.physicalPageEnd) && ref.physicalPageStart <= ref.physicalPageEnd && ref.physicalPageEnd <= r.sourcePages, 'INVALID_PAGE_SOURCE')
    }) }
    if (v.physicalPages !== undefined) assert(Array.isArray(v.physicalPages) && v.physicalPages.every(n => id(n) && n <= r.sourcePages), 'INVALID_PHYSICAL_PAGES')
    if (v.physicalPage !== undefined) assert(id(v.physicalPage) && v.physicalPage <= r.sourcePages, 'INVALID_PAGE_SOURCE')
    for (const field of ['sourceSHA', 'sourceSHA256', 'bookSHA']) if (v[field] !== undefined) assert(v[field] === r.sourceSHA, 'INVALID_PAGE_SOURCE')
    Object.values(v).forEach(metadata)
  }
  metadata(p)
  const all = new Set([...sets.blocks, ...sets.entities, ...sets.chunks, ...sets.figures])
  for (const rel of p.relations) assert(all.has(rel.fromKey) && all.has(rel.toKey), 'INVALID_RELATION_REFERENCE')
  const units = new Set(p.directory.units.map(u => u.unit))
  assert(units.size === p.directory.units.length && units.size > 0, 'INVALID_UNIT_DIRECTORY')
  for (const u of p.directory.units) assert(id(u.unit) && u.unit <= 2147483647 && id(u.physicalStart) && id(u.physicalEnd) && u.physicalStart <= u.physicalEnd && u.physicalEnd <= r.sourcePages, 'INVALID_UNIT_PAGE')
  assert(typeof p.directory.book === 'string' && p.directory.book.length > 0 && p.directory.book.length <= 500, 'INVALID_BOOK_TITLE')
  const sectionKeys = new Set()
  for (const s of p.directory.sections) {
    references(s)
    assert(units.has(s.unit) && typeof s.key === 'string' && s.key.length > 0 && s.key.length <= 20 && !sectionKeys.has(s.key) && typeof s.title === 'string' && s.title.length <= 200 && id(s.physicalPageStart) && s.physicalPageStart <= r.sourcePages && Number.isInteger(s.order) && s.order >= 0 && s.order <= 2147483647, 'INVALID_SECTION')
    sectionKeys.add(s.key)
  }
  // Every stored server asset reference must name an inventoried file.
  const assets = new Set(r.files.map(f => `${r.serverBatchRoot}/${f.path}`))
  const walk = v => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (v && typeof v === 'object') return Object.values(v).forEach(walk)
    if (typeof v === 'string' && v.startsWith(BASE + '/')) assert(assets.has(v) || v === r.serverBatchRoot, 'UNINVENTORIED_ASSET_REFERENCE')
  }
  walk(p)
  return p
}
function semantic(v, key = '') {
  if (typeof v === 'number' && key.includes('/bbox/')) return Number(v.toFixed(6))
  if (Array.isArray(v)) return v.map((x, i) => semantic(x, key + '/' + i))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, semantic(x, key + '/' + k)]))
  return v
}
function pageRows(p, documentId, knowledgeBaseId, versionRef) {
  return Array.from({ length: p.sourcePages }, (_, i) => {
    const rows = p.blocks.filter(b => b.sourceRefs[0].physicalPage === i + 1)
    const content = rows.map(b => b.text).join('\n')
    return { documentId, knowledgeBaseId, contentType: 'page', pageNumber: i + 1, title: '原PDF第' + (i + 1) + '页', content, charCount: content.length, sortOrder: i, metadata: { versionRef, sourceSHA: p.sourceSHA, physicalPage: i + 1, humanReview: 'pending', provenance: 'textbook_original', blockKeys: rows.map(b => b.key), sourceRefs: rows.flatMap(b => b.sourceRefs), organization: 'AI组织为逐页兼容投影，非摘要' } }
  })
}
function artifacts(p, r, ref, service) {
  const subject = r.subject.code
  const contents = p.blocks.map((b, i) => ({ contentRef: 'document-content-version:' + ref + ':' + i, contentType: 'text', pageNumber: b.sourceRefs[0].physicalPage, title: b.originalColumnName || b.role, content: b.text, charCount: b.text.length, sortOrder: i, metadata: { ...b, text: undefined, originalKey: b.key, humanReview: 'pending', subject }, contentHash: hash(b.text) }))
  p.entities.forEach(b => { const i = contents.length; const content = b.name || b.key; contents.push({ contentRef: 'document-content-version:' + ref + ':' + i, contentType: 'entity', content, charCount: content.length, sortOrder: i, title: content, metadata: { ...b, subject, humanReview: 'pending' }, contentHash: hash(content) }) })
  const indices = new Map(p.blocks.map((b, i) => [b.key, i]))
  const blocks = p.blocks.map((b, i) => ({ blockRef: 'document-block-version:' + ref + ':' + i, blockIndex: i, blockType: b.role, content: b.text, normalizedContent: b.text, isPreviewVisible: true, isRagEligible: !['book_identity', 'toc', 'copyright', 'page_number'].includes(b.role), qualityLevel: 'WARNING', issueReasons: ['human_review_pending'], stats: { originalKey: b.key }, source: { ...b, text: undefined, humanReview: 'pending', subject }, contentHash: hash(b.text) }))
  const chunks = p.chunks.map((c, i) => ({ chunkRef: 'document-chunk-version:' + ref + ':' + i, chunkIndex: i, content: c.text, contentHash: hash(c.text), tokenCount: Math.ceil(c.text.length / 2), blockIdRange: c.blockKeys.map(k => indices.get(k)), metadata: { ...c, text: undefined, humanReview: 'pending', subject, embeddingStatus: 'not_generated', versionRef: ref } }))
  const outlines = p.directory.units.map(u => ({ outlineRef: 'document-outline-version:' + ref + ':' + u.unit, chapterNo: u.unit, chapterLabel: '第' + u.unit + '单元', chapterTitle: '第' + u.unit + '单元', pageStart: u.physicalStart, pageEnd: u.physicalEnd, sortOrder: u.unit, confidence: 'agent_read', sourceText: '第' + u.unit + '单元', contentHash: hash('第' + u.unit + '单元') }))
  const sections = p.directory.sections.map(s => { const outlineRef = 'document-outline-version:' + ref + ':' + s.unit; return { sectionRef: 'document-section-version:' + outlineRef + ':' + s.key, outlineRef, sectionNo: s.key, sectionTitle: s.title, pageNumber: s.physicalPageStart, sortOrder: s.order, contentHash: hash(s.title) } })
  const manifest = { contents: contents.length, blocks: blocks.length, chunks: chunks.length, outlines: outlines.length, sections: sections.length, subject, grade: r.grade.code, sourceSHA: p.sourceSHA, packageSHA: r.packageSHA, localBundleSHA: p.localBundleSHA, humanReview: 'pending', pageCoverage: p.sourcePages + '/' + p.sourcePages, sourceReadEvidence: p.sourceReadEvidence || null, retrievalMode: 'lexical', vectorStatus: 'not_generated', directory: p.directory, entities: p.entities, relations: p.relations, figures: p.figures, issues: p.issues, assetInventory: p.assetInventory, semanticContract: p.schema === 'grade7-chinese-maintenance-v1' ? 'chinese-native-v1' : 'textbook-native-v1', displayCoverage: 'page compatibility text; semantic relationships retained; preview is not a complete semantic viewer' }
  const rootProjection = { fileName: p.sourceFileName, fileType: 'application/pdf', fileSizeBytes: p.sourceSizeBytes, filePath: 'sealed_by_lifecycle', fileHash: p.sourceSHA, chunkStatus: 2, totalChunks: chunks.length, totalPages: p.sourcePages, totalSheets: 0, totalRows: 0, failureReason: null, qualityStatus: 2, qualityCheckedAt: new Date().toISOString() }
  for (const c of contents) assert(c.contentRef.length <= 160 && c.contentType.length <= 20 && c.title?.length <= 500, 'CONTENT_FIELD_LENGTH')
  for (const b of blocks) assert(b.blockRef.length <= 160, 'BLOCK_FIELD_LENGTH')
  for (const s of sections) assert(s.sectionRef.length <= 220, 'SECTION_FIELD_LENGTH')
  const structureContentHash = service.structureContentHash(contents, blocks, chunks, outlines, sections)
  service.assertArtifactInput(ref, 'textbook', manifest, contents, blocks, chunks, outlines, sections)
  return { contents, blocks, chunks, outlines, sections, manifest, rootProjection, structureContentHash }
}
module.exports = { BASE, hash, stable, assert, sha, safeRelative, validateRequest, validatePackage, semantic, pageRows, artifacts }
