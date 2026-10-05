import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { RetrievalService } from '../src/rag/retrieval.service'

type MockSection = {
  sectionNo: string
  sectionTitle: string
  sectionCode?: string
  pageNumber?: number
}

type MockOutline = {
  chapterNo: number
  chapterLabel: string
  chapterTitle: string
  sections: MockSection[]
  pageStart?: number
  pageEnd?: number
  chunkStartIndex?: number
  chunkEndIndex?: number
}

type MockChunk = {
  id: number
  documentId?: number
  chunkIndex: number
  content: string
  metadata?: Record<string, unknown>
}

function createHarness(outline: MockOutline[], chunks: MockChunk[]) {
  const document = { id: 901, fileName: '【教材】八年级上册数学.pdf', knowledgeBaseId: 70 }
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [document],
      findUnique: async () => ({ fileName: document.fileName }),
    },
    knowledgeChunk: { findMany: async () => chunks },
  }
  const outlineService: any = {
    getOutline: async () => outline,
  }
  return new RetrievalService(prisma, {} as any, outlineService)
}

const chapterOutline: MockOutline = {
  chapterNo: 3,
  chapterLabel: '第三章',
  chapterTitle: '数据分析',
  pageStart: 98,
  pageEnd: 120,
  chunkStartIndex: 40,
  chunkEndIndex: 55,
  sections: [
    { sectionNo: '3.1', sectionTitle: '平均数', sectionCode: '3-1', pageNumber: 100 },
    { sectionNo: '3.2', sectionTitle: '中位数', sectionCode: '3-2', pageNumber: 108 },
  ],
}

function pageChunk(id: number, chunkIndex: number, pageStart: number, pageEnd: number, content: string): MockChunk {
  return { id, documentId: 901, chunkIndex, content, metadata: { pageStart, pageEnd, sectionCode: '3-1' } }
}

test('section_location 命中返回节正文 chunk 列表且逐条保留定位元数据', async () => {
  const chunks: MockChunk[] = [
    pageChunk(40, 40, 98, 99, '章引言（不属于 3.1 节）'),
    pageChunk(41, 41, 100, 101, '3.1 平均数：正文第一段'),
    pageChunk(42, 42, 102, 104, '3.1 平均数：正文第二段'),
    pageChunk(43, 43, 105, 107, '3.1 平均数：例题与练习'),
    pageChunk(44, 44, 108, 110, '3.2 中位数：下一节开头'),
    pageChunk(45, 45, 111, 113, '3.2 中位数：续'),
  ]
  const service = createHarness([chapterOutline], chunks)

  const results = await (service as any).buildSectionLocationResult(
    '教材 3.1 平均数在哪一页', [70], [901], undefined,
  )

  assert.ok(Array.isArray(results))
  assert.deepEqual(results.map((result: any) => result.chunkId), [41, 42, 43])
  for (const result of results) {
    assert.equal(result.retrievalKind, 'section_location')
    assert.equal(result.sectionCode, '3-1')
    assert.equal(result.pageStart, 100)
    assert.equal(result.chapterPath, '第三章 数据分析')
    assert.equal(result.documentId, 901)
  }
  assert.equal(service.isDeterministicSectionLocationResult(results), true)
})

test('节正文总字符量不超过 4000，超限的尾块被截断', async () => {
  const long = '数'.repeat(1800)
  const chunks: MockChunk[] = [
    pageChunk(41, 41, 100, 101, long),
    pageChunk(42, 42, 102, 104, long),
    pageChunk(43, 43, 105, 107, long),
  ]
  const service = createHarness([chapterOutline], chunks)

  const results = await (service as any).buildSectionLocationResult(
    '教材 3.1 平均数在哪一页', [70], [901], undefined,
  )

  const total = results.reduce((sum: number, result: any) => sum + result.content.length, 0)
  assert.equal(total, 4000)
  assert.equal(results.length, 3)
  assert.equal(results[2].content.length, 4000 - 1800 - 1800)
})

