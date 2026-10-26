import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ConflictException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { canonicalVectorHash, DocumentVersioningService } from '../src/knowledge-admin/document-versioning.service'

test('vector integrity hash is stable across JSONB subprecision decimal round trips', () => {
  const before = [0.04325789123456789, -0.006938893903907228, 0.000123456789012345]
  const after = before.map(value => value + 6.938893903907228e-18)

  assert.notEqual(JSON.stringify(before), JSON.stringify(after))
  assert.notEqual(createHash('sha256').update(JSON.stringify(before)).digest('hex'), createHash('sha256').update(JSON.stringify(after)).digest('hex'))
  assert.equal(canonicalVectorHash(before), canonicalVectorHash(after))
  assert.notEqual(canonicalVectorHash(before), canonicalVectorHash(before.map((value, index) => index === 0 ? value + 1e-8 : value)))
})

function harness(sourceStorage: any = { stageImmutable: async (source: any) => source, inspectStaging: async () => { throw new Error('unused') }, authorizeCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }), cleanupUnbound: async () => undefined }) {
  const versions: any[] = []
  const document = {
    id: 9,
    fileName: 'math.pdf',
    fileType: 'application/pdf',
    fileSizeBytes: 12,
    fileHash: 'a'.repeat(64),
    uploadedById: 7,
    currentReadyVersionId: null,
    nextVersionGeneration: 0,
  }
  let nextId = 1
  const db: any = {
    knowledgeDocument: {
      findUnique: async () => document,
      update: async () => ({ nextVersionGeneration: ++document.nextVersionGeneration }),
    },
    knowledgeDocumentVersion: {
      findFirst: async ({ where }: any) => versions.find(version => version.documentId === where.documentId && version.idempotencyKey === where.idempotencyKey) ?? null,
      aggregate: async () => ({ _max: { generation: versions.length ? Math.max(...versions.map(version => version.generation)) : null } }),
      create: async ({ data }: any) => {
        const version = { id: nextId++, stateVersion: 1, ...data }
        versions.push(version)
        return version
      },
    },
    $executeRawUnsafe: async () => undefined,
  }
  const prisma = { ...db, $transaction: async (callback: any) => callback(db) }
  return { service: new DocumentVersioningService(prisma as any, sourceStorage), versions }
}

test('same root idempotency key replays only the identical canonical building request', async () => {
  const { service, versions } = harness()
  const request = {
    documentId: 9,
    createdById: 7,
    idempotencyKey: 'import-1',
    documentKind: 'generic' as const,
    retrievalMode: 'lexical' as const,
    policyFingerprint: 'c'.repeat(64),
    source: { storageObjectRef: 'immutable/math.pdf', sha256: 'a'.repeat(64), sizeBytes: 12, mediaType: 'application/pdf', fileName: 'math.pdf' },
  }

  const first = await service.begin(request)
  const replay = await service.begin(request)
  assert.equal(first.versionRef, replay.versionRef)
  assert.equal(first.generation, 1)
  assert.equal(versions.length, 1)

  await assert.rejects(
    service.begin({ ...request, source: { ...request.source, sha256: 'b'.repeat(64) } }),
    ConflictException,
  )
})

test('terminal idempotency replay returns its receipt without staging another source or leaking a worker token', async () => {
  let staged = 0
  const { service, versions } = harness({ stageImmutable: async (source: any) => { staged += 1; return source }, cleanupUnbound: async () => undefined })
  const request = {
    documentId: 9, createdById: 7, idempotencyKey: 'terminal-replay', documentKind: 'generic' as const, retrievalMode: 'lexical' as const,
    policyFingerprint: 'c'.repeat(64),
    source: { storageObjectRef: 'staging/math.pdf', sha256: 'a'.repeat(64), sizeBytes: 12, mediaType: 'application/pdf', fileName: 'math.pdf' },
  }
  await service.begin(request)
  versions[0].status = 'ready'
  const replay = await service.begin(request)
  assert.equal(replay.status, 'ready')
  assert.equal(replay.attemptToken, undefined)
  assert.equal(staged, 1)
})

test('begin compensates a newly staged unbound source when the version create fails', async () => {
  const cleaned: string[] = []
  const document = { id: 9, fileName: 'math.pdf', fileType: 'application/pdf', fileSizeBytes: 12, fileHash: 'a'.repeat(64), uploadedById: 7 }
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    knowledgeDocument: { findUnique: async () => document, update: async () => ({ nextVersionGeneration: 1 }) },
    knowledgeDocumentVersion: { findFirst: async () => null, create: async () => { throw new Error('create failed') } },
  }
  const service = new DocumentVersioningService({ $transaction: async (callback: any) => callback(tx) } as any, {
    stageImmutable: async () => ({ storageObjectRef: 'immutable/math.pdf', sha256: 'a'.repeat(64), sizeBytes: 12 }),
    inspectStaging: async () => { throw new Error('unused') }, authorizeCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }),
    cleanupUnbound: async ({ storageObjectRef }: any) => { cleaned.push(storageObjectRef) },
  } as any)
  await assert.rejects(service.begin({
    documentId: 9, createdById: 7, idempotencyKey: 'create-failure', documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: 'c'.repeat(64),
    source: { storageObjectRef: 'staging/math.pdf', sha256: 'a'.repeat(64), sizeBytes: 12, mediaType: 'application/pdf', fileName: 'math.pdf' },
  }))
  assert.deepEqual(cleaned, ['immutable/math.pdf'])
})

