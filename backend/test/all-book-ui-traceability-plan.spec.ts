import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolve } from 'node:path'

const { generatePlan } = require('../scripts/generate-all-book-ui-traceability-plan.js')

const backendRoot = resolve(__dirname, '..')
const plan = generatePlan({
  goldenReportPath: resolve(backendRoot, 'reports/mineru-staging/golden-outline-prototype.json'),
  manifestPath: resolve(backendRoot, 'reports/mineru-staging/full-toc-manifest.json'),
})

test('全教材 UI 溯源抽样计划覆盖 84 本、252 题和 7 学科', () => {
  assert.equal(plan.suite, 'ALL_BOOK_UI_TRACEABILITY_SMOKE')
  assert.equal(plan.summary.bookCount, 84)
  assert.equal(plan.summary.caseCount, 252)
  assert.deepEqual(Object.keys(plan.summary.subjectCounts).sort(), [
    '化学', '地理', '数学', '物理', '生物', '英语', '语文',
  ])
  assert.equal(new Set(plan.books.map((book: any) => book.fileHash)).size, 84)
})

test('每本教材固定取 FIRST/MIDDLE/LAST，且目录、页码和知识库映射完整', () => {
  for (const book of plan.books) {
    assert.ok(book.documentId > 0, book.fileName)
    assert.ok(book.sourceDocumentId > 0, book.fileName)
    assert.ok(book.knowledgeBaseId > 0, book.fileName)
    assert.match(book.fileHash, /^[a-f0-9]{64}$/)
    assert.match(book.outlineHash, /^[a-f0-9]{64}$/)
    assert.ok(book.sectionCount >= 3, book.fileName)
    assert.deepEqual(book.cases.map((item: any) => item.sample), ['FIRST', 'MIDDLE', 'LAST'])
    assert.equal(new Set(book.cases.map((item: any) => item.target.sectionCode)).size, 3, book.fileName)

    for (const item of book.cases) {
      assert.match(item.question, /可点击的教材来源/)
      assert.match(item.question, new RegExp(`“${item.target.chapterLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
      assert.ok(item.target.chapterLabel)
      assert.ok(item.assertions.answerIncludesChapterAny.length >= 1)
      assert.ok(item.target.sectionNo)
      assert.ok(item.target.sectionTitle)
      assert.ok(item.target.sectionCode)
      assert.ok(item.target.pageStart >= 1)
      assert.ok(item.target.pageEnd >= item.target.pageStart)
      assert.ok(item.target.pageEnd <= book.totalPages)
      assert.equal(item.assertions.sourceDocumentId, book.sourceDocumentId)
      assert.equal(item.assertions.sourceFileHash, book.fileHash)
      assert.equal(item.assertions.sourceSectionCode, item.target.sectionCode)
      assert.equal(item.assertions.sourcePageStart, item.target.pageStart)
      assert.equal(item.assertions.sourcePageEnd, item.target.pageEnd)
      assert.equal(item.assertions.sourceCardRequired, true)
      assert.equal(item.assertions.sourcePanelRequired, true)
      assert.equal(item.assertions.pdfClickRequired, true)
    }
  }
})

test('两章教材也不被遗漏', () => {
  for (const documentId of [406, 475]) {
    const book = plan.books.find((candidate: any) => candidate.documentId === documentId)
    assert.ok(book, `doc ${documentId}`)
    assert.equal(book.cases.length, 3)
  }
})

test('有批量合并副本时选择最新知识库和对应来源文档', () => {
  const geography = plan.books.find((book: any) => book.documentId === 383)
  assert.equal(geography.knowledgeBaseId, 74)
  assert.equal(geography.sourceDocumentId, 457)
  assert.equal(geography.cases[0].assertions.sourceDocumentId, 457)

  const twoChapterMath = plan.books.find((book: any) => book.documentId === 406)
  assert.equal(twoChapterMath.knowledgeBaseId, 58)
  assert.equal(twoChapterMath.sourceDocumentId, 406)
})
