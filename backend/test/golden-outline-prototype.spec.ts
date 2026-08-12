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

test('doc382 地理从目录和正文锚点恢复 6 章及物理页', () => {
  const report = generateGoldenOutlineReport({
    manifestPath,
    documentIds: [382],
  })
  const result = report.results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.subject, 'geography')
  assert.equal(result.parserEvidence.physicalPageOffset, 5)
  assert.ok(result.bodyAnchors.length >= 3)
  assert.equal(result.bodyAnchorCount, result.bodyAnchors.length)
  assert.match(result.goldenOutlineHash, /^[a-f0-9]{64}$/)
  assert.deepEqual(
    result.outline.map((node: any) => node.chapterLabel),
    ['第六章', '第七章', '第八章', '第九章', '第十章', '第十一章', '附录'],
  )

  const chapter8 = result.outline.find((node: any) => node.chapterLabel === '第八章')
  assert.equal(chapter8.chapterTitle, '南方地区')
  assert.equal(chapter8.pageStart, 54)
  assert.deepEqual(
    chapter8.sections.map((node: any) => node.sectionNo),
    ['第一节', '第二节', '第三节', '第四节', '【学习与探究】'],
  )

  const chapter10 = result.outline.find((node: any) => node.chapterLabel === '第十章')
  assert.equal(chapter10.sections[1].sectionCode, '10-2')
  assert.equal(chapter10.sections[1].pageNumber, 106)

  const chapter11 = result.outline.find((node: any) => node.chapterLabel === '第十一章')
  assert.equal(chapter11.pageEnd, 124)
  assert.deepEqual(
    result.outline.at(-1),
    {
      chapterLabel: '附录',
      chapterTitle: '本书常用地图图例',
      pageStart: 125,
      pageEnd: 126,
      sections: [],
    },
  )
})

test('doc385 生物保留单元、章、节三层结构及未截断页码', () => {
  const report = generateGoldenOutlineReport({
    manifestPath,
    documentIds: [385],
  })
  const result = report.results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.subject, 'biology')
  assert.equal(result.parserEvidence.physicalPageOffset, 5)
  assert.ok(result.bodyAnchors.length >= 3)
  assert.deepEqual(
    result.outline.map((node: any) => node.chapterLabel),
    ['第四单元 / 第一章', '第四单元 / 第二章', '第五单元 / 第一章', '第五单元 / 第二章'],
  )

  const unit4Chapter2 = result.outline[1]
  assert.equal(unit4Chapter2.pageStart, 35)
  assert.equal(unit4Chapter2.sections[2].sectionCode, '4-2-3')
  assert.equal(unit4Chapter2.sections[2].pageNumber, 50)

  const unit5Chapter2 = result.outline[3]
  assert.deepEqual(
    unit5Chapter2.sections.map((node: any) => node.pageNumber),
    [89, 98, 109, 116],
  )
})

test('doc389 英语合并四页跨页表格并保留 7 个 Unit', () => {
  const report = generateGoldenOutlineReport({
    manifestPath,
    documentIds: [389],
  })
  const result = report.results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.subject, 'english')
  assert.equal(result.parserEvidence.physicalPageOffset, 9)
  assert.ok(result.bodyAnchors.length >= 3)
  assert.deepEqual(
    result.outline.slice(0, 7).map((node: any) => node.chapterTitle),
    [
      'Here and Now',
      'Rain or Shine',
      'A Day to Remember',
      'Once upon a Time',
      'Happy Holiday',
      'Home Sweet Home',
      'Avoid Danger, Keep Safe',
    ],
  )
  assert.ok(result.outline.slice(0, 7).every((node: any) => (
    node.sections.map((child: any) => child.sectionTitle).join('|') === 'Section A|Section B|Over to You'
  )))

  const unit7 = result.outline[6]
  assert.equal(unit7.pageStart, 70)
  assert.deepEqual(
    result.parserEvidence.supplements.map((node: any) => [node.title, node.printedPage]),
    [
      ['Reading Plus', 71],
      ['Listening Scripts', 80],
      ['Pronunciation', 88],
      ['Grammar', 93],
      ['Vocabulary in Each Unit', 99],
      ['Vocabulary A-Z', 106],
      ['Vocabulary from Primary School', 114],
      ['Irregular Verbs', 116],
    ],
  )
  assert.equal(unit7.pageEnd, 79)
  assert.deepEqual(
    result.outline.slice(7).map((node: any) => [
      node.chapterLabel,
      node.chapterTitle,
      node.pageStart,
      node.pageEnd,
    ]),
    [
      ['', 'Reading Plus', 80, 88],
      ['', 'Listening Scripts', 89, 96],
      ['', 'Pronunciation', 97, 101],
      ['', 'Grammar', 102, 107],
      ['', 'Vocabulary in Each Unit', 108, 114],
      ['', 'Vocabulary A-Z', 115, 122],
      ['', 'Vocabulary from Primary School', 123, 124],
      ['', 'Irregular Verbs', 125, 129],
    ],
  )
})