test('a same-key begin loser cleans only its different staged object after the winner receipt is observed', async () => {
  const cleaned: string[] = []
  let lookups = 0
  const fingerprint = createHash('sha256').update(JSON.stringify({ displayTitleSnapshot: null, documentId: 9, documentKind: 'generic', parserVersion: null, policyFingerprint: 'c'.repeat(64), retrievalDimension: null, retrievalMode: 'lexical', retrievalModelAlias: null, source: { fileName: 'math.pdf', mediaType: 'application/pdf', sha256: 'a'.repeat(64), sizeBytes: 12 } })).digest('hex')
  const existing = { versionRef: 'document-version:9:1', generation: 1, stateVersion: 1, status: 'building', canonicalInputFingerprint: fingerprint, source: { storageObjectRef: 'immutable/winner' } }
  const document = { id: 9 }
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    knowledgeDocument: { findUnique: async () => document },
    knowledgeDocumentVersion: { findFirst: async () => (++lookups === 1 ? null : existing) },
  }
  const service = new DocumentVersioningService({ $transaction: async (callback: any) => callback(tx) } as any, {
    stageImmutable: async () => ({ storageObjectRef: 'immutable/loser', sha256: 'a'.repeat(64), sizeBytes: 12 }),
    inspectStaging: async () => { throw new Error('unused') }, authorizeCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }),
    cleanupUnbound: async ({ storageObjectRef }: any) => { cleaned.push(storageObjectRef) },
  } as any)
  const result = await service.begin({
    documentId: 9, createdById: 7, idempotencyKey: 'race-key', documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: 'c'.repeat(64),
    source: { storageObjectRef: 'staging/math.pdf', sha256: 'a'.repeat(64), sizeBytes: 12, mediaType: 'application/pdf', fileName: 'math.pdf' },
  })
  assert.equal(result.versionRef, existing.versionRef)
  assert.deepEqual(cleaned, ['immutable/loser'])
})

test('a different-fingerprint begin loser cleans its different staged object before surfacing conflict', async () => {
  const cleaned: string[] = []; let lookups = 0
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    knowledgeDocument: { findUnique: async () => ({ id: 9 }) },
    knowledgeDocumentVersion: { findFirst: async () => (++lookups === 1 ? null : { versionRef: 'document-version:9:1', generation: 1, stateVersion: 1, status: 'building', canonicalInputFingerprint: 'b'.repeat(64), source: { storageObjectRef: 'immutable/winner' } }) },
  }
  const service = new DocumentVersioningService({ $transaction: async (callback: any) => callback(tx) } as any, {
    stageImmutable: async () => ({ storageObjectRef: 'immutable/loser', sha256: 'a'.repeat(64), sizeBytes: 12 }), inspectStaging: async () => { throw new Error('unused') }, authorizeCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }), cleanupUnbound: async ({ storageObjectRef }: any) => { cleaned.push(storageObjectRef) },
  } as any)
  await assert.rejects(service.begin({ documentId: 9, createdById: 7, idempotencyKey: 'race-conflict', documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: 'c'.repeat(64), source: { storageObjectRef: 'staging/math.pdf', sha256: 'a'.repeat(64), sizeBytes: 12, mediaType: 'application/pdf', fileName: 'math.pdf' } }), ConflictException)
  assert.deepEqual(cleaned, ['immutable/loser'])
})

test('a source-storage verification mismatch fails before a building generation is allocated', async () => {
  const cleaned: string[] = []
  const { service, versions } = harness({ stageImmutable: async (source: any) => ({ ...source, storageObjectRef: 'immutable/mismatch', sha256: '0'.repeat(64) }), authorizeCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }), cleanupUnbound: async ({ storageObjectRef }: any) => { cleaned.push(storageObjectRef) } })
  await assert.rejects(service.begin({
    documentId: 9, createdById: 7, idempotencyKey: 'bad-source', documentKind: 'generic', retrievalMode: 'lexical',
    policyFingerprint: 'c'.repeat(64),
    source: { storageObjectRef: 'staging/math.pdf', sha256: 'a'.repeat(64), sizeBytes: 12, mediaType: 'application/pdf', fileName: 'math.pdf' },
  }), ConflictException)
  assert.equal(versions.length, 0)
  assert.deepEqual(cleaned, ['immutable/mismatch'])
})

