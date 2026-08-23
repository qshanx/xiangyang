import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolve } from 'node:path'

const {
  buildChineseGoldenOutlineCandidateReport,
  buildChineseGoldenFixtureReport,
  detectChineseFamily,
  loadChineseGoldenExpectations,
} = require('../scripts/lib/golden-chinese-outline.js')

const backendRoot = resolve(__dirname, '..')
const manifestPath = resolve(backendRoot, 'reports/mineru-staging/full-toc-manifest.json')
const fixturePath = resolve(__dirname, 'fixtures/chinese-golden-outline-expectations.json')
const outputRoot = resolve(backendRoot, 'reports/mineru-staging/full-toc-output')
const expectedSamples = new Map<number, Array<{ title: string; page: number }>>([
  [433, [{ title: '沁园春·长沙', page: 9 }, { title: '参与家乡文化建设', page: 81 }, { title: '词义的辨析和词语的使用', page: 135 }]],
  [434, [{ title: '子路、曾皙、冉有、公西华侍坐', page: 9 }, { title: '善用多媒介', page: 77 }, { title: '单元学习任务', page: 159 }]],
  [435, [{ title: '中国人民站起来了', page: 7 }, { title: '单元研习任务', page: 58 }, { title: '采用合理的论证方法', page: 102 }]],
  [436, [{ title: '氓', page: 7 }, { title: '单元研习任务', page: 72 }, { title: '单元研习任务', page: 114 }]],
  [437, [{ title: '社会历史的决定性基础', page: 7 }, { title: '荷花淀', page: 66 }, { title: '单元研习任务', page: 129 }]],
  [441, [{ title: '观潮', page: 6 }, { title: '语文园地', page: 61 }, { title: '语文园地', page: 124 }]],
  [446, [{ title: '白鹭', page: 6 }, { title: '二十年后的家乡', page: 66 }, { title: '语文园地', page: 120 }]],
  [455, [{ title: '草原', page: 9 }, { title: '笔尖流出的故事', page: 90 }, { title: '课外古诗词诵读', page: 141 }]],
  [456, [{ title: '北京的春节', page: 9 }, { title: '小抄写员', page: 66 }, { title: '专题学习活动 遨游汉字王国', page: 131 }]],
  [464, [{ title: '春', page: 9 }, { title: '纪念白求恩', page: 85 }, { title: '整本书阅读 《西游记》', page: 161 }]],
  [465, [{ title: '邓稼先', page: 9 }, { title: '课外古诗词诵读', page: 100 }, { title: '表达与呈现', page: 180 }]],
  [471, [{ title: '新闻阅读', page: 9 }, { title: '专题学习活动 人无信不立', page: 84 }, { title: '课外古诗词诵读', page: 170 }]],
  [472, [{ title: '社戏', page: 9 }, { title: '学习演讲词', page: 91 }, { title: '课外古诗词诵读', page: 163 }]],
  [478, [{ title: '学习鉴赏', page: 9 }, { title: '议论要言之有据', page: 70 }, { title: '课外古诗词诵读', page: 155 }]],
  [479, [{ title: '祖国啊, 我亲爱的祖国', page: 9 }, { title: '山水画的意境', page: 84 }, { title: '课外古诗词诵读', page: 154 }]],
  [480, [{ title: '古诗词三首', page: 7 }, { title: '语文园地', page: 65 }, { title: '语文园地', page: 140 }]],
  [481, [{ title: '古诗三首', page: 7 }, { title: '刷子李', page: 69 }, { title: '依依惜别', page: 122 }]],
])

test('语文金标准 fixture 覆盖 17 个唯一 PDF 且没有重复文档或哈希', () => {
  const fixture = loadChineseGoldenExpectations(fixturePath)
  assert.equal(fixture.records.length, 17)
  assert.equal(new Set(fixture.records.map((record: any) => record.documentId)).size, 17)
  assert.equal(new Set(fixture.records.map((record: any) => record.fileHash)).size, 17)
  assert.ok(fixture.records.every((record: any) => record.rootLabels.length === record.directChildCounts.length))
  assert.ok(fixture.records.every((record: any) => record.bodyAnchors.length >= 3))
})

test('三类语文版式由教材名确定性分流', () => {
  assert.equal(detectChineseFamily('【教材】人教版语文必修 上册.pdf'), 'chinese_pep_high_mixed_unit')
  assert.equal(detectChineseFamily('【教材】四年级上册语文人教部编版.pdf'), 'chinese_pep_primary_two_column')
  assert.equal(detectChineseFamily('【教材】九年级下册语文人教版（五·四学制）.pdf'), 'chinese_pep_54_mixed_unit')
  assert.equal(detectChineseFamily('【教材】七年级数学.pdf'), undefined)
})

