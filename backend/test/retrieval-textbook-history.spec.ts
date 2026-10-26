import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { RetrievalService } from '../src/rag/retrieval.service'

// Synthetic books must not impersonate the pinned production KB56 / KB63 / KB70.
const fixtureKnowledgeBaseId = 90070

type FixtureCase = {
  id: string
  kbId: number
  documentId?: number
  questions: string[]
}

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
  confidence: 'high'
}

type MockDocument = {
  id: number
  fileName: string
  outline: MockOutline[]
}

const fixture = JSON.parse(readFileSync(
  join(__dirname, 'fixtures/textbook-historical-regressions.json'),
  'utf8',
)) as { cases: FixtureCase[] }

function fixtureCase(id: string): FixtureCase {
  const item = fixture.cases.find(candidate => candidate.id === id)
  assert.ok(item, `fixture case not found: ${id}`)
  return item
}

function outline(
  chapterNo: number,
  chapterLabel: string,
  chapterTitle: string,
  sections: MockSection[] = [],
): MockOutline {
  return { chapterNo, chapterLabel, chapterTitle, sections, confidence: 'high' }
}

function createHarness(documents: MockDocument[]) {
  const byId = new Map(documents.map(document => [document.id, document]))
  let embeddingCalls = 0
  const firstDocument = documents[0]
  const distractor = {
    metadata: { vector: [1, 0] },
    chunk: {
      id: 900001,
      documentId: firstDocument.id,
      content: '【普通检索干扰项】这是正文 TopK 片段，不是教材目录。',
      document: {
        fileName: firstDocument.fileName,
        knowledgeBaseId: 0,
      },
    },
  }

  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => documents.map(({ id, fileName }) => ({ id, fileName })),
      findUnique: async ({ where }: any) => {
        const document = byId.get(where.id)
        return document ? { fileName: document.fileName } : null
      },
    },
    documentOutline: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
    knowledgeEmbedding: { findMany: async () => [distractor] },
    knowledgeChunk: { findMany: async () => [] },
  }
  const embedder: any = {
    embedText: async () => {
      embeddingCalls++
      return [1, 0]
    },
    getTarget: () => ({ model: 'fixture-model', dimension: 2 }),
    cosineSimilarity: () => 0.5,
  }
  const outlineService: any = {
    getOutline: async (documentId: number) => byId.get(documentId)?.outline || [],
  }

  return {
    service: new RetrievalService(prisma, embedder, outlineService),
    embeddingCalls: () => embeddingCalls,
  }
}

function resultContent(results: Awaited<ReturnType<RetrievalService['retrieve']>>): string {
  return results.map(result => result.content).join('\n')
}

function chapterLabels(content: string): string[] {
  return content
    .split('\n')
    .map(line => line.trim())
    .filter(line => /^(?:第[\u4e00-\u9fa5\d]+章|第[\u4e00-\u9fa5\d]+单元)(?:\s|$)/.test(line))
}

function sectionLines(content: string, chapterLabel?: string): string[] {
  const lines = content.split('\n')
  const start = chapterLabel
    ? lines.findIndex(line => line.trim().startsWith(chapterLabel)) + 1
    : 0
  if (chapterLabel && start === 0) return []
  const selected: string[] = []
  for (let index = start; index < lines.length; index++) {
    if (chapterLabel && /^\S/.test(lines[index]) && /^(?:第[\u4e00-\u9fa5\d]+章|第[\u4e00-\u9fa5\d]+单元)/.test(lines[index])) break
    if (/^\s{2}\S/.test(lines[index])) selected.push(lines[index].trim())
  }
  return selected
}

test('九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding', async () => {
  const item = fixtureCase('grade9_chinese_toc_followups')
  const pageFollowupItem = fixtureCase('grade9_chinese_count_list_and_page_followups')
  const auxiliaryCounts = [2, 2, 2, 2, 3, 3]
  let lessonNo = 1
  const document: MockDocument = {
    id: item.documentId!,
    fileName: '【教材】九年级下册语文人教部编版.pdf',
    outline: Array.from({ length: 6 }, (_, unitIndex) => {
      const formal = Array.from({ length: 4 }, () => ({
        sectionNo: String(lessonNo),
        sectionTitle: `课文 ${lessonNo++}`,
      }))
      const auxiliary = Array.from({ length: auxiliaryCounts[unitIndex] }, (_, index) => ({
        sectionNo: index === 0 ? '写作' : '语文园地',
        sectionTitle: `单元活动 ${index + 1}`,
      }))
      return outline(
        unitIndex + 1,
        `第${['一', '二', '三', '四', '五', '六'][unitIndex]}单元`,
        '',
        [...formal, ...auxiliary],
      )
    }),
  }
  const upperDocument: MockDocument = {
    id: 478,
    fileName: '【教材】九年级上册语文人教部编版.pdf',
    outline: Array.from({ length: 6 }, (_, unitIndex) => outline(
      unitIndex + 1,
      `第${['一', '二', '三', '四', '五', '六'][unitIndex]}单元`,
      '上册',
      [{ sectionNo: '1', sectionTitle: `上册课文 ${unitIndex + 1}` }],
    )),
  }
  const harness = createHarness([upperDocument, document])
  const selectedDocumentIds = [upperDocument.id, document.id]

  const initial = await harness.service.retrieve(item.questions[0], [item.kbId], 8, selectedDocumentIds)
  assert.equal(initial[0].chunkId, 0, '首轮显式目录问法是本回归的已知正常基线')

  const complete = await harness.service.retrieve(
    `${item.questions[0]}\n追问：${item.questions[1]}`,
    [item.kbId],
    8,
    selectedDocumentIds,
  )
  const count = await harness.service.retrieve(
    `${item.questions[0]}\n追问：${item.questions[2]}`,
    [item.kbId],
    8,
    selectedDocumentIds,
  )
  const specific = await harness.service.retrieve(
    `${pageFollowupItem.questions[0]}\n追问：${pageFollowupItem.questions[2]}`,
    [item.kbId],
    8,
    selectedDocumentIds,
  )
  const completeContent = resultContent(complete)
  const countContent = resultContent(count)
  const specificContent = resultContent(specific)
  const countSections = sectionLines(countContent)

  assert.match(countContent, /编号课\/正式小节 24 个；全部子目录项 38 个/)
  assert.match(countContent, /分层统计：正式章 0 个；正式单元 6 个/)

  assert.deepEqual({
    embeddingCalls: harness.embeddingCalls(),
    completeChunkIds: complete.map(result => result.chunkId),
    completeDocumentIds: complete.map(result => result.documentId),
    completeUnits: chapterLabels(completeContent),
    specificDocumentIds: specific.map(result => result.documentId),
    specificUnits: chapterLabels(specificContent),
    countDocumentIds: count.map(result => result.documentId),
    numberedLessonCount: countSections.filter(line => /^\d+\s/.test(line)).length,
    allOutlineItemCount: countSections.length,
  }, {
    embeddingCalls: 0,
    completeChunkIds: [0],
    completeDocumentIds: [479],
    completeUnits: [
      '第一单元', '第二单元', '第三单元',
      '第四单元', '第五单元', '第六单元',
    ],
    specificDocumentIds: [479],
    specificUnits: [
      '第一单元', '第二单元', '第三单元',
      '第四单元', '第五单元', '第六单元',
    ],
    countDocumentIds: [479],
    numberedLessonCount: 24,
    allOutlineItemCount: 38,
  })
})