test('retrieval writer rejects a vector with the wrong dimension or non-finite value before persisting it', async () => {
  const tokenHash = createHash('sha256').update('worker-token').digest('hex')
  let persisted = false
  const tx: any = {
    documentVersionChunk: { findMany: async () => [{ id: 8, contentHash: 'a'.repeat(64) }] },
    documentEmbeddingVector: { createMany: async () => { persisted = true } },
    documentEmbeddingGeneration: {
      findUnique: async () => ({ id: 3, documentVersionId: 4, dimension: 2, status: 'building', stateVersion: 1, attemptTokenHash: tokenHash }),
      updateMany: async () => ({ count: 1 }),
    },
  }
  const prisma = { $transaction: async (callback: any) => callback(tx) }
  const service = new DocumentVersioningService(prisma as any)
  await assert.rejects(service.writeRetrievalVectors({
    embeddingGenerationRef: 'document-embedding:4:1', attemptToken: 'worker-token', expectedStateVersion: 1,
    vectors: [{ chunkId: 8, vector: [Number.NaN], vectorHash: 'b'.repeat(64), inputContentHash: 'a'.repeat(64), dimension: 2 }],
  }), ConflictException)
  assert.equal(persisted, false)
})

test('retrieval resume rotates its token/state and rejects a late vector writer', async () => {
  const oldToken = 'old-retrieval-token'
  const generation: any = { id: 8, embeddingGenerationRef: 'document-embedding:8:1', documentVersionId: 8, generation: 1, status: 'building', stateVersion: 1, attemptTokenHash: createHash('sha256').update(oldToken).digest('hex') }
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    documentEmbeddingGeneration: {
      findUnique: async () => generation,
      updateMany: async ({ where, data }: any) => {
        if (where.id !== generation.id || where.status !== generation.status || where.stateVersion !== generation.stateVersion) return { count: 0 }
        generation.attemptTokenHash = data.attemptTokenHash; generation.stateVersion += data.stateVersion.increment
        return { count: 1 }
      },
    },
  }
  const service = new DocumentVersioningService({ $transaction: async (callback: any) => callback(tx) } as any)
  const resumed = await service.resumeRetrieval(generation.embeddingGenerationRef, 1)
  assert.equal(resumed.stateVersion, 2)
  await assert.rejects(service.writeRetrievalVectors({ embeddingGenerationRef: generation.embeddingGenerationRef, attemptToken: oldToken, expectedStateVersion: 1, vectors: [] }), ConflictException)
})

test('non-ready cleanup audits first, deletes the blob, then removes version-private records in dependency order', async () => {
  const calls: string[] = []
  const version = { id: 6, versionRef: 'document-version:9:2', status: 'failed', failureCode: 'worker_failed', createdAt: new Date(0), source: { storageObjectRef: 'immutable/9/2', sha256: 'a'.repeat(64), sizeBytes: 12 } }
  const tx: any = {
    documentVersionCleanupAudit: {
      findFirst: async () => null,
      create: async () => ({ cleanupRef: 'document-cleanup:1' }),
      update: async () => { calls.push('audit:completed') },
    },
    knowledgeDocumentVersion: { findUnique: async () => version, delete: async () => { calls.push('version') } },
    documentVersionBackfillAuditItem: { count: async () => 0 },
    documentVersionRetrievalPointer: { count: async () => 0, deleteMany: async () => { calls.push('pointer') } },
    knowledgeDocument: { count: async () => 0 },
    documentEmbeddingVector: { deleteMany: async () => { calls.push('vectors') } },
    documentEmbeddingGeneration: { deleteMany: async () => { calls.push('generations') } },
    documentSectionVersion: { deleteMany: async () => { calls.push('sections') } },
    documentOutlineVersion: { deleteMany: async () => { calls.push('outlines') } },
    documentVersionChunk: { deleteMany: async () => { calls.push('chunks') } },
    documentVersionBlock: { deleteMany: async () => { calls.push('blocks') } },
    documentVersionContent: { deleteMany: async () => { calls.push('contents') } },
    documentVersionSource: { deleteMany: async () => { calls.push('source') } },
  }
  const prisma: any = { ...tx, $transaction: async (callback: any) => callback(tx), documentVersionCleanupAudit: { update: async () => { calls.push('audit:storage-deleted') } } }
  const service = new DocumentVersioningService(prisma, { stageImmutable: async (source: any) => source, inspectStaging: async () => { throw new Error('unused') }, authorizeCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }), cleanupUnbound: async () => { calls.push('blob') } } as any)
  await service.cleanupNonReady('document-version:9:2', 7, 'retention elapsed', new Date(1))
  assert.deepEqual(calls, ['blob', 'audit:storage-deleted', 'pointer', 'vectors', 'generations', 'sections', 'outlines', 'chunks', 'blocks', 'contents', 'source', 'version', 'audit:completed'])
})

