import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { EmbeddingService } from '../src/rag/embedding.service'
import { RetrievalService } from '../src/rag/retrieval.service'
import { SourceCitationService } from '../src/rag/source-citation.service'

test('versioned result citations resolve the immutable version artifact, even when legacy IDs collide', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [{
      id: 7, documentId: 3, chunkIndex: 0, content: '旧版内容', metadata: {},
      document: { id: 3, fileName: '旧版.pdf', fileType: 'pdf', fileHash: 'legacy-hash', knowledgeBaseId: 2, knowledgeBase: { id: 2, name: '数学' } },
    }] },
    knowledgeDocument: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
    documentOutline: { findMany: async () => [] },
    knowledgeDocumentVersion: { findFirst: async () => ({
      id: 19, documentId: 3, status: 'ready', sourceFileNameSnapshot: '新版.pdf', sourceFileType: 'pdf', sourceFileHash: 'version-hash',
      document: { id: 3, fileName: '旧版.pdf', fileType: 'pdf', fileHash: 'legacy-hash', knowledgeBaseId: 2, knowledgeBase: { id: 2, name: '数学' } },
    }) },
    documentVersionChunk: { findMany: async () => [{ id: 7, documentVersionId: 19, chunkIndex: 0, content: '新版内容', metadata: {} }] },
    documentVersionBlock: { findMany: async () => [] },
    documentOutlineVersion: { findMany: async () => [] },
  }

  const [citation] = await new SourceCitationService(prisma).resolve([{
    chunkId: 7, documentId: 3, documentVersionId: 19,
    fileName: '新版.pdf', content: '新版内容', score: 1, knowledgeBaseId: 2,
  } as any])

  assert.equal(citation.fileHash, 'version-hash')
  assert.equal(citation.documentName, '新版.pdf')
  assert.equal(citation.snippet, '新版内容')
})

test('semantic readiness accepts a knowledge base backed only by current version vectors', async () => {
  const previous = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'enabled'
  try {
    const prisma: any = {
      knowledgeBase: { count: async () => 1 },
      knowledgeChunk: { count: async () => 0 },
      knowledgeEmbedding: { count: async () => 0 },
      knowledgeDocument: { findMany: async () => [{
        id: 3, currentReadyVersionId: 19,
        currentReadyVersion: { status: 'ready', retrievalPointer: { embeddingGenerationId: 29 } },
      }] },
      documentEmbeddingVector: { count: async ({ where }: any) => {
        assert.deepEqual(where.OR, [{ documentVersionId: 19, embeddingGenerationId: 29 }])
        return 2
      } },
      documentVersionChunk: { count: async ({ where }: any) => {
        assert.deepEqual(where.documentVersionId, { in: [19] })
        return 2
      } },
      documentVersionRetrievalPointer: { findMany: async () => [{ documentVersionId: 19, embeddingGenerationId: 29 }] },
    }
    const service = new EmbeddingService(prisma, undefined, {
      provider: 'dashscope', apiKey: 'test', model: 'fixture', dimension: 2,
    })
    assert.equal(await service.areKnowledgeBasesReady([2]), true)
  } finally {
    if (previous === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previous
  }
})

test('one conversation keeps background and retrieval on the version selected at its start', async () => {
  const previous = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'enabled'
  let current = 19
  const document = () => ({
    id: 3, knowledgeBaseId: 2, fileName: '教材.pdf', currentReadyVersionId: current,
    currentReadyVersion: { id: current, status: 'ready', retrievalPointer: { embeddingGenerationId: current + 10 }, _count: { chunks: 1 } },
    _count: { chunks: 1 },
  })
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ name: '数学' }) },
    knowledgeDocument: { findMany: async () => [document()] },
    documentOutline: { findMany: async () => [{ chapterLabel: '第一章', chapterTitle: '旧目录' }] },
    documentOutlineVersion: { findMany: async () => [{ chapterLabel: '第一章', chapterTitle: `版本${current}目录` }] },
    knowledgeChunk: { findMany: async () => [] },
    documentVersionChunk: { findMany: async ({ where }: any) => {
      const versionId = where.documentVersionId?.in?.[0] ?? current
      current = 20
      return [{ id: 7, documentVersionId: versionId, chunkIndex: 0, content: `版本${versionId}正文`, metadata: {}, documentVersion: { id: versionId, documentId: 3, document: document() } }]
    } },
  }
  const service = new RetrievalService(prisma, { isLexicalMode: () => true, areKnowledgeBasesReady: async () => true } as any, {} as any)
  try {
    const result = await service.readConversationContext('正文', [2], [])
    assert.match(result.background, /版本19正文/)
    assert.doesNotMatch(result.background, /旧目录/)
    assert.equal(result.chunks[0]?.content, '版本19正文')
    assert.equal((result.chunks[0] as any)?.documentVersionId, 19)
  } finally {
    if (previous === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previous
  }
})

test('version chunk queries push the selected version ID into PostgreSQL', async () => {
  const previous = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'enabled'
  try {
    let received: any
    const prisma: any = {
      documentVersionChunk: { findMany: async (args: any) => { received = args; return [] } },
    }
    const service = new RetrievalService(prisma, {} as any, {} as any)
    await (service as any).readyVersionChunks({ knowledgeBaseId: { in: [2] } }, new Map([[3, {
      versionId: 19, embeddingGenerationId: 29, fileName: '教材.pdf', knowledgeBaseId: 2, chunkCount: 1,
    }]]))
    assert.deepEqual(received.where.documentVersionId, { in: [19] })
  } finally {
    if (previous === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previous
  }
})
