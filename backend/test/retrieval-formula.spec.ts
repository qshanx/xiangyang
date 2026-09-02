import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { RetrievalService } from '../src/rag/retrieval.service'

test('semantic retrieval boosts formulas even when PDF extraction inserts spaces', async () => {
  const makeEmbedding = (id: number, content: string) => ({
    metadata: { vector: [1, 0] },
    chunk: {
      id,
      documentId: 1,
      content,
      document: { fileName: '数学七年级下册.pdf', knowledgeBaseId: 1 },
    },
  })
  const prisma: any = {
    knowledgeEmbedding: {
      findMany: async () => [
        makeEmbedding(1, '第21页 三元一次方程组的应用'),
        makeEmbedding(2, '方程 3 x + 5 y = 21 与 2 x - 5 y = -11'),
      ],
    },
  }
  const embedder: any = {
    embedText: async () => [1, 0],
    getTarget: () => ({ model: 'bge-m3', dimension: 2 }),
    cosineSimilarity: () => 0.5,
  }
  const service = new RetrievalService(prisma, embedder, {} as any)

  const result = await service.retrieve('3x+5y=21', [1], 1, [1])

  assert.equal(result[0].chunkId, 2)
})

test('lexical retrieval ranks textbook chunks without calling an embedding service', async () => {
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => [
        {
          id: 1,
          documentId: 1,
          content: '这一节介绍平面直角坐标系。',
          document: { fileName: '数学七年级下册.pdf', knowledgeBaseId: 1 },
        },
        {
          id: 2,
          documentId: 1,
          content: '方程 3 x + 5 y = 21 与 2 x - 5 y = -11 的解法。',
          metadata: {
            chapterPath: '第七章 二元一次方程组',
            sectionPath: '第七章 二元一次方程组 / 2 消元法',
            sectionCode: '7-2',
            pageStart: 21,
            pageEnd: 22,
          },
          document: { fileName: '数学七年级下册.pdf', knowledgeBaseId: 1 },
        },
      ],
    },
  }
  const embedder: any = {
    isLexicalMode: () => true,
    embedText: async () => { throw new Error('lexical mode must not call embeddings') },
  }
  const service = new RetrievalService(prisma, embedder, {} as any)

  const result = await service.retrieve('教材中 3x+5y=21 怎么解？', [1], 1, [1])

  assert.equal(result[0].chunkId, 2)
  assert.equal(result[0].sectionCode, '7-2')
  assert.equal(result[0].sectionPath, '第七章 二元一次方程组 / 2 消元法')
  assert.equal(result[0].pageStart, 21)
})

test('semantic retrieval falls back to lexical chunks when query embedding is unavailable', async () => {
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => [
        {
          id: 1,
          documentId: 1,
          content: '这一节介绍平面直角坐标系。',
          document: { fileName: '数学八年级上册.pdf', knowledgeBaseId: 1 },
        },
        {
          id: 2,
          documentId: 1,
          content: '直角三角形两条直角边的平方和等于斜边的平方，这就是勾股定理。',
          document: { fileName: '数学八年级上册.pdf', knowledgeBaseId: 1 },
        },
      ],
    },
  }
  const embedder: any = {
    isLexicalMode: () => false,
    embedText: async () => { throw new Error('embedding timeout') },
  }
  const service = new RetrievalService(prisma, embedder, {} as any)

  const result = await service.retrieve('教材中的勾股定理是什么？', [1], 1, [1])

  assert.equal(result[0].chunkId, 2)
})