test('doc398 高中地理从独立章标题行和正文首页恢复层级', () => {
  const result = generateGoldenOutlineReport({ manifestPath, documentIds: [398] }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.physicalPageOffset, 5)
  assert.deepEqual(
    result.outline.slice(0, 5).map((node: any) => node.chapterTitle),
    ['人口', '乡村和城镇', '产业区位因素', '交通运输布局与区域发展', '环境与发展'],
  )
  assert.equal(result.outline[0].pageStart, 6)
  assert.deepEqual(
    result.outline[0].sections.map((node: any) => node.sectionNo),
    ['第一节', '第二节', '第三节', '问题研究'],
  )
  assert.equal(result.outline[4].sections[2].pageNumber, 114)
})

test('doc419 高中生物使用章节二层目录并核验正文偏移', () => {
  const result = generateGoldenOutlineReport({ manifestPath, documentIds: [419] }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.physicalPageOffset, 9)
  assert.equal(result.outline.length, 7)
  assert.deepEqual(result.outline.slice(0, 6).map((node: any) => node.sections.length), [2, 5, 3, 2, 4, 3])
  assert.equal(result.outline[5].chapterTitle, '细胞的生命历程')
  assert.equal(result.outline[5].sections[2].sectionCode, '6-3')
  assert.equal(result.outline[5].sections[2].pageNumber, 132)
})

test('doc423 生物把同页多个附录按原顺序追加为独立根节点', () => {
  const result = generateGoldenOutlineReport({ manifestPath, documentIds: [423] }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.outline[3].chapterLabel, '第4章')
  assert.equal(result.outline[3].pageEnd, 124)
  assert.deepEqual(
    result.outline.slice(4).map((node: any) => [
      node.chapterLabel,
      node.chapterTitle,
      node.pageStart,
      node.pageEnd,
    ]),
    [
      ['附录', '1 植物组织培养实验常用培养基的配方和配制方法', 125, 125],
      ['附录', '2 DNA 的粗提取与鉴定实验相关试剂的配制方法', 126, 126],
      ['附录', '3 琼脂糖凝胶电泳实验相关试剂的配方', 126, 130],
    ],
  )
  assert.ok(result.outline.slice(4).every((node: any) => node.pageEnd >= node.pageStart))
})

test('doc453 新版英语区分 Bridging Unit 与正式 Unit 编码', () => {
  const result = generateGoldenOutlineReport({ manifestPath, documentIds: [453] }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.adapterFamily, 'english_sectioned')
  assert.equal(result.parserEvidence.physicalPageOffset, 9)
  assert.deepEqual(
    result.outline.slice(0, 9).map((node: any) => node.chapterLabel),
    [
      'BRIDGING UNIT 1', 'BRIDGING UNIT 2', 'BRIDGING UNIT 3',
      'UNIT 1', 'UNIT 2', 'UNIT 3', 'UNIT 4', 'UNIT 5', 'UNIT 6',
    ],
  )
  assert.deepEqual(
    result.outline.slice(0, 4).map((node: any) => node.chapterTitle),
    ['Hello!', 'Keep Tidy!', 'Welcome!', 'You and Me'],
  )
  assert.equal(result.outline[0].sections[0].sectionCode, 'B1-A')
  assert.equal(result.outline[3].sections[0].sectionCode, '1-A')
})