test('不存在的第99章由已验收章节树确定性拒答，不进入 embedding', async () => {
  const document: MockDocument = {
    id: 450,
    fileName: '【教材】六年级下册数学鲁教版（五·四学制）.pdf',
    outline: Array.from({ length: 9 }, (_, index) => outline(
      index + 1,
      `第${index + 1}章`,
      `章节 ${index + 1}`,
      [{ sectionNo: '1', sectionTitle: `小节 ${index + 1}` }],
    )),
  }
  const harness = createHarness([document])

  const results = await harness.service.retrieve(
    '教材中不存在的第99章讲什么',
    [fixtureKnowledgeBaseId],
    8,
    [document.id],
  )

  assert.equal(harness.embeddingCalls(), 0)
  assert.equal(results.length, 1)
  assert.equal(results[0].chunkId, -99)
  assert.match(results[0].content, /不存在.*第99章|第99章.*不存在/)
  assert.doesNotMatch(results[0].content, /第99章主要讲|第99章包括/)
})

test('只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback', async () => {
  const document: MockDocument = {
    id: 406,
    fileName: '【教材】人教A版数学选择性必修 第二册.pdf',
    outline: [
      outline(4, '第四章', '数列', [
        { sectionNo: '4.1', sectionTitle: '数列的概念' },
        { sectionNo: '4.2', sectionTitle: '等差数列' },
        { sectionNo: '4.3', sectionTitle: '等比数列' },
        { sectionNo: '4.4', sectionTitle: '数学归纳法' },
      ]),
      outline(5, '第五章', '一元函数的导数及其应用', [
        { sectionNo: '5.1', sectionTitle: '导数的概念及其意义' },
        { sectionNo: '5.2', sectionTitle: '导数的运算' },
        { sectionNo: '5.3', sectionTitle: '导数在研究函数中的应用' },
      ]),
    ],
  }
  const harness = createHarness([document])

  const results = await harness.service.retrieve(
    '这本书有哪些章节目录',
    [54],
    8,
    [document.id],
  )
  const content = resultContent(results)

  assert.equal(harness.embeddingCalls(), 0)
  assert.deepEqual(chapterLabels(content), ['第四章 数列', '第五章 一元函数的导数及其应用'])
  assert.deepEqual(sectionLines(content), [
    '4.1 数列的概念',
    '4.2 等差数列',
    '4.3 等比数列',
    '4.4 数学归纳法',
    '5.1 导数的概念及其意义',
    '5.2 导数的运算',
    '5.3 导数在研究函数中的应用',
  ])
})

test('新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库', async () => {
  const target: MockDocument = {
    id: 392,
    fileName: '【教材】人教版·化学必修第二册.pdf',
    outline: [outline(5, '第五章', '化工生产中的重要非金属元素')],
  }
  const distractor: MockDocument = {
    id: 396,
    fileName: '【教材】人教版·化学选择性必修3 有机化学基础.pdf',
    outline: [outline(1, '第一章', '有机化合物的结构特点与研究方法')],
  }
  const harness = createHarness([target, distractor])

  const results = await harness.service.retrieve(
    '请在这个新会话中完整列出《【教材】人教版·化学必修第二册.pdf》的全部根级目录和全部小节。',
    [fixtureKnowledgeBaseId],
    8,
    [392, 396],
  )
  const content = resultContent(results)

  assert.match(content, /第五章 化工生产中的重要非金属元素/)
  assert.doesNotMatch(content, /有机化合物的结构特点/)
  assert.deepEqual(results.map(result => result.documentId), [392])
})

