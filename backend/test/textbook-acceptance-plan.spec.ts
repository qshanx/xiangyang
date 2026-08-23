import * as assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { resolve } from 'node:path'
import { RetrievalService } from '../src/rag/retrieval.service'

const {
  generateAcceptancePlan,
} = require('../scripts/generate-textbook-acceptance-plan.js')

const outlineReportPath = resolve(
  __dirname,
  '../reports/mineru-staging/golden-outline-prototype-v4-full-supplements.json',
)
const manifestPath = resolve(
  __dirname,
  '../reports/mineru-staging/full-toc-manifest.json',
)

test('84 本唯一教材每本生成主会话 8 题和新会话 4 题', () => {
  const plan = generateAcceptancePlan({ outlineReportPath, manifestPath })

  assert.equal(plan.summary.uniqueTextbookCount, 84)
  assert.equal(plan.summary.questionsPerTextbook, 12)
  assert.equal(plan.summary.totalQuestionCount, 1008)
  assert.equal(plan.books.length, 84)

  const book = plan.books.find((item: any) => item.canonicalDocumentId === 382)
  assert.deepEqual(
    book.mainSession.questions.map((question: any) => question.type),
    [
      'FULL_OUTLINE_AND_STATS',
      'PARENT_OUTLINE_FIRST',
      'PARENT_OUTLINE_MIDDLE',
      'PARENT_OUTLINE_LAST',
      'SECTION_LOCATION_FIRST',
      'SECTION_LOCATION_MIDDLE',
      'SECTION_LOCATION_LAST',
      'MISSING_CHAPTER_REFUSAL',
    ],
  )
  assert.deepEqual(
    book.freshSession.questions.map((question: any) => question.type),
    [
      'FULL_OUTLINE',
      'SECTION_LOCATION_FIRST',
      'SECTION_LOCATION_MIDDLE',
      'SECTION_LOCATION_LAST',
    ],
  )
})

test('每道题都携带可机判的文档、目录、页码和溯源断言', () => {
  const plan = generateAcceptancePlan({ outlineReportPath, manifestPath })
  for (const book of plan.books) {
    for (const question of [
      ...book.mainSession.questions,
      ...book.freshSession.questions,
    ]) {
      assert.equal(typeof question.id, 'string')
      assert.equal(typeof question.prompt, 'string')
      assert.equal(question.assertions.documentId, book.sourceDocumentId)
      assert.equal(question.assertions.knowledgeBaseId, book.knowledgeBaseId)
      assert.equal(question.assertions.fileHash, book.fileHash)
      assert.ok(Array.isArray(question.assertions.outlineNodeSequence))
      assert.ok(Object.prototype.hasOwnProperty.call(question.assertions, 'sectionCode'))
      assert.ok(Object.prototype.hasOwnProperty.call(question.assertions, 'outlinePageRange'))
      assert.equal(typeof question.assertions.sourceClick.required, 'boolean')
      if (question.assertions.sourceClick.required) {
        assert.equal(question.assertions.sourceClick.documentId, book.sourceDocumentId)
        assert.equal(question.assertions.sourceClick.knowledgeBaseId, book.knowledgeBaseId)
      }
      if (/^(PARENT_OUTLINE|SECTION_LOCATION)/.test(question.type)) {
        assert.ok(
          question.prompt.includes(`《${book.fileName}》`),
          `${question.id} 必须在问题中显式限定教材`,
        )
      }
    }
  }

  const book = plan.books.find((item: any) => item.canonicalDocumentId === 382)
  assert.equal(book.subjectKey, 'geography')
  assert.equal(book.subjectLabel, '地理')
  assert.equal(book.sourceDocumentId, 458)
  assert.equal(book.knowledgeBaseId, 74)
  const fullOutline = book.mainSession.questions[0]
  assert.deepEqual(
    fullOutline.assertions.outlineNodeSequence
      .filter((node: any) => node.nodeType === 'PARENT')
      .map((node: any) => node.chapterLabel),
    ['第六章', '第七章', '第八章', '第九章', '第十章', '第十一章', '附录'],
  )
  assert.deepEqual(fullOutline.assertions.expectedStats, {
    rootNodeCount: 7,
    sectionNodeCount: 18,
  })
  assert.deepEqual(fullOutline.assertions.outlinePageRange, { start: 6, end: 126 })
  assert.deepEqual(fullOutline.assertions.sourceClick, {
    required: true,
    documentId: 458,
    knowledgeBaseId: 74,
    fileHash: '95ceceb8cd73f8de6d4ce7d5c36921928817b33255e7f0d987ff151708323989',
    pageRange: { start: 4, end: 5 },
    mustOpenOriginal: true,
  })

  const firstParent = book.mainSession.questions[1]
  assert.deepEqual(firstParent.assertions.outlinePageRange, { start: 6, end: 15 })
  assert.deepEqual(firstParent.assertions.sourceClick.pageRange, { start: 4, end: 5 })

  const middleSection = book.mainSession.questions[5]
  assert.equal(middleSection.assertions.sectionCode, '8-3')
  assert.match(middleSection.prompt, /父节点「第八章 南方地区」下的小节/)
  assert.deepEqual(middleSection.assertions.outlinePageRange, { start: 69, end: 74 })
  assert.deepEqual(middleSection.assertions.sourceClick, {
    required: true,
    documentId: 458,
    knowledgeBaseId: 74,
    fileHash: '95ceceb8cd73f8de6d4ce7d5c36921928817b33255e7f0d987ff151708323989',
    pageRange: { start: 69, end: 74 },
    mustOpenOriginal: true,
  })

  const refusal = book.mainSession.questions[7]
  assert.equal(refusal.assertions.sectionCode, null)
  assert.equal(refusal.assertions.outlinePageRange, null)
  assert.equal(refusal.assertions.sourceClick.required, false)
  assert.deepEqual(refusal.assertions.refusal, {
    required: true,
    missingLabel: '第999章',
    mustExplicitlyStateAbsent: true,
    mustNotInventContent: true,
  })

  const book439 = plan.books.find((item: any) => item.canonicalDocumentId === 439)
  assert.deepEqual(book439.mainSession.questions[0].assertions.sourceClick.pageRange, {
    start: 5,
    end: 6,
  })
  assert.ok(plan.books.every((item: any) => (
    [...item.mainSession.questions, ...item.freshSession.questions]
      .filter((question: any) => question.type.startsWith('SECTION_LOCATION_'))
      .every((question: any) => /父节点「[^\n」]+」/.test(question.prompt))
  )))
  const retrieval = Object.create(RetrievalService.prototype) as RetrievalService
  const sectionLocationQuestions = plan.books.flatMap((item: any) => (
    [...item.mainSession.questions, ...item.freshSession.questions]
      .filter((question: any) => question.type.startsWith('SECTION_LOCATION_'))
  ))
  assert.equal(sectionLocationQuestions.length, 504)
  assert.ok(sectionLocationQuestions.every((question: any) => (
    retrieval.isDeterministicSectionLocationRequest(question.prompt)
  )))
})

