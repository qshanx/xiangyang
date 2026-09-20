import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { OutlineService } from '../src/outline/outline.service'

test('getOutline 从已绑定 chunk 元数据恢复稳定 sectionCode，避免目录显示 1、2、4 断档', async () => {
  const prisma: any = {
    documentOutline: {
      findMany: async () => [{
        chapterNo: 1,
        chapterLabel: '第一单元',
        chapterTitle: '',
        pageStart: 9,
        pageEnd: 24,
        sourceText: '',
        confidence: 'high',
        sections: [
          { sectionNo: '1', sectionTitle: '祖国啊，我亲爱的祖国', pageNumber: 9 },
          { sectionNo: '2', sectionTitle: '梅岭三章', pageNumber: 12 },
          { sectionNo: '3', sectionTitle: '短诗五首', pageNumber: 14 },
          { sectionNo: '4', sectionTitle: '海燕', pageNumber: 17 },
          { sectionNo: '写作', sectionTitle: '学习扩写', pageNumber: 22 },
        ],
      }],
    },
    knowledgeChunk: {
      findMany: async () => [
        ['1-1', '祖国啊，我亲爱的祖国', 9],
        ['1-2', '梅岭三章', 12],
        ['1-3', '短诗五首', 14],
        ['1-4', '海燕', 17],
        ['1-5', '学习扩写', 22],
      ].map(([sectionCode, title, pageStart]) => ({
        metadata: {
          chapterPath: '第一单元',
          sectionPath: `第一单元 / ${title}`,
          sectionCode,
          pageStart,
        },
      })),
    },
  }
  const service = new OutlineService(prisma)

  const result = await service.getOutline(479)

  assert.deepEqual(result[0].sections.map(section => section.sectionCode), [
    '1-1', '1-2', '1-3', '1-4', '1-5',
  ])
})

test('getOutline 在正文切片晚于目录起始页时仍按章节路径恢复 sectionCode', async () => {
  const prisma: any = {
    documentOutline: {
      findMany: async () => [{
        chapterNo: 1,
        chapterLabel: '第一章',
        chapterTitle: '空间向量与立体几何',
        pageStart: 6,
        pageEnd: 54,
        sourceText: '',
        confidence: 'high',
        sections: [{
          sectionNo: '1.1',
          sectionTitle: '空间向量及其运算',
          pageNumber: 7,
        }],
      }],
    },
    knowledgeChunk: {
      findMany: async () => [{
        metadata: {
          chapterPath: '第一章 空间向量与立体几何',
          sectionPath: '第一章 空间向量与立体几何 / 1.1 空间向量及其运算',
          sectionCode: '1-1',
          pageStart: 8,
        },
      }],
    },
  }
  const service = new OutlineService(prisma)

  const result = await service.getOutline(408)

  assert.equal(result[0].sections[0].sectionCode, '1-1')
  assert.equal(result[0].sections[0].pageNumber, 7)
})

test('getOutline 为无正文绑定的单层已验收目录生成稳定位置编号', async () => {
  const prisma: any = {
    documentOutline: {
      findMany: async () => [{
        chapterNo: 4,
        chapterLabel: '第四单元',
        chapterTitle: '',
        pageStart: 77,
        pageEnd: 90,
        sourceText: '',
        confidence: 'high',
        sections: [
          { sectionNo: '活动1', sectionTitle: '认识多媒介', pageNumber: 77 },
          { sectionNo: '活动2', sectionTitle: '善用多媒介', pageNumber: 78 },
        ],
      }],
    },
    knowledgeChunk: { findMany: async () => [] },
  }
  const service = new OutlineService(prisma)

  const result = await service.getOutline(434)

  assert.deepEqual(result[0].sections.map(section => section.sectionCode), ['4-1', '4-2'])
})