test('章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding', async () => {
  let embeddingCalls = 0
  const documents = [
    { id: 478, fileName: '【教材】九年级上册语文人教版（五·四学制）.pdf', knowledgeBaseId: 88 },
    { id: 479, fileName: '【教材】九年级下册语文人教版（五·四学制）.pdf', knowledgeBaseId: 88 },
  ]
  const chunks = [{
    id: 48201,
    documentId: 479,
    content: '2 梅岭三章 陈毅，原文正文。',
    metadata: {
      chapterPath: '第一单元',
      sectionPath: '第一单元 / 2 梅岭三章',
      sectionCode: '1-2',
      pageStart: 12,
      pageEnd: 12,
    },
  }]
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => documents,
      findUnique: async ({ where }: any) => documents.find(document => document.id === where.id) || null,
    },
    knowledgeChunk: {
      findMany: async ({ where }: any) => chunks.filter(chunk => chunk.documentId === where.documentId),
    },
  }
  const outlineService: any = {
    getOutline: async (documentId: number) => documentId === 479 ? [{
      chapterNo: 1,
      chapterLabel: '第一单元',
      chapterTitle: '',
      sections: [
        { sectionNo: '1', sectionTitle: '祖国啊, 我亲爱的祖国', pageNumber: 9 },
        { sectionNo: '2', sectionTitle: '梅岭三章', pageNumber: 12 },
      ],
    }] : [{
      chapterNo: 1,
      chapterLabel: '第一单元',
      chapterTitle: '',
      sections: [{ sectionNo: '2', sectionTitle: '别的上册课文', pageNumber: 12 }],
    }],
  }
  const service = new RetrievalService(prisma, {
    embedText: async () => {
      embeddingCalls++
      return [1, 0]
    },
  } as any, outlineService)

  const results = await service.retrieve(
    '在《【教材】九年级下册语文人教版（五·四学制）》中，“2 梅岭三章”属于哪个大章节？请回答章节编号、PDF 物理起始页，并给出可点击的教材来源。',
    [88],
    8,
    [478, 479],
  )

  assert.equal(embeddingCalls, 0)
  assert.equal(service.requiresSemanticIndex('“2 梅岭三章”属于哪个大章节？请回答章节编号、PDF 物理起始页'), false)
  assert.equal(service.isDeterministicSectionLocationResult(results), true)
  assert.deepEqual(results.map(result => ({
    documentId: result.documentId,
    chunkId: result.chunkId,
    chapterPath: result.chapterPath,
    sectionCode: result.sectionCode,
    pageStart: result.pageStart,
    retrievalKind: result.retrievalKind,
  })), [{
    documentId: 479,
    chunkId: 48201,
    chapterPath: '第一单元',
    sectionCode: '1-2',
    pageStart: 12,
    retrievalKind: 'section_location',
  }])
})

test('历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页', async () => {
  let embeddingCalls = 0
  const documents = [
    { id: 478, fileName: '【教材】九年级上册语文人教版（五·四学制）.pdf', knowledgeBaseId: 88 },
    { id: 479, fileName: '【教材】九年级下册语文人教版（五·四学制）.pdf', knowledgeBaseId: 88 },
  ]
  const chunks = [{
    id: 48203,
    documentId: 479,
    content: '3 短诗五首，课文原文。',
    metadata: {
      chapterPath: '第一单元',
      sectionPath: '第一单元 / 3 短诗五首',
      sectionCode: '1-3',
      pageStart: 14,
      pageEnd: 14,
    },
  }]
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => documents,
      findUnique: async ({ where }: any) => documents.find(document => document.id === where.id) || null,
    },
    knowledgeChunk: {
      findMany: async ({ where }: any) => chunks.filter(chunk => chunk.documentId === where.documentId),
    },
  }
  const outlineService: any = {
    getOutline: async (documentId: number) => documentId === 479 ? [{
      chapterNo: 1,
      chapterLabel: '第一单元',
      chapterTitle: '',
      sections: [
        { sectionNo: '1', sectionTitle: '祖国啊，我亲爱的祖国', sectionCode: '1-1', pageNumber: 9 },
        { sectionNo: '2', sectionTitle: '梅岭三章', sectionCode: '1-2', pageNumber: 12 },
        { sectionNo: '3', sectionTitle: '短诗五首', sectionCode: '1-3', pageNumber: 14 },
        { sectionNo: '4', sectionTitle: '海燕', sectionCode: '1-4', pageNumber: 17 },
        { sectionNo: '写作', sectionTitle: '学习扩写', sectionCode: '1-5', pageNumber: 22 },
      ],
    }] : [{
      chapterNo: 1,
      chapterLabel: '第一单元',
      chapterTitle: '',
      sections: [{ sectionNo: '3', sectionTitle: '我爱这土地', sectionCode: '1-3', pageNumber: 14 }],
    }],
  }
  const service = new RetrievalService(prisma, {
    embedText: async () => {
      embeddingCalls++
      return [1, 0]
    },
  } as any, outlineService)

  const firstTurn = await service.retrieve(
    '九年级下册第一单元有哪些课文？请按章节编号完整列出。',
    [88],
    8,
    [478, 479],
  )
  const followupQuestion = [
    '九年级下册第一单元有哪些课文？请按章节编号完整列出。',
    '追问：你少了 1-3。1-3 是什么？',
  ].join('\n')
  const followup = await service.retrieve(followupQuestion, [88], 8, [478, 479])

  assert.match(resultContent(firstTurn), /1-1 祖国啊，我亲爱的祖国/)
  assert.match(resultContent(firstTurn), /1-2 梅岭三章/)
  assert.match(resultContent(firstTurn), /1-3 短诗五首/)
  assert.match(resultContent(firstTurn), /1-4 海燕/)
  assert.match(resultContent(firstTurn), /1-5 学习扩写/)
  assert.equal(embeddingCalls, 0)
  assert.equal(service.requiresSemanticIndex(followupQuestion), false)
  assert.equal(service.isDeterministicSectionLocationResult(followup), true)
  assert.deepEqual(followup.map(result => ({
    documentId: result.documentId,
    chunkId: result.chunkId,
    sectionCode: result.sectionCode,
    pageStart: result.pageStart,
  })), [{ documentId: 479, chunkId: 48203, sectionCode: '1-3', pageStart: 14 }])
})

