import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { OutlinePageContent, OutlineService } from '../src/outline/outline.service'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfjs = require('pdfjs-dist/build/pdf.js')

const EXPECTED_SHA256 = '0e64d7d43493a0142e36b3cbc2c02203d34b29e624f3843d568602aa9821cf19'
const DEFAULT_PDF = resolve(__dirname, '../uploads/1784449810789-784941025.pdf')

const expected = [
  ['第一单元', '阅读', 8, 23, [
    ['1', '祖国啊，我亲爱的祖国 / 舒婷', 9], ['2*', '梅岭三章 / 陈毅', 12],
    ['3*', '短诗五首', 14], ['4', '海燕 / 高尔基', 17], ['写作', '学习扩写', 22],
  ]],
  ['第二单元', '', 24, 53, [
    ['5', '孔乙己 / 鲁迅', 25], ['6', '变色龙 / 契诃夫', 30], ['7*', '溜索 / 阿城', 35],
    ['8*', '蒲柳人家（节选）/ 刘绍棠', 40], ['写作', '审题立意', 49],
    ['综合性学习', '岁月如歌——我们的初中生活', 51],
  ]],
  ['第三单元', '阅读', 54, 77, [
    ['9', '鱼我所欲也 / 《孟子》', 55], ['10*', '唐雎不辱使命 / 《战国策》', 58],
    ['11', '送东阳马生序 / 宋濂', 61], ['12', '词四首', 64], ['写作', '布局谋篇', 69],
    ['名著导读', '《儒林外史》 讽刺作品的阅读', 71], ['课外古诗词诵读', '课外古诗词诵读', 76],
  ]],
  ['第四单元', '阅读', 78, 102, [
    ['13', '短文两篇', 79], ['14', '山水画的意境 / 李可染', 84], ['15*', '无言之美 / 朱光潜', 88],
    ['16*', '驱遣我们的想象 / 叶圣陶', 93], ['写作', '修改润色', 97], ['口语交际', '辩论', 100],
  ]],
  ['第五单元', '活动·探究', 103, 129, [
    ['任务一', '阅读与思考', 104], ['17', '屈原（节选）/ 郭沫若', 105],
    ['18', '天下第一楼（节选）/ 何冀平', 111], ['19', '枣儿 / 孙鸿', 120],
    ['任务二', '准备与排练', 126], ['任务三', '演出与评议', 127],
  ]],
  ['第六单元', '阅读', 130, 158, [
    ['20', '曹刿论战 / 《左传》', 131], ['21*', '邹忌讽齐王纳谏 / 《战国策》', 134],
    ['22*', '陈涉世家 / 司马迁', 136], ['23', '出师表 / 诸葛亮', 140], ['24', '诗词曲五首', 144],
    ['写作', '有创意地表达', 148], ['名著导读', '《简·爱》 外国小说的阅读', 150],
    ['课外古诗词诵读', '课外古诗词诵读', 154],
  ]],
]

async function main() {
  const pdfPath = resolve(process.argv[2] || DEFAULT_PDF)
  const bytes = readFileSync(pdfPath)
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  assert.equal(sha256, EXPECTED_SHA256, '试点 PDF 哈希与已验收原件不一致')

  const document = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise
  assert.equal(document.numPages, 158, '试点 PDF 物理页数不一致')
  const pages: OutlinePageContent[] = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber)
    const text = await page.getTextContent()
    pages.push({
      pageNumber,
      pageType: 'body',
      content: text.items.map((item: any) => item.str || '').join(' '),
    })
  }

  const service = new OutlineService({} as any)
  const outline = service.extractOutlineFromPages(pages)
  const signature = outline.map(entry => [
    entry.chapterLabel,
    entry.chapterTitle,
    entry.pageStart,
    entry.pageEnd,
    entry.sections.map(section => [section.sectionNo, section.sectionTitle, section.pageNumber]),
  ])
  assert.deepEqual(signature, expected, '实际提取的全量章节树与黄金目录不一致')

  const validation = service.validateOutlineCandidate(outline, document.numPages)
  assert.equal(validation.ok, true, JSON.stringify(validation.issues))
  const numberedLessonCount = outline.reduce(
    (total, entry) => total + entry.sections.filter(section => /^\d+\*?$/.test(section.sectionNo)).length,
    0,
  )
  assert.equal(numberedLessonCount, 24)
  assert.equal(outline.reduce((total, entry) => total + entry.sections.length, 0), 38)

  console.log(JSON.stringify({
    status: 'PASSED',
    pdfPath,
    sha256,
    physicalPages: document.numPages,
    units: outline.length,
    numberedLessons: numberedLessonCount,
    allOutlineItems: 38,
    missingLesson13: false,
    taskOnePhysicalPage: outline[4].sections[0].pageNumber,
  }, null, 2))
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
