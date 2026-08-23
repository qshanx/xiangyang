import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { SourceCitationService } from '../src/rag/source-citation.service'

test('resolve uses block pages and outline range to build durable citations', async () => {
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => [{
        id: 11,
        documentId: 7,
        chunkIndex: 4,
        content: '三角形任意两边之和大于第三边。',
        metadata: {},
        blockIdRange: { blockIndices: [20, 21] },
        document: {
          id: 7,
          fileName: '数学七年级下册.pdf',
          fileType: 'pdf',
          fileHash: 'abc123',
          knowledgeBaseId: 3,
          knowledgeBase: { id: 3, name: '七年级下册数学' },
        },
      }],
    },
    knowledgeDocument: { findMany: async () => [] },
    documentBlock: {
      findMany: async () => [
        { documentId: 7, blockIndex: 20, content: '三角形任意两边之和', source: { pageNumber: 42 } },
        { documentId: 7, blockIndex: 21, content: '大于第三边。', source: { pageNumber: 43 } },
      ],
    },
    documentOutline: {
      findMany: async () => [{
        documentId: 7,
        chapterLabel: '第十一章',
        chapterTitle: '三角形',
        chunkStartIndex: 2,
        chunkEndIndex: 8,
        pageStart: null,
        pageEnd: null,
      }],
    },
  }
  const service = new SourceCitationService(prisma)

  const sources = await service.resolve([{ chunkId: 11, documentId: 7, fileName: '数学七年级下册.pdf', content: '三角形任意两边之和大于第三边。', score: 0.9, knowledgeBaseId: 3 }])

  assert.deepEqual(sources, [{
    citationLabel: 'S1',
    knowledgeBaseId: 3,
    knowledgeBaseName: '七年级下册数学',
    documentId: 7,
    chunkId: 11,
    documentName: '数学七年级下册.pdf',
    fileType: 'pdf',
    fileHash: 'abc123',
    chapter: '第十一章 三角形',
    pageStart: 42,
    pageEnd: 43,
    snippet: '三角形任意两边之和\n大于第三边。',
  }])
})

test('selectForAnswer only exposes sources explicitly cited by the answer', () => {
  const service = new SourceCitationService({} as any)
  const sources = [1, 2, 3, 4].map(i => ({
    citationLabel: `S${i}`,
    knowledgeBaseId: 1,
    knowledgeBaseName: '数学',
    documentId: 2,
    chunkId: i,
    documentName: '教材.pdf',
    fileType: 'pdf',
    fileHash: 'hash',
    snippet: `片段${i}`,
  }))

  assert.deepEqual(service.selectForAnswer('结论一 [S2]。', sources).map(s => s.citationLabel), ['S2'])
  assert.deepEqual(service.selectForAnswer('结论一 [S2]，结论二 [S4]。', sources).map(s => s.citationLabel), ['S2', 'S4'])
  assert.deepEqual(service.selectForAnswer('模型没有输出编号。', sources), [])
  assert.deepEqual(service.selectForAnswer('模型输出了无效编号 [S99]。', sources), [])
})

test('resolve gives synthetic outline results a durable textbook page range', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 1,
        knowledgeBaseId: 1,
        fileName: '数学七年级下册.pdf',
        fileType: 'pdf',
        fileHash: 'book-hash',
        knowledgeBase: { id: 1, name: '数学·七年级下册' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: {
      findMany: async () => [
        { documentId: 1, pageNumber: 6, content: '目录 第七章 二元一次方程组 第八章 证明 第九章 概率初步' },
        { documentId: 1, pageNumber: 7, content: '第十章 不等式与不等式组 第十一章 三角形的证明及其应用' },
      ],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 1, chapterLabel: '第七章', chapterTitle: '二元一次方程组', pageStart: 8, pageEnd: 43 },
        { documentId: 1, chapterLabel: '总复习题', chapterTitle: '', pageStart: 188, pageEnd: 193 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 0,
    documentId: 1,
    fileName: '数学七年级下册.pdf',
    content: '【教材目录】第七章 二元一次方程组',
    score: 999999,
    knowledgeBaseId: 1,
  }])

  assert.equal(source.chapter, '教材目录与章节结构')
  assert.equal(source.pageStart, 6)
  assert.equal(source.pageEnd, 7)
})

test('resolve prefers verified PDF page ranges when legacy chunk ranges overlap', async () => {
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => [{
        id: 7,
        documentId: 1,
        chunkIndex: 6,
        content: '二元一次方程组定义',
        metadata: {},
        blockIdRange: { blockIndices: [12] },
        document: {
          id: 1,
          fileName: '数学七年级下册.pdf',
          fileType: 'pdf',
          fileHash: 'book-hash',
          knowledgeBaseId: 1,
          knowledgeBase: { id: 1, name: '数学·七年级下册' },
        },
      }],
    },
    knowledgeDocument: { findMany: async () => [] },
    documentBlock: {
      findMany: async () => [{ documentId: 1, blockIndex: 12, content: '二元一次方程组定义', source: { pageNumber: 8 } }],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 1, chapterLabel: '第七章', chapterTitle: '二元一次方程组', pageStart: 8, pageEnd: 43, chunkStartIndex: 1, chunkEndIndex: 1 },
        { documentId: 1, chapterLabel: '总复习题', chapterTitle: '', pageStart: 188, pageEnd: 193, chunkStartIndex: 4, chunkEndIndex: 94 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{ chunkId: 7, documentId: 1, fileName: '数学七年级下册.pdf', content: '二元一次方程组定义', score: 0.9, knowledgeBaseId: 1 }])

  assert.equal(source.chapter, '第七章 二元一次方程组')
  assert.equal(source.pageStart, 8)
})
