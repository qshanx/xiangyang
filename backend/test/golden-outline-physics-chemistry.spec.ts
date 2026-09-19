import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolve } from 'node:path'

const {
  generateGoldenOutlineReport,
} = require('../scripts/extract-textbook-golden-outline.js')

const manifestPath = resolve(
  __dirname,
  '../reports/mineru-staging/full-toc-manifest.json',
)

const expectedCounts = new Map<number, number[]>([
  [392, [6, 5, 7, 4]],
  [393, [4, 5, 4, 5]],
  [394, [3, 6, 7, 6]],
  [395, [3, 4, 6]],
  [396, [3, 4, 8, 5, 3]],
  [412, [4, 4, 5, 5]],
  [413, [4, 5, 5, 4, 5]],
  [414, [4, 4, 5, 6]],
  [415, [4, 4, 4, 4, 3]],
  [416, [4, 5, 4, 5, 5]],
  [417, [6, 6, 5, 6]],
  [466, [3, 4, 3, 4, 4, 3, 4]],
  [468, [5, 5, 5, 4, 5, 5, 4, 5, 5, 5, 4, 5]],
  [473, [3, 5, 4, 4, 4, 5]],
  [476, [6, 5, 6, 5, 4, 4, 4, 4, 4]],
])

const expectedSupplementCounts = new Map<number, number>([
  [392, 4], [393, 6], [394, 4], [395, 1], [396, 1],
  [412, 2], [413, 2], [414, 3], [415, 2], [416, 2], [417, 2],
  [466, 8], [468, 1], [473, 8], [476, 1],
])

const structuredChapters = (outline: any[]) => outline.filter((chapter: any) => chapter.sections.length > 0)

test('人教高中化学和物理保留目录章节、扩展项和物理页', () => {
  const report = generateGoldenOutlineReport({
    manifestPath,
    documentIds: [392, 395, 412],
  })

  const chemistry = report.results.find((result: any) => result.documentId === 392)
  assert.equal(chemistry.status, 'GOLDEN_READY')
  assert.equal(chemistry.parserEvidence.subject, 'chemistry')
  assert.equal(chemistry.parserEvidence.adapterFamily, 'pep_high_chemistry')
  assert.deepEqual(chemistry.parserEvidence.tocPhysicalPages, [4, 5])
  assert.equal(chemistry.parserEvidence.physicalPageOffset, 5)
  assert.deepEqual(
    structuredChapters(chemistry.outline).map((chapter: any) => chapter.sections.length),
    [6, 5, 7, 4],
  )
  assert.deepEqual(
    chemistry.outline[0].sections.map((section: any) => section.sectionCode),
    ['5-1', '5-2', '5-3', '5-R1', '5-E4', '5-E5'],
  )

  const illustrated = report.results.find((result: any) => result.documentId === 395)
  assert.equal(illustrated.status, 'GOLDEN_READY')
  assert.equal(illustrated.parserEvidence.physicalPageOffset, 3)
  assert.deepEqual(structuredChapters(illustrated.outline).map((chapter: any) => chapter.sections.length), [3, 4, 6])

  const physics = report.results.find((result: any) => result.documentId === 412)
  assert.equal(physics.status, 'GOLDEN_READY')
  assert.equal(physics.parserEvidence.subject, 'physics')
  assert.equal(physics.parserEvidence.adapterFamily, 'pep_high_physics')
  assert.deepEqual(physics.parserEvidence.tocPhysicalPages, [4, 4])
  assert.equal(physics.parserEvidence.physicalPageOffset, 5)
  assert.deepEqual(structuredChapters(physics.outline).map((chapter: any) => chapter.sections.length), [4, 4, 5, 5])
  assert.equal(physics.outline[2].sections[2].sectionCode, '7-3')
  assert.equal(physics.outline[2].sections[2].pageNumber, 60)
})

