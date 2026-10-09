import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { RetrievalService } from '../src/rag/retrieval.service'

// Synthetic non-grade9 books must not impersonate production KB70.
const fixtureKnowledgeBaseId = 90070

type MockOutlineRow = {
  chapterLabel: string
  chapterTitle: string
  chunkStartIndex?: number | null
  chunkEndIndex?: number | null
}

type MockChunk = {
  chunkIndex: number
  content: string
}

function createHarness(outline: MockOutlineRow[], chunks: MockChunk[]) {
  const chunkQueries: any[] = []
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ name: '数学知识库' }) },
    knowledgeDocument: {
      findMany: async () => [{
        id: 901,
        fileName: '【教材】八年级上册数学.pdf',
        _count: { chunks: chunks.length },
      }],
    },
    documentOutline: { findMany: async () => outline },
    knowledgeChunk: {
      findMany: async (args: any) => {
        chunkQueries.push(args)
        return chunks
      },
    },
  }
  const service = new RetrievalService(prisma, {} as any, {} as any)
  return { service, chunkQueries: () => chunkQueries }
}

const chapterOutline: MockOutlineRow = {
  chapterLabel: '第三章',
  chapterTitle: '数据分析',
  chunkStartIndex: 6,
  chunkEndIndex: 11,
}

test('问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块', async () => {
  const chunks: MockChunk[] = Array.from({ length: 8 }, (_, index) => ({
    chunkIndex: 6 + index,
    content: `第三章区间内容第${index}段`,
  }))
  const { service, chunkQueries } = createHarness([chapterOutline], chunks)

  const background = await service.readConversationBackground([fixtureKnowledgeBaseId], undefined, '第三章 平均数讲的是什么')

  assert.equal(chunkQueries().length, 1)
  assert.deepEqual(chunkQueries()[0].where, { documentId: 901, chunkIndex: { gte: 6, lte: 11 } })
  assert.equal(chunkQueries()[0].take, 8)
  assert.match(background, /正文节选（第三章 数据分析 章内区间，非全文）：/)
  assert.match(background, /第三章区间内容第0段/)
})

test('outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取', async () => {
  const chunks: MockChunk[] = [
    { chunkIndex: 0, content: '目录\n第三章数据分析…………12\n第四章统计图…………20' },
    { chunkIndex: 1, content: '前言与使用说明' },
    { chunkIndex: 2, content: '第三章 数据分析\n3.1 平均数正文开始' },
    { chunkIndex: 3, content: '平均数例题继续' },
    { chunkIndex: 4, content: '中位数一节' },
  ]
  const outline: MockOutlineRow[] = [{
    chapterLabel: '第三章',
    chapterTitle: '数据分析',
    chunkStartIndex: null,
    chunkEndIndex: null,
  }]
  const { service, chunkQueries } = createHarness(outline, chunks)

  const background = await service.readConversationBackground([fixtureKnowledgeBaseId], undefined, '第三章 平均数讲的是什么')

  // 兜底路径：一次性取前 500 块再在内存里定位章首
  assert.equal(chunkQueries().length, 1)
  assert.equal(chunkQueries()[0].take, 500)
  assert.doesNotMatch(background, /前言与使用说明/)
  assert.match(background, /3\.1 平均数正文开始/)
  assert.match(background, /平均数例题继续/)
})

test('无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位', async () => {
  // _count.chunks 大于实际返回块数，模拟"前 8 块不等于全书"的常态
  const chunks: MockChunk[] = Array.from({ length: 3 }, (_, index) => ({
    chunkIndex: index,
    content: `书头内容第${index}段`,
  }))
  const chunkQueries: any[] = []
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ name: '数学知识库' }) },
    knowledgeDocument: {
      findMany: async () => [{
        id: 901,
        fileName: '【教材】八年级上册数学.pdf',
        _count: { chunks: 40 },
      }],
    },
    documentOutline: { findMany: async () => [chapterOutline] },
    knowledgeChunk: {
      findMany: async (args: any) => {
        chunkQueries.push(args)
        return chunks
      },
    },
  }
  const service = new RetrievalService(prisma, {} as any, {} as any)

  const noQuestion = await service.readConversationBackground([fixtureKnowledgeBaseId], undefined, '')
  const unmatchedChapter = await service.readConversationBackground([fixtureKnowledgeBaseId], undefined, '第五章 没有这一章')

  for (const background of [noQuestion, unmatchedChapter]) {
    assert.doesNotMatch(background, /章内区间/)
    assert.match(background, /书头内容第0段/)
  }
  // 两轮查询都是旧行为：无 chunkIndex 过滤、take 8
  assert.equal(chunkQueries.length, 2)
  for (const query of chunkQueries) {
    assert.deepEqual(query.where, { documentId: 901 })
    assert.equal(query.take, 8)
  }
})

test('区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章', async () => {
  const { service } = createHarness([{ ...chapterOutline, chunkStartIndex: null, chunkEndIndex: null }], [
    { chunkIndex: 0, content: '目录\n第三章数据分析…………12' },
    { chunkIndex: 1, content: '前言与使用说明' },
  ])
  const background = await service.readConversationBackground([fixtureKnowledgeBaseId], undefined, '第三章 平均数讲的是什么')
  assert.match(background, /前言与使用说明/)
  assert.doesNotMatch(background, /章内区间/)
  assert.match(background, /目标章正文未定位/)
})

test('章节背景的区间与正文都读取 snapshot 固定版本', async () => {
  const chunkQueries: any[] = []
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ name: '数学知识库' }) },
    knowledgeDocument: { findMany: async () => [{ id: 901, fileName: '当前根文件.pdf', _count: { chunks: 40 } }] },
    documentOutline: { findMany: async () => { throw new Error('unexpected legacy outline') } },
    knowledgeChunk: { findMany: async () => { throw new Error('unexpected legacy chunks') } },
    documentOutlineVersion: {
      findMany: async (args: any) => {
        assert.equal(args.where.documentVersionId, 71)
        return [chapterOutline]
      },
    },
    documentVersionChunk: {
      findMany: async (args: any) => {
        chunkQueries.push(args)
        return [{ chunkIndex: 6, content: '第三章 数据分析固定版本正文' }]
      },
    },
  }
  const snapshot = new Map([[901, { versionId: 71, embeddingGenerationId: null, fileName: '固定版本教材.pdf', fileType: 'pdf', fileHash: 'fixed-hash', knowledgeBaseId: fixtureKnowledgeBaseId, chunkCount: 40 }]])
  const service = new RetrievalService(prisma, {} as any, {} as any)
  const background = await service.readConversationBackground([fixtureKnowledgeBaseId], snapshot, '第三章讲什么')
  assert.match(background, /固定版本教材.pdf/)
  assert.match(background, /固定版本正文/)
  assert.deepEqual(chunkQueries[0].where, { documentVersionId: 71, chunkIndex: { gte: 6, lte: 11 } })
})