test('cleanup claims a building version before blob deletion so a live worker cannot promote it', async () => {
  const oldToken = 'live-worker-token'
  const version: any = {
    id: 7, versionRef: 'document-version:9:7', documentId: 9, status: 'building', stateVersion: 4,
    attemptTokenHash: createHash('sha256').update(oldToken).digest('hex'), createdAt: new Date(0),
    source: { storageObjectRef: 'immutable/9/7', sha256: 'a'.repeat(64), sizeBytes: 12 },
  }
  const calls: string[] = []
  const tx: any = {
    $executeRawUnsafe: async () => { calls.push('root-lock') },
    documentVersionCleanupAudit: {
      findFirst: async () => null,
      create: async () => ({ cleanupRef: 'document-cleanup:7' }),
      update: async () => { calls.push('audit:completed') },
    },
    knowledgeDocumentVersion: {
      findUnique: async () => version,
      updateMany: async ({ where, data }: any) => {
        if (where.id !== version.id || where.status !== 'building' || where.stateVersion !== version.stateVersion) return { count: 0 }
        version.status = data.status; version.failureCode = data.failureCode; version.attemptTokenHash = data.attemptTokenHash
        version.stateVersion += data.stateVersion.increment
        calls.push('cleanup-claim')
        return { count: 1 }
      },
      delete: async () => { calls.push('version') },
    },
    documentVersionBackfillAuditItem: { count: async () => 0 },
    documentVersionRetrievalPointer: { count: async () => 0, deleteMany: async () => undefined },
    knowledgeDocument: { count: async () => 0 },
    documentEmbeddingVector: { deleteMany: async () => undefined },
    documentEmbeddingGeneration: { deleteMany: async () => undefined },
    documentSectionVersion: { deleteMany: async () => undefined },
    documentOutlineVersion: { deleteMany: async () => undefined },
    documentVersionChunk: { deleteMany: async () => undefined },
    documentVersionBlock: { deleteMany: async () => undefined },
    documentVersionContent: { deleteMany: async () => undefined },
    documentVersionSource: { deleteMany: async () => undefined },
  }
  const prisma: any = { ...tx, $transaction: async (callback: any) => callback(tx), documentVersionCleanupAudit: { update: async () => { calls.push('audit:storage-deleted') } } }
  const service = new DocumentVersioningService(prisma, {
    stageImmutable: async (source: any) => source,
    inspectStaging: async () => { throw new Error('unused') }, authorizeCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }),
    cleanupUnbound: async () => {
      calls.push('blob')
      assert.equal(version.status, 'failed')
      await assert.rejects(service.promoteDocument({ versionRef: version.versionRef, attemptToken: oldToken, expectedStateVersion: 4 }), ConflictException)
    },
  } as any)
  await service.cleanupNonReady(version.versionRef, 7, 'retention elapsed', new Date(1))
  assert.equal(version.failureCode, 'cleanup_pending')
  assert.equal(version.stateVersion, 5)
  assert.notEqual(version.attemptTokenHash, createHash('sha256').update(oldToken).digest('hex'))
  assert.ok(calls.indexOf('cleanup-claim') < calls.indexOf('blob'))
})

test('resume rotates state/token and rejects a late worker artifact write', async () => {
  const oldToken = 'old-token'
  const version: any = { id: 3, versionRef: 'document-version:9:1', generation: 1, documentId: 9, status: 'building', stateVersion: 1, attemptTokenHash: createHash('sha256').update(oldToken).digest('hex') }
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    knowledgeDocumentVersion: {
      findUnique: async () => version,
      updateMany: async ({ where, data }: any) => {
        if (where.id !== version.id || where.status !== version.status || where.stateVersion !== version.stateVersion) return { count: 0 }
        version.attemptTokenHash = data.attemptTokenHash ?? version.attemptTokenHash
        version.stateVersion += data.stateVersion?.increment ?? 0
        return { count: 1 }
      },
    },
  }
  const service = new DocumentVersioningService({ $transaction: async (callback: any) => callback(tx) } as any)
  const resumed = await service.resumeBuilding(version.versionRef, 1)
  assert.equal(resumed.stateVersion, 2)
  assert.notEqual(resumed.attemptToken, oldToken)
  await assert.rejects(service.writeArtifacts({
    versionRef: version.versionRef, attemptToken: oldToken, expectedStateVersion: 1,
    manifest: { contents: 1, blocks: 1, chunks: 1, outline: 'not_applicable', section: 'not_applicable' },
  } as any), ConflictException)
})

test('build inspection exposes only resumable state and artifact fence, never the worker token', async () => {
  const service = new DocumentVersioningService({
    knowledgeDocumentVersion: {
      findUnique: async () => ({ versionRef: 'document-version:9:1', status: 'building', stateVersion: 2, structureContentHash: 'a'.repeat(64), attemptTokenHash: 'secret' }),
    },
  } as any)
  const result: any = await service.inspectBuild('document-version:9:1')
  assert.deepEqual(result, { versionRef: 'document-version:9:1', status: 'building', stateVersion: 2, structureContentHash: 'a'.repeat(64) })
})