test('逐本核对 manifest、MinerU 目录页、稳定 offset 与正文锚点', () => {
  const report = buildChineseGoldenFixtureReport({ manifestPath, fixturePath, outputRoot })

  assert.deepEqual(report.summary, {
    total: 17,
    fixtureReady: 17,
    reviewRequired: 0,
  })
  assert.ok(report.results.every((result: any) => result.status === 'GOLDEN_FIXTURE_READY'))
  assert.ok(report.results.every((result: any) => result.bodyAnchorCount >= 3))
  assert.ok(report.results.every((result: any) => result.evidence.anchorMisses.length === 0))
  assert.ok(report.results.every((result: any) => result.evidence.tocPageMisses.length === 0))
  assert.ok(report.results.every((result: any) => result.evidence.offsets.length === 1))
})

test('关键历史误识别被精确计数锁住', () => {
  const records = loadChineseGoldenExpectations(fixturePath).records
  const byId = new Map<number, any>(
    records.map((record: any) => [record.documentId, record]),
  )

  assert.deepEqual(byId.get(479).directChildCounts, [5, 6, 7, 6, 6, 8])
  assert.equal(byId.get(479).rootLabels.length, 6)
  assert.deepEqual(byId.get(471).directChildCounts, [9, 7, 8, 7, 7, 7])
  assert.equal(byId.get(481).directChildCounts[7], 2)
  assert.equal(byId.get(441).directChildCounts.reduce((sum: number, count: number) => sum + count, 0), 49)
})

test('doc441 第五单元保留两篇习作例文及各自物理页', () => {
  const report = buildChineseGoldenOutlineCandidateReport({
    manifestPath,
    fixturePath,
    outputRoot,
  })
  const result = report.results.find((item: any) => item.documentId === 441)
  const unit = result.outline.find((item: any) => item.chapterLabel === '第五单元')

  assert.deepEqual(
    unit.sections.slice(2, 5).map((section: any) => ({
      sectionNo: section.sectionNo,
      sectionTitle: section.sectionTitle,
      pageNumber: section.pageNumber,
    })),
    [
      { sectionNo: '习作例文1', sectionTitle: '我家的杏熟了', pageNumber: 72 },
      { sectionNo: '习作例文2', sectionTitle: '小木船', pageNumber: 74 },
      { sectionNo: '习作', sectionTitle: '生活万花筒', pageNumber: 76 },
    ],
  )
})

test('语文人工复核标题与同板块多篇例文都输出独立有序小节', () => {
  const report = buildChineseGoldenOutlineCandidateReport({
    manifestPath,
    fixturePath,
    outputRoot,
  })
  const sections = (documentId: number, chapterLabel: string) => (
    report.results.find((item: any) => item.documentId === documentId)
      .outline.find((item: any) => item.chapterLabel === chapterLabel)
      .sections
  )

  assert.equal(sections(433, '第二单元').find((item: any) => item.sectionNo === '6').sectionTitle, '芣苢')
  assert.deepEqual(
    sections(441, '第四单元').slice(3, 5).map((item: any) => [item.sectionCode, item.sectionTitle, item.pageNumber]),
    [['4-4', '女娲补天', 58], ['4-5', '我和____过一天', 60]],
  )
  assert.equal(sections(446, '第七单元')[4].sectionTitle, '______即景')
  assert.deepEqual(
    sections(446, '第五单元').slice(2).map((item: any) => [item.sectionNo, item.sectionTitle, item.sectionCode, item.pageNumber]),
    [
      ['习作例文1', '鲸', '5-3', 75],
      ['习作例文2', '风向袋的制作', '5-4', 77],
      ['习作', '介绍一种事物', '5-5', 78],
    ],
  )
  assert.deepEqual(
    sections(480, '第五单元').slice(2).map((item: any) => [item.sectionNo, item.sectionTitle, item.sectionCode, item.pageNumber]),
    [
      ['习作例文1', '颐和园', '5-3', 75],
      ['习作例文2', '七月的天山', '5-4', 77],
      ['习作', '游', '5-5', 79],
    ],
  )
  assert.equal(sections(481, '第三单元')[4].sectionTitle, '他____了')
  assert.deepEqual(
    sections(481, '第四单元').slice(2).map((item: any) => [item.sectionNo, item.sectionTitle, item.sectionCode, item.pageNumber]),
    [
      ['习作例文1', '我的朋友容容', '4-3', 73],
      ['习作例文2', '小守门员和他的观众们', '4-4', 75],
      ['习作', '形形色色的人', '4-5', 77],
    ],
  )
})

