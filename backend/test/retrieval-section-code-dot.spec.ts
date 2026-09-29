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
  chunkStartIndex?: number
  chunkEndIndex?: number
}

type MockDocument = {
  id: number
  fileName: string
  outline: MockOutline[]
}

function createHarness(documents: MockDocument[], chunks: any[] = []) {
  const byId = new Map(documents.map(document => [document.id, document]))
  const chunkQueries: any[] = []
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => documents.map(({ id, fileName }) => ({ id, fileName, knowledgeBaseId: 70 })),
      findUnique: async ({ where }: any) => {
        const document = byId.get(where.id)
        return document ? { fileName: document.fileName } : null
      },
    },
    documentOutline: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
    knowledgeEmbedding: { findMany: async () => [] },
    knowledgeChunk: {
      findMany: async (args: any) => {
        chunkQueries.push(args)
        return chunks
      },
    },
  }
  const outlineService: any = {
    getOutline: async (documentId: number) => byId.get(documentId)?.outline || [],
  }
  const service = new RetrievalService(prisma, {} as any, outlineService)
  return { service, chunkQueries: () => chunkQueries }
}

const mathDocument: MockDocument = {
  id: 901,
  fileName: '【教材】八年级上册数学.pdf',
  outline: [
    {
      chapterNo: 3,
      chapterLabel: '第三章',
      chapterTitle: '数据分析',
      chunkStartIndex: 40,
      chunkEndIndex: 55,
      sections: [
        { sectionNo: '3.1', sectionTitle: '平均数', sectionCode: '3-1', pageNumber: 100 },
        { sectionNo: '3.2', sectionTitle: '中位数', sectionCode: '3-2', pageNumber: 108 },
      ],
    },
  ],
}

test('点分隔章节码 3.1 触发确定性章节定位意图', () => {
  const { service } = createHarness([mathDocument])
  assert.equal(service.isDeterministicSectionLocationRequest('教材 3.1 平均数在哪一页'), true)
})

test('连字符章节码 3-1 的定位意图不受点分隔改造影响', () => {
  const { service } = createHarness([mathDocument])
  assert.equal(service.isDeterministicSectionLocationRequest('教材 3-1 平均数在哪一页'), true)
})

test('正文小数会进入章节码候选提取，防误伤由检索层 outline 对照把关', () => {
  const { service } = createHarness([mathDocument])
  assert.equal(service.isDeterministicSectionLocationRequest('0.5 是什么意思'), true)
})

test('小数问题经 outline 对照未确认后回退语义检索，不再拒答', async () => {
  const chunk = {
    id: 555,
    documentId: 901,
    content: '小数0.5是什么意思：把1平均分成10份，每份是0.1。',
    document: { fileName: mathDocument.fileName, knowledgeBaseId: 70 },
  }
  const { service } = createHarness([mathDocument], [chunk])

  const results = await service.retrieve('0.5 是什么意思', [70], 5, [901])

  // 未确认的点分隔候选只是普通小数：返回语义命中而不是 -98 拒答
  assert.ok(results.length > 0)
  assert.notEqual(results[0].chunkId, -98)
  assert.doesNotMatch(results[0].content, /没有找到唯一可核验的章节定位/)
})

test('点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符', async () => {
  const { service } = createHarness([mathDocument])

  const results = await service.retrieve('教材 3.1 平均数在哪一页', [70], 5, [901])

  assert.equal(results.length, 1)
  assert.equal(results[0].sectionCode, '3-1')
  assert.equal(results[0].pageStart, 100)
  assert.equal(results[0].retrievalKind, 'section_location')
  assert.match(results[0].content, /平均数/)
})

test('点分隔 3.1.2 多级形态同样支持归一对照', async () => {
  const document: MockDocument = {
    id: 902,
    fileName: '【教材】物理.pdf',
    outline: [
      {
        chapterNo: 3,
        chapterLabel: '第三章',
        chapterTitle: '运动',
        sections: [{ sectionNo: '3.1.2', sectionTitle: '速度', sectionCode: '3-1-2', pageNumber: 66 }],
      },
    ],
  }
  const { service } = createHarness([document])

  const results = await service.retrieve('教材 3.1.2 速度在哪一页', [70], 5, [902])

  assert.equal(results.length, 1)
  assert.equal(results[0].sectionCode, '3-1-2')
  assert.equal(results[0].pageStart, 66)
})

test('不存在对应小节的点分隔码（3.9）对照失败时回退语义检索', async () => {
  const { service } = createHarness([mathDocument])

  const results = await service.retrieve('教材 3.9 不存在的小节在哪一页', [70], 5, [901])

  // 3.9 归一为 3-9 后与 outline 的 3-1/3-2 都对不上；意图已触发但候选未获
  // outline 确认，按普通小数回退语义检索（chunks 为空 → 无结果而不是拒答）
  assert.deepEqual(results, [])
})