test('doc425 人教高中英语不把名言或阅读栏混入 Unit 标题', () => {
  const result = generateGoldenOutlineReport({ manifestPath, documentIds: [425] }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.adapterFamily, 'english_pep_high')
  assert.equal(result.parserEvidence.physicalPageOffset, 7)
  assert.deepEqual(
    result.outline.slice(0, 5).map((node: any) => node.chapterTitle),
    ['CULTURAL HERITAGE', 'WILDLIFE PROTECTION', 'THE INTERNET', 'History and traditions', 'MUSIC'],
  )
  assert.ok(result.outline.slice(0, 5).every((node: any) => node.sections.length >= 3))
  assert.deepEqual(
    result.outline[0].sections.map((node: any) => node.sectionTitle),
    [
      'Listening and Speaking',
      'Reading and Thinking',
      'Discovering Useful Structures',
      'Listening and Talking',
      'Reading for Writing',
      'Assessing Your Progress',
      'Video Time',
    ],
  )
})

test('doc440 小学英语每个 Unit 都有 4 个 Lesson 和 Try yourself', () => {
  const result = generateGoldenOutlineReport({ manifestPath, documentIds: [440] }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.adapterFamily, 'english_simple_unit')
  assert.equal(result.parserEvidence.physicalPageOffset, 9)
  assert.equal(result.outline.slice(0, 7).length, 7)
  assert.ok(result.outline.slice(0, 7).every((node: any) => (
    node.sections.map((child: any) => child.sectionNo).join('|')
      === 'LESSON 1|LESSON 2|LESSON 3|LESSON 4|TRY'
  )))
})

test('doc444/445 从课文首页只提取 Lesson 标题，不把正文拼进目录', () => {
  const report = generateGoldenOutlineReport({ manifestPath, documentIds: [444, 445] })

  assert.equal(report.summary.accepted, 2)
  assert.deepEqual(
    report.results[0].outline[0].sections.map((child: any) => child.sectionTitle),
    [
      'She’s very kind',
      'He was young then',
      'They were active in class',
      'Again, please!',
      'Try yourself',
    ],
  )
  assert.deepEqual(
    report.results[1].outline[0].sections.map((child: any) => child.sectionTitle),
    [
      'What did you do in the holidays?',
      'I didn’t ski',
      'Everyone was happy that day',
      'Again, please!',
      'Try yourself',
    ],
  )
  assert.ok(report.results.every((result: any) => (
    result.outline.every((chapter: any) => (
      chapter.sections.every((section: any) => section.sectionTitle.length <= 200)
    ))
  )))
})

test('doc477 老版英语圈号 Unit 不把 Topics 栏拼进标题', () => {
  const result = generateGoldenOutlineReport({ manifestPath, documentIds: [477] }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.adapterFamily, 'english_legacy_units')
  assert.equal(result.parserEvidence.physicalPageOffset, 13)
  assert.ok(result.outline.length >= 10)
  assert.deepEqual(
    result.outline.slice(3, 6).map((node: any) => node.chapterTitle),
    [
      'I like music that I can dance to.',
      'You’re supposed to shake hands.',
      'Sad movies make me cry.',
    ],
  )
  assert.ok(result.outline.slice(0, 10).every((node: any) => (
    node.sections.map((child: any) => child.sectionNo).join('|') === 'A|B|SELF'
  )))
})

test('doc479 九下语文按目录布局生成 6 个完整单元和物理页', () => {
  const result = generateGoldenOutlineReport({ manifestPath, documentIds: [479] }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.subject, 'chinese')
  assert.equal(result.parserEvidence.physicalPageOffset, 7)
  assert.equal(result.bodyAnchorCount, 3)
  assert.equal(result.outline.length, 6)
  assert.deepEqual(result.outline.map((node: any) => node.sections.length), [5, 6, 7, 6, 6, 8])
  assert.equal(result.outline[0].sections[1].sectionTitle, '梅岭三章')
  assert.equal(result.outline[0].sections[1].sectionCode, '1-2')
  assert.equal(result.outline[0].sections[1].pageNumber, 12)
})

