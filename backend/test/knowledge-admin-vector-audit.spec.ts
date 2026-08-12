import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { KnowledgeAdminService } from '../src/knowledge-admin/knowledge-admin.service'

test('知识库审计按当前目标模型和维度计算可用向量', async () => {
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ id: 1, name: '数学', embeddingStatus: 2 }) },
    knowledgeDocument: {
      count: async () => 23,
      findMany: async () => Array.from({ length: 20 }, (_, index) => ({
        fileName: `教材${index}.pdf`, filePath: `/tmp/${index}.pdf`, fileSizeBytes: 1,
      })),
    },
    knowledgeChunk: {
      count: async ({ where }: any) => where.document.qualityStatus ? 430 : 431,
    },
    knowledgeEmbedding: {
      count: async ({ where }: any) => where.embeddingModel ? 430 : 431,
    },
    documentOutline: { count: async () => 7 },
    projectKnowledgeBase: { count: async () => 0 },
    chatSession: { findMany: async () => [] },
    course: { count: async () => 0 },
    knowledgePrompt: { count: async () => 0, findFirst: async () => null },
    knowledgeBasePermission: { count: async () => 0 },
    knowledgeBaseInstruction: { count: async () => 0 },
  }
  const embedder: any = { getTarget: () => ({ model: 'bge-m3', dimension: 1024 }) }
  const service = new KnowledgeAdminService(
    prisma,
    {} as any,
    {} as any,
    embedder,
    {} as any,
    {} as any,
  )

  const preview = await service.getDeletePreview(1)

  assert.equal(preview.stats.eligibleChunks, 430)
  assert.equal(preview.stats.compatibleEmbeddings, 430)
  assert.equal(preview.stats.targetEmbeddingModel, 'bge-m3')
  assert.equal(preview.stats.targetEmbeddingDimension, 1024)
  assert.equal(preview.stats.targetEmbeddingReady, true)
})