test('重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测', async () => {
  let embeddingCalls = 0
  const document = {
    id: 457,
    fileName: '【教材】七年级下册英语鲁教版（五·四学制）.pdf',
    knowledgeBaseId: 75,
  }
  const chunks = [
    {
      id: 701,
      documentId: 457,
      content: 'Unit 1 Section A',
      metadata: { chapterPath: 'Unit 1', sectionPath: 'Unit 1 / A Section A', sectionCode: '1-1', pageStart: 7, pageEnd: 7 },
    },
    {
      id: 702,
      documentId: 457,
      content: 'Unit 2 Section A',
      metadata: { chapterPath: 'Unit 2', sectionPath: 'Unit 2 / A Section A', sectionCode: '2-1', pageStart: 31, pageEnd: 31 },
    },
  ]
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [document] },
    knowledgeChunk: { findMany: async () => chunks },
  }
  const outlineService: any = {
    getOutline: async () => [
      outline(1, 'Unit 1', 'What does he look like?', [
        { sectionNo: 'A', sectionTitle: 'Section A', sectionCode: '1-1', pageNumber: 7 },
      ]),
      outline(2, 'Unit 2', "I'd like some noodles.", [
        { sectionNo: 'A', sectionTitle: 'Section A', sectionCode: '2-1', pageNumber: 31 },
      ]),
    ],
  }
  const service = new RetrievalService(prisma, {
    embedText: async () => {
      embeddingCalls++
      return [1, 0]
    },
  } as any, outlineService)

  const results = await service.retrieve(
    '在《【教材】七年级下册英语鲁教版（五·四学制）》中，“Unit 2 I\'d like some noodles.”下的“A Section A”属于哪个大章节？请回答章节编号、PDF 物理起始页，并给出可点击的教材来源。',
    [75],
    8,
    [457],
  )

  assert.equal(embeddingCalls, 0)
  assert.equal(service.isDeterministicSectionLocationResult(results), true)
  assert.deepEqual(results.map(result => ({
    chunkId: result.chunkId,
    sectionCode: result.sectionCode,
    pageStart: result.pageStart,
  })), [{ chunkId: 702, sectionCode: '2-1', pageStart: 31 }])
})

test('完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选', async () => {
  let embeddingCalls = 0
  const document = {
    id: 393,
    fileName: '【教材】人教版·化学必修第一册.pdf',
    knowledgeBaseId: fixtureKnowledgeBaseId,
  }
  const chunks = [
    {
      id: 801,
      documentId: 393,
      content: '第三节 物质的量',
      metadata: { chapterPath: '第二章 海水中的重要元素——钠和氯', sectionPath: '第二章 / 第三节 物质的量', sectionCode: '2-3', pageStart: 58, pageEnd: 58 },
    },
    {
      id: 802,
      documentId: 393,
      content: '实验活动 1 配制一定物质的量浓度的溶液',
      metadata: { chapterPath: '第二章 海水中的重要元素——钠和氯', sectionPath: '第二章 / 实验活动 1 配制一定物质的量浓度的溶液', sectionCode: '2-E1', pageStart: 70, pageEnd: 70 },
    },
  ]
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [document] },
    knowledgeChunk: { findMany: async () => chunks },
  }
  const outlineService: any = {
    getOutline: async () => [outline(2, '第二章', '海水中的重要元素——钠和氯', [
      { sectionNo: '第三节', sectionTitle: '物质的量', sectionCode: '2-3', pageNumber: 58 },
      { sectionNo: '实验活动 1', sectionTitle: '配制一定物质的量浓度的溶液', sectionCode: '2-E1', pageNumber: 70 },
    ])],
  }
  const service = new RetrievalService(prisma, {
    embedText: async () => {
      embeddingCalls++
      return [1, 0]
    },
  } as any, outlineService)

  const results = await service.retrieve(
    '在《【教材】人教版·化学必修第一册》中，“第二章 海水中的重要元素——钠和氯”下的“实验活动 1 配制一定物质的量浓度的溶液”属于哪个大章节？请回答章节编号、PDF 物理起始页，并给出可点击的教材来源。',
    [fixtureKnowledgeBaseId],
    8,
    [393],
  )

  assert.equal(embeddingCalls, 0)
  assert.equal(service.isDeterministicSectionLocationResult(results), true)
  assert.deepEqual(results.map(result => ({
    chunkId: result.chunkId,
    sectionCode: result.sectionCode,
    pageStart: result.pageStart,
  })), [{ chunkId: 802, sectionCode: '2-E1', pageStart: 70 }])
})

test('正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页', async () => {
  let embeddingCalls = 0
  const document = {
    id: 408,
    fileName: '【教材】人教A版数学选择性必修 第一册.pdf',
    knowledgeBaseId: 58,
  }
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [document] },
    knowledgeChunk: { findMany: async () => [{
      id: 901,
      documentId: 408,
      content: '空间向量及其运算的正文从下一物理页开始切片。',
      metadata: { chapterPath: '第一章 空间向量与立体几何', sectionPath: '第一章 / 1.1 空间向量及其运算', sectionCode: '1-1', pageStart: 8, pageEnd: 8 },
    }] },
  }
  const outlineService: any = {
    getOutline: async () => [outline(1, '第一章', '空间向量与立体几何', [
      { sectionNo: '1.1', sectionTitle: '空间向量及其运算', sectionCode: '1-1', pageNumber: 7 },
    ])],
  }
  const service = new RetrievalService(prisma, {
    embedText: async () => {
      embeddingCalls++
      return [1, 0]
    },
  } as any, outlineService)

  const results = await service.retrieve(
    '在《【教材】人教A版数学选择性必修 第一册》中，“第一章 空间向量与立体几何”下的“1.1 空间向量及其运算”属于哪个大章节？请回答章节编号、PDF 物理起始页，并给出可点击的教材来源。',
    [58],
    8,
    [408],
  )

  assert.equal(embeddingCalls, 0)
  assert.deepEqual(results.map(result => ({
    chunkId: result.chunkId,
    sectionCode: result.sectionCode,
    pageStart: result.pageStart,
    pageEnd: result.pageEnd,
  })), [{ chunkId: 901, sectionCode: '1-1', pageStart: 7, pageEnd: 8 }])
})

