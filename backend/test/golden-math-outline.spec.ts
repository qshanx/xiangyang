import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolve } from 'node:path'

const {
  generateMathGoldenOutlineReport,
  generateMathProductionOutlineCandidates,
} = require('../scripts/lib/golden-math-outline.js')

assert.equal(generateMathProductionOutlineCandidates, generateMathGoldenOutlineReport)

const manifestPath = resolve(
  __dirname,
  '../reports/mineru-staging/full-toc-manifest.json',
)

test('doc404 人教A版高中数学保留小数章节和三个正文页码锚点', () => {
  const result = generateMathGoldenOutlineReport({
    manifestPath,
    documentIds: [404],
  }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.adapterFamily, 'math_pep_high_decimal_section')
  assert.deepEqual(result.parserEvidence.tocPhysicalPages, [6, 7])
  assert.equal(result.parserEvidence.physicalPageOffset, 7)
  assert.deepEqual(
    result.outline.map((chapter: any) => chapter.chapterLabel),
    ['第六章', '第七章', '第八章', '第九章', '第十章', '附录'],
  )
  assert.deepEqual(
    result.outline.map((chapter: any) => chapter.coreSectionCount),
    [4, 3, 6, 3, 3, 0],
  )
  assert.deepEqual(
    result.bodyAnchors.map((anchor: any) => [anchor.printedPage, anchor.physicalPage]),
    [[2, 9], [107, 114], [254, 261]],
  )
  assert.deepEqual(
    result.outline[0].sections.filter((section: any) => /^6\./.test(section.sectionNo)).map((section: any) => [
      section.sectionNo,
      section.sectionTitle,
      section.sectionCode,
      section.pageNumber,
    ]),
    [
      ['6.1', '平面向量的概念', '6-1', 9],
      ['6.2', '平面向量的运算', '6-2', 14],
      ['6.3', '平面向量基本定理及坐标表示', '6-3', 32],
      ['6.4', '平面向量的应用', '6-4', 45],
    ],
  )
  assert.deepEqual(
    result.outline[0].sections.filter((section: any) => section.sectionNo.startsWith('补充')).map((section: any) => [
      section.sectionTitle,
      section.pageNumber,
    ]),
    [
      ['阅读与思考 向量及向量符号的由来', 13],
      ['阅读与思考 海伦和秦九韶', 62],
      ['小结', 64],
      ['复习参考题6', 66],
      ['数学探究 用向量法研究三角形的性质', 70],
    ],
  )
  assert.equal(result.outline.at(-1).chapterTitle, '部分中英文词汇索引')
  assert.equal(result.outline[0].pageStart, 8)
  assert.equal(result.outline[0].pageEnd, 73)
})

test('高中数学 6 个公式型辅助标题使用人工复核文本而非乱码字形', () => {
  const report = generateMathGoldenOutlineReport({
    manifestPath,
    documentIds: [404, 405, 408],
  })
  const titles = new Map<number, Map<string, string>>(report.results.map((result: any) => [
    result.documentId,
    new Map(result.outline.flatMap((chapter: any) => chapter.sections).map((section: any) => [
      section.sectionCode,
      section.sectionTitle,
    ])),
  ]))

  assert.equal(titles.get(404)?.get('7-5'), '探究与发现 1 的 n 次方根')
  assert.equal(titles.get(404)?.get('8-8'), '探究与发现 祖暅原理与柱体、锥体的体积')
  assert.equal(titles.get(405)?.get('3-7'), '探究与发现 探究函数 y=x+1/x 的图象与性质')
  assert.equal(titles.get(405)?.get('5-9'), '探究与发现 函数 y=A sin(ωx+φ) 及函数 y=A cos(ωx+φ) 的周期')
  assert.equal(titles.get(408)?.get('3-5'), '探究与发现 为什么 y=±(b/a)x 是双曲线 x²/a²−y²/b²=1 的渐近线')
  assert.equal(titles.get(408)?.get('3-6'), '探究与发现 为什么二次函数 y=ax²+bx+c 的图象是抛物线')
})

test('doc438 青岛版小学数学以生活场景为单元并保留知识主题', () => {
  const result = generateMathGoldenOutlineReport({
    manifestPath,
    documentIds: [438],
  }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.adapterFamily, 'math_qingdao_primary_scenario')
  assert.deepEqual(result.parserEvidence.tocPhysicalPages, [5, 6])
  assert.equal(result.parserEvidence.physicalPageOffset, 5)
  const units = result.outline.filter((chapter: any) => chapter.coreSectionCount === 1)
  assert.equal(result.outline.length, 12)
  assert.equal(units.length, 8)
  assert.deepEqual(
    units.slice(0, 3).map((chapter: any) => chapter.chapterTitle),
    ['大数知多少', '繁忙的工地', '保护大天鹅'],
  )
  assert.deepEqual(
    result.bodyAnchors.map((anchor: any) => [anchor.printedPage, anchor.physicalPage]),
    [[2, 7], [33, 38], [95, 100]],
  )
  assert.deepEqual(
    units.slice(0, 3).map((chapter: any) => chapter.sections[0]),
    [
      { sectionNo: '1', sectionTitle: '万以上数的认识', sectionCode: '1-1', pageNumber: 7 },
      { sectionNo: '1', sectionTitle: '线和角', sectionCode: '2-1', pageNumber: 27 },
      { sectionNo: '1', sectionTitle: '三位数乘两位数', sectionCode: '3-1', pageNumber: 38 },
    ],
  )
})