test('partial generic artifact manifest cannot promote or move the current pointer', async () => {
  const token = 'artifact-token'
  const version: any = { id: 4, versionRef: 'document-version:9:2', documentId: 9, documentKind: 'generic', status: 'building', stateVersion: 1, attemptTokenHash: createHash('sha256').update(token).digest('hex'), sourceFileNameSnapshot: 'math.pdf', sourceFileType: 'application/pdf', sourceFileHash: 'a'.repeat(64), sourceFileSizeBytes: 2, source: { storageObjectRef: 'sha256/aa/' + 'a'.repeat(64), sha256: 'a'.repeat(64), sizeBytes: 2 }, artifactManifest: null }
  const root: any = { id: 9, knowledgeBaseId: 3, currentReadyVersionId: null, totalChunks: 0, fileSizeBytes: 2 }
  const stores: any = { contents: [], blocks: [], chunks: [], outlines: [], sections: [] }
  const rowHash = createHash('sha256').update('x').digest('hex')
  const artifactHash = createHash('sha256').update(JSON.stringify({
    blocks: [{ hash: rowHash, index: 0 }], chunks: [{ hash: rowHash, index: 0 }],
    contents: [{ hash: rowHash, index: 0 }], outlines: [], sections: [],
  })).digest('hex')
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    knowledgeDocumentVersion: {
      findUnique: async ({ include }: any) => include ? version : version,
      findMany: async () => version.status === 'ready' ? [version] : [],
      aggregate: async () => ({ _sum: { sourceFileSizeBytes: 2 } }),
      updateMany: async ({ where, data }: any) => {
        if (where.id !== version.id || where.status !== version.status || where.stateVersion !== version.stateVersion || where.attemptTokenHash !== version.attemptTokenHash) return { count: 0 }
        const increment = data.stateVersion?.increment ?? 0; const copy = { ...data }; delete copy.stateVersion
        Object.assign(version, copy); version.stateVersion += increment; return { count: 1 }
      },
    },
    knowledgeDocument: { findUnique: async () => root, findMany: async () => [root], updateMany: async ({ data }: any) => { Object.assign(root, data); return { count: 1 } } },
    documentVersionContent: { findMany: async () => stores.contents, createMany: async ({ data }: any) => stores.contents.push(...data) },
    documentVersionBlock: { findMany: async () => stores.blocks, count: async () => 0, createMany: async ({ data }: any) => stores.blocks.push(...data) },
    documentVersionChunk: { findMany: async () => stores.chunks, count: async () => stores.chunks.length, createMany: async ({ data }: any) => stores.chunks.push(...data) },
    documentOutlineVersion: { findMany: async () => stores.outlines, createMany: async ({ data }: any) => stores.outlines.push(...data) },
    documentSectionVersion: { findMany: async () => stores.sections, createMany: async ({ data }: any) => stores.sections.push(...data) },
    knowledgeBase: { update: async () => undefined },
  }
  const service = new DocumentVersioningService({ $transaction: async (callback: any) => callback(tx) } as any)
  await assert.rejects(service.promoteDocument({ versionRef: version.versionRef, attemptToken: token, expectedStateVersion: 1 }), ConflictException)
  assert.equal(root.currentReadyVersionId, null)
  const written = await service.writeArtifacts({
    versionRef: version.versionRef, attemptToken: token, expectedStateVersion: 1,
    contents: [{ contentRef: `document-content-version:${version.versionRef}:0`, contentType: 'PAGE', content: 'x', charCount: 1, contentHash: rowHash, sortOrder: 0 }],
    blocks: [{ blockRef: `document-block-version:${version.versionRef}:0`, blockIndex: 0, blockType: 'TEXT', content: 'x', normalizedContent: 'x', isPreviewVisible: true, isRagEligible: true, contentHash: rowHash, qualityLevel: 'PASS' }],
    chunks: [{ chunkRef: `document-chunk-version:${version.versionRef}:0`, chunkIndex: 0, content: 'x', contentHash: rowHash, tokenCount: 1 }],
    outlines: [], sections: [],
    manifest: { contents: 1, blocks: 1, chunks: 1, outline: 'not_applicable', section: 'not_applicable' },
    structureContentHash: artifactHash,
    rootProjection: { fileName: 'math.pdf', fileType: 'application/pdf', fileSizeBytes: 2, filePath: 'staging/math.pdf', fileHash: 'a'.repeat(64), chunkStatus: 2, totalChunks: 1, totalPages: 0, totalSheets: 0, totalRows: 0, failureReason: null, qualityStatus: 1, qualityCheckedAt: '2026-08-28T00:00:00.000Z' },
  })
  stores.chunks[0].contentHash = '2'.repeat(64)
  await assert.rejects(service.promoteDocument({ versionRef: version.versionRef, attemptToken: token, expectedStateVersion: written.stateVersion }), ConflictException)
  assert.equal(root.currentReadyVersionId, null)
  stores.chunks[0].contentHash = rowHash
  const promoted = await service.promoteDocument({ versionRef: version.versionRef, attemptToken: token, expectedStateVersion: written.stateVersion })
  assert.equal(promoted.status, 'ready'); assert.equal(root.currentReadyVersionId, version.id)
})