test('同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾', async () => {
  const document = {
    id: 434,
    fileName: '【教材】人教版语文必修 下册.pdf',
    knowledgeBaseId: 62,
  }
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [document] },
    knowledgeChunk: { findMany: async () => [{
      id: 934,
      documentId: 434,
      content: '活动1 认识多媒介',
      metadata: {
        chapterPath: '第四单元',
        sectionPath: '第四单元 / 活动1 认识多媒介',
        sectionCode: '4-1',
        pageStart: 77,
        pageEnd: 77,
      },
    }] },
  }
  const outlineService: any = {
    getOutline: async () => [{
      ...outline(4, '第四单元', '', [
        { sectionNo: '活动1', sectionTitle: '认识多媒介', sectionCode: '4-1', pageNumber: 77 },
        { sectionNo: '活动2', sectionTitle: '善用多媒介', sectionCode: '4-2', pageNumber: 77 },
        { sectionNo: '活动3', sectionTitle: '辨识媒介信息', sectionCode: '4-3', pageNumber: 78 },
      ]),
      pageStart: 76,
      pageEnd: 85,
    }],
  }
  const service = new RetrievalService(prisma, { embedText: async () => [1, 0] } as any, outlineService)

  const [result] = await service.retrieve(
    '请在《【教材】人教版语文必修 下册.pdf》中定位父节点「第四单元」下的小节「活动1 认识多媒介」：说明它属于哪个父节点、sectionCode 和 PDF 物理页范围。',
    [62],
    8,
    [434],
  )

  assert.equal(result.pageStart, 77)
  assert.equal(result.pageEnd, 77)
  assert.equal(result.sectionCode, '4-1')
})

test('新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰', async () => {
  const documents = [
    { id: 437, fileName: '【教材】人教版语文选择性必修 中册.pdf', knowledgeBaseId: 62 },
    { id: 999, fileName: '【教材】同库干扰教材.pdf', knowledgeBaseId: 62 },
  ]
  const sharedOutline = [{
    ...outline(4, '第四单元', '', [
      { sectionNo: '单元研习任务', sectionTitle: '单元研习任务', sectionCode: '4-3', pageNumber: 129 },
    ]),
    pageStart: 112,
    pageEnd: 130,
  }]
  const prisma: any = {
    knowledgeDocument: { findMany: async () => documents },
    knowledgeChunk: { findMany: async ({ where }: any) => where.documentId === 437 ? [{
      id: 937,
      documentId: 437,
      content: '单元研习任务',
      metadata: {
        chapterPath: '第四单元',
        sectionPath: '第四单元 / 单元研习任务 单元研习任务',
        sectionCode: '4-3',
        pageStart: 129,
        pageEnd: 130,
      },
    }] : [] },
  }
  const outlineService: any = { getOutline: async () => sharedOutline }
  const service = new RetrievalService(prisma, { embedText: async () => assert.fail('不应回退普通检索') } as any, outlineService)

  const results = await service.retrieve(
    '请在新会话中定位《【教材】人教版语文选择性必修 中册.pdf》的父节点「第四单元」下的小节「单元研习任务 单元研习任务」，并说明它的父节点、sectionCode 和 PDF 物理页范围。',
    [62],
    8,
  )

  assert.equal(results.length, 1)
  assert.equal(results[0].documentId, 437)
  assert.equal(results[0].sectionCode, '4-3')
  assert.equal(results[0].pageStart, 129)
  assert.equal(results[0].pageEnd, 130)
})

test('验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码', async () => {
  let embeddingCalls = 0
  const document = {
    id: 458,
    fileName: '【教材】七年级下册地理鲁教版（五·四学制）.pdf',
    knowledgeBaseId: 74,
  }
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [document] },
    knowledgeChunk: { findMany: async () => [{
      id: 910,
      documentId: 458,
      content: '特别行政区——香港和澳门的正文首页。',
      metadata: {
        chapterPath: '第八章 南方地区',
        sectionPath: '第八章 南方地区 / 第三节 特别行政区——香港和澳门',
        sectionCode: '8-3',
        pageStart: 69,
        pageEnd: 69,
      },
    }] },
  }
  const outlineService: any = {
    getOutline: async () => [{
      ...outline(8, '第八章', '南方地区', [
        { sectionNo: '第三节', sectionTitle: '特别行政区——香港和澳门', sectionCode: '8-3', pageNumber: 69 },
        { sectionNo: '第四节', sectionTitle: '祖国的神圣领土——台湾省', sectionCode: '8-4', pageNumber: 75 },
      ]),
      pageStart: 54,
      pageEnd: 83,
    }],
  }
  const service = new RetrievalService(prisma, {
    embedText: async () => {
      embeddingCalls++
      return [1, 0]
    },
  } as any, outlineService)
  const prompt = '请在《【教材】七年级下册地理鲁教版（五·四学制）.pdf》中定位小节“第三节 特别行政区——香港和澳门”：说明它属于哪个父节点、sectionCode 和 PDF 物理页范围。'

  assert.equal(service.isDeterministicSectionLocationRequest(prompt), true)
  const results = await service.retrieve(prompt, [74], 8, [458])

  assert.equal(embeddingCalls, 0)
  assert.deepEqual(results.map(result => ({
    chunkId: result.chunkId,
    sectionCode: result.sectionCode,
    pageStart: result.pageStart,
    pageEnd: result.pageEnd,
    retrievalKind: result.retrievalKind,
  })), [{
    chunkId: 910,
    sectionCode: '8-3',
    pageStart: 69,
    pageEnd: 74,
    retrievalKind: 'section_location',
  }])
})