test('getOutline 为跨页分块未覆盖的跨学科主题恢复 X 编号，不误作普通小节', async () => {
  const prisma: any = {
    documentOutline: {
      findMany: async () => [{
        chapterNo: 9,
        chapterLabel: '第九章',
        chapterTitle: '西北地区',
        pageStart: 86,
        pageEnd: 98,
        sourceText: '',
        confidence: 'high',
        sections: [
          { sectionNo: '第一节', sectionTitle: '自然特征与农业', pageNumber: 87 },
          { sectionNo: '第二节', sectionTitle: '干旱的宝地——塔里木盆地', pageNumber: 91 },
          { sectionNo: '【跨学科主题学习】', sectionTitle: '认识地名的由来和演变', pageNumber: 96 },
        ],
      }],
    },
    knowledgeChunk: {
      findMany: async () => [{
        metadata: {
          chapterPath: '第九章 西北地区',
          sectionPath: '第九章 西北地区 / 第二节 干旱的宝地——塔里木盆地',
          sectionCode: '9-2',
          pageStart: 95,
        },
      }],
    },
  }
  const service = new OutlineService(prisma)

  const result = await service.getOutline(458)

  assert.deepEqual(result[0].sections.map(section => section.sectionCode), ['9-1', '9-2', '9-X1'])
})

test('getOutline 不采信串入其他章节编号的正文绑定', async () => {
  const prisma: any = {
    documentOutline: {
      findMany: async () => [{
        chapterNo: 2,
        chapterLabel: '第六章',
        chapterTitle: '数据的收集与整理',
        pageStart: 52,
        pageEnd: 69,
        sourceText: '',
        confidence: 'high',
        sections: [
          { sectionNo: '1', sectionTitle: '数据的收集', pageNumber: 52 },
          { sectionNo: '2', sectionTitle: '数据的表示', pageNumber: 57 },
          { sectionNo: '3', sectionTitle: '数据的分析', pageNumber: 62 },
          { sectionNo: '4', sectionTitle: '复习题', pageNumber: 67 },
          { sectionNo: '回顾', sectionTitle: '回顾与思考', pageNumber: 69 },
        ],
      }],
    },
    knowledgeChunk: {
      findMany: async () => [{
        metadata: {
          chapterPath: '第六章 数据的收集与整理',
          sectionPath: '第六章 数据的收集与整理 / 回顾与思考',
          sectionCode: '2-5',
          pageStart: 69,
        },
      }],
    },
  }
  const service = new OutlineService(prisma)

  const result = await service.getOutline(450)

  assert.deepEqual(result[0].sections.map(section => section.sectionCode), [
    '6-1', '6-2', '6-3', '6-4', '6-5',
  ])
})

test('extracts a textbook hierarchy from fused TOC pages and maps entries to PDF pages', () => {
  const service = new OutlineService({} as any)
  const pages = [
    {
      pageNumber: 6,
      pageType: 'toc',
      content: '目录 第七章 二元一次方程组 1 认识二元一次方程组 ……………… 2 2 二元一次方程组的解法 ……………… 6 回顾与思考 ……………… 33 复习题 ……………… 34 第八章 证明 1 为什么要证明 ……………… 38',
    },
    {
      pageNumber: 7,
      pageType: 'toc',
      content: '综合与实践 生活中的“一次模型” ……………… 178 七巧板 ……………… 179 总复习题 ……………… 181',
    },
    { pageNumber: 8, pageType: 'body', content: '第七章 二元一次方程组 本章导语' },
    { pageNumber: 9, pageType: 'body', content: '1 认识二元一次方程组' },
    { pageNumber: 13, pageType: 'body', content: '2 二元一次方程组的解法' },
    { pageNumber: 40, pageType: 'body', content: '回顾与思考' },
    { pageNumber: 41, pageType: 'exercise', content: '复习题' },
    { pageNumber: 44, pageType: 'body', content: '第八章 证明 本章导语' },
    { pageNumber: 45, pageType: 'body', content: '1 为什么要证明' },
    { pageNumber: 185, pageType: 'body', content: '综合与实践 生活中的“一次模型”' },
    { pageNumber: 186, pageType: 'body', content: '七巧板' },
    { pageNumber: 188, pageType: 'exercise', content: '总复习题' },
    { pageNumber: 193, pageType: 'body', content: '本书末页' },
  ]

  const result = (service as any).extractOutlineFromPages(pages)

  assert.deepEqual(
    result.map((entry: any) => [entry.chapterLabel, entry.chapterTitle, entry.pageStart, entry.pageEnd]),
    [
      ['第七章', '二元一次方程组', 8, 43],
      ['第八章', '证明', 44, 184],
      ['综合与实践', '', 185, 187],
      ['总复习题', '', 188, 193],
    ],
  )
  assert.deepEqual(result[0].sections.map((section: any) => [section.sectionNo, section.sectionTitle, section.pageNumber]), [
    ['1', '认识二元一次方程组', 9],
    ['2', '二元一次方程组的解法', 13],
    ['回顾', '回顾与思考', 40],
    ['复习题', '复习题', 41],
  ])
  assert.deepEqual(result[2].sections.map((section: any) => [section.sectionTitle, section.pageNumber]), [
    ['生活中的“一次模型”', 185],
    ['七巧板', 186],
  ])
})