test('chunk 无页码元数据时用正文页标记界定节范围', async () => {
  const chunks: MockChunk[] = [
    { id: 51, chunkIndex: 40, content: '<!-- page 98 -->\n章引言' },
    { id: 52, chunkIndex: 41, content: '<!-- page 100 -->\n3.1 平均数正文开始\n<!-- page 101 -->' },
    { id: 53, chunkIndex: 42, content: '<!-- page 105 -->\n3.1 例题\n<!-- page 107 -->' },
    { id: 54, chunkIndex: 43, content: '<!-- page 108 -->\n3.2 中位数开始' },
  ]
  const service = createHarness([chapterOutline], chunks)

  const results = await (service as any).buildSectionLocationResult(
    '教材 3.1 平均数在哪一页', [70], [901], undefined,
  )

  assert.deepEqual(results.map((result: any) => result.chunkId), [52, 53])
})

test('页码与页标记都缺时按节标题邻近匹配兜底', async () => {
  const outline: MockOutline = {
    ...chapterOutline,
    chunkStartIndex: undefined,
    chunkEndIndex: undefined,
  }
  const chunks: MockChunk[] = [
    { id: 61, chunkIndex: 0, content: '教材前言与目录' },
    { id: 62, chunkIndex: 1, content: '第三章 数据分析\n3.1 平均数\n正文开始' },
    { id: 63, chunkIndex: 2, content: '平均数的例题继续' },
    { id: 64, chunkIndex: 3, content: '3.2 中位数\n下一节标题出现' },
  ]
  const service = createHarness([outline], chunks)

  const results = await (service as any).buildSectionLocationResult(
    '教材 3.1 平均数在哪一页', [70], [901], undefined,
  )

  assert.deepEqual(results.map((result: any) => result.chunkId), [62, 63])
})

test('正文 chunk 完全不可界定时回退确定性定位标记（单条，无正文）', async () => {
  const service = createHarness([chapterOutline], [])

  const results = await (service as any).buildSectionLocationResult(
    '教材 3.1 平均数在哪一页', [70], [901], undefined,
  )

  assert.equal(results.length, 1)
  assert.equal(results[0].chunkId, -901)
  assert.match(results[0].content, /【教材章节定位】/)
  assert.equal(results[0].retrievalKind, 'section_location')
  assert.equal(results[0].sectionCode, '3-1')
})

test('同页相邻小节的明确 sectionCode 不会因页码重叠串入正文', async () => {
  const outline = {
    ...chapterOutline,
    sections: [chapterOutline.sections[0], { ...chapterOutline.sections[1], pageNumber: 100 }],
  }
  const chunks: MockChunk[] = [
    pageChunk(41, 41, 100, 100, '3.1 平均数正文'),
    { id: 42, documentId: 901, chunkIndex: 42, content: '3.2 中位数正文', metadata: { pageStart: 100, pageEnd: 100, sectionCode: '3-2' } },
  ]
  const service = createHarness([outline], chunks)
  const results = await (service as any).buildSectionLocationResult('教材 3.1 在哪一页', [70], [901])
  assert.deepEqual(results.map((result: any) => result.chunkId), [41])
})

test('小节定位的目录和正文都读取同一固定版本，不混用 legacy 块', async () => {
  const chunkQueries: any[] = []
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [{ id: 901, fileName: '当前根文件.pdf', knowledgeBaseId: 70 }] },
    knowledgeChunk: { findMany: async () => { throw new Error('unexpected legacy read') } },
    documentVersionChunk: {
      findMany: async (args: any) => {
        chunkQueries.push(args)
        return [{ id: 41, documentVersionId: 71, documentVersion: { documentId: 901 }, chunkIndex: 41, content: '3.1 平均数固定版本正文', metadata: { pageStart: 100, pageEnd: 101, sectionCode: '3-1' } }]
      },
    },
  }
  const outlineService: any = {
    getOutline: async (documentId: number, versionId: number) => {
      assert.equal(documentId, 901)
      assert.equal(versionId, 71)
      return [chapterOutline]
    },
  }
  const snapshot = new Map([[901, { versionId: 71, embeddingGenerationId: null, fileName: '固定版本教材.pdf', fileType: 'pdf', fileHash: 'fixed-hash', knowledgeBaseId: 70, chunkCount: 1 }]])
  const service = new RetrievalService(prisma, {} as any, outlineService)
  const results = await (service as any).buildSectionLocationResult('教材 3.1 在哪一页', [70], [901], snapshot)
  assert.equal(results[0].documentVersionId, 71)
  assert.equal(results[0].fileName, '固定版本教材.pdf')
  assert.deepEqual(chunkQueries[0].where.documentVersionId, { in: [71] })
})
