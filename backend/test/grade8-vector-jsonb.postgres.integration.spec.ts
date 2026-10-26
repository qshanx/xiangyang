import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'
import { DocumentVersionArtifactCompiler, type ParsedDocumentCandidate } from '../src/knowledge-admin/document-version-artifact-compiler'
import { DocumentVersionQualityReviewService } from '../src/knowledge-admin/document-version-quality-review.service'
import { DocumentVersionWriteCutover } from '../src/knowledge-admin/document-version-write-cutover.service'
import { DocumentVersioningService } from '../src/knowledge-admin/document-versioning.service'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'
import { EmbeddingService } from '../src/rag/embedding.service'

const databaseUrl = process.env.ISSUE1117_VECTOR_DATABASE_URL

if (databaseUrl) {
  const database = new URL(databaseUrl)
  if (database.hostname !== '127.0.0.1' || database.pathname !== '/issue1117_vector_jsonb') {
    throw new Error('ISSUE1117_VECTOR_DATABASE_URL must use the isolated local issue1117_vector_jsonb database')
  }
}

const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${stableJson(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}
const canonicalVectorHash = (vector: number[]) => sha256(JSON.stringify(vector.map(value => Number(value.toPrecision(12)))))

function parsedTextbook(): ParsedDocumentCandidate {
  const contents = Array.from({ length: 25 }, (_, index) => ({
    type: 'PAGE',
    pageNumber: index + 1,
    title: `八上数学结构化页面 ${index + 1}`,
    content: `八上数学高精度向量块 ${index + 1}：定义、图形、思考与练习保持在同一教材章节。`,
    metadata: { pageType: 'body', sourcePage: index + 1 },
  }))
  return {
    fullText: contents.map(content => content.content).join('\n'),
    contents,
    pageCount: contents.length,
    documentType: 'textbook',
    parserVersion: 'issue1117-full-import-regression/v1',
    reviewedOutline: [{
      chapterNo: 1,
      chapterLabel: '第一章',
      chapterTitle: '全链向量回归',
      pageStart: 1,
      pageEnd: 25,
      sourceText: '第一章 全链向量回归',
      confidence: 'high',
      sections: [{ sectionNo: '1', sectionCode: '1-1', sectionTitle: '定义、图形、思考与练习', pageNumber: 1 }],
    }],
  }
}

function artifactCompiler() {
  return new DocumentVersionArtifactCompiler({
    parser: { parse: async () => { throw new Error('verified candidate must bypass parser and OCR') } },
    blockify: {
      blockify: async candidate => candidate.contents.map((content, index) => ({
        blockIndex: index,
        blockType: 'paragraph',
        content: content.content,
        normalizedContent: content.content,
        isPreviewVisible: true,
        isRagEligible: true,
        qualityLevel: 'PASS' as const,
        issueReasons: [],
        stats: { chars: content.content.length },
        source: { pageNumber: content.pageNumber, textbookBlockType: 'explanation' },
      })),
      buildChunksFromBlocks: blocks => blocks.map(block => ({
        content: block.content,
        metadata: { pageNumber: block.source.pageNumber },
        blockIdRange: { blockIndices: [block.blockIndex] },
      })),
    },
    outline: { extractOutlineFromPages: () => { throw new Error('reviewed outline must be used') } },
    now: () => new Date('2026-10-27T00:00:00.000Z'),
  })
}

test('same full verified import recovers its failed receipt and promotes 25 high-precision JSONB vectors', { skip: !databaseUrl, timeout: 180_000 }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const observer = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const workingRoot = await mkdtemp(join(tmpdir(), 'issue1117-full-import-'))
  const incomingRoot = join(workingRoot, 'incoming')
  const stagingRoot = join(workingRoot, 'staging')
  const sourceRoot = join(workingRoot, 'source')
  const legacyRoot = join(workingRoot, 'legacy')
  const previousQualityModel = process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS
  process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = 'coach-main'
  await Promise.all([incomingRoot, stagingRoot, sourceRoot, legacyRoot].map(path => mkdir(path, { recursive: true })))
  try {
    const actor = await prisma.user.create({ data: { username: 'issue1117-full-import', password: 'fixture-only', name: 'Issue 1117 full import fixture' } })
    const grade = await prisma.grade.create({ data: { code: 'grade_8', name: '八年级' } })
    const subject = await prisma.subject.create({ data: { code: 'math', name: '数学' } })
    const textbook = await prisma.textbook.create({ data: { name: 'Issue 1117 synthetic grade-eight textbook' } })
    const knowledgeBase = await prisma.knowledgeBase.create({ data: {
      name: 'Issue 1117 full vector import', createdById: actor.id,
      gradeId: grade.id, subjectId: subject.id, textbookId: textbook.id,
    } })
    const sourceBytes = Buffer.from('synthetic reviewed grade-eight textbook source; no copyrighted textbook content')
    const sourceHash = sha256(sourceBytes)
    const incomingPath = join(incomingRoot, 'grade8-math.pdf')
    await writeFile(incomingPath, sourceBytes)
    const storage = new LocalDocumentVersionSourceStorage({ incomingRoot, stagingRoot, sourceRoot, legacySourceRoot: legacyRoot })
    const versioning = new DocumentVersioningService(prisma, storage)
    const generatedVectors = new Map<string, number[]>()
    const gatewayCalls: Array<{ textType: string; count: number }> = []
    let failQuery = true
    const embeddingPort = {
      embed: async (request: { modelAlias: string; dimension: number; textType: 'document' | 'query'; texts: string[] }) => {
        assert.equal(request.modelAlias, 'grade8-math-embedding-v1')
        assert.equal(request.dimension, 1024)
        gatewayCalls.push({ textType: request.textType, count: request.texts.length })
        if (request.textType === 'query' && failQuery) throw new Error('synthetic retrieval failure before promotion')
        return request.texts.map(text => {
          if (request.textType === 'document') {
            if (!generatedVectors.has(text)) {
              const axis = generatedVectors.size + 1
              const raw = Array.from({ length: 1024 }, (_, index) => Math.sin(axis * (index + 1)) * 0.137531 - 0.0000001 * (index % 11))
              const norm = Math.sqrt(raw.reduce((sum, value) => sum + value * value, 0))
              generatedVectors.set(text, raw.map(value => value / norm))
            }
            return generatedVectors.get(text)!
          }
          const match = [...generatedVectors].find(([document]) => document.startsWith(text))
          assert.ok(match, 'query anchor must resolve to its persisted document vector')
          return match[1]
        })
      },
    }
    const embedder = new EmbeddingService(prisma, undefined, {
      provider: 'gateway', model: 'grade8-math-embedding-v1', dimension: 1024,
    }, embeddingPort)
    const quality = new DocumentVersionQualityReviewService(prisma, {
      complete: async () => ({ content: JSON.stringify({ approved: true, lowConfidence: false, failureCode: null, reasons: ['deterministic integration fixture'] }) }),
    } as any)
    const importer = new DocumentImportService(
      prisma,
      new Proxy({}, { get: () => { throw new Error('parser capability must not be used') } }) as never,
      new Proxy({}, { get: () => { throw new Error('OCR capability must not be used') } }) as never,
      versioning,
      artifactCompiler(),
      embedder,
      quality,
    )
    const cutover = new DocumentVersionWriteCutover(prisma, storage, importer, versioning)
    const receipt = await cutover.acceptVerifiedTextbook({
      knowledgeBaseId: knowledgeBase.id,
      actorId: actor.id,
      incomingPath,
      fileName: 'grade8-math.pdf',
      fileType: 'pdf',
      expectedSourceHash: sourceHash,
      reviewFingerprint: sha256('issue1117-review-revision'),
    })
    const documentId = receipt.documentId
    const oldReady = await prisma.knowledgeDocumentVersion.create({ data: {
      versionRef: `document-version:${documentId}:1`,
      documentId,
      generation: 1,
      idempotencyKey: 'issue1117-old-ready',
      canonicalInputFingerprint: sha256('issue1117-old-ready-input'),
      attemptTokenHash: sha256('issue1117-old-ready-token'),
      documentKind: 'textbook',
      retrievalMode: 'lexical',
      versionPolicyFingerprint: sha256('issue1117-old-ready-policy'),
      status: 'building',
      sourceFileNameSnapshot: 'grade8-math.pdf',
      sourceFileType: 'application/pdf',
      sourceFileSizeBytes: sourceBytes.length,
      sourceFileHash: sourceHash,
      createdById: actor.id,
    } })
    const oldArtifactText = '旧 ready 正文、block 与 chunk 必须在失败恢复和新版本晋级后保持不变。'
    const oldArtifactHash = sha256(oldArtifactText)
    await prisma.documentVersionSource.create({ data: {
      sourceRef: `document-source:old-ready-${documentId}`,
      documentVersionId: oldReady.id,
      storageObjectRef: `sha256/${sourceHash.slice(0, 2)}/${sourceHash}`,
      fileNameSnapshot: 'grade8-math.pdf',
      mediaType: 'application/pdf',
      sizeBytes: sourceBytes.length,
      sha256: sourceHash,
    } })
    await prisma.documentVersionContent.create({ data: {
      contentRef: `document-content-version:${oldReady.versionRef}:0`, documentVersionId: oldReady.id,
      contentType: 'PAGE', content: oldArtifactText, contentHash: oldArtifactHash,
      pageNumber: 1, title: '旧 ready 产物', charCount: oldArtifactText.length, sortOrder: 0,
      metadata: { fixture: 'old-ready-protection' },
    } })
    await prisma.documentVersionBlock.create({ data: {
      blockRef: `document-block-version:${oldReady.versionRef}:0`, documentVersionId: oldReady.id,
      blockIndex: 0, blockType: 'paragraph', content: oldArtifactText, normalizedContent: oldArtifactText,
      contentHash: oldArtifactHash, isPreviewVisible: true, isRagEligible: true,
      qualityLevel: 'PASS', issueReasons: [], stats: { fixture: true }, source: { pageNumber: 1 },
    } })
    await prisma.documentVersionChunk.create({ data: {
      chunkRef: `document-chunk-version:${oldReady.versionRef}:0`, documentVersionId: oldReady.id,
      chunkIndex: 0, content: oldArtifactText, contentHash: oldArtifactHash, tokenCount: 24,
      blockIdRange: { blockIndices: [0] }, metadata: { pageNumber: 1 },
    } })
    await prisma.knowledgeDocumentVersion.update({ where: { id: oldReady.id }, data: {
      status: 'ready', readyAt: new Date('2026-10-26T00:00:00.000Z'),
    } })
    await prisma.knowledgeDocument.update({ where: { id: documentId }, data: {
      currentReadyVersionId: oldReady.id,
      currentReadyVersionDocumentId: documentId,
      nextVersionGeneration: 1,
    } })
    const readOldArtifacts = () => observer.knowledgeDocumentVersion.findUniqueOrThrow({
      where: { id: oldReady.id },
      include: {
        source: true,
        contents: { orderBy: { sortOrder: 'asc' } },
        blocks: { orderBy: { blockIndex: 'asc' } },
        chunks: { orderBy: { chunkIndex: 'asc' } },
      },
    })
    const oldBefore = await readOldArtifacts()

    const parsed = parsedTextbook()
    let firstFailure: unknown
    try { await cutover.compileVerifiedTextbook(receipt.commandRef, parsed) } catch (error) { firstFailure = error }
    assert.ok(firstFailure instanceof Error)
    if (!/RETRIEVAL_VALIDATION_FAILED/.test(firstFailure.message)) {
      const diagnosticReceipt = await observer.documentVersionWriteReceipt.findUnique({ where: { commandRef: receipt.commandRef } })
      const diagnosticVersion = diagnosticReceipt?.versionRef
        ? await observer.knowledgeDocumentVersion.findUnique({ where: { versionRef: diagnosticReceipt.versionRef }, include: { _count: { select: { contents: true, blocks: true, chunks: true, vectors: true } } } })
        : null
      console.error(JSON.stringify({ firstFailure: firstFailure.message, diagnosticReceipt, diagnosticVersion }))
    }
    assert.match(firstFailure.message, /RETRIEVAL_VALIDATION_FAILED/)
    const failedReceipt = await observer.documentVersionWriteReceipt.findUniqueOrThrow({ where: { commandRef: receipt.commandRef } })
    assert.equal(failedReceipt.status, 'failed')
    const failed = await observer.knowledgeDocumentVersion.findUniqueOrThrow({
      where: { versionRef: failedReceipt.versionRef! },
      include: { _count: { select: { chunks: true, vectors: true } }, retrievalPointer: true, qualityReview: true },
    })
    assert.equal(failed.status, 'failed')
    assert.equal(failed._count.chunks, 25)
    assert.equal(failed._count.vectors, 25)
    assert.equal(failed.retrievalPointer, null)
    assert.equal(failed.qualityReview?.status, 'approved')
    const rootAfterFailure = await observer.knowledgeDocument.findUniqueOrThrow({ where: { id: documentId } })
    assert.equal(rootAfterFailure.currentReadyVersionId, oldReady.id)
    assert.deepEqual(await readOldArtifacts(), oldBefore)

    failQuery = false
    const recovered = await cutover.compileVerifiedTextbook(receipt.commandRef, parsed)
    assert.equal(recovered.status, 'ready')
    assert.notEqual(recovered.versionRef, failed.versionRef)
    assert.notEqual(recovered.versionRef, oldReady.versionRef)
    const current = await observer.knowledgeDocumentVersion.findUniqueOrThrow({
      where: { versionRef: recovered.versionRef! },
      include: {
        _count: { select: { contents: true, blocks: true, chunks: true, vectors: true } },
        retrievalPointer: { include: { embeddingGeneration: true } },
        qualityReview: true,
      },
    })
    assert.equal(current.status, 'ready')
    assert.equal(current.retrievalMode, 'vector')
    assert.equal(current.retrievalModelAlias, 'grade8-math-embedding-v1')
    assert.equal(current.retrievalDimension, 1024)
    assert.deepEqual(current._count, { contents: 25, blocks: 25, chunks: 25, vectors: 25 })
    assert.equal(current.qualityReview?.status, 'approved')
    assert.equal(current.retrievalPointer?.embeddingGeneration.status, 'ready')
    assert.equal((await observer.knowledgeDocument.findUniqueOrThrow({ where: { id: documentId } })).currentReadyVersionId, current.id)

    const rows = await observer.documentEmbeddingVector.findMany({
      where: { documentVersionId: current.id },
      include: { chunk: true },
      orderBy: { chunkId: 'asc' },
    })
    assert.equal(rows.length, 25)
    for (const row of rows) {
      assert.equal(row.dimension, 1024)
      assert.ok(Array.isArray(row.vector))
      const vector = row.vector as number[]
      assert.equal(vector.length, 1024)
      assert.equal(row.vectorHash, canonicalVectorHash(vector))
      assert.equal(row.inputContentHash, row.chunk.contentHash)
    }
    const firstOriginal = generatedVectors.get(rows[0].chunk.content)!
    assert.ok(Array.isArray(rows[0].vector))
    const firstPersisted = rows[0].vector as number[]
    assert.notEqual(sha256(JSON.stringify(firstOriginal)), sha256(JSON.stringify(firstPersisted)), 'pre-fix raw JSON hash must reproduce the JSONB round-trip mismatch')
    assert.equal(canonicalVectorHash(firstOriginal), canonicalVectorHash(firstPersisted), 'canonical hash must preserve the semantic vector across JSONB')

    const readyReceipt = await observer.documentVersionWriteReceipt.findUniqueOrThrow({ where: { commandRef: receipt.commandRef } })
    assert.equal(readyReceipt.status, 'ready')
    assert.equal(readyReceipt.versionRef, current.versionRef)
    assert.equal(readyReceipt.leaseTokenHash, null)
    assert.ok(readyReceipt.terminalAt)
    assert.deepEqual(await readOldArtifacts(), oldBefore)

    const callsBeforeReplay = gatewayCalls.length
    const versionCountBeforeReplay = await observer.knowledgeDocumentVersion.count({ where: { documentId } })
    const generationCountBeforeReplay = await observer.documentEmbeddingGeneration.count({ where: { documentVersion: { documentId } } })
    const replay = await cutover.compileVerifiedTextbook(receipt.commandRef, parsed)
    assert.equal(replay.status, 'ready')
    assert.equal(replay.versionRef, current.versionRef)
    assert.equal(replay.duplicate, true)
    assert.equal(gatewayCalls.length, callsBeforeReplay)
    assert.equal(await observer.knowledgeDocumentVersion.count({ where: { documentId } }), versionCountBeforeReplay)
    assert.equal(await observer.documentEmbeddingGeneration.count({ where: { documentVersion: { documentId } } }), generationCountBeforeReplay)

    console.log(JSON.stringify({
      database: 'isolated loopback PostgreSQL with actual migrations',
      fullChain: ['acceptVerifiedTextbook', 'DocumentImportService', 'quality review', 'embedding', 'retrieval validation', 'promotion'],
      oldReady: oldReady.versionRef,
      failedVersion: failed.versionRef,
      recoveredReady: current.versionRef,
      vectorCount: rows.length,
      dimension: current.retrievalDimension,
      failedReceiptRecovered: true,
      replayNoModelOrGeneration: true,
      oldReadyArtifactHash: sha256(stableJson(oldBefore)),
      preFixRawHashMismatchReproduced: true,
    }))
  } finally {
    if (previousQualityModel === undefined) delete process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS
    else process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = previousQualityModel
    await observer.$disconnect()
    await prisma.$disconnect()
    await rm(workingRoot, { recursive: true, force: true })
  }
})
