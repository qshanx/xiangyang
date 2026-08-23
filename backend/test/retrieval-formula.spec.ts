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