test('doc441 四上语文第一单元保留连续 1-1 到 1-4，不得漏掉 1-3', () => {
  const result = generateGoldenOutlineReport({ manifestPath, documentIds: [441] }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.deepEqual(
    result.outline[0].sections.slice(0, 4).map((section: any) => [
      section.sectionCode,
      section.sectionTitle,
    ]),
    [
      ['1-1', '观潮'],
      ['1-2', '走月亮'],
      ['1-3', '现代诗二首'],
      ['1-4', '繁星'],
    ],
  )
})

test('doc404 高中数学生产节点纳入主金标准报告', () => {
  const result = generateGoldenOutlineReport({ manifestPath, documentIds: [404] }).results[0]

  assert.equal(result.status, 'GOLDEN_READY')
  assert.equal(result.parserEvidence.subject, 'mathematics')
  assert.equal(result.outline.length, 6)
  assert.equal(result.outline[0].chapterLabel, '第六章')
  assert.deepEqual(
    result.outline[0].sections
      .filter((section: any) => /^6\./.test(section.sectionNo))
      .map((section: any) => section.sectionNo),
    ['6.1', '6.2', '6.3', '6.4'],
  )
  assert.deepEqual(
    result.outline[0].sections
      .filter((section: any) => section.sectionNo.startsWith('补充'))
      .map((section: any) => section.sectionTitle),
    [
      '阅读与思考 向量及向量符号的由来',
      '阅读与思考 海伦和秦九韶',
      '小结',
      '复习参考题6',
      '数学探究 用向量法研究三角形的性质',
    ],
  )
  assert.deepEqual(
    [result.outline.at(-1).chapterLabel, result.outline.at(-1).chapterTitle],
    ['附录', '部分中英文词汇索引'],
  )
})

test('页码偏移证据少于 3 个时必须拒绝', () => {
  const { offset, rejectionReasons } = require('../scripts/extract-textbook-golden-outline.js')
    .deriveStableOffset([
      { offset: 5 },
      { offset: 5 },
    ])
  assert.equal(offset, undefined)
  assert.deepEqual(rejectionReasons, ['BODY_ANCHOR_EVIDENCE_INSUFFICIENT'])
})

test('全量报告覆盖 84 个教材 PDF 且审阅 OCR 教材也通过', () => {
  const report = generateGoldenOutlineReport({ manifestPath })

  assert.equal(report.summary.total, 84)
  assert.equal(report.summary.accepted, 84)
  assert.equal(report.summary.rejected, 0)
  assert.equal(new Set(report.results.map((result: any) => result.fileHash)).size, 84)
  assert.deepEqual(
    Object.fromEntries(Object.entries(report.subjectCoverage).map(([subject, value]: any) => (
      [subject, value.total]
    ))),
    { geography: 9, biology: 9, english: 17, chemistry: 7, physics: 8, chinese: 17, mathematics: 17 },
  )
  assert.deepEqual(
    Object.fromEntries(Object.entries(report.subjectCoverage).map(([subject, value]: any) => (
      [subject, value.goldenReady]
    ))),
    { geography: 9, biology: 9, english: 17, chemistry: 7, physics: 8, chinese: 17, mathematics: 17 },
  )
  for (const result of report.results) {
    assert.ok(['GOLDEN_READY', 'REJECTED'].includes(result.status))
    assert.match(result.fileHash, /^[a-f0-9]{64}$/)
    assert.ok(Number.isInteger(result.totalPages) && result.totalPages > 0)
    assert.match(result.goldenOutlineHash, /^[a-f0-9]{64}$/)
    assert.equal(result.bodyAnchorCount, result.bodyAnchors.length)
    assert.ok(Array.isArray(result.issues))
    if (result.status === 'GOLDEN_READY') {
      assert.ok(result.bodyAnchorCount >= 3)
      assert.equal(new Set(result.bodyAnchors.map((anchor: any) => anchor.offset)).size, 1)
      assert.deepEqual(result.issues, [])
    } else {
      assert.ok(result.issues.length > 0)
    }
  }
})