test('failed CAS beats a late promote and leaves the current pointer unchanged', async () => {
  const token = 'race-token'; const tokenHash = createHash('sha256').update(token).digest('hex')
  const version: any = { id: 5, versionRef: 'document-version:9:3', status: 'building', stateVersion: 1, attemptTokenHash: tokenHash }
  const root: any = { currentReadyVersionId: 17 }
  const prisma: any = {
    knowledgeDocumentVersion: { updateMany: async ({ where, data }: any) => { if (where.status !== version.status || where.stateVersion !== version.stateVersion || where.attemptTokenHash !== version.attemptTokenHash) return { count: 0 }; const increment = data.stateVersion?.increment ?? 0; const copy = { ...data }; delete copy.stateVersion; Object.assign(version, copy); version.stateVersion += increment; return { count: 1 } }, findUnique: async () => version },
    $transaction: async (callback: any) => callback({ knowledgeDocumentVersion: { findUnique: async () => version }, knowledgeDocument: { findUnique: async () => root } }),
  }
  const service = new DocumentVersioningService(prisma)
  await service.markFailed(version.versionRef, token, 1, 'worker_failed')
  await assert.rejects(service.promoteDocument({ versionRef: version.versionRef, attemptToken: token, expectedStateVersion: 1 }), ConflictException)
  assert.equal(root.currentReadyVersionId, 17)
})

test('a building candidate can complete a vector generation before document publication', async () => {
  const contentHash = 'a'.repeat(64)
  const inputHash = createHash('sha256').update(JSON.stringify([{ chunkIndex: 0, contentHash }])).digest('hex')
  const version = { id: 12, versionRef: 'document-version:9:4', status: 'building', retrievalMode: 'vector', retrievalModelAlias: 'embed-a', retrievalDimension: 2 }
  const chunks = [{ id: 22, chunkIndex: 0, contentHash }]
  const generations: any[] = []
  const vectors: any[] = []
  let pointer: any = null
  let transactionOptions: any
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    knowledgeDocumentVersion: { findUnique: async () => version },
    documentVersionChunk: { findMany: async () => chunks },
    documentEmbeddingGeneration: {
      aggregate: async () => ({ _max: { generation: generations.length ? Math.max(...generations.map(item => item.generation)) : null } }),
      create: async ({ data }: any) => { const record = { id: generations.length + 1, stateVersion: 1, ...data }; generations.push(record); return record },
      findFirst: async ({ where }: any) => generations.find(item => item.documentVersionId === where.documentVersionId && item.idempotencyKey === where.idempotencyKey),
      findUnique: async ({ where }: any) => generations.find(item => item.embeddingGenerationRef === where.embeddingGenerationRef),
      updateMany: async ({ where, data }: any) => { const record = generations.find(item => item.id === where.id); if (!record || record.status !== where.status || record.stateVersion !== where.stateVersion || record.attemptTokenHash !== where.attemptTokenHash) return { count: 0 }; const increment = data.stateVersion?.increment ?? 0; const copy = { ...data }; delete copy.stateVersion; Object.assign(record, copy); record.stateVersion += increment; return { count: 1 } },
    },
    documentEmbeddingVector: {
      createMany: async ({ data }: any) => vectors.push(...data),
      findMany: async ({ where }: any) => vectors.filter(item => item.embeddingGenerationId === where.embeddingGenerationId),
    },
    documentVersionRetrievalPointer: {
      findUnique: async () => pointer,
      create: async ({ data }: any) => { pointer = { stateVersion: 1, ...data }; return pointer },
      updateMany: async () => ({ count: 1 }),
    },
  }
  const service = new DocumentVersioningService({ $transaction: async (callback: any, options?: any) => {
    transactionOptions = options
    return callback(tx)
  } } as any)
  const first = await service.beginRetrieval({ versionRef: version.versionRef, idempotencyKey: 'embed-1', modelAlias: 'embed-a', dimension: 2, inputContentHash: inputHash })
  const vectorHash = createHash('sha256').update(JSON.stringify([0.1, 0.2])).digest('hex')
  const written = await service.writeRetrievalVectors({ embeddingGenerationRef: first.embeddingGenerationRef, attemptToken: first.attemptToken, expectedStateVersion: first.stateVersion, vectors: [{ chunkId: 22, vector: [0.1, 0.2], vectorHash, inputContentHash: contentHash, dimension: 2 }] })
  vectors[0].vector = [0.3, 0.4]
  await assert.rejects(service.promoteRetrieval({ embeddingGenerationRef: first.embeddingGenerationRef, attemptToken: first.attemptToken, expectedStateVersion: written.stateVersion, expectedPointerStateVersion: null }), /VECTOR_PROMOTION_VECTOR_HASH_MISMATCH/)
  assert.equal(pointer, null)
  vectors[0].vector = [0.1, 0.2]
  await service.promoteRetrieval({ embeddingGenerationRef: first.embeddingGenerationRef, attemptToken: first.attemptToken, expectedStateVersion: written.stateVersion, expectedPointerStateVersion: null })
  assert.equal(generations[0].status, 'ready'); assert.equal(pointer!.embeddingGenerationId, generations[0].id)
  assert.deepEqual(transactionOptions, { timeout: 60_000 })
  const second = await service.beginRetrieval({ versionRef: version.versionRef, idempotencyKey: 'embed-2', modelAlias: 'embed-a', dimension: 2, inputContentHash: inputHash })
  assert.equal(second.generation, 2); assert.equal(generations[0].status, 'ready')
})

