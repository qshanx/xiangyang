import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { BadRequestException, ConflictException, ForbiddenException, ServiceUnavailableException } from '@nestjs/common'
import { DocumentVersionCursorCodec } from '../src/knowledge-admin/document-version-cursor'
import { DocumentVersionReaderService } from '../src/knowledge-admin/document-version-reader.service'

const secret = 'issue106 cursor signing secret shared by every application instance'

function version(generation: number, status: string = 'ready') {
  return {
    id: generation,
    versionRef: `document-version:9:${generation}`,
    documentId: 9,
    generation,
    status,
    displayTitleSnapshot: '代数',
    sourceFileNameSnapshot: 'algebra.pdf',
    sourceFileType: 'application/pdf',
    sourceFileSizeBytes: 10,
    sourceFileHash: 'a'.repeat(64),
    structureContentHash: 'b'.repeat(64),
    createdAt: new Date('2026-08-28T00:00:00.000Z'),
    readyAt: new Date('2026-08-28T01:00:00.000Z'),
    source: { id: generation, sha256: 'a'.repeat(64) },
    _count: { contents: 1, blocks: 2, chunks: 3, outlines: 1, sections: 2 },
  }
}

function reader(overrides: Record<string, unknown> = {}) {
  const db: any = {
    knowledgeDocument: { findUnique: async () => ({ id: 9, knowledgeBaseId: 4 }) },
    userRole: { findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }] },
    knowledgeBasePermission: { findMany: async () => [] },
    knowledgeDocumentVersion: { findMany: async () => [version(3), version(2), version(1)] },
    documentOutlineVersion: { findMany: async () => [] },
    ...overrides,
  }
  return new DocumentVersionReaderService(db, new DocumentVersionCursorCodec(secret))
}

test('list versions uses stable refs, fixed descending ordering and a signed actor-bound opaque cursor', async () => {
  const sut = reader()
  const first = await sut.listVersions({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, limit: 2 })
  assert.deepEqual(first.items.map(item => item.versionRef), ['document-version:9:3', 'document-version:9:2'])
  assert.ok(first.nextCursor)
  assert.equal(Object.prototype.hasOwnProperty.call(first.items[0], 'id'), false)
  await assert.rejects(() => sut.listVersions({ actorId: 'user:8', activeRole: 'admin_super', documentId: 9, limit: 2, cursor: first.nextCursor! }), BadRequestException)
})

test('reader rejects invalid document/version refs, invalid limits and cursor signing dependency failures without storage reads', async () => {
  let reads = 0
  const sut = reader({ knowledgeDocument: { findUnique: async () => { reads += 1; return { id: 9, knowledgeBaseId: 4 } } } })
  await assert.rejects(() => sut.listVersions({ actorId: 'user:7', activeRole: 'admin_super', documentId: 0, limit: 20 }), BadRequestException)
  await assert.rejects(() => sut.listOutline({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, versionRef: 'document-version:9:2', limit: 101 }), BadRequestException)
  await assert.rejects(() => sut.listOutline({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, versionRef: 'document-version:10:2', limit: 20 }), ConflictException)
  assert.equal(reads, 0)
  const unavailable = new DocumentVersionReaderService({} as any, new DocumentVersionCursorCodec(undefined))
  await assert.rejects(() => unavailable.listVersions({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, limit: 20 }), ServiceUnavailableException)
})

test('compare accepts only two ready versions belonging to the same logical document', async () => {
  const sut = reader({ knowledgeDocumentVersion: { findMany: async () => [version(2), version(1)] } })
  const diff = await sut.compareReadyVersions({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, leftVersionRef: 'document-version:9:2', rightVersionRef: 'document-version:9:1' })
  assert.equal(diff.left.versionRef, 'document-version:9:2')
  await assert.rejects(() => reader({ knowledgeDocumentVersion: { findMany: async () => [version(2), version(1, 'building')] } }).compareReadyVersions({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, leftVersionRef: 'document-version:9:2', rightVersionRef: 'document-version:9:1' }), ConflictException)
})

test('outline summaries return only stable references and structural metadata', async () => {
  const sut = reader({
    knowledgeDocumentVersion: { findMany: async () => [version(1)] },
    documentOutlineVersion: { findMany: async () => [{
      outlineRef: 'document-outline-version:document-version:9:1:1', chapterNo: 1, chapterTitle: '第一章', pageStart: 1, pageEnd: 9, sortOrder: 1, contentHash: 'c'.repeat(64),
      sections: [{ sectionRef: 'document-section-version:document-outline-version:document-version:9:1:1:1.1', sectionNo: '1.1', sectionTitle: '集合', pageNumber: 2, sortOrder: 1, contentHash: 'd'.repeat(64) }],
    }] },
  })
  const page = await sut.listOutline({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, versionRef: 'document-version:9:1', limit: 20 })
  assert.deepEqual(page.items, [{
    outlineRef: 'document-outline-version:document-version:9:1:1', title: '第一章', chapterNo: 1, pageStart: 1, pageEnd: 9, sortOrder: 1, contentHashSummary: 'c'.repeat(12), completeness: { sections: 1 },
    sections: [{ sectionRef: 'document-section-version:document-outline-version:document-version:9:1:1:1.1', title: '集合', pageNumber: 2, sortOrder: 1, contentHashSummary: 'd'.repeat(12) }],
  }])
})