test('OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位', async () => {
  let embeddingCalls = 0
  const document = {
    id: 439,
    fileName: '【教材】四年级下册数学青岛版.pdf',
    knowledgeBaseId: 62,
  }
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [document] },
    knowledgeChunk: { findMany: async () => [] },
  }
  const outlineService: any = {
    getOutline: async () => [outline(1, '一', '泰山古树', [
      { sectionNo: '1', sectionTitle: '计算器', sectionCode: '1-1', pageNumber: 7 },
    ])],
  }
  const service = new RetrievalService(prisma, {
    embedText: async () => {
      embeddingCalls++
      return [1, 0]
    },
  } as any, outlineService)

  const results = await service.retrieve(
    '在《【教材】四年级下册数学青岛版》中，“一 泰山古树”下的“1 计算器”属于哪个大章节？请回答章节编号、PDF 物理起始页，并给出可点击的教材来源。',
    [62],
    8,
    [439],
  )

  assert.equal(embeddingCalls, 0)
  assert.equal(results[0].chunkId, -439)
  assert.equal(results[0].sectionCode, '1-1')
  assert.equal(results[0].pageStart, 7)
  assert.equal(results[0].retrievalKind, 'section_location')
})

test('历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》', async () => {
  const chunks = [
    {
      id: 48202,
      documentId: 479,
      content: '《梅岭三章》是革命者在生死关头的告白，表达了对牺牲者的 缅怀，以及对革命必胜的信念。',
      metadata: {
        chapterPath: '第一单元 阅读',
        sectionPath: '第一单元 阅读 / 2* 梅岭三章 / 陈毅',
        sectionCode: '1-2',
        pageStart: 13,
        pageEnd: 13,
      },
    },
    {
      id: 48194,
      documentId: 479,
      content: '目录：2* 梅岭三章 / 陈毅；5 孔乙己 / 鲁迅。',
      metadata: {
        chapterPath: '教材前置内容',
        sectionPath: '教材前置内容',
        sectionCode: '0',
        pageStart: 4,
        pageEnd: 4,
      },
    },
    {
      id: 48257,
      documentId: 479,
      content: '词四首表达了什么，请根据教材回答。',
      metadata: {
        chapterPath: '第三单元 阅读',
        sectionPath: '第三单元 阅读 / 12 词四首',
        sectionCode: '3-4',
        pageStart: 68,
        pageEnd: 68,
      },
    },
    {
      id: 48201,
      documentId: 479,
      content: '2 梅岭三章 陈毅，原文正文。',
      metadata: {
        chapterPath: '第一单元 阅读',
        sectionPath: '第一单元 阅读 / 2* 梅岭三章 / 陈毅',
        sectionCode: '1-2',
        pageStart: 12,
        pageEnd: 12,
      },
    },
  ]
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => chunks.map(chunk => ({
        ...chunk,
        document: { fileName: '【教材】九年级下册语文人教版.pdf', knowledgeBaseId: 88 },
      })),
    },
  }
  const service = new RetrievalService(
    prisma,
    { isLexicalMode: () => true } as any,
    {} as any,
  )

  const contextualQuestion = [
    '《梅岭三章》属于第几单元、第几个小节？请给出章节编号和 PDF 物理页。',
    '追问：它表达了什么？请只根据教材回答，并告诉我出处。',
  ].join('\n')
  const results = await service.retrieve(contextualQuestion, [88], 8, [479])

  assert.deepEqual(results.map(result => result.sectionCode), ['1-2', '1-2'])
  assert.deepEqual(results.map(result => result.pageStart), [13, 12])
  assert.doesNotMatch(results.map(result => result.content).join('\n'), /孔乙己|词四首/)
})

test('章节目录问题不依赖语义索引，正文问题仍需要索引', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)
  const outlineQuestions = [
    '这本书一共有多少章？请完整列出每章和所有小节。',
    '罗列八年级上册章节内容',
    '六年级上册章节内容',
    '请罗列六年级下册全部单元和课文',
  ]
  for (const question of outlineQuestions) {
    assert.equal(service.requiresSemanticIndex(question), false, question)
    assert.equal(service.isDeterministicOutlineRequest(question), true, question)
  }
  assert.equal(service.requiresSemanticIndex('《梅岭三章》表达了什么？'), true)
  assert.equal(service.isDeterministicOutlineRequest('第八章有几个小章节'), true)
  assert.equal(service.isDeterministicOutlineRequest('第八章讲了什么'), false)
  assert.equal((service as any).isFormalSectionNo('第一节'), true)
  assert.equal((service as any).isFormalSectionNo('4*'), true)
  assert.equal((service as any).isFormalSectionNo('A'), true)
  assert.equal((service as any).isFormalSectionNo('B'), true)
  assert.equal((service as any).isFormalSectionNo('OTY'), true)
  assert.equal((service as any).isFormalSectionNo('SELF'), true)
  assert.equal((service as any).isFormalSectionNo('【学习与探究】'), false)
})

test('客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding', async () => {
  const document: MockDocument = {
    id: 467,
    fileName: '【教材】八年级上册数学鲁教版（五·四学制）(OCR).pdf',
    outline: [
      outline(1, '第一章', '因式分解', [{ sectionNo: '1', sectionTitle: '因式分解' }]),
      outline(2, '第二章', '分式与分式方程', [{ sectionNo: '1', sectionTitle: '认识分式' }]),
      outline(3, '第三章', '数据分析', [{ sectionNo: '1', sectionTitle: '平均数' }]),
      outline(4, '第四章', '图形的平移与旋转', [{ sectionNo: '1', sectionTitle: '图形的平移' }]),
      outline(5, '第五章', '四边形', [{ sectionNo: '1', sectionTitle: '平行四边形的性质' }]),
      outline(6, '综合与实践', '', [{ sectionNo: '1', sectionTitle: '美丽的镶嵌图案' }]),
      outline(7, '总复习题', ''),
    ],
  }
  const harness = createHarness([document])
  const content = resultContent(await harness.service.retrieve(
    '罗列八年级上册章节内容',
    [80],
    8,
    [467],
  ))
  const expectedHeadings = [
    '第一章 因式分解',
    '第二章 分式与分式方程',
    '第三章 数据分析',
    '第四章 图形的平移与旋转',
    '第五章 四边形',
    '综合与实践',
    '总复习题',
  ]

  for (const heading of expectedHeadings) assert.match(content, new RegExp(heading))
  assert.deepEqual(
    expectedHeadings.map(heading => content.indexOf(heading)),
    [...expectedHeadings.map(heading => content.indexOf(heading))].sort((a, b) => a - b),
  )
  assert.equal(harness.embeddingCalls(), 0)
})