test('a delayed retrieval generation cannot move the pointer back behind a newer ready generation', async () => {
  const token = 'late-retrieval-token'; const contentHash = 'a'.repeat(64)
  const generation: any = { id: 2, embeddingGenerationRef: 'document-embedding:9:2', documentVersionId: 9, generation: 2, status: 'building', stateVersion: 1, dimension: 1, inputContentHash: createHash('sha256').update(JSON.stringify([{ chunkIndex: 0, contentHash }])).digest('hex'), attemptTokenHash: createHash('sha256').update(token).digest('hex') }
  const current = { id: 3, generation: 3, status: 'ready' }
  const vector = [0.1]
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    documentEmbeddingGeneration: { findUnique: async ({ where }: any) => where.embeddingGenerationRef ? generation : current },
    documentVersionChunk: { findMany: async () => [{ id: 20, chunkIndex: 0, contentHash }] },
    documentEmbeddingVector: { findMany: async () => [{ chunkId: 20, inputContentHash: contentHash, dimension: 1, vector, vectorHash: createHash('sha256').update(JSON.stringify(vector)).digest('hex') }] },
    documentVersionRetrievalPointer: { findUnique: async () => ({ embeddingGenerationId: current.id, stateVersion: 1 }) },
  }
  const service = new DocumentVersioningService({ $transaction: async (callback: any) => callback(tx) } as any)
  await assert.rejects(service.promoteRetrieval({ embeddingGenerationRef: generation.embeddingGenerationRef, attemptToken: token, expectedStateVersion: 1, expectedPointerStateVersion: 1 }), ConflictException)
})

