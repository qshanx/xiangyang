import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { RetrievalService } from '../src/rag/retrieval.service'

test('章节范围问题直接返回正式教材目录，不进入普通语义检索', async () => {
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [
        { id: 7, fileName: '第七章知识清单（解析版）.docx' },
        { id: 1, fileName: '【教材】数学七年级下册（新课标）.pdf' },
      ],
      findUnique: async ({ where }: any) => ({
        fileName: where.id === 1
          ? '【教材】数学七年级下册（新课标）.pdf'
          : '第七章知识清单（解析版）.docx',
      }),
    },
    documentOutline: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
  }
  const embedder: any = {
    embedText: async () => { throw new Error('不应进入语义检索') },
  }
  const outlineService: any = {
    getOutline: async () => [
      { chapterLabel: '第七章', chapterTitle: '二元一次方程组', sections: [] },
      { chapterLabel: '第八章', chapterTitle: '证明', sections: [] },
      { chapterLabel: '第九章', chapterTitle: '概率初步', sections: [] },
      { chapterLabel: '第十章', chapterTitle: '不等式与不等式组', sections: [] },
      { chapterLabel: '第十一章', chapterTitle: '三角形的证明及其应用', sections: [] },
    ],
  }
  const service = new RetrievalService(prisma, embedder, outlineService)

  const results = await service.retrieve(
    '这本七年级下册数学教材从第七章到第十一章，各章名称依次是什么？',
    [1],
    8,
    [7, 1],
  )

  assert.equal(results.length, 1)
  assert.equal(results[0].chunkId, 0)
  assert.equal(results[0].documentId, 1)
  assert.equal(results[0].fileName, '【教材】数学七年级下册（新课标）.pdf')
  assert.match(results[0].content, /第七章 二元一次方程组/)
  assert.match(results[0].content, /第十一章 三角形的证明及其应用/)
})

test('明确询问教材原文时优先从正式教材 PDF 检索', async () => {
  const makeEmbedding = (id: number, fileName: string, content: string) => ({
    metadata: { vector: [1, 0] },
    chunk: {
      id,
      documentId: id,
      content,
      document: { fileName, knowledgeBaseId: 1 },
    },
  })
  const prisma: any = {
    knowledgeEmbedding: {
      findMany: async () => [
        makeEmbedding(1, '知识清单（解析版）.docx', '一元一次不等式只含一个未知数，未知数次数为1'),
        makeEmbedding(2, '【教材】数学七年级下册（新课标）.pdf', '左右两边都是整式，只含有一个未知数，并且未知数的次数都是1'),
      ],
    },
  }
  const embedder: any = {
    embedText: async () => [1, 0],
    getTarget: () => ({ model: 'bge-m3', dimension: 2 }),
    cosineSimilarity: () => 0.5,
  }
  const service = new RetrievalService(prisma, embedder, {} as any)

  const results = await service.retrieve('教材中“一元一次不等式”是怎样定义的？', [1], 8, [1, 2])

  assert.ok(results.length > 0)
  assert.ok(results.every(result => result.fileName.endsWith('.pdf')))
  assert.match(results[0].content, /左右两边都是整式/)
})
