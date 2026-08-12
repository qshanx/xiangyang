import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  GoldenOutlineEntry,
  validateOutlineAgainstGolden,
} from '../src/outline/golden-outline-validation'

function goldenBook(): GoldenOutlineEntry[] {
  return [
    {
      chapterLabel: '第一单元',
      chapterTitle: '阅读',
      pageStart: 8,
      pageEnd: 23,
      sections: [
        {
          sectionNo: '1',
          sectionTitle: '祖国啊，我亲爱的祖国',
          sectionCode: '1-1',
          pageNumber: 9,
        },
        {
          sectionNo: '2*',
          sectionTitle: '梅岭三章',
          sectionCode: '1-2',
          pageNumber: 12,
        },
        {
          sectionNo: '写作',
          sectionTitle: '学习扩写',
          sectionCode: '1-3',
          pageNumber: 22,
        },
      ],
    },
    {
      chapterLabel: '第二单元',
      chapterTitle: '阅读',
      pageStart: 24,
      pageEnd: 53,
      sections: [
        {
          sectionNo: '5',
          sectionTitle: '孔乙己',
          sectionCode: '2-1',
          pageNumber: 25,
        },
        {
          sectionNo: '6',
          sectionTitle: '变色龙',
          sectionCode: '2-2',
          pageNumber: 30,
        },
      ],
    },
    {
      chapterLabel: '第三单元',
      chapterTitle: '诗词曲',
      pageStart: 54,
      pageEnd: 80,
      sections: [
        {
          sectionNo: '9',
          sectionTitle: '鱼我所欲也',
          sectionCode: '3-1',
          pageNumber: 55,
        },
      ],
    },
  ]
}

function clone<T>(value: T): T {
  return structuredClone(value)
}

test('候选与金标准父子节点、顺序、section code 和物理页全部一致时通过', () => {
  const golden = goldenBook()

  const result = validateOutlineAgainstGolden(clone(golden), golden)

  assert.deepEqual(result, { ok: true, issues: [] })
})

test('候选缺少后半册时用稳定父节点数量错误拒绝', () => {
  const golden = goldenBook()
  const candidate = golden.slice(0, 2)

  const result = validateOutlineAgainstGolden(candidate, golden)

  assert.equal(result.ok, false)
  assert.deepEqual(result.issues.map(issue => issue.code), [
    'GOLDEN_PARENT_COUNT_MISMATCH',
  ])
})

test('只识别到写作项时不能代替金标准中的完整课文列表', () => {
  const golden = goldenBook()
  const candidate = clone(golden)
  candidate[0].sections = [candidate[0].sections[2]]

  const result = validateOutlineAgainstGolden(candidate, golden)
  const codes = new Set(result.issues.map(issue => issue.code))

  assert.equal(result.ok, false)
  assert.ok(codes.has('GOLDEN_SECTION_COUNT_MISMATCH'))
  assert.ok(codes.has('GOLDEN_SECTION_NUMBER_MISMATCH'))
  assert.ok(codes.has('GOLDEN_SECTION_TITLE_MISMATCH'))
  assert.ok(codes.has('GOLDEN_SECTION_CODE_MISMATCH'))
  assert.ok(codes.has('GOLDEN_SECTION_PAGE_MISMATCH'))
})

test('金标准本身只有写作项时候选可以严格通过', () => {
  const golden: GoldenOutlineEntry[] = [{
    chapterLabel: '写作专题',
    chapterTitle: '议论文写作',
    pageStart: 1,
    pageEnd: 18,
    sections: [{
      sectionNo: '写作',
      sectionTitle: '审题立意',
      sectionCode: '1-1',
      pageNumber: 2,
    }],
  }]

  assert.equal(validateOutlineAgainstGolden(clone(golden), golden).ok, true)
})

test('2/3 章合法短册由金标准决定，不设固定最少章数', () => {
  const threeChapterBook = goldenBook()
  const twoChapterBook = threeChapterBook.slice(0, 2)

  assert.equal(validateOutlineAgainstGolden(clone(twoChapterBook), twoChapterBook).ok, true)
  assert.equal(validateOutlineAgainstGolden(clone(threeChapterBook), threeChapterBook).ok, true)
})

test('父节点和子节点乱序返回独立稳定的顺序错误', () => {
  const golden = goldenBook()
  const candidate = clone(golden)
  candidate.reverse()
  candidate[2].sections.reverse()

  const result = validateOutlineAgainstGolden(candidate, golden)

  assert.deepEqual(result.issues.map(issue => issue.code), [
    'GOLDEN_PARENT_ORDER_MISMATCH',
    'GOLDEN_SECTION_ORDER_MISMATCH',
  ])
})

test('标题、section code 或物理页任一不同都返回可机器识别的稳定错误码', () => {
  const golden = goldenBook()
  const candidate = clone(golden)
  candidate[0].chapterLabel = '第1单元'
  candidate[0].chapterTitle = '诗歌阅读'
  candidate[0].pageStart = 7
  candidate[0].pageEnd = 22
  candidate[0].sections[0].sectionNo = '01'
  candidate[0].sections[0].sectionTitle = '祖国啊'
  candidate[0].sections[0].sectionCode = '1-0'
  candidate[0].sections[0].pageNumber = 10

  const result = validateOutlineAgainstGolden(candidate, golden)

  assert.deepEqual(result.issues.map(issue => issue.code), [
    'GOLDEN_PARENT_LABEL_MISMATCH',
    'GOLDEN_PARENT_TITLE_MISMATCH',
    'GOLDEN_PARENT_PAGE_START_MISMATCH',
    'GOLDEN_PARENT_PAGE_END_MISMATCH',
    'GOLDEN_SECTION_NUMBER_MISMATCH',
    'GOLDEN_SECTION_TITLE_MISMATCH',
    'GOLDEN_SECTION_CODE_MISMATCH',
    'GOLDEN_SECTION_PAGE_MISMATCH',
  ])
})