test('doc449 鲁教五四制数学识别章、编号小节与辅助栏目', () => {
  const result = generateMathGoldenOutlineReport({
    manifestPath,
    documentIds: [449],
  }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.adapterFamily, 'math_lujiao_54_chapter')
  assert.deepEqual(result.parserEvidence.tocPhysicalPages, [6, 7])
  assert.equal(result.parserEvidence.physicalPageOffset, 7)
  assert.deepEqual(
    result.outline.map((chapter: any) => chapter.coreSectionCount),
    [2, 8, 3, 4, 2, 0],
  )
  assert.deepEqual(
    result.outline.map((chapter: any) => chapter.chapterTitle),
    ['丰富的图形世界', '有理数及其运算', '整式及其加减', '数据的收集与整理', '', ''],
  )
  assert.deepEqual(
    result.outline[0].sections.slice(-3).map((section: any) => section.sectionTitle),
    ['问题解决策略：分类讨论', '回顾与思考', '复习题'],
  )
  assert.deepEqual(
    result.outline.slice(-2).map((chapter: any) => chapter.chapterLabel),
    ['综合与实践', '总复习题'],
  )
})

test('doc450 第八章同时保留 4 个正式小节和 2 个辅助目录项', () => {
  const result = generateMathGoldenOutlineReport({
    manifestPath,
    documentIds: [450],
  }).results[0]
  const chapter8 = result.outline.find((chapter: any) => chapter.chapterLabel === '第八章')

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(chapter8.coreSectionCount, 4)
  assert.equal(chapter8.supportSectionCount, 2)
  assert.deepEqual(
    chapter8.sections.map((section: any) => [
      section.sectionCode,
      section.sectionTitle,
      section.pageNumber,
    ]),
    [
      ['8-1', '幂的乘除', 101],
      ['8-2', '整式的乘法', 115],
      ['8-3', '乘法公式', 125],
      ['8-4', '整式的除法', 134],
      ['8-5', '回顾与思考', 139],
      ['8-6', '复习题', 139],
    ],
  )
  assert.deepEqual(
    result.outline.slice(-2).map((chapter: any) => [
      chapter.chapterLabel,
      chapter.pageStart,
      chapter.pageEnd,
      chapter.sections.map((section: any) => section.sectionTitle),
    ]),
    [
      ['综合与实践', 173, 175, ['神奇的加密术', '设计自己的运算程序（一）']],
      ['总复习题', 176, 181, []],
    ],
  )
})

test('鲁教五四制数学使用已复核的正文起始页，目录不再整体偏移一页', () => {
  const report = generateMathGoldenOutlineReport({
    manifestPath,
    documentIds: [449, 450, 459, 467, 482, 483],
  })
  const startsByDocument = new Map(report.results.map((result: any) => [
    result.documentId,
    result.outline.map((chapter: any) => chapter.pageStart),
  ]))

  assert.deepEqual(startsByDocument.get(449), [8, 34, 102, 150, 194, 198])
  assert.deepEqual(startsByDocument.get(450), [8, 34, 72, 100, 144, 173, 176])
  assert.deepEqual(startsByDocument.get(459), [8, 50, 80, 102, 132, 162, 201, 204])
  assert.deepEqual(startsByDocument.get(467), [3, 23, 55, 93, 135, 180, 183])
  assert.deepEqual(startsByDocument.get(482), [8, 44, 68, 96, 126, 185, 188])
  assert.deepEqual(startsByDocument.get(483), [8, 38, 56, 90, 141, 148, 152])
})

