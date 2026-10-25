import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { RetrievalService } from '../src/rag/retrieval.service'

// Synthetic non-grade9 books must not impersonate production KB70.
const fixtureKnowledgeBaseId = 90070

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
      findMany: async () => documents.map(({ id, fileName }) => ({ id, fileName, knowledgeBaseId: fixtureKnowledgeBaseId })),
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

test('普通小数不触发章节定位意图', () => {
  const { service } = createHarness([mathDocument])
  assert.equal(service.isDeterministicSectionLocationRequest('0.5 是什么意思'), false)
  assert.equal(service.isDeterministicSectionLocationRequest('3.1 米是多少厘米'), false)
})

test('图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节', () => {
  const { service } = createHarness([mathDocument])
  for (const question of ['图1-23是什么', '图 1-23 的原文来源在哪页', '表1-23是什么', 'Figure 1-23 是什么', '图1.2的原文在哪页', '表 3.1 的正文在哪页', 'Figure 3.1 的原文', 'Fig. 3.1 的内容', 'Table 3.1 的内容']) {
    assert.equal(service.isDeterministicSectionLocationRequest(question), false, question)
  }
  assert.equal(service.isDeterministicSectionLocationRequest('教材 3-1 的原文里图1-23是什么'), true)
})

test('目录确有同号小节时，数量和算术问题仍走普通检索', async () => {
  const chunk = {
    id: 555,
    documentId: 901,
    content: '长度单位换算：3.1米是310厘米；把3.1保留一位小数仍是3.1。',
    metadata: { sectionCode: '2-1' },
    document: { fileName: mathDocument.fileName, knowledgeBaseId: fixtureKnowledgeBaseId },
  }
  const unrelatedSection = {
    ...chunk, id: 556, content: '3.1 平均数一节介绍数字 3.1。', metadata: { sectionCode: '3-1' },
  }
  for (const question of ['3.1 米是多少厘米', '3.1米是多少厘米', '3.1米是什么意思', '把 3.1 保留一位小数', '教材里的3.1米是多少厘米', '讲解3.1米的换算', '讲解第3.1节\n追问：3.1米是什么意思']) {
    const { service } = createHarness([mathDocument], [chunk, unrelatedSection])
    const results = await service.retrieve(question, [fixtureKnowledgeBaseId], 1, [901])
    assert.ok(results.length > 0, question)
    assert.equal(results[0].chunkId, 555, question)
    assert.notEqual(results[0].retrievalKind, 'section_location', question)
    assert.equal(results[0].sectionCode, '2-1', question)
  }
})

test('明确第3.1节的讲解请求经目录确认后聚焦节正文', async () => {
  const chunks = [
    { id: 555, documentId: 901, chunkIndex: 41, content: '3.1 平均数正文', metadata: { sectionCode: '3-1', pageStart: 100, pageEnd: 101 }, document: { fileName: mathDocument.fileName, knowledgeBaseId: fixtureKnowledgeBaseId } },
    { id: 556, documentId: 901, chunkIndex: 45, content: '3.2 中位数正文', metadata: { sectionCode: '3-2', pageStart: 108, pageEnd: 109 }, document: { fileName: mathDocument.fileName, knowledgeBaseId: fixtureKnowledgeBaseId } },
  ]
  const { service } = createHarness([mathDocument], chunks)
  const results = await service.retrieve('讲解第3.1节', [fixtureKnowledgeBaseId], 5, [901])
  assert.deepEqual(results.map(result => result.chunkId), [555])
  assert.equal(results[0].sectionCode, '3-1')
})

test('小数问题经 outline 对照未确认后回退语义检索，不再拒答', async () => {
  const chunk = {
    id: 555,
    documentId: 901,
    content: '小数0.5是什么意思：把1平均分成10份，每份是0.1。',
    document: { fileName: mathDocument.fileName, knowledgeBaseId: fixtureKnowledgeBaseId },
  }
  const { service } = createHarness([mathDocument], [chunk])

  const results = await service.retrieve('0.5 是什么意思', [fixtureKnowledgeBaseId], 5, [901])

  // 未确认的点分隔候选只是普通小数：返回语义命中而不是 -98 拒答
  assert.ok(results.length > 0)
  assert.notEqual(results[0].chunkId, -98)
  assert.doesNotMatch(results[0].content, /没有找到唯一可核验的章节定位/)
})

test('点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符', async () => {
  const { service } = createHarness([mathDocument])

  const results = await service.retrieve('教材 3.1 平均数在哪一页', [fixtureKnowledgeBaseId], 5, [901])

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

  const results = await service.retrieve('教材 3.1.2 速度在哪一页', [fixtureKnowledgeBaseId], 5, [902])

  assert.equal(results.length, 1)
  assert.equal(results[0].sectionCode, '3-1-2')
  assert.equal(results[0].pageStart, 66)
})

test('不存在对应小节的点分隔码（3.9）对照失败时回退语义检索', async () => {
  const { service } = createHarness([mathDocument])

  const results = await service.retrieve('教材 3.9 不存在的小节在哪一页', [fixtureKnowledgeBaseId], 5, [901])

  // 3.9 归一为 3-9 后与 outline 的 3-1/3-2 都对不上；意图已触发但候选未获
  // outline 确认，按普通小数回退语义检索（chunks 为空 → 无结果而不是拒答）
  assert.deepEqual(results, [])
})


test('图表编号不会给同号无关小节加章节分，实际召回图所在小节', async () => {
  for (const figureCode of ['1-2', '1.2', '3.1']) {
    const chunks = [{ id: 555, documentId: 901, content: `图${figureCode}展示全等图形。`, metadata: { sectionCode: '3-2' }, document: { fileName: mathDocument.fileName, knowledgeBaseId: fixtureKnowledgeBaseId } },
      { id: 556, documentId: 901, content: '无关内容。', metadata: { sectionCode: figureCode.replace(/\./g, '-') }, document: { fileName: mathDocument.fileName, knowledgeBaseId: fixtureKnowledgeBaseId } }]
    const { service } = createHarness([mathDocument], chunks)
    const result = await service.retrieve(`图${figureCode}的原文在哪页`, [fixtureKnowledgeBaseId], 1, [901])
    assert.equal(result[0].chunkId, 555, figureCode)
    assert.notEqual(result[0].retrievalKind, 'section_location', figureCode)
  }
})