test('跨单元重复章号按完整层级计为 4 章、单元去重为 2 个', async () => {
  const document: MockDocument = {
    id: 385,
    fileName: '【教材】七年级上册生物鲁教版（五·四学制）.pdf',
    outline: [
      outline(1, '第四单元 / 第一章', '生物与环境 / 生态系统', [
        { sectionNo: '第一节', sectionTitle: '生物与环境的相互作用', sectionCode: '4-1-1', pageNumber: 8 },
        { sectionNo: '第二节', sectionTitle: '生态系统的结构和功能', sectionCode: '4-1-2', pageNumber: 16 },
      ]),
      outline(2, '第四单元 / 第二章', '生物与环境 / 生态安全'),
      outline(3, '第五单元 / 第一章', '植物的生活 / 绿色开花植物的生命周期'),
      outline(4, '第五单元 / 第二章', '植物的生活 / 植物体内的物质与能量变化'),
    ],
  }
  const harness = createHarness([document])

  const results = await harness.service.retrieve(
    '这本书一共有多少个单元和章节？请完整列出每个单元、章和所有小节。',
    [48],
    8,
    [385],
  )

  assert.match(resultContent(results), /分层统计：正式章 4 个；正式单元 2 个/)

  const firstChapter = await harness.service.retrieve(
    '请按《【教材】七年级上册生物鲁教版（五·四学制）.pdf》的教材顺序完整列出父节点“第四单元 / 第一章 生物与环境 / 生态系统”及其全部目录项。',
    [48],
    8,
    [385],
  )
  const firstChapterContent = resultContent(firstChapter)
  assert.match(firstChapterContent, /第四单元 \/ 第一章 生物与环境 \/ 生态系统/)
  assert.match(firstChapterContent, /4-1-1 生物与环境的相互作用/)
  assert.doesNotMatch(firstChapterContent, /第四单元 \/ 第二章/)
})

test('小学数学裸序号根节点计为正式单元，补充栏目不误计', async () => {
  const document: MockDocument = {
    id: 439,
    fileName: '【教材】四年级数学·青岛版（上下册）.pdf',
    outline: [
      outline(1, '一', '泰山古树', [{ sectionNo: '1', sectionTitle: '计算器' }]),
      outline(2, '二', '节能减排', [{ sectionNo: '1', sectionTitle: '用字母表示数' }]),
      outline(3, '三', '快乐农场', [{ sectionNo: '1', sectionTitle: '运算律' }]),
      outline(4, '四', '巧手小工匠', [{ sectionNo: '1', sectionTitle: '认识多边形' }]),
      outline(5, '图形的密铺', ''),
      outline(6, '五', '动物世界', [{ sectionNo: '1', sectionTitle: '小数的意义和性质' }]),
      outline(7, '六', '趣味拼搭', [{ sectionNo: '1', sectionTitle: '观察物体' }]),
      outline(8, '七', '奇异的克隆牛', [{ sectionNo: '1', sectionTitle: '小数加减法' }]),
      outline(9, '智慧广场', ''),
      outline(10, '八', '我锻炼我健康', [{ sectionNo: '1', sectionTitle: '平均数' }]),
      outline(11, '消费知多少', ''),
      outline(12, '总复习', ''),
    ],
  }
  const harness = createHarness([document])

  const results = await harness.service.retrieve(
    '四年级下册数学这本教材一共有多少个大章节？请按教材顺序完整列出所有大章节，不要省略。',
    [66],
    8,
    [439],
  )
  const content = resultContent(results)

  assert.match(content, /结构统计：正式章\/单元 8 个；全部根级目录项 12 个/)
  assert.match(content, /分层统计：正式章 0 个；正式单元 8 个/)
  assert.ok(content.indexOf('\n一 泰山古树') < content.indexOf('\n总复习'))
  assert.equal(harness.embeddingCalls(), 0)
})

test('引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录', async () => {
  const document: MockDocument = {
    id: 439,
    fileName: '【教材】四年级下册数学青岛版.pdf',
    outline: [
      outline(1, '一', '泰山古树', [{ sectionNo: '1', sectionTitle: '计算器' }]),
      outline(2, '四', '巧手小工匠', [{ sectionNo: '1', sectionTitle: '认识多边形', sectionCode: '4-1' }]),
      outline(3, '总复习', ''),
    ],
  }
  const harness = createHarness([document])

  const bareUnit = resultContent(await harness.service.retrieve(
    '请按教材顺序完整列出父节点“四 巧手小工匠”及其全部目录项。',
    [fixtureKnowledgeBaseId],
    8,
    [439],
  ))
  const supplement = resultContent(await harness.service.retrieve(
    '请按教材顺序完整列出父节点“总复习”及其全部目录项。',
    [fixtureKnowledgeBaseId],
    8,
    [439],
  ))

  assert.match(bareUnit, /四 巧手小工匠/)
  assert.match(bareUnit, /4-1 认识多边形/)
  assert.doesNotMatch(bareUnit, /一 泰山古树|总复习/)
  assert.match(supplement, /总复习/)
  assert.doesNotMatch(supplement, /一 泰山古树|四 巧手小工匠/)
  assert.equal(harness.embeddingCalls(), 0)
})

