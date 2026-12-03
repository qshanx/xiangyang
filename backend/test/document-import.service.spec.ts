import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'
import { EmbeddingError } from '../src/learning-core/ports/embedding.port'

function createHarness(initial: { fileType: string; totalChunks: number; qualityStatus: number | null },
  pdfPages?: { total: number; processed: number; ocrPages: number; ocrSucceeded: number; unavailablePages: number }) {
  const document: any = {
    id: 9,
    knowledgeBaseId: 3,
    fileType: initial.fileType,
    chunkStatus: initial.totalChunks > 0 ? 2 : 3,
    totalChunks: initial.totalChunks,
    qualityStatus: initial.qualityStatus,
    failureReason: initial.totalChunks > 0 ? null : 'NO_TEXT_EXTRACTED',
  }
  const calls: string[] = []
  const updates: any[] = []
  const parser = {
    parseDocument: async () => {
      calls.push('parser')
      if (pdfPages) return { pdfPages }
    },
  }
  const ocr = {
    ocrDocument: async () => {
      calls.push('ocr')
      document.chunkStatus = 2
      document.totalChunks = 12
      document.qualityStatus = 2
      document.failureReason = null
      return { success: true, pagesProcessed: 4, textLength: 2400, chunksCreated: 12 }
    },
  }
  const prisma = {
    knowledgeDocument: { findUnique: async () => ({ ...document }) },
    knowledgeChunk: { aggregate: async () => ({ _count: document.totalChunks }) },
    knowledgeBase: { update: async (input: any) => { updates.push(input) } },
  }
  return { service: new DocumentImportService(prisma as any, parser as any, ocr as any), calls, updates, document }
}

test('automatic PDF import keeps the per-page OCR outcome and never submits the whole PDF again', async () => {
  const harness = createHarness({ fileType: 'pdf', totalChunks: 0, qualityStatus: 3 },
    { total: 5, processed: 4, ocrPages: 2, ocrSucceeded: 1, unavailablePages: 1 })

  const result = await harness.service.run(9, 'automatic')

  assert.deepEqual(harness.calls, ['parser'])
  assert.equal(result.processedBy, 'parser_then_ocr')
  assert.equal(result.totalChunks, 0)
  assert.equal(result.qualityStatus, 3)
  assert.equal(result.ocrAttempted, true)
  assert.match(result.ocrError!, /1 个 PDF 物理页/)
  assert.equal(result.pagesProcessed, 4)
  assert.deepEqual(harness.updates, [{
    where: { id: 3 },
    data: { totalChunks: 0, parseStatus: 0 },
  }])
})

test('standard document import does not trigger OCR and concurrent requests share one run', async () => {
  const harness = createHarness({ fileType: 'pdf', totalChunks: 5, qualityStatus: 1 })

  const first = harness.service.run(9, 'standard')
  const second = harness.service.run(9, 'automatic')
  assert.equal(first, second)
  const result = await first

  assert.deepEqual(harness.calls, ['parser'])
  assert.equal(result.processedBy, 'parser')
  assert.equal(result.ocrAttempted, false)
})

