import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'

function createHarness(initial: { fileType: string; totalChunks: number; qualityStatus: number | null }) {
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

test('automatic document import retries a poor PDF extraction with OCR and then syncs the KB', async () => {
  const harness = createHarness({ fileType: 'pdf', totalChunks: 0, qualityStatus: 3 })

  const result = await harness.service.run(9, 'automatic')

  assert.deepEqual(harness.calls, ['parser', 'ocr'])
  assert.equal(result.processedBy, 'parser_then_ocr')
  assert.equal(result.totalChunks, 12)
  assert.equal(result.pagesProcessed, 4)
  assert.deepEqual(harness.updates, [{
    where: { id: 3 },
    data: { totalChunks: 12, parseStatus: 2 },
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