test('六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding', async () => {
  const item = fixtureCase('grade6_math_toc_and_chapter8')
  const upper: MockDocument = {
    id: 449,
    fileName: '【教材】六年级上册数学北师大版.pdf',
    outline: [
      outline(1, '第一章', '丰富的图形世界'),
      outline(2, '第二章', '有理数及其运算'),
      outline(3, '第三章', '整式及其加减'),
      outline(4, '第四章', '数据的收集与整理'),
      outline(5, '第五章', '基本平面图形'),
    ],
  }
  const lower: MockDocument = {
    id: 450,
    fileName: '【教材】六年级下册数学北师大版.pdf',
    outline: [
      outline(6, '第六章', '一元一次方程'),
      outline(7, '第七章', '相交线与平行线'),
      outline(8, '第八章', '整式的乘除', [
        { sectionNo: '1', sectionTitle: '幂的乘除' },
        { sectionNo: '2', sectionTitle: '整式的乘法' },
        { sectionNo: '3', sectionTitle: '乘法公式' },
        { sectionNo: '4', sectionTitle: '整式的除法' },
        { sectionNo: '回顾', sectionTitle: '回顾与思考' },
        { sectionNo: '复习题', sectionTitle: '复习题' },
      ]),
      outline(9, '第九章', '变量之间的关系'),
    ],
  }
  const harness = createHarness([upper, lower])

  const initial = await harness.service.retrieve(item.questions[0], [fixtureKnowledgeBaseId], 8, [449, 450])
  assert.equal(initial[0].chunkId, 0, '首轮显式目录问法是本回归的已知正常基线')

  const concrete = await harness.service.retrieve(item.questions[1], [fixtureKnowledgeBaseId], 8, [449, 450])
  const count = await harness.service.retrieve(item.questions[2], [fixtureKnowledgeBaseId], 8, [449, 450])
  const list = await harness.service.retrieve(item.questions[3], [fixtureKnowledgeBaseId], 8, [449, 450])
  const countContent = resultContent(count)
  const countSections = sectionLines(countContent, '第八章')
  const listSections = sectionLines(resultContent(list), '第八章')

  assert.match(countContent, /\[第八章统计\] 编号课\/正式小节 4 个；全部目录项 6 个/)

  assert.deepEqual({
    embeddingCalls: harness.embeddingCalls(),
    concreteChapterCount: chapterLabels(resultContent(concrete)).length,
    concreteDocumentIds: concrete.map(result => result.documentId),
    countDocumentIds: count.map(result => result.documentId),
    formalSectionCount: countSections.filter(line => /^[1-4]\s/.test(line)).length,
    allOutlineItemCount: countSections.length,
    listDocumentIds: list.map(result => result.documentId),
    chapterEightSections: listSections,
  }, {
    embeddingCalls: 0,
    concreteChapterCount: 9,
    concreteDocumentIds: [449, 450],
    countDocumentIds: [450],
    formalSectionCount: 4,
    allOutlineItemCount: 6,
    listDocumentIds: [450],
    chapterEightSections: [
      '1 幂的乘除',
      '2 整式的乘法',
      '3 乘法公式',
      '4 整式的除法',
      '回顾 回顾与思考',
      '复习题 复习题',
    ],
  })
})

test('四年级语文：单元追问返回指定单元全部目录且不进入 embedding', async () => {
  const item = fixtureCase('grade4_chinese_complete_toc')
  const firstUnit: MockSection[] = [
    { sectionNo: '1', sectionTitle: '观潮' },
    { sectionNo: '2', sectionTitle: '走月亮' },
    { sectionNo: '3*', sectionTitle: '现代诗二首' },
    { sectionNo: '4*', sectionTitle: '繁星' },
    { sectionNo: '口语交际', sectionTitle: '我们与环境' },
    { sectionNo: '习作', sectionTitle: '推荐一个好地方' },
    { sectionNo: '语文园地', sectionTitle: '语文园地' },
  ]
  const eighthUnit: MockSection[] = [
    { sectionNo: '25', sectionTitle: '王戎不取道旁李' },
    { sectionNo: '26', sectionTitle: '西门豹治邺' },
    { sectionNo: '27*', sectionTitle: '故事二则' },
    { sectionNo: '口语交际', sectionTitle: '讲历史人物故事' },
    { sectionNo: '习作', sectionTitle: '我的心儿怦怦跳' },
    { sectionNo: '语文园地', sectionTitle: '语文园地' },
  ]
  const document: MockDocument = {
    id: item.documentId!,
    fileName: '【教材】四年级上册语文人教部编版.pdf',
    outline: Array.from({ length: 8 }, (_, index) => outline(
      index + 1,
      `第${['一', '二', '三', '四', '五', '六', '七', '八'][index]}单元`,
      '',
      index === 0 ? firstUnit : index === 7 ? eighthUnit : [],
    )),
  }
  const harness = createHarness([document])

  const initial = await harness.service.retrieve(item.questions[0], [item.kbId], 8, [document.id])
  assert.equal(initial[0].chunkId, 0, '首轮显式目录问法是本回归的已知正常基线')

  const first = await harness.service.retrieve(item.questions[1], [item.kbId], 8, [document.id])
  const last = await harness.service.retrieve(item.questions[3], [item.kbId], 8, [document.id])

  assert.deepEqual({
    embeddingCalls: harness.embeddingCalls(),
    firstDocumentIds: first.map(result => result.documentId),
    firstUnitSections: sectionLines(resultContent(first), '第一单元'),
    lastDocumentIds: last.map(result => result.documentId),
    eighthUnitSections: sectionLines(resultContent(last), '第八单元'),
  }, {
    embeddingCalls: 0,
    firstDocumentIds: [441],
    firstUnitSections: firstUnit.map(section => `${section.sectionNo} ${section.sectionTitle}`),
    lastDocumentIds: [441],
    eighthUnitSections: eighthUnit.map(section => `${section.sectionNo} ${section.sectionTitle}`),
  })
})