test('Knowledge Administration records durable processing work instead of starting OCR in the upload request', () => {
  const source = readFileSync(join(process.cwd(), 'src/knowledge-admin/knowledge-admin.service.ts'), 'utf8')
  const importSource = readFileSync(join(process.cwd(), 'src/knowledge-admin/document-import.service.ts'), 'utf8')

  assert.match(source, /enqueueDocumentProcessing\(/)
  assert.doesNotMatch(source, /documentImport\.runInBackground\(/)
  assert.doesNotMatch(source, /this\.parser\.parseDocument\(/)
  assert.doesNotMatch(source, /this\.ocrService\./)
  assert.match(importSource, /rebuildExistingVersion\([\s\S]*stageBackfillSource\(documentId\)/)
})

test('versioned import identity includes the current semantic quality policy', () => {
  const harness = createHarness({ fileType: 'pdf', totalChunks: 5, qualityStatus: 1 })
  const actual = (harness.service as any).versionedPolicyFingerprint('textbook', 'vector', 'grade8-math-embedding-v1', 1024)
  const expected = createHash('sha256')
    .update('document-version-import/v2|textbook|vector|grade8-math-embedding-v1|1024|textbook-semantic-quality/v2')
    .digest('hex')

  assert.equal(actual, expected)
})

test('versioned import exposes only a bounded embedding gateway failure category', () => {
  const harness = createHarness({ fileType: 'pdf', totalChunks: 5, qualityStatus: 1 })
  const classify = (error: unknown) => (harness.service as any).versionedFailureCode(error)

  assert.equal(
    classify(new EmbeddingError('upstream_rejected', 'provider detail must not escape', 502)),
    'VECTOR_GATEWAY_UPSTREAM_REJECTED',
  )
  assert.equal(classify(new Error('provider detail must not escape')), 'VERSIONED_PIPELINE_FAILED')
  assert.equal(classify(new Error('VECTOR_/private/provider-detail')), 'VERSIONED_PIPELINE_FAILED')
  assert.equal(classify(new Error('VECTOR_INTEGRITY_MISMATCH')), 'VECTOR_INTEGRITY_MISMATCH')
})

function sha(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function genericCandidate() {
  return {
    contents: [{ contentKey: 'content:0', contentType: 'PAGE', pageNumber: 1, content: 'first page', charCount: 10, sortOrder: 0, metadata: { pageType: 'body' }, contentHash: sha('first page') }],
    blocks: [{ blockKey: 'block:0', blockIndex: 0, blockType: 'paragraph', content: 'first page', normalizedContent: 'first page', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: [], stats: { chars: 10 }, source: { pageNumber: 1 }, contentHash: sha('first page') }],
    chunks: [{ chunkKey: 'chunk:0', chunkIndex: 0, content: 'first page', contentHash: sha('first page'), tokenCount: 7, blockIdRange: { blockIndices: [0] }, metadata: { pageType: 'body' } }],
    outlines: [],
    sections: [],
    manifest: { schemaVersion: 'document-version-artifact-compiler/v1', parserVersion: 'pure-parser/v1', contents: 1, blocks: 1, chunks: 1, outlines: 0, sections: 0, outline: 'not_applicable', section: 'not_applicable' },
    structureContentHash: sha('candidate-local-keys'),
    rootCompatibilityProjection: {
      fileName: 'math.pdf', fileType: 'application/pdf', fileSizeBytes: 12, filePath: 'uploads/math.pdf', fileHash: 'a'.repeat(64),
      chunkStatus: 2, totalChunks: 1, totalPages: 1, totalSheets: 0, totalRows: 0, failureReason: null, qualityStatus: 1, qualityCheckedAt: new Date('2026-08-28T00:00:00.000Z'),
    },
  }
}

function versionedHarness(compileResult: any, attempt: any = { versionRef: 'document-version:9:1', stateVersion: 1, attemptToken: 'worker-token', status: 'building' }, inspectError?: Error) {
  const calls: Array<{ method: string; input?: any }> = []
  const document = {
    id: 9,
    knowledgeBaseId: 3,
    knowledgeBase: { textbookId: null },
    currentReadyVersion: null,
    fileName: 'math.pdf',
    fileType: 'application/pdf',
    fileSizeBytes: 12,
    filePath: 'uploads/math.pdf',
    fileHash: 'a'.repeat(64),
    uploadedById: 7,
  }
  const prisma = { knowledgeDocument: { findUnique: async () => ({ ...document }) } }
  const compiler = { compile: async (input: any) => { calls.push({ method: 'compile', input }); return compileResult } }
  const versioning = {
    inspectStagingSource: async (input: any) => {
      calls.push({ method: 'inspectStagingSource', input })
      if (inspectError) throw inspectError
      return {
        trustedPath: '/trusted/staging/math.pdf',
        expectedStorageObjectRef: `sha256/aa/${'a'.repeat(64)}`,
        sha256: 'a'.repeat(64),
        sizeBytes: 12,
        fileName: 'math.pdf',
        mediaType: 'application/pdf',
      }
    },
    begin: async (input: any) => { calls.push({ method: 'begin', input }); return attempt },
    beginReceiptBound: async (input: any) => { calls.push({ method: 'beginReceiptBound', input }); return attempt },
    writeArtifacts: async (input: any) => { calls.push({ method: 'writeArtifacts', input }); return { stateVersion: 2 } },
    promoteDocument: async (input: any) => { calls.push({ method: 'promoteDocument', input }); return { versionRef: input.versionRef, status: 'ready' as const } },
  }
  return {
    service: new DocumentImportService(prisma as any, {} as any, {} as any, versioning as any, compiler as any),
    calls,
  }
}

test('private versioned candidate path compiles before begin then binds every artifact to one CAS attempt', async () => {
  const harness = versionedHarness({ ok: true, candidate: genericCandidate() })

  const result = await (harness.service as any).compileVersionedCandidate({ documentId: 9, stagingObjectRef: 'staging/math.pdf' })

  assert.deepEqual(result, { status: 'ready', versionRef: 'document-version:9:1' })
  assert.deepEqual(harness.calls.map(call => call.method), ['inspectStagingSource', 'compile', 'begin', 'writeArtifacts', 'promoteDocument'])
  assert.deepEqual(harness.calls[0].input, {
    documentId: 9,
    stagingObjectRef: 'staging/math.pdf',
  })
  assert.deepEqual(harness.calls[1].input, {
    documentId: 9,
    documentKind: 'generic',
    source: { filePath: '/trusted/staging/math.pdf', storageObjectRef: `sha256/aa/${'a'.repeat(64)}`, fileName: 'math.pdf', mediaType: 'application/pdf', sizeBytes: 12, sha256: 'a'.repeat(64) },
  })
  assert.match(harness.calls[2].input.idempotencyKey, /^document-version-import:v2:9:[a-f0-9]{64}$/)
  assert.equal(harness.calls[2].input.parserVersion, 'pure-parser/v1')
  assert.equal(harness.calls[2].input.source.storageObjectRef, 'staging/math.pdf')
  assert.equal(harness.calls[3].input.contents[0].contentRef, 'document-content-version:document-version:9:1:0')
  assert.equal(harness.calls[3].input.blocks[0].blockRef, 'document-block-version:document-version:9:1:0')
  assert.equal(harness.calls[3].input.chunks[0].chunkRef, 'document-chunk-version:document-version:9:1:0')
  assert.deepEqual(harness.calls[3].input.rootProjection, {
    ...genericCandidate().rootCompatibilityProjection,
    qualityCheckedAt: '2026-08-28T00:00:00.000Z',
  })
  assert.equal(harness.calls[4].input.expectedStateVersion, 2)
  assert.equal(harness.calls[4].input.expectedCurrentVersionRef, null)
})

test('private versioned candidate compiler failure never begins or writes a generation', async () => {
  const harness = versionedHarness({ ok: false, failureCode: 'OCR_FAILED' })

  const result = await (harness.service as any).compileVersionedCandidate({ documentId: 9, stagingObjectRef: 'staging/math.pdf' })

  assert.deepEqual(result, { status: 'candidate_failed', failureCode: 'OCR_FAILED' })
  assert.deepEqual(harness.calls.map(call => call.method), ['inspectStagingSource', 'compile'])
})

test('private versioned candidate terminal replay does not write artifacts or allocate another generation', async () => {
  const harness = versionedHarness({ ok: true, candidate: genericCandidate() }, { versionRef: 'document-version:9:1', stateVersion: 3, status: 'ready' })

  const result = await (harness.service as any).compileVersionedCandidate({ documentId: 9, stagingObjectRef: 'staging/math.pdf' })

  assert.deepEqual(result, { status: 'ready', versionRef: 'document-version:9:1' })
  assert.deepEqual(harness.calls.map(call => call.method), ['inspectStagingSource', 'compile', 'begin'])
})

test('private versioned candidate rejects a building attempt without a worker token', async () => {
  const harness = versionedHarness({ ok: true, candidate: genericCandidate() }, { versionRef: 'document-version:9:1', stateVersion: 3, status: 'building' })

  await assert.rejects(
    (harness.service as any).compileVersionedCandidate({ documentId: 9, stagingObjectRef: 'staging/math.pdf' }),
    /版本 worker attempt 缺少令牌/,
  )
  assert.deepEqual(harness.calls.map(call => call.method), ['inspectStagingSource', 'compile', 'begin'])
})

test('verified textbook recovery binds its fresh generation to the recovered receipt state', async () => {
  const harness = versionedHarness({ ok: true, candidate: genericCandidate() })
  const parsed = { fullText: '第一页', contents: [], pageCount: 1, documentType: 'textbook', parserVersion: 'codex-verified-textbook/v1' }

  await harness.service.compileVerifiedTextbookCandidate({
    documentId: 9,
    stagingObjectRef: 'staging/math.pdf',
    parsed,
    receipt: { commandRef: 'document-write:retry', expectedStateVersion: 5, retryStateVersion: 5 },
  })

  assert.deepEqual(harness.calls.map(call => call.method), ['inspectStagingSource', 'compile', 'beginReceiptBound', 'writeArtifacts', 'promoteDocument'])
  assert.match(harness.calls[2].input.idempotencyKey, /^document-version-import:v2:9:[a-f0-9]{64}:retry:5$/)
  assert.equal(harness.calls[2].input.commandRef, 'document-write:retry')
  assert.equal(harness.calls[2].input.expectedReceiptStateVersion, 5)
})

test('private versioned candidate rejects an untrusted staging ref before compiling or writing', async () => {
  const harness = versionedHarness({ ok: true, candidate: genericCandidate() }, undefined, new Error('staging path denied'))

  await assert.rejects(
    (harness.service as any).compileVersionedCandidate({ documentId: 9, stagingObjectRef: '../outside/math.pdf' }),
    /staging path denied/,
  )

  assert.deepEqual(harness.calls.map(call => call.method), ['inspectStagingSource'])
})

test('verified textbook candidate bypasses parser/OCR but still uses the same versioned compiler and CAS pipeline', async () => {
  const harness = versionedHarness({ ok: true, candidate: genericCandidate() })
  const parsed = {
    fullText: '第一页',
    contents: [{ type: 'PAGE', pageNumber: 1, content: '第一页', metadata: { parser: 'codex-verified-textbook/v1' } }],
    pageCount: 1,
    documentType: 'textbook',
    parserVersion: 'codex-verified-textbook/v1',
  }

  await harness.service.compileVerifiedTextbookCandidate({ documentId: 9, stagingObjectRef: 'staging/math.pdf', parsed })

  assert.equal(harness.calls[1].method, 'compile')
  assert.deepEqual(harness.calls[1].input.parsed, parsed)
})

test('scoped eight-grade native import runs quality, same-target vectors and all anchors before atomic promotion without OCR', async () => {
  for (const qualityFails of [false, true]) {
    const events: string[] = []
    const sourceHash = 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7'
    const candidate = genericCandidate()
    candidate.manifest.parserVersion = 'codex-structured-textbook-rag/v3'
    candidate.chunks = ['first algebra', 'middle statistics', 'last geometry'].map((content, chunkIndex) => ({ ...candidate.chunks[0], chunkKey: `chunk:${chunkIndex}`, chunkIndex, content, contentHash: sha(content) }))
    const rows = candidate.chunks.map((chunk, index) => ({ ...chunk, id: index + 100 }))
    let currentVersionRef = 'document-version:392:3'
    const prisma: any = {
      knowledgeDocument: { findUnique: async () => ({ id: 392, knowledgeBaseId: 56, fileHash: sourceHash, fileName: 'eight.pdf', uploadedById: 7, knowledgeBase: { textbookId: 4 }, currentReadyVersion: { versionRef: currentVersionRef } }) },
      knowledgeDocumentVersion: { findUnique: async () => ({ id: 21, retrievalModelAlias: 'grade8-math-embedding-v1', retrievalDimension: 1024, chunks: rows }) },
    }
    const versioning: any = {
      inspectStagingSource: async () => ({ trustedPath: '/trusted/source', expectedStorageObjectRef: 'sha256/aa/' + sourceHash, sha256: sourceHash, sizeBytes: 12, fileName: 'eight.pdf', mediaType: 'application/pdf' }),
      begin: async (input: any) => { assert.equal(input.retrievalMode, 'vector'); assert.equal(input.retrievalModelAlias, 'grade8-math-embedding-v1'); assert.equal(input.retrievalDimension, 1024); return { status: 'building', versionRef: 'document-version:392:4', attemptToken: 'worker', stateVersion: 1 } },
      writeArtifacts: async () => { events.push('artifacts'); return { stateVersion: 2 } },
      beginRetrieval: async () => { events.push('beginVectors'); return { status: 'building', embeddingGenerationRef: 'document-embedding:document-version:392:4:1', attemptToken: 'vectors', stateVersion: 1 } },
      writeRetrievalVectors: async ({ vectors }: any) => { assert.deepEqual(vectors.map((v: any) => [v.chunkId, v.dimension, v.vector.length]), [[100, 1024, 1024], [101, 1024, 1024], [102, 1024, 1024]]); events.push('writeVectors'); return { stateVersion: 2 } },
      promoteRetrieval: async () => { events.push('promoteVectors') },
      promoteDocument: async (input: any) => { assert.equal(input.expectedCurrentVersionRef, currentVersionRef); currentVersionRef = input.versionRef; events.push('promoteDocument'); return { status: 'ready', versionRef: currentVersionRef } },
      markFailed: async () => { events.push('failed') },
    }
    const vectors = rows.map((_, axis) => Array.from({ length: 1024 }, (_, index) => index === axis ? 1 : 0))
    const embedder: any = {
      isLexicalMode: () => true,
      embedTexts: () => { throw Error('global provider must not be used') },
      embedText: () => { throw Error('global query must not be used') },
      embedVersionTexts: async (texts: string[], target: any, type: string) => { assert.equal(target.modelAlias, 'grade8-math-embedding-v1'); assert.equal(target.dimension, 1024); events.push(type); return texts.map(text => vectors[rows.findIndex(row => row.content.startsWith(text))]) },
      cosineSimilarity: (a: number[], b: number[]) => a.reduce((sum, value, index) => sum + value * b[index], 0),
    }
    const quality: any = { review: async (_ref: string, alias: string) => { assert.equal(alias, 'coach-main'); events.push('quality'); if (qualityFails) throw Error('QUALITY_REVIEW_REJECTED'); return { status: 'approved' } } }
    const compiler: any = { compile: async () => ({ ok: true, candidate }) }
    const forbidden: any = new Proxy({}, { get: () => { throw Error('must not parse/OCR the source') } })
    const sut = new DocumentImportService(prisma, forbidden, forbidden, versioning, compiler, embedder, quality)
    const result = await (sut as any).compileVersionedCandidate({ documentId: 392, stagingObjectRef: 'staging:verified', parsed: {} })
    if (qualityFails) {
      assert.deepEqual(result, { status: 'candidate_failed', failureCode: 'QUALITY_REVIEW_REJECTED' })
      assert.equal(currentVersionRef, 'document-version:392:3')
      assert.deepEqual(events, ['artifacts', 'quality', 'failed'])
    } else {
      assert.equal(result.status, 'ready')
      assert.equal(currentVersionRef, 'document-version:392:4')
      assert.deepEqual(events, ['artifacts', 'quality', 'beginVectors', 'document', 'writeVectors', 'query', 'query', 'query', 'promoteVectors', 'promoteDocument'])
    }
  }
})

test('each real vector stage persists only its bounded failure code and never promotes the old ready pointer', async () => {
  const cases = [
    ['beginVectors', 'VECTOR_GENERATION_BEGIN_FAILED'],
    ['document', 'VECTOR_EMBEDDING_FAILED'],
    ['writeVectors', 'VECTOR_PERSIST_FAILED'],
    ['query', 'RETRIEVAL_VALIDATION_FAILED'],
    ['promoteVectors', 'VECTOR_PROMOTION_FAILED'],
  ] as const

  for (const [failureStage, expectedFailureCode] of cases) {
    const sourceHash = 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7'
    const candidate = genericCandidate()
    candidate.manifest.parserVersion = 'codex-structured-textbook-rag/v3'
    candidate.chunks = ['first algebra', 'middle statistics', 'last geometry'].map((content, chunkIndex) => ({
      ...candidate.chunks[0], chunkKey: `chunk:${chunkIndex}`, chunkIndex, content, contentHash: sha(content),
    }))
    const rows = candidate.chunks.map((chunk, index) => ({ ...chunk, id: index + 100 }))
    const oldReady = 'document-version:392:3'
    let currentVersionRef = oldReady
    let persistedFailureCode: string | undefined
    let promotedDocument = false
    const fail = (stage: string) => {
      if (stage === failureStage) throw new Error('private provider or database detail')
    }
    const prisma: any = {
      knowledgeDocument: { findUnique: async () => ({ id: 392, knowledgeBaseId: 56, fileHash: sourceHash, fileName: 'eight.pdf', uploadedById: 7, knowledgeBase: { textbookId: 4 }, currentReadyVersion: { versionRef: currentVersionRef } }) },
      knowledgeDocumentVersion: { findUnique: async () => ({ id: 21, retrievalModelAlias: 'grade8-math-embedding-v1', retrievalDimension: 1024, chunks: rows }) },
    }
    const versioning: any = {
      inspectStagingSource: async () => ({ trustedPath: '/trusted/source', expectedStorageObjectRef: 'sha256/aa/' + sourceHash, sha256: sourceHash, sizeBytes: 12, fileName: 'eight.pdf', mediaType: 'application/pdf' }),
      begin: async () => ({ status: 'building', versionRef: 'document-version:392:4', attemptToken: 'worker', stateVersion: 1 }),
      writeArtifacts: async () => ({ stateVersion: 2 }),
      beginRetrieval: async () => { fail('beginVectors'); return { status: 'building', embeddingGenerationRef: 'document-embedding:document-version:392:4:1', attemptToken: 'vectors', stateVersion: 1 } },
      writeRetrievalVectors: async () => { fail('writeVectors'); return { stateVersion: 2 } },
      promoteRetrieval: async () => { fail('promoteVectors') },
      promoteDocument: async () => { promotedDocument = true; currentVersionRef = 'document-version:392:4'; return { status: 'ready', versionRef: currentVersionRef } },
      markFailed: async (_versionRef: string, _attemptToken: string, _stateVersion: number, failureCode: string) => { persistedFailureCode = failureCode },
    }
    const vectors = rows.map((_, axis) => Array.from({ length: 1024 }, (_, index) => index === axis ? 1 : 0))
    const embedder: any = {
      isLexicalMode: () => true,
      embedVersionTexts: async (texts: string[], _target: any, type: string) => {
        fail(type)
        return texts.map(text => vectors[rows.findIndex(row => row.content.startsWith(text))])
      },
      cosineSimilarity: (a: number[], b: number[]) => a.reduce((sum, value, index) => sum + value * b[index], 0),
    }
    const quality: any = { review: async () => ({ status: 'approved' }) }
    const compiler: any = { compile: async () => ({ ok: true, candidate }) }
    const forbidden: any = new Proxy({}, { get: () => { throw Error('must not parse/OCR the source') } })
    const sut = new DocumentImportService(prisma, forbidden, forbidden, versioning, compiler, embedder, quality)

    const result = await (sut as any).compileVersionedCandidate({ documentId: 392, stagingObjectRef: 'staging:verified', parsed: {} })

    assert.deepEqual(result, { status: 'candidate_failed', failureCode: expectedFailureCode })
    assert.equal(persistedFailureCode, expectedFailureCode)
    assert.doesNotMatch(persistedFailureCode!, /private provider|database detail/)
    assert.equal(promotedDocument, false)
    assert.equal(currentVersionRef, oldReady)
  }
})