test('报告明确记录 84 个唯一哈希与 6 个学生端镜像副本的关系', () => {
  const plan = generateAcceptancePlan({ outlineReportPath, manifestPath })

  assert.deepEqual(plan.corpusRelationship, {
    manifestDocumentCount: 90,
    uniqueHashCount: 84,
    executedUniqueTextbookCount: 84,
    mirrorGroupCount: 6,
    mirrorCopyCount: 6,
    executionPolicy: '每个 fileHash 只执行一组 8+4，在 manifest 每组最后一个学生端副本上验收',
  })
  assert.equal(plan.mirrorGroups.length, 6)
  assert.deepEqual(plan.mirrorGroups[0], {
    fileHash: '95ceceb8cd73f8de6d4ce7d5c36921928817b33255e7f0d987ff151708323989',
    canonicalDocumentId: 382,
    sourceDocumentId: 458,
    allDocumentIds: [382, 458],
    allKnowledgeBaseIds: [46, 74],
  })
  assert.equal(new Set(plan.books.map((book: any) => book.fileHash)).size, 84)
  assert.equal(
    plan.books.filter((book: any) => book.sourceDocumentId !== book.canonicalDocumentId).length,
    6,
  )
})

test('CLI 可将 84 本 8+4 验收计划写入指定 JSON 报告', (t) => {
  const outputDir = mkdtempSync(resolve(tmpdir(), 'textbook-acceptance-plan-'))
  const outputPath = resolve(outputDir, 'plan.json')
  t.after(() => rmSync(outputDir, { recursive: true, force: true }))

  execFileSync(process.execPath, [
    resolve(__dirname, '../scripts/generate-textbook-acceptance-plan.js'),
    '--outline', outlineReportPath,
    '--manifest', manifestPath,
    '--output', outputPath,
  ], { stdio: 'pipe' })

  assert.equal(existsSync(outputPath), true)
  const report = JSON.parse(readFileSync(outputPath, 'utf8'))
  assert.equal(report.summary.totalQuestionCount, 1008)
  assert.equal(report.books[0].mainSession.questions.length, 8)
  assert.equal(report.books[0].freshSession.questions.length, 4)
})