test('ready rows without immutable source or structure hash fail closed, and storage failures map to 503', async () => {
  const missingSource = version(1)
  delete (missingSource as any).source
  await assert.rejects(() => reader({ knowledgeDocumentVersion: { findMany: async () => [missingSource] } }).listOutline({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, versionRef: 'document-version:9:1', limit: 20 }), ConflictException)
  const missingStructureHash: any = version(1)
  missingStructureHash.structureContentHash = null
  await assert.rejects(() => reader({ knowledgeDocumentVersion: { findMany: async () => [missingStructureHash] } }).listOutline({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, versionRef: 'document-version:9:1', limit: 20 }), ConflictException)
  await assert.rejects(() => reader({ knowledgeDocument: { findUnique: async () => { throw new Error('database down') } } }).listVersions({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, limit: 20 }), ServiceUnavailableException)
})

test('reader authorizes every page against the target knowledge base before reading version rows', async () => {
  let versionReads = 0
  const denied = reader({
    userRole: { findMany: async () => [{ roleId: 3, role: { name: 'admin_regular' } }] },
    knowledgeBasePermission: { findMany: async () => [] },
    knowledgeDocumentVersion: { findMany: async () => { versionReads += 1; return [version(1)] } },
  })
  await assert.rejects(() => denied.listVersions({ actorId: 'user:7', activeRole: 'admin_regular', documentId: 9, limit: 20 }), ForbiddenException)
  assert.equal(versionReads, 0)

  const allowed = reader({
    userRole: { findMany: async () => [{ roleId: 3, role: { name: 'admin_regular' } }] },
    knowledgeBasePermission: { findMany: async () => [{ id: 1 }] },
  })
  assert.equal((await allowed.listVersions({ actorId: 'user:7', activeRole: 'admin_regular', documentId: 9, limit: 20 })).items.length, 3)
})

test('reader rejects stored version refs whose document or generation identity disagrees with the row', async () => {
  const mismatched = version(2)
  mismatched.versionRef = 'document-version:9:1'
  await assert.rejects(
    () => reader({ knowledgeDocumentVersion: { findMany: async () => [mismatched] } }).listVersions({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, limit: 20 }),
    ConflictException,
  )
})

test('authorized version summaries expose immutable retrieval target and pointer counts without raw vectors', async () => {
  const row: any = { ...version(1), retrievalMode: 'vector', retrievalModelAlias: 'grade8-math-embedding-v1', retrievalDimension: 1024,
    retrievalPointer: { embeddingGeneration: { embeddingGenerationRef: 'document-embedding:document-version:9:1:1', status: 'ready', modelAlias: 'grade8-math-embedding-v1', dimension: 1024, _count: { vectors: 2 }, vectors: [{ vector: 'must not escape' }] } } }
  const sut = reader({ knowledgeDocumentVersion: { findMany: async () => [row] } })
  const page = await sut.listVersions({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, limit: 20 })
  assert.deepEqual(page.items[0].retrieval, { mode: 'vector', modelAlias: 'grade8-math-embedding-v1', dimension: 1024,
    generationRef: 'document-embedding:document-version:9:1:1', generationStatus: 'ready', generationModelAlias: 'grade8-math-embedding-v1', generationDimension: 1024, vectorCount: 2, chunkCount: row._count.chunks })
  assert.doesNotMatch(JSON.stringify(page), /must not escape|"vectors"/)
})

test('authorized failed version exposes persisted quality reasons while excluding private samples and provider payloads', async () => {
  const row: any = { ...version(4, 'failed'), failureCode: 'VERSIONED_PIPELINE_FAILED', qualityReview: {
    status: 'rejected', modelAlias: 'coach-main', policyVersion: 'textbook-semantic-quality/v1', failureCode: 'VISUAL_EVIDENCE_MISSING',
    sampleRefs: ['private-sample-must-not-escape'], result: { lowConfidence: true, reasons: ['需要核对图形与正文的对应关系'], providerPayload: 'private-provider-must-not-escape' },
  } }
  const page = await reader({ knowledgeDocumentVersion: { findMany: async () => [row] } }).listVersions({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, limit: 20 })
  assert.equal((page.items[0] as any).failureCode, 'VERSIONED_PIPELINE_FAILED')
  assert.deepEqual((page.items[0] as any).qualityReview, {
    status: 'rejected', modelAlias: 'coach-main', policyVersion: 'textbook-semantic-quality/v1', failureCode: 'VISUAL_EVIDENCE_MISSING',
    lowConfidence: true, reasons: ['需要核对图形与正文的对应关系'],
  })
  assert.doesNotMatch(JSON.stringify(page), /private-sample|private-provider/)
})

test('version diagnostics do not expose internal paths through failure-code strings', async () => {
  const row: any = { ...version(4, 'failed'), failureCode: 'VECTOR_FAILED: /private/runtime/path', qualityReview: {
    status: 'rejected', modelAlias: 'coach-main', policyVersion: 'textbook-semantic-quality/v1',
    failureCode: 'QUALITY_REVIEW_REJECTED: /private/provider/path', result: { reasons: [] },
  } }
  const page = await reader({ knowledgeDocumentVersion: { findMany: async () => [row] } }).listVersions({ actorId: 'user:7', activeRole: 'admin_super', documentId: 9, limit: 20 })
  assert.equal(page.items[0].failureCode, 'UNCLASSIFIED_FAILURE')
  assert.equal(page.items[0].qualityReview?.failureCode, 'UNCLASSIFIED_FAILURE')
  assert.doesNotMatch(JSON.stringify(page), /private\/|provider\/path/)
})