test('does not expose printed page numbers as PDF links when the offset cannot be verified', () => {
  const service = new OutlineService({} as any)
  const result = service.extractOutlineFromPages([
    {
      pageNumber: 3,
      pageType: 'toc',
      content: '目录 第一章 数与式 1 代数式 ……………… 1 2 整式 ……………… 8',
    },
    { pageNumber: 4, pageType: 'body', content: '第一章 数与式' },
    { pageNumber: 20, pageType: 'body', content: '本章练习' },
  ])

  assert.equal(result.length, 1)
  assert.deepEqual(result[0].sections.map(section => section.pageNumber), [undefined, undefined])
})

test('rejects false chapter headings when only the tail of a textbook was parsed', () => {
  const service = new OutlineService({} as any)
  const result = service.extractOutlineFromPages([
    { pageNumber: 100, pageType: 'body', content: '梅兰芳不再登台。\n一 登台' },
    { pageNumber: 101, pageType: 'body', content: '周恩来在东北读书。\n二 SR' },
    { pageNumber: 135, pageType: 'body', content: '本册教材的封底。\n四 周恩来' },
  ])

  assert.deepEqual(result, [])
})

test('rejects bare numbered body phrases when no matching chapter heading exists', () => {
  const service = new OutlineService({} as any)
  const result = service.extractOutlineFromPages([
    { pageNumber: 1, pageType: 'title_page', content: '四年级语文教科书' },
    { pageNumber: 100, pageType: 'body', content: '梅兰芳不再登台。\n一 登台' },
    { pageNumber: 101, pageType: 'body', content: '周恩来在东北读书。\n二 SR' },
    { pageNumber: 135, pageType: 'body', content: '本册教材的封底。\n四 周恩来' },
  ])

  assert.deepEqual(result, [])
})

test('extracts Chinese unit textbooks from TOC leaders without storing dots as titles', () => {
  const service = new OutlineService({} as any)
  const result = service.extractOutlineFromPages([
    {
      pageNumber: 5,
      pageType: 'toc',
      content: '目录 第 一 单元 ..................................... 1 1 观潮 ..................................... 2 2 走月亮 .................................. 6 第 二 单元 .................................... 15 5 一个豆荚里的五粒豆 ................. 16',
    },
    { pageNumber: 6, pageType: 'body', content: '第一单元 人文主题' },
    { pageNumber: 7, pageType: 'body', content: '1 观潮' },
    { pageNumber: 11, pageType: 'body', content: '2 走月亮' },
    { pageNumber: 20, pageType: 'body', content: '第二单元 人文主题' },
    { pageNumber: 21, pageType: 'body', content: '5 一个豆荚里的五粒豆' },
  ])

  assert.deepEqual(
    result.map(entry => [entry.chapterLabel, entry.chapterTitle, entry.pageStart, entry.pageEnd]),
    [
      ['第一单元', '', 6, 19],
      ['第二单元', '', 20, 21],
    ],
  )
  assert.deepEqual(result[0].sections.map(section => [section.sectionNo, section.sectionTitle, section.pageNumber]), [
    ['1', '观潮', 7],
    ['2', '走月亮', 11],
  ])
})

