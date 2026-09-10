import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  OutlineEntry,
  OutlineService,
  OutlineValidationError,
} from '../src/outline/outline.service'

function validEntries(): OutlineEntry[] {
  return [
    {
      chapterNo: 101,
      chapterLabel: '第一单元',
      chapterTitle: '',
      pageStart: 6,
      pageEnd: 19,
      sourceText: '第一单元 1 祖国啊，我亲爱的祖国 9 2 梅岭三章 12',
      confidence: 'high',
      sections: [
        { sectionNo: '1', sectionTitle: '祖国啊，我亲爱的祖国', pageNumber: 9 },
        { sectionNo: '2', sectionTitle: '梅岭三章', pageNumber: 12 },
      ],
    },
    {
      chapterNo: 102,
      chapterLabel: '第二单元',
      chapterTitle: '',
      pageStart: 20,
      pageEnd: 35,
      sourceText: '第二单元 5 孔乙己 20 6 变色龙 25',
      confidence: 'high',
      sections: [
        { sectionNo: '5', sectionTitle: '孔乙己', pageNumber: 20 },
        { sectionNo: '6', sectionTitle: '变色龙', pageNumber: 25 },
      ],
    },
  ]
}

test('候选目录缺页码、重复小节或页序倒退时拒绝激活', () => {
  const service = new OutlineService({} as any)
  const entries = validEntries()
  entries[0].sections[0].pageNumber = undefined
  entries[0].sections[1].sectionNo = '1'
  entries[1].pageStart = 18

  const result = service.validateOutlineCandidate(entries, 40)

  assert.equal(result.ok, false)
  assert.deepEqual(
    new Set(result.issues.map(issue => issue.code)),
    new Set([
      'SECTION_PAGE_MISSING',
      'SECTION_NUMBER_DUPLICATE',
      'OUTLINE_PAGE_OVERLAP',
    ]),
  )
})

test('同一 PDF 页上的多个附录项按顺序入库，不误报重叠', () => {
  const service = new OutlineService({} as any)
  const entries: OutlineEntry[] = [
    {
      chapterNo: 1, chapterLabel: '附录', chapterTitle: '配方一',
      pageStart: 126, pageEnd: 126, sourceText: '附录 配方一', confidence: 'high', sections: [],
    },
    {
      chapterNo: 2, chapterLabel: '附录', chapterTitle: '配方二',
      pageStart: 126, pageEnd: 130, sourceText: '附录 配方二', confidence: 'high', sections: [],
    },
  ]

  const result = service.validateOutlineCandidate(entries, 130)

  assert.equal(result.ok, true)
  assert.ok(result.issues.every(issue => issue.code !== 'OUTLINE_PAGE_OVERLAP'))
})

test('dry-run 在写库前拒绝超过数据库列长度的目录字段', () => {
  const service = new OutlineService({} as any)
  const entries = validEntries()
  entries[0].sections[0].sectionTitle = 'A'.repeat(201)
  entries[0].sections[1].sectionNo = 'LESSON-' + '1'.repeat(14)

  const result = service.validateOutlineCandidate(entries, 40)

  assert.equal(result.ok, false)
  assert.deepEqual(
    new Set(result.issues.map(issue => issue.code)),
    new Set([
      'SECTION_TITLE_TOO_LONG',
      'SECTION_NUMBER_TOO_LONG',
    ]),
  )
})

test('空候选目录必须拒绝，不能被误判为 dry-run 通过', async () => {
  let transactionCalls = 0
  const prisma = {
    knowledgeDocument: {
      findUnique: async () => ({ totalPages: 40, fileHash: 'test-hash' }),
    },
    $transaction: async () => {
      transactionCalls += 1
    },
  }
  const service = new OutlineService(prisma as any)

  await assert.rejects(
    service.saveOutline(400, [], { dryRun: true }),
    (error: unknown) => error instanceof OutlineValidationError
      && error.issues.some(issue => issue.code === 'OUTLINE_CANDIDATE_EMPTY'),
  )
  assert.equal(transactionCalls, 0)
})

test('合法的 2/3 章短册不设固定最少章数，完整性由金标准决定', () => {
  const service = new OutlineService({} as any)
  const result = service.validateOutlineCandidate(validEntries(), 40, {
    requireCompleteTextbook: true,
  })

  assert.equal(result.ok, true)
  assert.ok(result.issues.every(issue => issue.code !== 'TEXTBOOK_OUTLINE_COUNT_INCOMPLETE'))
})