test('鲁教单元和沪科章节版式保留跨学科实践层级', () => {
  const report = generateGoldenOutlineReport({
    manifestPath,
    documentIds: [468, 473, 476],
  })

  const juniorChemistry = report.results.find((result: any) => result.documentId === 473)
  assert.equal(juniorChemistry.status, 'GOLDEN_READY')
  assert.equal(juniorChemistry.parserEvidence.adapterFamily, 'lujia_chemistry_units')
  assert.deepEqual(structuredChapters(juniorChemistry.outline).map((chapter: any) => chapter.sections.length), [3, 5, 4, 4, 4, 5])
  assert.equal(juniorChemistry.outline[1].sections[4].sectionCode, '2-P1')
  assert.equal(juniorChemistry.outline[1].sections[4].pageNumber, 45)

  const lowerPhysics = report.results.find((result: any) => result.documentId === 468)
  assert.equal(lowerPhysics.status, 'GOLDEN_READY')
  assert.equal(lowerPhysics.parserEvidence.adapterFamily, 'shanghai_scitech_physics')
  assert.equal(lowerPhysics.parserEvidence.physicalPageOffset, 9)
  assert.equal(structuredChapters(lowerPhysics.outline).length, 12)
  assert.deepEqual(structuredChapters(lowerPhysics.outline).map((chapter: any) => chapter.sections.length), expectedCounts.get(468))
  assert.equal(lowerPhysics.outline[0].sections[4].sectionCode, '1-P1')

  const upperPhysics = report.results.find((result: any) => result.documentId === 476)
  assert.equal(upperPhysics.status, 'GOLDEN_READY')
  assert.equal(upperPhysics.parserEvidence.physicalPageOffset, 7)
  assert.deepEqual(structuredChapters(upperPhysics.outline).map((chapter: any) => chapter.sections.length), expectedCounts.get(476))
  assert.equal(structuredChapters(upperPhysics.outline).at(-1).sections.at(-1).pageNumber, 224)
})

test('15 本物理化学全覆盖计数与审阅 OCR 金标准', () => {
  const documentIds = [392, 393, 394, 395, 396, 412, 413, 414, 415, 416, 417, 466, 468, 473, 476]
  const report = generateGoldenOutlineReport({ manifestPath, documentIds })

  assert.equal(report.summary.total, 15)
  assert.equal(report.summary.accepted, 15)
  assert.equal(report.summary.rejected, 0)
  assert.equal(report.subjectCoverage.chemistry.total, 7)
  assert.equal(report.subjectCoverage.physics.total, 8)
  assert.equal(new Set(report.results.map((result: any) => result.fileHash)).size, 15)

  for (const result of report.results) {
    assert.equal(result.status, 'GOLDEN_READY', `doc${result.documentId}: ${result.issues.join(',')}`)
    assert.deepEqual(
      structuredChapters(result.outline).map((chapter: any) => chapter.sections.length),
      expectedCounts.get(result.documentId),
      `doc${result.documentId}`,
    )
    assert.equal(
      result.outline.filter((chapter: any) => chapter.sections.length === 0).length,
      expectedSupplementCounts.get(result.documentId),
      `doc${result.documentId} supplement count`,
    )
    assert.ok(result.bodyAnchorCount >= 3)
    assert.equal(new Set(result.bodyAnchors.map((anchor: any) => anchor.offset)).size, 1)
    const sectionCodes = result.outline.flatMap((chapter: any) => (
      chapter.sections.map((section: any) => section.sectionCode)
    ))
    assert.equal(new Set(sectionCodes).size, sectionCodes.length)
    assert.ok(result.outline.every((chapter: any) => (
      chapter.sections.every((section: any) => String(section.sectionTitle || '').trim())
    )))
  }

  const ocrBook = report.results.find((result: any) => result.documentId === 466)
  assert.equal(ocrBook.status, 'GOLDEN_READY')
  assert.equal(ocrBook.parserEvidence.subject, 'chemistry')
  assert.equal(ocrBook.parserEvidence.evidenceRoute, 'reviewed-ocr-golden')
  assert.deepEqual(structuredChapters(ocrBook.outline).map((chapter: any) => chapter.sections.length), [3, 4, 3, 4, 4, 3, 4])
  assert.equal(ocrBook.parserEvidence.supplements.length, 8)
})

test('七年级地理保留目录前置的地理第一课，并与正文物理页对齐', () => {
  const report = generateGoldenOutlineReport({ manifestPath, documentIds: [447] })
  const geography = report.results[0]

  assert.equal(geography.status, 'GOLDEN_READY')
  assert.equal(geography.parserEvidence.evidenceRoute, 'reviewed-ocr-golden')
  assert.equal(geography.parserEvidence.subject, 'geography')
  assert.deepEqual(geography.parserEvidence.tocPhysicalPages, [4, 5])
  assert.equal(geography.parserEvidence.physicalPageOffset, 5)
  assert.deepEqual(geography.outline[0], {
    chapterLabel: '教材前置内容',
    chapterTitle: '与同学们谈地理——地理第一课',
    pageStart: 6,
    pageEnd: 9,
    sections: [{
      sectionNo: '导言',
      sectionTitle: '与同学们谈地理——地理第一课',
      sectionCode: '0-1',
      pageNumber: 6,
    }],
  })
  assert.equal(geography.outline[1].chapterLabel, '第一章')
  assert.equal(geography.outline[1].pageStart, 10)
  assert.deepEqual(
    geography.bodyAnchors.map((anchor: any) => anchor.physicalPage),
    [6, 10, 75],
  )
})