test('extracts all Chinese lessons from a multi-column TOC without dot leaders', () => {
  const service = new OutlineService({} as any)
  const result = service.extractOutlineFromPages([
    {
      pageNumber: 4,
      pageType: 'body',
      content: 'I 目 录 第一单元 第二单元 阅读 1 祖国啊，我亲爱的祖国 / 舒婷 2 2* 梅岭三章 / 陈毅 5 3* 短诗五首 7 4 海燕 / 高尔基 10 写作 学习扩写 15 阅读 5 孔乙己 / 鲁迅 18 6 变色龙 / 契诃夫 23 写作 审题立意 42',
    },
    { pageNumber: 8, pageType: 'body', content: '诗歌阅读学习要求 第一单元' },
    { pageNumber: 9, pageType: 'body', content: '阅读 第一单元 1 祖国啊，我亲爱的祖国 舒婷' },
    { pageNumber: 12, pageType: 'body', content: '阅读 2 梅岭三章 陈毅' },
    { pageNumber: 14, pageType: 'body', content: '正文首段 OCR 未保留课题标题' },
    { pageNumber: 17, pageType: 'body', content: '阅读 4 海燕 高尔基' },
    { pageNumber: 22, pageType: 'body', content: '写作 学习扩写' },
    { pageNumber: 24, pageType: 'body', content: '小说阅读学习要求 第二单元' },
    { pageNumber: 25, pageType: 'body', content: '阅读 第二单元 5 孔乙己 鲁迅' },
    { pageNumber: 30, pageType: 'body', content: '阅读 6 变色龙 契诃夫' },
    { pageNumber: 49, pageType: 'body', content: '写作 审题立意' },
    { pageNumber: 53, pageType: 'body', content: '第二单元结束' },
  ])

  assert.deepEqual(
    result.map(entry => [entry.chapterLabel, entry.pageStart, entry.pageEnd]),
    [['第一单元', 8, 23], ['第二单元', 24, 53]],
  )
  assert.deepEqual(result[0].sections.map(section => [section.sectionNo, section.sectionTitle, section.pageNumber]), [
    ['1', '祖国啊，我亲爱的祖国 / 舒婷', 9],
    ['2*', '梅岭三章 / 陈毅', 12],
    ['3*', '短诗五首', 14],
    ['4', '海燕 / 高尔基', 17],
    ['写作', '学习扩写', 22],
  ])
  assert.deepEqual(result[1].sections.map(section => [section.sectionNo, section.sectionTitle, section.pageNumber]), [
    ['5', '孔乙己 / 鲁迅', 25],
    ['6', '变色龙 / 契诃夫', 30],
    ['写作', '审题立意', 49],
  ])
})

test('多栏语文目录中的任务应定位到正文标题页而不是单元导语页', () => {
  const service = new OutlineService({} as any)
  const result = service.extractOutlineFromPages([
    {
      pageNumber: 4,
      pageType: 'body',
      content: 'I 目 录 第一单元 第二单元 阅读 1 示例课文 2 写作 学习仿写 6 任务一 阅读与思考 12 任务二 写作实践 16',
    },
    { pageNumber: 8, pageType: 'body', content: '第一单元 阅读学习要求' },
    { pageNumber: 9, pageType: 'body', content: '1 示例课文' },
    { pageNumber: 13, pageType: 'body', content: '写作 学习仿写' },
    { pageNumber: 20, pageType: 'body', content: '第二单元 任务一 阅读与思考 单元导语' },
    { pageNumber: 21, pageType: 'body', content: '任务一 任务一 阅读与思考' },
    { pageNumber: 27, pageType: 'body', content: '任务二 写作实践' },
    { pageNumber: 30, pageType: 'body', content: '教材末页' },
  ])

  assert.deepEqual(result[1].sections.map(section => [
    section.sectionNo,
    section.sectionTitle,
    section.pageNumber,
  ]), [
    ['任务一', '阅读与思考', 21],
    ['任务二', '写作实践', 27],
  ])
})

