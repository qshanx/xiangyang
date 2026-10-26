import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { canonicalVectorHash, DocumentVersioningService } from '../src/knowledge-admin/document-versioning.service'

const databaseUrl = process.env.ISSUE1117_VECTOR_DATABASE_URL

if (databaseUrl) {
  const database = new URL(databaseUrl)
  if (database.hostname !== '127.0.0.1' || database.pathname !== '/issue1117_vector_jsonb') {
    throw new Error('ISSUE1117_VECTOR_DATABASE_URL must use the isolated local issue1117_vector_jsonb database')
  }
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${stableJson(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

test('isolated PostgreSQL promotes 25 high-precision JSONB vectors without moving the document ready pointer', { skip: !databaseUrl, timeout: 120_000 }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  try {
    const actor = await prisma.user.create({ data: { username: 'issue1117-vector-jsonb', password: 'fixture-only', name: 'Issue 1117 vector JSONB fixture' } })
    const knowledgeBase = await prisma.knowledgeBase.create({ data: { name: 'Issue 1117 isolated vector JSONB', createdById: actor.id } })
    const sourceHash = sha256('issue1117-vector-jsonb-source')
    const document = await prisma.knowledgeDocument.create({
      data: {
        knowledgeBaseId: knowledgeBase.id,
        fileName: 'grade8-math-fixture.pdf',
        fileType: 'pdf',
        fileSizeBytes: 1,
        filePath: 'fixture/grade8-math-fixture.pdf',
        fileHash: sourceHash,
        uploadedById: actor.id,
        nextVersionGeneration: 2,
      },
    })
    const versionBase = {
      documentId: document.id,
      canonicalInputFingerprint: sha256('candidate-input'),
      attemptTokenHash: sha256('candidate-attempt'),
      documentKind: 'textbook',
      retrievalMode: 'vector',
      retrievalModelAlias: 'grade8-math-embedding-v1',
      retrievalDimension: 1024,
      versionPolicyFingerprint: sha256('policy'),
      sourceFileNameSnapshot: document.fileName,
      sourceFileType: 'application/pdf',
      sourceFileSizeBytes: document.fileSizeBytes,
      sourceFileHash: sourceHash,
      createdById: actor.id,
    }
    const oldReady = await prisma.knowledgeDocumentVersion.create({
      data: {
        ...versionBase,
        versionRef: `document-version:${document.id}:1`,
        generation: 1,
        idempotencyKey: 'old-ready',
        status: 'ready',
        readyAt: new Date(),
      },
    })
    await prisma.knowledgeDocument.update({
      where: { id: document.id },
      data: { currentReadyVersionId: oldReady.id, currentReadyVersionDocumentId: document.id },
    })
    const candidate = await prisma.knowledgeDocumentVersion.create({
      data: {
        ...versionBase,
        versionRef: `document-version:${document.id}:2`,
        generation: 2,
        idempotencyKey: 'candidate',
        status: 'building',
      },
    })
    const chunks = Array.from({ length: 25 }, (_, chunkIndex) => {
      const content = `八上数学高精度向量块 ${chunkIndex + 1}`
      return { chunkIndex, content, contentHash: sha256(content) }
    })
    await prisma.documentVersionChunk.createMany({ data: chunks.map(chunk => ({
      documentVersionId: candidate.id,
      chunkRef: `document-chunk:${candidate.id}:${chunk.chunkIndex}`,
      tokenCount: 12,
      ...chunk,
    })) })
    const storedChunks = await prisma.documentVersionChunk.findMany({ where: { documentVersionId: candidate.id }, orderBy: { chunkIndex: 'asc' } })
    const inputContentHash = sha256(stableJson(chunks.map(chunk => ({ chunkIndex: chunk.chunkIndex, contentHash: chunk.contentHash }))))
    const versioning = new DocumentVersioningService(prisma)
    const attempt = await versioning.beginRetrieval({
      versionRef: candidate.versionRef,
      idempotencyKey: 'grade8-vector-jsonb-generation',
      modelAlias: 'grade8-math-embedding-v1',
      dimension: 1024,
      inputContentHash,
    })
    assert.equal(attempt.status, 'building')
    assert.ok(attempt.attemptToken)
    const vectors = storedChunks.map((chunk, chunkIndex) => {
      const raw = Array.from({ length: 1024 }, (_, vectorIndex) => Math.sin((chunkIndex + 1) * (vectorIndex + 1)) * 0.137531 - 0.0000001 * (vectorIndex % 11))
      const norm = Math.sqrt(raw.reduce((sum, value) => sum + value * value, 0))
      return raw.map(value => value / norm)
    })
    const written = await versioning.writeRetrievalVectors({
      embeddingGenerationRef: attempt.embeddingGenerationRef,
      attemptToken: attempt.attemptToken!,
      expectedStateVersion: attempt.stateVersion,
      vectors: storedChunks.map((chunk, index) => ({
        chunkId: chunk.id,
        vector: vectors[index],
        vectorHash: canonicalVectorHash(vectors[index]),
        inputContentHash: chunk.contentHash,
        dimension: 1024,
      })),
    })
    await versioning.promoteRetrieval({
      embeddingGenerationRef: attempt.embeddingGenerationRef,
      attemptToken: attempt.attemptToken!,
      expectedStateVersion: written.stateVersion,
      expectedPointerStateVersion: null,
    })

    const [generation, pointer, persistedVectors, root, replay] = await Promise.all([
      prisma.documentEmbeddingGeneration.findUniqueOrThrow({ where: { embeddingGenerationRef: attempt.embeddingGenerationRef } }),
      prisma.documentVersionRetrievalPointer.findUniqueOrThrow({ where: { documentVersionId: candidate.id } }),
      prisma.documentEmbeddingVector.findMany({ where: { documentVersionId: candidate.id }, orderBy: { chunkId: 'asc' } }),
      prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: document.id } }),
      versioning.beginRetrieval({ versionRef: candidate.versionRef, idempotencyKey: 'grade8-vector-jsonb-generation', modelAlias: 'grade8-math-embedding-v1', dimension: 1024, inputContentHash }),
    ])
    assert.equal(generation.status, 'ready')
    assert.equal(generation.dimension, 1024)
    assert.equal(pointer.embeddingGenerationId, generation.id)
    assert.equal(root.currentReadyVersionId, oldReady.id)
    assert.equal(persistedVectors.length, 25)
    assert.ok(persistedVectors.every(row => row.dimension === 1024 && Array.isArray(row.vector) && row.vector.length === 1024 && row.vectorHash === canonicalVectorHash(row.vector as number[])))
    assert.deepEqual(replay, {
      embeddingGenerationRef: attempt.embeddingGenerationRef,
      generation: attempt.generation,
      stateVersion: written.stateVersion + 1,
      status: 'ready',
    })
    assert.equal(await prisma.documentEmbeddingGeneration.count({ where: { documentVersionId: candidate.id } }), 1)
  } finally {
    await prisma.$disconnect()
  }
})
