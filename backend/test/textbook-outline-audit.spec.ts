import * as assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'

const {
  auditDocuments,
  formatJsonReport,
  formatTableReport,
} = require('../scripts/textbook-outline-audit')

const healthyDocument = {
  id: 10,
  knowledgeBaseId: 2,
  fileName: '【教材】七年级英语.pdf',
  fileHash: 'same-book',
  totalPages: 140,
  parsedPageCount: 138,
  firstParsedPage: 1,
  lastParsedPage: 140,
  totalChunks: 138,
  embeddingCount: 138,
  outlines: [
    {
      chapterNo: 1,
      chapterLabel: 'Unit 1',
      chapterTitle: 'Same or Different?',
      sourceText: 'Unit 1 Same or Different?',
      pageStart: 5,
      pageEnd: 22,
      sortOrder: 0,
      sections: [
        { sectionNo: 'A', sectionTitle: 'Section A', bodyAnchor: 'Section A', pageNumber: 5, sortOrder: 0 },
        { sectionNo: 'B', sectionTitle: 'Section B', bodyAnchor: 'Section B', pageNumber: 14, sortOrder: 1 },
      ],
    },
    {
      chapterNo: 2,
      chapterLabel: 'Unit 2',
      chapterTitle: 'Amazing Plants and Animals',
      sourceText: 'Unit 2 Amazing Plants and Animals',
      pageStart: 23,
      pageEnd: 40,
      sortOrder: 1,
      sections: [
        { sectionNo: 'A', sectionTitle: 'Section A', bodyAnchor: 'Section A', pageNumber: 23, sortOrder: 0 },
      ],
    },
  ],
}

test('完整且页码合法的教材目录通过上线前审计', () => {
  const report = auditDocuments([healthyDocument])

  assert.equal(report.ok, true)
  assert.equal(report.issueCount, 0)
  assert.equal(report.documentCount, 1)
})

test('审计能一次检出缺 Unit、非法页码、噪声标题和缺小节', () => {
  const report = auditDocuments([
    {
      id: 20,
      knowledgeBaseId: 3,
      fileName: '【教材】九年级英语.pdf',
      fileHash: 'broken-book',
      totalPages: 120,
      outlines: [
        {
          chapterNo: 1,
          chapterLabel: 'Unit 1',
          chapterTitle: 'K',
          pageStart: 12,
          pageEnd: 8,
          sortOrder: 0,
          sections: [],
        },
        {
          chapterNo: 3,
          chapterLabel: 'Unit 3',
          chapterTitle: '/əˈbaʊt/',
          pageStart: 121,
          pageEnd: null,
          sortOrder: 1,
          sections: [
            {
              sectionNo: 'A',
              sectionTitle: '这是从正文中被误判为目录的一个很长的句子，它不应该作为教材章节标题出现在目录里。',
              pageNumber: 0,
              sortOrder: 0,
            },
            { sectionNo: 'B', sectionTitle: 'Section B', pageNumber: null, sortOrder: 1 },
          ],
        },
      ],
    },
  ])

  assert.equal(report.ok, false)
  assert.deepEqual(
    new Set(report.issues.map((issue: any) => issue.code)),
    new Set([
      'UNIT_SEQUENCE_GAP',
      'OUTLINE_PAGE_ORDER_INVALID',
      'OUTLINE_PAGE_OUT_OF_RANGE',
      'OUTLINE_PAGE_MISSING',
      'OUTLINE_TITLE_SUSPICIOUS',
      'SECTION_TITLE_SUSPICIOUS',
      'SECTION_PAGE_OUT_OF_RANGE',
      'SECTION_PAGE_MISSING',
      'OUTLINE_SECTIONS_MISSING',
    ]),
  )
})

test('中文空格 OCR 单元标签也能检出缺号', () => {
  const report = auditDocuments([{
    ...healthyDocument,
    fileHash: 'chinese-book',
    outlines: [
      { ...healthyDocument.outlines[0], chapterLabel: '第 一 单 元' },
      { ...healthyDocument.outlines[1], chapterLabel: '第 三 单 元', chapterNo: 3 },
    ],
  }])

  const issue = report.issues.find((item: any) => item.code === 'UNIT_SEQUENCE_GAP')
  assert.deepEqual(issue.missingUnitNumbers, [2])
})

