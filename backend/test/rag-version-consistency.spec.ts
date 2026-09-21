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
    documentVersionChunk: {
      count: async ({ where }: any) => {
        assert.deepEqual(where, { documentVersionId: { in: [19] } })
        return 1
      },
      findMany: async ({ where }: any) => {
        const versionId = where.documentVersionId?.in?.[0] ?? current
        current = 20
        return [{ id: 7, documentVersionId: versionId, chunkIndex: 0, content: `版本${versionId}正文`, metadata: {}, documentVersion: { id: versionId, documentId: 3, document: document() } }]
      },
    },
  }
  const embedder = new EmbeddingService(prisma, undefined, { provider: 'lexical', model: 'lexical-bigram-v1', dimension: 1 })
  const service = new RetrievalService(prisma, embedder, {} as any)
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

test('a document published after a round snapshot cannot enter context retrieval or directory fallback until the next round', async () => {
  const previous = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'enabled'
  let publishedB = false
  const document = (id: number, versionId: number, fileName: string) => ({
    id, knowledgeBaseId: 2, fileName, fileType: 'pdf', fileHash: `hash-${id}`, currentReadyVersionId: versionId,
    currentReadyVersion: {
      id: versionId, status: 'ready', sourceFileNameSnapshot: fileName, sourceFileType: 'pdf', sourceFileHash: `hash-${id}`,
      retrievalPointer: { embeddingGenerationId: versionId + 10 }, _count: { chunks: 1 },
    },
    _count: { chunks: 1 },
  })
  const a = () => document(3, 19, 'A教材.pdf')
  const b = () => document(4, 20, 'B教材.pdf')
  const queriedVersionIds: number[] = []
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ name: '数学' }) },
    knowledgeDocument: {
      findMany: async (args: any) => {
        const requested = args.where?.id?.in
        if (requested) {
          assert.deepEqual(requested, requested.includes(4) ? [3, 4] : [3])
          return requested.map((id: number) => id === 3 ? a() : b())
        }
        return publishedB ? [a(), b()] : [a()]
      },
    },
    documentVersionChunk: {
      findMany: async ({ where }: any) => {
        const versionId = where.documentVersionId?.in?.[0] || where.documentVersionId
        if (versionId === 19) publishedB = true
        return [{ content: versionId === 19 ? 'A正文' : 'B正文' }]
      },
    },
    documentOutlineVersion: {
      findMany: async ({ where }: any) => {
        queriedVersionIds.push(where.documentVersionId)
        return where.documentVersionId === 19
          ? [{ chapterLabel: '第一章', chapterTitle: 'A目录' }, { chapterLabel: '第二章', chapterTitle: 'A正文' }]
          : [{ chapterLabel: '第一章', chapterTitle: 'B目录' }, { chapterLabel: '第二章', chapterTitle: 'B正文' }]
      },
    },
    documentVersionBlock: {
      findMany: async ({ where }: any) => {
        assert.ok([19, 20].includes(where.documentVersionId))
        return []
      },
    },
    documentOutline: { findMany: async () => assert.fail('snapshot version documents must not read legacy outlines') },
    documentBlock: { findMany: async () => assert.fail('snapshot version documents must not read legacy blocks') },
  }
  const service = new RetrievalService(prisma, {
    areKnowledgeBasesReady: async () => true,
    isLexicalMode: () => true,
  } as any, { getOutline: async () => [] } as any)
  try {
    const first = await service.readConversationContext('教材目录', [2], [])
    assert.equal(first.chunks.length, 1)
    assert.equal(first.chunks[0].documentId, 3)
    assert.match(first.chunks[0].content, /A目录/)
    assert.doesNotMatch(first.chunks[0].content, /B目录/)
    assert.deepEqual(queriedVersionIds, [19, 19])

    queriedVersionIds.length = 0
    const second = await service.readConversationContext('教材目录', [2], [])
    assert.deepEqual(second.chunks.map(chunk => chunk.documentId), [3, 4])
    assert.match(second.chunks.map(chunk => chunk.content).join('\n'), /B目录/)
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

test('directory fallback reads and cites only the selected immutable version', async () => {
  const snapshot = new Map([[3, {
    versionId: 19, embeddingGenerationId: 29, fileName: '新版教材.pdf', fileType: 'pdf', fileHash: 'version-hash', knowledgeBaseId: 2, chunkCount: 2,
  }]])
  const retrievalPrisma: any = {
    documentVersionBlock: { findMany: async () => [
      { blockType: 'chapter', content: '第一章 新版目录' },
      { blockType: 'chapter', content: '第二章 新版正文' },
    ] },
    documentBlock: { findMany: async () => assert.fail('versioned directory fallback must not query legacy blocks') },
  }
  const retrieval = new RetrievalService(retrievalPrisma, {} as any, { getOutline: async () => [] } as any)
  const result = await (retrieval as any).buildOutlineResult([3], '旧版教材.pdf', 2, '教材目录', snapshot)
  assert.equal(result.documentVersionId, 19)
  assert.equal(result.fileName, '新版教材.pdf')
  assert.match(result.content, /新版目录/)

  const citationPrisma: any = {
    knowledgeDocumentVersion: { findFirst: async () => ({
      id: 19, documentId: 3, status: 'ready', sourceFileNameSnapshot: '新版教材.pdf', sourceFileType: 'pdf', sourceFileHash: 'version-hash',
      document: { id: 3, knowledgeBaseId: 2, knowledgeBase: { id: 2, name: '数学' } },
    }) },
    documentVersionChunk: { findMany: async () => [] },
    documentOutlineVersion: { findMany: async () => [{ documentVersionId: 19, chapterLabel: '第一章', chapterTitle: '新版目录', pageStart: 5, pageEnd: 20 }] },
    documentVersionContent: { findMany: async () => [{ pageNumber: 3, content: '目录 第一章 新版目录 第二章 新版正文' }] },
    documentVersionBlock: { findMany: async () => [] },
  }
  const [citation] = await new SourceCitationService(citationPrisma).resolve([result])
  assert.equal(citation.documentVersionId, 19)
  assert.equal(citation.fileHash, 'version-hash')
  assert.equal(citation.documentName, '新版教材.pdf')
  assert.equal(citation.pageStart, 3)
})

test('a selected version with no structured directory never falls back to legacy blocks', async () => {
  const retrieval = new RetrievalService({
    documentVersionBlock: { findMany: async () => [] },
    documentBlock: { findMany: async () => assert.fail('legacy block must remain unreachable') },
  } as any, {} as any, { getOutline: async () => [] } as any)
  const result = await (retrieval as any).buildOutlineResult([3], '教材.pdf', 2, '教材目录', new Map([[3, {
    versionId: 19, embeddingGenerationId: 29, fileName: '教材.pdf', fileType: 'pdf', fileHash: 'h', knowledgeBaseId: 2, chunkCount: 0,
  }]]))
  assert.equal(result, null)
})

test('snapshot readiness keeps the selected vectors and requires the active embedding generation model', async () => {
  const previous = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'enabled'
  try {
    const snapshot = new Map([[3, {
      versionId: 19, embeddingGenerationId: 29, fileName: '教材.pdf', fileType: 'pdf', fileHash: 'h', knowledgeBaseId: 2, chunkCount: 2,
    }]])
    let pointerLookups = 0
    const service = new EmbeddingService({
      knowledgeDocument: { findMany: async () => { pointerLookups++; return [] } },
      documentVersionChunk: { count: async () => 2 },
      documentEmbeddingVector: { count: async ({ where }: any) => {
        assert.deepEqual(where, {
          OR: [{ documentVersionId: 19, embeddingGenerationId: 29 }], dimension: 2,
          embeddingGeneration: { modelAlias: 'new-model', dimension: 2, status: 'ready' },
        })
        return 0
      } },
    } as any, undefined, { provider: 'dashscope', apiKey: 'test', model: 'new-model', dimension: 2 })
    assert.equal(await service.areKnowledgeBasesReady([2], snapshot), false)
    assert.equal(pointerLookups, 0)

    const matching = new EmbeddingService({
      documentVersionChunk: { count: async () => 2 },
      documentEmbeddingVector: { count: async ({ where }: any) => where.embeddingGeneration.modelAlias === 'new-model' ? 2 : 0 },
    } as any, undefined, { provider: 'dashscope', apiKey: 'test', model: 'new-model', dimension: 2 })
    assert.equal(await matching.areKnowledgeBasesReady([2], snapshot), true)
  } finally {
    if (previous === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previous
  }
})
