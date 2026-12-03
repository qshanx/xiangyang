import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { documentReadPolicies, documentReadPolicy, expectedTextbookPdf, type DocumentReadIdentity } from '../src/rag/document-retrieval-policy'
import { RetrievalService } from '../src/rag/retrieval.service'
import { PrismaContentSupplyAdapter } from '../src/learning-core/content/adapters/prisma-content-supply'

const hash = 'd'.repeat(64)
const settings = { allDocuments: false, documentIds: new Set<number>() }
const doc: DocumentReadIdentity = {
  knowledgeBaseId: 2058, documentId: 3579, fileType: 'pdf', fileHash: hash,
  currentReadyVersionId: 23, versionId: 23, versionStatus: 'ready', versionHash: hash,
  parserVersion: 'textbook-pdf-pages/v1', retrievalMode: 'vector',
}

test('published page-indexed PDFs use their exact version without a whitelist, incomplete identity never falls back', () => {
  assert.equal(documentReadPolicy(doc, settings).path, 'versioned')
  for (const extra of [{ versionHash: 'x' }, { versionId: 24 }, { currentReadyVersionId: null }, { fileType: 'md' }, { retrievalMode: 'lexical' }]) {
    assert.equal(documentReadPolicy({ ...doc, ...extra }, settings).path, 'unavailable')
  }
  const old = { ...doc, parserVersion: 'prior-import' }
  assert.equal(documentReadPolicy(old, settings).path, 'legacy')
  assert.equal(documentReadPolicy(old, { ...settings, documentIds: new Set([doc.documentId]) }).path, 'versioned')
  assert.equal(documentReadPolicy({ ...old, currentReadyVersionId: null }, { ...settings, allDocuments: true }).path, 'legacy')
  const pinned = expectedTextbookPdf(63)!
  assert.equal(documentReadPolicy({ ...doc, knowledgeBaseId: 63 }, settings).path, 'excluded')
  assert.equal(documentReadPolicy({ ...doc, knowledgeBaseId: 63, documentId: pinned.documentId }, settings).path, 'unavailable')
})

test('both ContentSupply operations use a single pinned snapshot with the same document and vector generation', async () => {
  let lexical = false
  let size = 3
  const vectorCounts = { get vectors() { return size } }
  const version = { id: 23, status: 'ready', parserVersion: doc.parserVersion, sourceFileHash: hash, retrievalMode: 'vector',
    _count: { chunks: 3 }, retrievalModelAlias: 'embedding-test', retrievalDimension: 2, sourceFileType: 'pdf',
    retrievalPointer: { embeddingGenerationId: 90, embeddingGeneration: { status: 'ready', modelAlias: 'embedding-test', dimension: 2, _count: vectorCounts } } }
  const record = { id: doc.documentId, knowledgeBaseId: doc.knowledgeBaseId, fileType: 'pdf', fileHash: hash, currentReadyVersionId: 23,
    _count: { chunks: 0 }, currentReadyVersion: version }
  const store = { knowledgeBase: { findUnique: async () => ({ id: doc.knowledgeBaseId, isActive: 1, parseStatus: 2, embeddingStatus: 2 }) },
    knowledgeDocument: { findMany: async () => [record] } }
  const retrieval = new RetrievalService(store as any, { getTarget: () => ({ model: 'embedding-test', dimension: 2 }), isLexicalMode: () => lexical } as any, {} as any)
  let checked: unknown
  const supply = new PrismaContentSupplyAdapter({ store, canRead: async () => true,
    isReady: async (_, snapshot) => { assert.equal(snapshot?.get(doc.documentId)?.embeddingGenerationId, 90); checked = snapshot; return true },
    retrieval: { captureReadSnapshot: (books, ids) => retrieval.captureReadSnapshot(books, ids),
      retrieve: async (_q, _books, _n, docs, _scope, snapshot) => {
        assert.deepEqual(docs, [doc.documentId]); assert.ok(checked); assert.equal(snapshot, checked); return []
      } }, citations: { resolve: async () => [] } })
  assert.equal((await supply.resolve({ requesterRef: 'student:4', contentRef: 'knowledge-base:2058', query: '第一单元讲什么' })).status, 'ready')
  size = 2
  await assert.rejects(retrieval.captureReadSnapshot([doc.knowledgeBaseId], [doc.documentId]), /未就绪/)
  size = 3; lexical = true
  await assert.rejects(retrieval.captureReadSnapshot([doc.knowledgeBaseId], [doc.documentId]), /暂不可用/)
})

test('one registered legacy PDF keeps its manual route when a JSON supplement shares the library', async () => {
  const legacy = { ...doc, textbook: true, currentReadyVersionId: null, parserVersion: null }
  const supplement = { ...legacy, documentId: 3580, fileType: 'json' }
  assert.equal(documentReadPolicies([legacy, supplement], settings).get(supplement.documentId)?.path, 'excluded')
  assert.equal(documentReadPolicies([legacy, { ...supplement, fileType: 'pdf' }, { ...supplement, documentId: 3590 }], settings).get(3590)?.path, 'legacy')
  assert.equal(documentReadPolicies([{ ...legacy, textbook: false }, { ...supplement, textbook: false }], settings).get(supplement.documentId)?.path, 'legacy')
  const retrieve = new RetrievalService({ knowledgeDocument: { findMany: async () => [legacy, supplement].map(source => ({
    id: source.documentId, knowledgeBaseId: source.knowledgeBaseId, fileType: source.fileType, fileHash: source.fileHash,
    currentReadyVersionId: null, _count: { chunks: 1 }, knowledgeBase: { name: '【教材】fixture', textbookId: null },
  })) } } as any, {} as any, {} as any)
  const snapshot = await retrieve.captureReadSnapshot([legacy.knowledgeBaseId], [legacy.documentId, supplement.documentId])
  assert.deepEqual([...snapshot!.keys()], [legacy.documentId])
})