test('命令行对失败审计输出 JSON 并返回非零退出码', () => {
  const directory = mkdtempSync(join(tmpdir(), 'outline-audit-'))
  const fixturePath = join(directory, 'broken.json')
  writeFileSync(fixturePath, JSON.stringify({
    documents: [{ ...healthyDocument, outlines: [healthyDocument.outlines[1]] }],
  }))

  try {
    const result = spawnSync(
      process.execPath,
      ['scripts/textbook-outline-audit.js', '--input', fixturePath, '--format', 'json'],
      { cwd: join(__dirname, '..'), encoding: 'utf8' },
    )
    const report = JSON.parse(result.stdout)

    assert.equal(result.status, 1)
    assert.equal(report.ok, false)
    assert.equal(report.ok, false)
    assert.ok(report.issues.some((item: any) => item.code === 'OUTLINE_SORT_ORDER_NOT_CONTIGUOUS'))
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('审计能检出相同 hash 文档的目录结构不一致', () => {
  const duplicate = structuredClone(healthyDocument)
  duplicate.id = 11
  duplicate.fileName = '【教材】七年级英语-副本.pdf'
  duplicate.outlines[1].chapterTitle = 'Wrong title'

  const report = auditDocuments([healthyDocument, duplicate])

  assert.equal(report.ok, false)
  const issue = report.issues.find((item: any) => item.code === 'DUPLICATE_HASH_STRUCTURE_MISMATCH')
  assert.ok(issue)
  assert.deepEqual(issue.documentIds, [10, 11])
})

test('相同 hash 文档的小节目录原序不同时不得被 sectionNo 排序掩盖', () => {
  const reordered = structuredClone(healthyDocument)
  reordered.id = 12
  reordered.fileName = '【教材】七年级英语-目录乱序.pdf'
  reordered.outlines[0].sections = [
    { sectionNo: 'B', sectionTitle: 'Section B', bodyAnchor: 'Section B', pageNumber: 14, sortOrder: 0 },
    { sectionNo: 'A', sectionTitle: 'Section A', bodyAnchor: 'Section A', pageNumber: 5, sortOrder: 1 },
  ]

  const report = auditDocuments([healthyDocument, reordered])

  assert.ok(report.issues.some((item: any) => item.code === 'DUPLICATE_HASH_STRUCTURE_MISMATCH'))
})

test('章和节的 sortOrder 重复或不连续时阻断上线', () => {
  const brokenOrder = structuredClone(healthyDocument)
  brokenOrder.fileHash = 'broken-sort-order'
  brokenOrder.outlines[1].sortOrder = 0
  brokenOrder.outlines[0].sections[1].sortOrder = 0

  const report = auditDocuments([brokenOrder])
  const codes = new Set(report.issues.map((item: any) => item.code))

  assert.equal(report.ok, false)
  assert.ok(codes.has('OUTLINE_SORT_ORDER_DUPLICATE'))
  assert.ok(codes.has('OUTLINE_SORT_ORDER_NOT_CONTIGUOUS'))
  assert.ok(codes.has('SECTION_SORT_ORDER_DUPLICATE'))
  assert.ok(codes.has('SECTION_SORT_ORDER_NOT_CONTIGUOUS'))
})

test('章节正文锚点或物理页证据缺失时阻断上线', () => {
  const missingEvidence: any = structuredClone(healthyDocument)
  missingEvidence.fileHash = 'missing-evidence'
  missingEvidence.outlines[1].sourceText = ''
  missingEvidence.outlines[1].pageStart = null
  delete missingEvidence.outlines[0].sections[1].bodyAnchor
  missingEvidence.outlines[0].sections[1].pageNumber = null

  const report = auditDocuments([missingEvidence])
  const codes = new Set(report.issues.map((item: any) => item.code))

  assert.equal(report.ok, false)
  assert.ok(codes.has('OUTLINE_BODY_ANCHOR_MISSING'))
  assert.ok(codes.has('OUTLINE_PAGE_MISSING'))
  assert.ok(codes.has('SECTION_BODY_ANCHOR_MISSING'))
  assert.ok(codes.has('SECTION_PAGE_MISSING'))
})

test('输入 chunks 时正文 chunk 必须同时绑定 chapterPath 和 sectionPath', () => {
  const withChunks: any = structuredClone(healthyDocument)
  withChunks.fileHash = 'chunk-paths'
  withChunks.chunks = [
    {
      chunkIndex: 0,
      metadata: {
        contentType: 'body',
        chapterPath: 'Unit 1',
        sectionPath: 'Unit 1 / Section A',
      },
    },
    {
      chunkIndex: 1,
      metadata: { contentType: 'body', chapterPath: 'Unit 1' },
    },
    {
      chunkIndex: 2,
      metadata: { contentType: 'toc' },
    },
  ]

  const report = auditDocuments([withChunks])
  const pathIssues = report.issues.filter((item: any) => item.code === 'CHUNK_STRUCTURE_PATH_MISSING')

  assert.equal(report.ok, false)
  assert.equal(pathIssues.length, 1)
  assert.equal(pathIssues[0].chunkIndex, 1)
  assert.deepEqual(pathIssues[0].missingFields, ['sectionPath'])
})

test('附录、词汇索引、总复习题等目录叶子项可以没有 sections', () => {
  const report = auditDocuments([{
    ...healthyDocument,
    fileHash: 'special-leaf',
    outlines: [
      {
        chapterNo: 99,
        chapterLabel: '总复习题',
        chapterTitle: '',
        sourceText: '总复习题',
        pageStart: 120,
        pageEnd: 130,
        sortOrder: 0,
        sections: [],
      },
      {
        chapterNo: 100,
        chapterLabel: '附录',
        chapterTitle: '词汇表',
        sourceText: '附录 词汇表',
        pageStart: 131,
        pageEnd: 140,
        sortOrder: 1,
        sections: [],
      },
    ],
  }])

  assert.equal(report.ok, true, JSON.stringify(report.issues))
})

test('审计结果可输出 JSON 和表格摘要', () => {
  const report = auditDocuments([
    {
      ...healthyDocument,
      outlines: healthyDocument.outlines.filter((item) => item.chapterNo === 2),
    },
  ])

  const json = JSON.parse(formatJsonReport(report))
  const table = formatTableReport(report)

  assert.equal(json.ok, false)
  assert.match(table, /OUTLINE_SORT_ORDER_NOT_CONTIGUOUS/)
  assert.match(table, /七年级英语\.pdf/)
  assert.match(table, /审计失败/)
})

test('默认只审计【教材】开头的 PDF', () => {
  const report = auditDocuments([{
    ...healthyDocument,
    id: 99,
    fileName: '教师备课资料.pdf',
    outlines: [],
  }])

  assert.equal(report.ok, true)
  assert.equal(report.documentCount, 0)
  assert.equal(report.issueCount, 0)
})

test('尾页 only 解析和切片向量不等量会阻断上线', () => {
  const report = auditDocuments([{
    ...healthyDocument,
    id: 30,
    fileName: '【教材】四年级上册语文.pdf',
    fileHash: 'tail-only-book',
    totalPages: 135,
    parsedPageCount: 36,
    firstParsedPage: 100,
    lastParsedPage: 135,
    totalChunks: 36,
    embeddingCount: 35,
  }])

  assert.deepEqual(
    new Set(report.issues.map((issue: any) => issue.code)),
    new Set(['PAGE_COVERAGE_LOW', 'FIRST_PARSED_PAGE_TOO_LATE', 'CHUNK_EMBEDDING_COUNT_MISMATCH']),
  )
})

test('文本检索模式拒绝残留旧向量，清零后不要求伪造向量', () => {
  const withLegacyVectors = auditDocuments([{
    ...healthyDocument,
    embeddingMode: 'lexical',
    embeddingCount: 138,
  }])
  assert.ok(withLegacyVectors.issues.some((issue: any) => issue.code === 'LEXICAL_MODE_LEGACY_EMBEDDINGS_PRESENT'))

  const cleanLexical = auditDocuments([{
    ...healthyDocument,
    embeddingMode: 'lexical',
    embeddingCount: 0,
  }])
  assert.equal(cleanLexical.ok, true, JSON.stringify(cleanLexical.issues))
})

test('合法 Unit/单元/章标签有完整 sections 时允许 chapterTitle 为空', () => {
  for (const chapterLabel of ['Unit 1', '第一单元', '第一章']) {
    const report = auditDocuments([{
      ...healthyDocument,
      id: chapterLabel.length,
      fileHash: `empty-title-${chapterLabel}`,
      outlines: [{
        ...healthyDocument.outlines[0],
        chapterLabel,
        chapterTitle: '',
      }],
    }])

    assert.equal(report.ok, true, `${chapterLabel} 不应被误报: ${JSON.stringify(report.issues)}`)
  }
})