test('17 本数学金标准 fixture 具有逐本精确计数和三个稳定页码锚点', () => {
  const report = generateMathGoldenOutlineReport({ manifestPath })
  const expectedCounts: Record<number, number[]> = {
    404: [9, 7, 12, 9, 6, 0],
    405: [9, 5, 10, 14, 14, 0],
    406: [8, 8, 0],
    407: [8, 10, 7, 0],
    408: [7, 10, 10, 0],
    438: [1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 0],
    439: [1, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 0],
    442: [1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 0],
    443: [1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 0],
    449: [5, 10, 6, 6, 2, 0],
    450: [5, 6, 6, 6, 6, 2, 0],
    459: [7, 6, 5, 6, 5, 6, 2, 0],
    467: [5, 6, 5, 6, 8, 2, 0],
    474: [6, 9, 10, 4, 0],
    475: [12, 5, 3, 0],
    482: [8, 5, 5, 7, 9, 2, 0],
    483: [5, 6, 8, 11, 2, 0, 0],
  }

  assert.equal(report.summary.total, 17)
  assert.equal(report.summary.accepted, 17)
  assert.equal(report.summary.rejected, 0)

  for (const result of report.results) {
    assert.deepEqual(
      result.outline.map((chapter: any) => chapter.sections.length),
      expectedCounts[result.documentId],
      `doc${result.documentId} 全部小节计数`,
    )
    assert.equal(result.bodyAnchorCount, 3, `doc${result.documentId} 正文锚点数`)
    assert.equal(
      new Set(result.bodyAnchors.map((anchor: any) => anchor.offset)).size,
      1,
      `doc${result.documentId} 页码偏移必须唯一`,
    )
    if (result.parserEvidence.evidenceRoute === 'reviewed-ocr-golden') {
      assert.ok(result.parserEvidence.review.verifiedPhysicalPages.length >= 5)
    } else {
      assert.ok(
        result.parserEvidence.tocEvidence.every((evidence: any) => (
          !evidence.missing
          && Number.isInteger(evidence.pageIndex)
          && Number.isInteger(evidence.itemIndex)
          && Array.isArray(evidence.bbox)
        )),
        `doc${result.documentId} 每章必须有 MinerU page_idx+bbox+index 证据`,
      )
    }
    assert.match(result.goldenOutlineHash, /^[a-f0-9]{64}$/)
  }
})

test('17 本 GOLDEN_READY 数学教材输出可入库的完整生产节点', () => {
  const report = generateMathGoldenOutlineReport({ manifestPath })
  const ready = report.results.filter((result: any) => result.status === 'GOLDEN_READY')

  assert.equal(ready.length, 17)
  assert.deepEqual(
    ready.map((result: any) => result.documentId),
    [404, 405, 406, 407, 408, 438, 439, 442, 443, 449, 450, 459, 467, 474, 475, 482, 483],
  )
  for (const result of ready) {
    const codes = new Set<string>()
    for (let chapterIndex = 0; chapterIndex < result.outline.length; chapterIndex += 1) {
      const chapter = result.outline[chapterIndex]
      assert.ok(chapter.chapterTitle.length <= 200, `doc${result.documentId} 章标题入库长度`)
      assert.ok(Number.isInteger(chapter.pageStart), `doc${result.documentId} 章起始页`)
      assert.ok(Number.isInteger(chapter.pageEnd), `doc${result.documentId} 章结束页`)
      assert.ok(chapter.pageStart <= chapter.pageEnd, `doc${result.documentId} 章页码范围`)
      if (chapterIndex > 0) {
        assert.ok(
          result.outline[chapterIndex - 1].pageEnd < chapter.pageStart,
          `doc${result.documentId} 章顺序不重叠`,
        )
      }
      const expectedSectionCount = chapter.coreSectionCount + chapter.supportSectionCount
      assert.equal(chapter.sections.length, expectedSectionCount, `doc${result.documentId} ${chapter.chapterLabel} 完整小节`)
      let previousPage = chapter.pageStart - 1
      for (const section of chapter.sections) {
        assert.ok(section.sectionNo.length <= 20, `doc${result.documentId} 小节号入库长度`)
        assert.ok(section.sectionTitle.length <= 200, `doc${result.documentId} 小节标题入库长度`)
        assert.doesNotMatch(section.sectionTitle, /^第\d+节$/, `doc${result.documentId} 不得使用占位标题`)
        assert.match(section.sectionCode, /^(?:\d+|P\d+)-\d+$/, `doc${result.documentId} 稳定小节编码`)
        assert.ok(!codes.has(section.sectionCode), `doc${result.documentId} 小节编码唯一`)
        codes.add(section.sectionCode)
        assert.ok(section.pageNumber >= chapter.pageStart, `doc${result.documentId} 小节页在本章`)
        assert.ok(section.pageNumber <= chapter.pageEnd, `doc${result.documentId} 小节页在本章`)
        assert.ok(section.pageNumber >= previousPage, `doc${result.documentId} 小节页非递减`)
        previousPage = section.pageNumber
      }
    }
  }
})

test('doc439 与 doc443 使用审阅 OCR 证据恢复全部单元起始页', () => {
  const report = generateMathGoldenOutlineReport({
    manifestPath,
    documentIds: [439, 443],
  })

  assert.equal(report.summary.accepted, 2)
  assert.deepEqual(
    report.results[0].outline
      .filter((chapter: any) => chapter.coreSectionCount === 1)
      .map((chapter: any) => chapter.sections[0].pageNumber),
    [7, 13, 22, 37, 54, 79, 83, 96],
  )
  assert.deepEqual(
    report.results[1].outline
      .filter((chapter: any) => chapter.coreSectionCount === 1)
      .map((chapter: any) => chapter.sections[0].pageNumber),
    [7, 14, 34, 55, 63, 76, 87],
  )
  assert.ok(report.results.every((result: any) => (
    result.parserEvidence.evidenceRoute === 'reviewed-ocr-golden'
  )))
})