test('单元制教材的课文编号断号或重复标题时拒绝激活', () => {
  const service = new OutlineService({} as any)
  const entries: OutlineEntry[] = [
    { chapterNo: 101, chapterLabel: '第一单元', chapterTitle: '', pageStart: 5, pageEnd: 14, sourceText: '第一单元', confidence: 'high', sections: [
      { sectionNo: '1', sectionTitle: '春', pageNumber: 6 },
      { sectionNo: '2', sectionTitle: '济南的冬天', pageNumber: 10 },
    ] },
    { chapterNo: 102, chapterLabel: '第二单元', chapterTitle: '', pageStart: 15, pageEnd: 24, sourceText: '第二单元', confidence: 'high', sections: [
      { sectionNo: '3', sectionTitle: '雨的四季', pageNumber: 16 },
      { sectionNo: '5', sectionTitle: '散步', pageNumber: 20 },
    ] },
    { chapterNo: 103, chapterLabel: '第三单元', chapterTitle: '', pageStart: 25, pageEnd: 34, sourceText: '第三单元', confidence: 'high', sections: [
      { sectionNo: '6', sectionTitle: '散步', pageNumber: 26 },
    ] },
    { chapterNo: 104, chapterLabel: '第四单元', chapterTitle: '', pageStart: 35, pageEnd: 40, sourceText: '第四单元', confidence: 'high', sections: [
      { sectionNo: '7', sectionTitle: '世说新语', pageNumber: 36 },
    ] },
  ]

  const result = service.validateOutlineCandidate(entries, 40, {
    requireCompleteTextbook: true,
  })

  assert.equal(result.ok, false)
  assert.ok(result.issues.some(issue => issue.code === 'TEXTBOOK_LESSON_NUMBER_GAP'))
  assert.ok(result.issues.some(issue => issue.code === 'TEXTBOOK_LESSON_TITLE_DUPLICATE'))
})

test('不合格候选不会删除或替换现有目录', async () => {
  let transactionCalls = 0
  const prisma = {
    knowledgeDocument: {
      findUnique: async () => ({ totalPages: 40, fileHash: 'a'.repeat(64) }),
    },
    knowledgeChunk: {
      findMany: async () => [],
    },
    $transaction: async () => {
      transactionCalls += 1
    },
  }
  const service = new OutlineService(prisma as any)
  const entries = validEntries()
  entries[0].sections[0].pageNumber = undefined

  await assert.rejects(
    service.saveOutline(479, entries),
    (error: unknown) => error instanceof OutlineValidationError
      && error.issues.some(issue => issue.code === 'SECTION_PAGE_MISSING'),
  )
  assert.equal(transactionCalls, 0)
})

test('合格候选在同一事务内按目录原顺序替换章节与小节', async () => {
  const calls: Array<{ operation: string; data?: any }> = []
  let nextOutlineId = 900
  const transactionClient = {
    documentOutline: {
      deleteMany: async (args: any) => calls.push({ operation: 'deleteMany', data: args }),
      create: async (args: any) => {
        calls.push({ operation: 'createOutline', data: args.data })
        return { id: nextOutlineId++ }
      },
    },
    documentSection: {
      createMany: async (args: any) => calls.push({ operation: 'createSections', data: args.data }),
    },
  }
  const prisma = {
    knowledgeDocument: {
      findUnique: async () => ({ totalPages: 40, fileHash: 'a'.repeat(64) }),
    },
    knowledgeChunk: {
      findMany: async () => [],
    },
    documentOutline: {
      deleteMany: async () => assert.fail('不能在事务外删除目录'),
      create: async () => assert.fail('不能在事务外创建目录'),
    },
    documentSection: {
      createMany: async () => assert.fail('不能在事务外创建小节'),
    },
    $transaction: async (callback: (tx: any) => Promise<void>) => callback(transactionClient),
  }
  const service = new OutlineService(prisma as any)

  await service.saveOutline(479, validEntries())

  assert.deepEqual(calls.map(call => call.operation), [
    'deleteMany',
    'createOutline',
    'createSections',
    'createOutline',
    'createSections',
  ])
  assert.deepEqual(
    calls.filter(call => call.operation === 'createOutline').map(call => [
      call.data.chapterLabel,
      call.data.sortOrder,
    ]),
    [['第一单元', 0], ['第二单元', 1]],
  )
  assert.deepEqual(
    calls.filter(call => call.operation === 'createSections').map(call =>
      call.data.map((section: any) => [section.sectionNo, section.sortOrder])),
    [
      [['1', 0], ['2', 1]],
      [['5', 0], ['6', 1]],
    ],
  )
})