test('doc455 第六单元保持正确活动父级、课文编号与物理页', () => {
  const report = buildChineseGoldenOutlineCandidateReport({
    manifestPath,
    fixturePath,
    outputRoot,
  })
  const result = report.results.find((item: any) => item.documentId === 455)
  const unit = result.outline.find((item: any) => item.chapterLabel === '第六单元')

  assert.equal(unit.chapterTitle, '活动·探究')
  assert.deepEqual(
    unit.sections.slice(1, 3).map((section: any) => ({
      sectionNo: section.sectionNo,
      sectionTitle: section.sectionTitle,
      pageNumber: section.pageNumber,
    })),
    [
      { sectionNo: '18', sectionTitle: '毛主席在花山', pageNumber: 112 },
      { sectionNo: '19', sectionTitle: '十里长街送总理', pageNumber: 114 },
    ],
  )
  assert.equal(
    unit.sections.some((section: any) => section.sectionNo === '专题学习活动2'),
    false,
  )
})

test('fixture 只能作为待集成证据，不伪装成生产 GOLDEN_READY', () => {
  const report = buildChineseGoldenFixtureReport({ manifestPath, fixturePath, outputRoot })
  assert.ok(report.results.every((result: any) => result.status !== 'GOLDEN_READY'))
  assert.ok(report.results.every((result: any) => result.activationAllowed === false))
})

test('生产候选逐本返回全部父子节点，而不是只返回计数', () => {
  const expectations = loadChineseGoldenExpectations(fixturePath).records
  const expectedByDocumentId = new Map<number, any>(
    expectations.map((record: any) => [record.documentId, record]),
  )
  const report = buildChineseGoldenOutlineCandidateReport({
    manifestPath,
    fixturePath,
    outputRoot,
  })

  assert.deepEqual(report.summary, {
    total: 17,
    candidateReady: 17,
    reviewRequired: 0,
    parentCount: 110,
    sectionCount: 634,
  })
  for (const result of report.results) {
    const expected = expectedByDocumentId.get(result.documentId)
    assert.equal(result.outline.length, expected.rootLabels.length)
    assert.deepEqual(
      result.outline.map((parent: any) => parent.sections.length),
      expected.directChildCounts,
    )
    assert.ok(result.outline.every((parent: any) => parent.sections.length > 0))
  }
})

test('候选的首中末节点均有正文页证据，编号唯一且顺序稳定', () => {
  const report = buildChineseGoldenOutlineCandidateReport({
    manifestPath,
    fixturePath,
    outputRoot,
  })

  for (const result of report.results) {
    assert.equal(result.status, 'GOLDEN_CANDIDATE_READY')
    assert.equal(result.activationAllowed, false)
    const sections = result.outline.flatMap((parent: any) => parent.sections)
    const samples = [sections[0], sections[Math.floor(sections.length / 2)], sections.at(-1)]
    assert.ok(samples.every((section: any) => Number.isInteger(section.pageNumber)))
    assert.ok(samples.every((section: any) => section.evidence?.physicalPageVerified === true))
    assert.deepEqual(
      samples.map((section: any) => ({ title: section.sectionTitle, page: section.pageNumber })),
      expectedSamples.get(result.documentId),
    )

    const sectionCodes = sections.map((section: any) => section.sectionCode)
    assert.equal(new Set(sectionCodes).size, sectionCodes.length)
    assert.deepEqual(
      sectionCodes,
      result.outline.flatMap((parent: any, parentIndex: number) => (
        parent.sections.map((_: any, sectionIndex: number) => `${parentIndex + 1}-${sectionIndex + 1}`)
      )),
    )
    assert.ok(result.outline.every((parent: any) => (
      Number.isInteger(parent.pageStart)
      && Number.isInteger(parent.pageEnd)
      && parent.pageStart <= parent.pageEnd
    )))
    assert.ok(result.outline.every((parent: any) => (
      parent.sections.every((section: any) => (
        section.pageNumber >= parent.pageStart
        && section.pageNumber <= parent.pageEnd
      ))
    )))
    assert.ok(result.outline.every((parent: any) => (
      new Set(parent.sections.map((section: any) => section.sectionNo)).size
      === parent.sections.length
    )))
    assert.ok(sections.every((section: any) => !/^\d+$/u.test(section.sectionTitle)))
  }
})

test('候选字段满足 DocumentOutline 与 DocumentSection 的数据库长度', () => {
  const report = buildChineseGoldenOutlineCandidateReport({
    manifestPath,
    fixturePath,
    outputRoot,
  })
  for (const result of report.results) {
    for (const parent of result.outline) {
      assert.ok(parent.chapterTitle.length <= 200)
      for (const section of parent.sections) {
        assert.ok(section.sectionNo.length <= 20)
        assert.ok(section.sectionTitle.length <= 200)
        assert.ok(section.sectionCode.length <= 20)
      }
    }
  }
})