test('root projection accepts parser totals that include blank pages/sheets but rejects artifact lower bounds and row-count drift', () => {
  const service = new DocumentVersioningService({} as any)
  const digest = (value: string) => createHash('sha256').update(value).digest('hex')
  const sourceHash = digest('source')
  const version = { documentKind: 'generic', sourceFileNameSnapshot: 'sheet.xlsx', sourceFileType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', sourceFileSizeBytes: 5, sourceFileHash: sourceHash, source: { storageObjectRef: `sha256/${sourceHash.slice(0, 2)}/${sourceHash}` } }
  const contents = [
    { contentRef: 'content:0', sortOrder: 0, content: 'first', contentHash: digest('first'), pageNumber: 1, sheetName: 'Data', rowIndex: 1 },
    { contentRef: 'content:1', sortOrder: 1, content: 'third', contentHash: digest('third'), pageNumber: 3, sheetName: 'Data', rowIndex: 3 },
  ]
  const blocks = [{ blockRef: 'block:0', blockIndex: 0, content: 'first', normalizedContent: 'first', contentHash: digest('first'), qualityLevel: 'PASS' }]
  const chunks = [{ chunkRef: 'chunk:0', chunkIndex: 0, content: 'first', contentHash: digest('first') }]
  const projection = { fileName: 'sheet.xlsx', fileType: version.sourceFileType, fileSizeBytes: 5, filePath: version.source.storageObjectRef, fileHash: sourceHash, chunkStatus: 2, totalChunks: 1, totalPages: 5, totalSheets: 2, totalRows: 2, failureReason: null, qualityStatus: 1, qualityCheckedAt: '2026-08-28T00:00:00.000Z' }
  const manifest = { contents: 2, blocks: 1, chunks: 1, outline: 'not_applicable', section: 'not_applicable' }
  assert.equal((service as any).isRootProjectionConsistent(version, projection, manifest, contents, blocks, chunks, [], []), true)
  assert.equal((service as any).isRootProjectionConsistent(version, { ...projection, totalPages: 2 }, manifest, contents, blocks, chunks, [], []), false)
  assert.equal((service as any).isRootProjectionConsistent(version, { ...projection, totalSheets: 0 }, manifest, contents, blocks, chunks, [], []), false)
  assert.equal((service as any).isRootProjectionConsistent(version, { ...projection, totalRows: 3 }, manifest, contents, blocks, chunks, [], []), false)
})

test('knowledge-base projection ignores failed roots and marks a ready versioned textbook selectable', async () => {
  let requestedWhere: any
  let update: any
  const readyRoots = [
    { id: 398, currentReadyVersionId: 9001, totalChunks: 114, fileSizeBytes: 10 },
    { id: 515, currentReadyVersionId: null, totalChunks: 127, fileSizeBytes: 11 },
  ]
  const failedRoot = { id: 397, currentReadyVersionId: null, totalChunks: 0, fileSizeBytes: 9 }
  const tx: any = {
    knowledgeDocument: {
      findMany: async ({ where }: any) => {
        requestedWhere = where
        return where.qualityStatus?.not === 3 ? readyRoots : [...readyRoots, failedRoot]
      },
    },
    documentVersionChunk: { count: async ({ where }: any) => {
      assert.deepEqual(where, { documentVersionId: { in: [9001, 9002] } })
      return 241
    } },
    knowledgeDocumentVersion: { aggregate: async () => ({ _sum: { sourceFileSizeBytes: 21 } }), findMany: async () => [{ id: 9001, documentId: 398 }, { id: 9002, documentId: 515 }] },
    knowledgeBase: { update: async ({ data }: any) => { update = data } },
  }
  const service = new DocumentVersioningService({} as any)

  await (service as any).refreshKnowledgeBaseProjection(tx, 51, 515, 9002)

  assert.deepEqual(requestedWhere, { knowledgeBaseId: 51, qualityStatus: { not: 3 } })
  assert.deepEqual(update, {
    totalChunks: 241,
    totalSizeBytes: 21n,
    parseStatus: 2,
    embeddingStatus: 2,
  })
})

test('mixed ready PDF and completed legacy source reconcile parsing without inventing vector readiness', async () => {
  let update: any
  const legacy = { id: 421, currentReadyVersionId: null, totalChunks: 2, chunkStatus: 2, fileSizeBytes: 4, _count: { versions: 0, chunks: 2 } }
  const tx: any = {
    knowledgeDocument: { findMany: async () => [{ id: 519, currentReadyVersionId: 18, totalChunks: 3, fileSizeBytes: 8 }, legacy] },
    knowledgeDocumentVersion: { findMany: async () => [{ id: 18, documentId: 519 }], aggregate: async () => ({ _sum: { sourceFileSizeBytes: 8 } }) },
    documentVersionChunk: { count: async () => 3 },
    knowledgeBase: { update: async ({ data }: any) => { update = data } },
  }
  const service = new DocumentVersioningService({} as any)
  await (service as any).refreshKnowledgeBaseProjection(tx, 70, 519, 18)
  assert.deepEqual(update, { totalChunks: 5, totalSizeBytes: 12n, parseStatus: 2 })
  for (const change of [{ chunkStatus: 1 }, { _count: { versions: 1, chunks: 2 } }, { _count: { versions: 0, chunks: 1 } }]) {
    const before = { ...legacy }
    Object.assign(legacy, change)
    await (service as any).refreshKnowledgeBaseProjection(tx, 70, 519, 18)
    assert.equal(update.parseStatus, 1)
    assert.equal('embeddingStatus' in update, false)
    Object.assign(legacy, before)
  }
  tx.knowledgeDocumentVersion.findMany = async () => [{ id: 18, documentId: 999 }]
  await (service as any).refreshKnowledgeBaseProjection(tx, 70, 519, 18)
  assert.equal(update.parseStatus, 1)
})

test('ready receipt projection repair rejects superseded pointers and identity mismatches before mutation', async () => {
  const input = { commandRef: 'receipt', knowledgeBaseId: 70, actorId: 7, documentId: 519, versionRef: 'document-version:519:4', sourceHash: 'a'.repeat(64) }
  const root = { id: 519, knowledgeBaseId: 70, currentReadyVersionId: 18, fileHash: input.sourceHash }
  const receipt = { ...input, entryKind: 'verified_import', status: 'ready', sourceSha256: input.sourceHash }
  const version = { id: 18, documentId: 519, status: 'ready', sourceFileHash: input.sourceHash }
  let writes = 0
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    documentVersionWriteReceipt: { findUnique: async () => receipt },
    knowledgeDocument: { findUnique: async () => root, findMany: async () => [{ ...root, totalChunks: 1, fileSizeBytes: 2 }] },
    knowledgeDocumentVersion: { findUnique: async () => version, findMany: async () => [version], aggregate: async () => ({ _sum: { sourceFileSizeBytes: 2 } }) },
    documentVersionChunk: { count: async () => 1 },
    knowledgeBase: { update: async () => { writes++ } },
  }
  const service = new DocumentVersioningService({ $transaction: async (work: any, options: any) => { assert.equal(options.isolationLevel, 'Serializable'); return work(tx) } } as any)
  await service.reconcileReadyImport(input)
  assert.equal(writes, 1)
  root.currentReadyVersionId = 19
  assert.equal(await service.reconcileReadyImport({ ...input, allowHistoricalReplay: true }), false)
  assert.equal(writes, 1)
  await assert.rejects(service.reconcileReadyImport(input), /匹配的当前 ready/)
  root.currentReadyVersionId = 18
  await assert.rejects(service.reconcileReadyImport({ ...input, actorId: 8 }), /匹配的当前 ready/)
  assert.equal(writes, 1)
})
