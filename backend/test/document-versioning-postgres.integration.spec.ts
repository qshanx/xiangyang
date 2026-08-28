import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'

const databaseUrl = process.env.ISSUE106_DATABASE_URL

let savepointSequence = 0
async function assertPgReject(tx: any, operation: () => Promise<unknown>) {
  const savepoint = `issue106_expected_failure_${++savepointSequence}`
  await tx.$executeRawUnsafe(`SAVEPOINT ${savepoint}`)
  let failure: any
  try {
    await operation()
  } catch (error) {
    failure = error
  }
  assert.ok(failure, 'operation should have been rejected')
  assert.notEqual(failure?.code ?? failure?.meta?.code, '25P02', 'must assert the operation error, not an aborted transaction')
  await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${savepoint}`)
}

test('PostgreSQL B1 migration exposes same-root and immutable-version database guards', async (t) => {
  if (!databaseUrl) return t.skip('ISSUE106_DATABASE_URL is required for the isolated #106 PostgreSQL contract database')
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  try {
    const constraints = await prisma.$queryRawUnsafe<Array<{ conname: string }>>(
      `SELECT conname FROM pg_constraint WHERE conname IN (
        'knowledge_documents_ready_pointer_same_root_ck',
        'knowledge_documents_ready_pointer_fkey',
        'knowledge_document_versions_document_generation_key',
        'knowledge_document_versions_document_idempotency_key'
      ) ORDER BY conname`,
    )
    assert.deepEqual(constraints.map(row => row.conname), [
      'knowledge_document_versions_document_generation_key',
      'knowledge_document_versions_document_idempotency_key',
      'knowledge_documents_ready_pointer_fkey',
      'knowledge_documents_ready_pointer_same_root_ck',
    ])
    const triggers = await prisma.$queryRawUnsafe<Array<{ tgname: string }>>(
      `SELECT tgname FROM pg_trigger WHERE tgname IN ('document_version_immutable_guard', 'document_embedding_vector_immutable_guard', 'knowledge_document_ready_pointer_guard', 'document_version_retrieval_pointer_guard') AND NOT tgisinternal ORDER BY tgname`,
    )
    assert.deepEqual(triggers.map(row => row.tgname), ['document_embedding_vector_immutable_guard', 'document_version_immutable_guard', 'document_version_retrieval_pointer_guard', 'knowledge_document_ready_pointer_guard'])
    const cleanupForeignKeys = await prisma.$queryRawUnsafe<Array<{ conname: string }>>(
      `SELECT conname FROM pg_constraint WHERE conrelid = 'document_version_cleanup_audits'::regclass AND contype = 'f'`,
    )
    assert.deepEqual(cleanupForeignKeys, [])
  } finally {
    await prisma.$disconnect()
  }
})

test('PostgreSQL rejects ready artifact mutation, child reparenting and cross-root current pointers', async (t) => {
  if (!databaseUrl) return t.skip('ISSUE106_DATABASE_URL is required for the isolated #106 PostgreSQL contract database')
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = `${process.pid}${Date.now()}`
  const hash = (value: string) => 'a'.repeat(63) + value
  const rollback = new Error('intentional test rollback')
  try {
    await assert.rejects(prisma.$transaction(async tx => {
      const user = await tx.user.create({ data: { username: `issue106-${suffix}`, password: 'x', name: 'Issue106' } })
      const kb = await tx.knowledgeBase.create({ data: { name: `issue106-${suffix}`, createdById: user.id } })
      const createDocument = (name: string) => tx.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: name, fileType: 'application/pdf', fileSizeBytes: 1, filePath: `legacy/${name}`, fileHash: hash('1'), uploadedById: user.id } })
      const root = await createDocument('one.pdf'); const otherRoot = await createDocument('two.pdf')
      const base = { idempotencyKey: `key-${suffix}`, canonicalInputFingerprint: hash('2'), attemptTokenHash: hash('3'), stateVersion: 1, documentKind: 'generic', retrievalMode: 'vector', retrievalModelAlias: 'embed-a', retrievalDimension: 1, versionPolicyFingerprint: hash('4'), sourceFileNameSnapshot: 'one.pdf', sourceFileType: 'application/pdf', sourceFileSizeBytes: 1, sourceFileHash: hash('1'), createdById: user.id }
      const ready = await tx.knowledgeDocumentVersion.create({ data: { ...base, versionRef: `document-version:${root.id}:1`, documentId: root.id, generation: 1, status: 'building', source: { create: { sourceRef: `source-${suffix}`, storageObjectRef: `immutable/${suffix}`, fileNameSnapshot: 'one.pdf', mediaType: 'application/pdf', sizeBytes: 1, sha256: hash('1') } } } })
      const other = await tx.knowledgeDocumentVersion.create({ data: { ...base, idempotencyKey: `key-other-${suffix}`, versionRef: `document-version:${otherRoot.id}:1`, documentId: otherRoot.id, generation: 1, status: 'building' } })
      const content = await tx.documentVersionContent.create({ data: { contentRef: `content-${suffix}`, documentVersionId: ready.id, contentType: 'PAGE', content: 'x', contentHash: hash('5'), charCount: 1, sortOrder: 0 } })
      const chunk = await tx.documentVersionChunk.create({ data: { chunkRef: `chunk-${suffix}`, documentVersionId: ready.id, chunkIndex: 0, content: 'x', contentHash: hash('5'), tokenCount: 1 } })
      const generation = await tx.documentEmbeddingGeneration.create({ data: { embeddingGenerationRef: `embedding-${suffix}`, documentVersionId: ready.id, generation: 1, idempotencyKey: `embed-${suffix}`, canonicalInputFingerprint: hash('6'), modelAlias: 'embed-a', dimension: 1, inputContentHash: hash('6'), attemptTokenHash: hash('7'), status: 'building' } })
      const vector = await tx.documentEmbeddingVector.create({ data: { documentVersionId: ready.id, embeddingGenerationId: generation.id, chunkId: chunk.id, vector: [0.1], vectorHash: hash('8'), inputContentHash: hash('5'), dimension: 1 } })
      const buildingContent = await tx.documentVersionContent.create({ data: { contentRef: `content-building-${suffix}`, documentVersionId: other.id, contentType: 'PAGE', content: 'y', contentHash: hash('9'), charCount: 1, sortOrder: 0 } })
      const buildingChunk = await tx.documentVersionChunk.create({ data: { chunkRef: `chunk-building-${suffix}`, documentVersionId: other.id, chunkIndex: 0, content: 'y', contentHash: hash('9'), tokenCount: 1 } })
      const buildingGeneration = await tx.documentEmbeddingGeneration.create({ data: { embeddingGenerationRef: `embedding-building-${suffix}`, documentVersionId: other.id, generation: 1, idempotencyKey: `embed-building-${suffix}`, canonicalInputFingerprint: hash('6'), modelAlias: 'embed-a', dimension: 1, inputContentHash: hash('6'), attemptTokenHash: hash('7'), status: 'building' } })
      const buildingVector = await tx.documentEmbeddingVector.create({ data: { documentVersionId: other.id, embeddingGenerationId: buildingGeneration.id, chunkId: buildingChunk.id, vector: [0.1], vectorHash: hash('8'), inputContentHash: hash('9'), dimension: 1 } })
      await assertPgReject(tx, () => tx.knowledgeDocument.update({ where: { id: root.id }, data: { currentReadyVersionId: ready.id, currentReadyVersionDocumentId: root.id } }))
      await assertPgReject(tx, () => tx.documentVersionRetrievalPointer.create({ data: { documentVersionId: other.id, embeddingGenerationId: buildingGeneration.id } }))
      await tx.knowledgeDocumentVersion.update({ where: { id: ready.id }, data: { status: 'ready', readyAt: new Date() } })
      await tx.documentEmbeddingGeneration.update({ where: { id: generation.id }, data: { status: 'ready', readyAt: new Date() } })
      await assertPgReject(tx, () => tx.knowledgeDocumentVersion.update({ where: { id: ready.id }, data: { parserVersion: 'mutate' } }))
      await assertPgReject(tx, () => tx.documentVersionSource.update({ where: { documentVersionId: ready.id }, data: { storageObjectRef: 'mutate' } }))
      await assertPgReject(tx, () => tx.documentVersionContent.update({ where: { id: content.id }, data: { content: 'mutate' } }))
      await assertPgReject(tx, () => tx.documentEmbeddingVector.update({ where: { id: vector.id }, data: { vector: [0.2] } }))
      await assertPgReject(tx, () => tx.knowledgeDocumentVersion.delete({ where: { id: ready.id } }))
      await assertPgReject(tx, () => tx.documentVersionSource.delete({ where: { documentVersionId: ready.id } }))
      await assertPgReject(tx, () => tx.documentVersionContent.delete({ where: { id: content.id } }))
      await assertPgReject(tx, () => tx.documentEmbeddingVector.delete({ where: { id: vector.id } }))
      await assertPgReject(tx, () => tx.documentVersionContent.update({ where: { id: content.id }, data: { documentVersionId: other.id } }))
      await assertPgReject(tx, () => tx.documentVersionContent.update({ where: { id: buildingContent.id }, data: { documentVersionId: ready.id } }))
      await assertPgReject(tx, () => tx.documentEmbeddingVector.update({ where: { id: buildingVector.id }, data: { documentVersionId: ready.id, embeddingGenerationId: generation.id, chunkId: chunk.id } }))
      await assertPgReject(tx, () => tx.knowledgeDocument.update({ where: { id: root.id }, data: { currentReadyVersionId: other.id, currentReadyVersionDocumentId: root.id } }))
      throw rollback
    }), rollback)
  } finally {
    await prisma.$disconnect()
  }
})