test('多栏语文目录的短课题必须命中“编号+课题”正文标题，不能命中前文同词', () => {
  const service = new OutlineService({} as any)
  const result = service.extractOutlineFromPages([
    {
      pageNumber: 4,
      pageType: 'body',
      content: 'I 目 录 第一单元 第二单元 阅读 1 山河 2 阅读 2 故乡 18',
    },
    { pageNumber: 8, pageType: 'body', content: '第一单元 阅读学习要求' },
    { pageNumber: 9, pageType: 'body', content: '阅读 1 山河' },
    { pageNumber: 10, pageType: 'body', content: '我离开故乡多年，山河依旧。' },
    { pageNumber: 20, pageType: 'body', content: '第二单元 阅读学习要求' },
    { pageNumber: 21, pageType: 'body', content: '回到故乡的路上。阅读 2 故 乡 鲁迅' },
    { pageNumber: 30, pageType: 'body', content: '教材末页' },
  ])

  assert.deepEqual(result[0].sections.map(section => section.sectionNo), ['1'])
  assert.deepEqual(
    result[1].sections.map(section => [section.sectionNo, section.sectionTitle, section.pageNumber]),
    [['2', '故乡', 21]],
  )
})

test('目录页码偏移出现 2:2 平局时不得用任一偏移猜测缺失课文页', () => {
  const service = new OutlineService({} as any)
  const result = service.extractOutlineFromPages([
    {
      pageNumber: 4,
      pageType: 'body',
      content: 'I 目 录 第一单元 第二单元 阅读 1 甲山 2 2 乙水 5 阅读 3 丙林 8 4 丁原 11 5 戊海 14',
    },
    { pageNumber: 6, pageType: 'body', content: '第一单元 阅读导语' },
    { pageNumber: 10, pageType: 'body', content: '阅读 1 甲山' },
    { pageNumber: 13, pageType: 'body', content: '阅读 2 乙水' },
    { pageNumber: 14, pageType: 'body', content: '第二单元 阅读导语' },
    { pageNumber: 15, pageType: 'body', content: '阅读 3 丙林' },
    { pageNumber: 18, pageType: 'body', content: '阅读 4 丁原' },
    { pageNumber: 22, pageType: 'body', content: '普通正文，这一页没有第五课标题' },
    { pageNumber: 30, pageType: 'body', content: '教材末页' },
  ])

  assert.deepEqual(result.flatMap(entry => entry.sections.map(section => section.sectionNo)), [
    '1', '2', '3', '4',
  ])
})

test('中英混排短课题保留拉丁字母并精确命中正文标题', () => {
  const service = new OutlineService({} as any)
  const result = service.extractOutlineFromPages([
    {
      pageNumber: 4,
      pageType: 'body',
      content: 'I 目 录 第一单元 第二单元 阅读 1 AI时代 2 阅读 2 DNA之谜 12',
    },
    { pageNumber: 6, pageType: 'body', content: '第一单元 阅读导语' },
    { pageNumber: 9, pageType: 'body', content: '阅读 1 AI时代' },
    { pageNumber: 16, pageType: 'body', content: '第二单元 阅读导语' },
    { pageNumber: 19, pageType: 'body', content: '阅读 2 DNA之谜' },
    { pageNumber: 24, pageType: 'body', content: '教材末页' },
  ])

  assert.deepEqual(result.flatMap(entry => entry.sections.map(section => [
    section.sectionNo,
    section.sectionTitle,
    section.pageNumber,
  ])), [
    ['1', 'AI时代', 9],
    ['2', 'DNA之谜', 19],
  ])
})
