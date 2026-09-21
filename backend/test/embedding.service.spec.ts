import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { EmbeddingService } from '../src/rag/embedding.service'

test('embedTexts sends text_type and restores API text_index order', async () => {
  const requests: any[] = []
  const fetcher = async (_url: string, options: any) => {
    requests.push(JSON.parse(options.body))
    return new Response(JSON.stringify({
      output: { embeddings: [
        { text_index: 1, embedding: [0, 1] },
        { text_index: 0, embedding: [1, 0] },
      ] },
    }), { status: 200 })
  }
  const service = new EmbeddingService({} as any, fetcher as any, {
    provider: 'dashscope', apiKey: 'test-key-123', model: 'text-embedding-v4', dimension: 2, batchSize: 10,
  })

  const vectors = await service.embedTexts(['问题一', '问题二'], 'query')

  assert.deepEqual(vectors, [[1, 0], [0, 1]])
  assert.equal(requests[0].parameters.text_type, 'query')
  assert.equal(requests[0].parameters.dimension, 2)
})

test('interactive query embedding uses one short attempt', async () => {
  const timeouts: number[] = []
  const fetcher = async (_url: string, options: any) => {
    timeouts.push(options.timeout)
    throw new Error('provider unavailable')
  }
  const service = new EmbeddingService({} as any, fetcher as any, {
    provider: 'dashscope', apiKey: 'test-key-123', model: 'text-embedding-v4', dimension: 2, batchSize: 10, maxRetries: 2,
  })

  await assert.rejects(() => service.embedText('勾股定理', 'query'), /provider unavailable/)
  assert.deepEqual(timeouts, [8000])
})

test('embedTexts uses local Ollama without an API key and keeps vector order', async () => {
  const requests: Array<{ url: string; body: any; headers: Record<string, string> }> = []
  const fetcher = async (url: string, options: any) => {
    requests.push({
      url,
      body: JSON.parse(options.body),
      headers: options.headers,
    })
    return new Response(JSON.stringify({
      model: 'bge-m3',
      embeddings: [[1, 0], [0, 1]],
    }), { status: 200 })
  }
  const service = new EmbeddingService({} as any, fetcher as any, {
    provider: 'ollama',
    apiKey: '',
    model: 'bge-m3',
    dimension: 2,
    batchSize: 10,
    endpoint: 'http://127.0.0.1:11434/api/embed',
  })

  const vectors = await service.embedTexts(['问题一', '问题二'], 'document')

  assert.deepEqual(vectors, [[1, 0], [0, 1]])
  assert.equal(requests[0].url, 'http://127.0.0.1:11434/api/embed')
  assert.deepEqual(requests[0].body, {
    model: 'bge-m3',
    input: ['问题一', '问题二'],
    truncate: true,
  })
  assert.equal(requests[0].headers.Authorization, undefined)
})

test('embedTexts fails clearly when API key is missing instead of returning bigram vectors', async () => {
  const service = new EmbeddingService({} as any, undefined, {
    provider: 'dashscope', apiKey: '', model: 'text-embedding-v4', dimension: 1024, batchSize: 10,
  })

  await assert.rejects(() => service.embedTexts(['测试'], 'document'), /DASHSCOPE_API_KEY/)
})

test('embedKnowledgeBase keeps parsed content pending when the embedding API key is missing', async () => {
  let status = 3
  const prisma: any = {
    knowledgeBase: {
      updateMany: async ({ where, data }: any) => {
        if (status !== where.embeddingStatus.not) status = data.embeddingStatus
        return { count: 1 }
      },
    },
  }
  const service = new EmbeddingService(prisma, undefined, {
    provider: 'dashscope', apiKey: '', model: 'text-embedding-v4', dimension: 1024, batchSize: 10,
  })

  await assert.rejects(() => service.embedKnowledgeBase(5), /DASHSCOPE_API_KEY/)
  assert.equal(status, 0)
})

test('embedKnowledgeBase does not downgrade completed vectors when the API key is later removed', async () => {
  let status = 2
  const prisma: any = {
    knowledgeBase: {
      updateMany: async ({ where, data }: any) => {
        if (status !== where.embeddingStatus.not) status = data.embeddingStatus
        return { count: 0 }
      },
    },
  }
  const service = new EmbeddingService(prisma, undefined, {
    provider: 'dashscope', apiKey: '', model: 'text-embedding-v4', dimension: 1024, batchSize: 10,
  })

  await assert.rejects(() => service.embedKnowledgeBase(5), /DASHSCOPE_API_KEY/)
  assert.equal(status, 2)
})

test('embedKnowledgeBase keeps old vectors when calculation fails before transaction', async () => {
  let transactionCalled = false
  const prisma: any = {
    knowledgeBase: { update: async () => ({}) },
    knowledgeChunk: {
      findMany: async () => [
        { id: 1, content: 'a', contentHash: 'h1', chunkIndex: 0, documentId: 9, document: { fileName: 'a.txt' } },
        { id: 2, content: 'b', contentHash: 'h2', chunkIndex: 1, documentId: 9, document: { fileName: 'a.txt' } },
      ],
    },
    $transaction: async () => { transactionCalled = true },
  }
  const fetcher = async () => new Response('rate limited', { status: 429 })
  const service = new EmbeddingService(prisma, fetcher as any, {
    provider: 'dashscope', apiKey: 'test-key-123', model: 'text-embedding-v4', dimension: 2, batchSize: 10, maxRetries: 0,
  })

  await assert.rejects(() => service.embedKnowledgeBase(5), /429/)
  assert.equal(transactionCalled, false)
})

test('areKnowledgeBasesReady rejects legacy model rows even when status is complete', async () => {
  const prisma: any = {
    knowledgeBase: { count: async () => 1 },
    knowledgeChunk: { count: async () => 8 },
    knowledgeEmbedding: { count: async ({ where }: any) => {
      assert.equal(where.embeddingModel, 'text-embedding-v4')
      assert.equal(where.dimension, 1024)
      return 0
    } },
  }
  const service = new EmbeddingService(prisma, undefined, {
    provider: 'dashscope', apiKey: 'test-key-123', model: 'text-embedding-v4', dimension: 1024,
  })

  assert.equal(await service.areKnowledgeBasesReady([5]), false)
})

test('lexical mode treats parsed chunks as ready without vector rows', async () => {
  const prisma: any = {
    knowledgeChunk: {
      count: async ({ where }: any) => {
        assert.deepEqual(where.document.knowledgeBaseId.in, [5])
        return 8
      },
    },
  }
  const service = new EmbeddingService(prisma, undefined, {
    provider: 'lexical', model: 'lexical-bigram-v1', dimension: 1,
  })

  assert.equal(await service.areKnowledgeBasesReady([5]), true)
})

test('lexical mode treats current ready document-version chunks as ready after read cutover', async () => {
  const previous = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'enabled'
  try {
    const prisma: any = {
      knowledgeChunk: { count: async () => 0 },
      knowledgeDocument: { findMany: async () => [{
        id: 1,
        currentReadyVersionId: 12,
        currentReadyVersion: { status: 'ready', retrievalPointer: null },
      }] },
      documentVersionChunk: {
        count: async ({ where }: any) => {
          assert.deepEqual(where, { documentVersionId: { in: [12] } })
          return 30
        },
      },
    }
    const service = new EmbeddingService(prisma, undefined, {
      provider: 'lexical', model: 'lexical-bigram-v1', dimension: 1,
    })

    assert.equal(await service.areKnowledgeBasesReady([5]), true)
  } finally {
    if (previous === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previous
  }
})
