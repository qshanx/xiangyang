import * as assert from 'node:assert/strict'
import { test } from 'node:test'

const {
  buildSupplementalBookPlan,
  selectContentTargets,
} = require('../scripts/generate-textbook-content-context-plan.js')

const chunks = [
  {
    id: 11,
    chunkIndex: 1,
    content: '这是第一个正文切片，用于验证教材开头内容能被检索和溯源。',
    metadata: { chapterPath: '第一章 开篇', sectionPath: '第一章 开篇 / 第一节 起点', sectionCode: '1-1', pageStart: 8, pageEnd: 9 },
  },
  {
    id: 12,
    chunkIndex: 2,
    content: '【教材目录】第一章 开篇 第二章 中段',
    metadata: { chapterPath: '教材目录与章节结构', sectionCode: '0', pageStart: 4, pageEnd: 5 },
  },
  {
    id: 13,
    chunkIndex: 3,
    content: '这是中间的正文切片，需要通过连续对话追问它的章节和页码。',
    metadata: { chapterPath: '第二章 中段', sectionPath: '第二章 中段 / 第二节 承接', sectionCode: '2-2', pageStart: 50, pageEnd: 51 },
  },
  {
    id: 14,
    chunkIndex: 4,
    content: '这是最后的正文切片，用于证明教材末尾也没有因为分块而丢失。',
    metadata: { chapterPath: '第三章 结尾', sectionPath: '第三章 结尾 / 第三节 收束', sectionCode: '3-3', pageStart: 98, pageEnd: 99 },
  },
]

test('正文验收目标排除目录后选出首中末三个不同切片', () => {
  const targets = selectContentTargets(chunks)

  assert.deepEqual(targets.map((target: any) => target.chunkId), [11, 13, 14])
  assert.deepEqual(targets.map((target: any) => target.position), ['FIRST', 'MIDDLE', 'LAST'])
  assert.deepEqual(targets.map((target: any) => target.sectionCode), ['1-1', '2-2', '3-3'])
  assert.ok(targets.every((target: any) => target.goldenEvidenceText.length >= 12))
})

test('正文验收目标只选正式小节并排除前后置、附录、索引和出版信息', () => {
  const mixedChunks = [
    {
      id: 21,
      chunkIndex: 1,
      content: '这是教材封面和编写说明，不应成为正文验收题。',
      metadata: { chapterPath: '教材前置内容', sectionPath: '教材前置内容 / 编写说明', sectionCode: '0-1', pageStart: 2 },
    },
    {
      id: 22,
      chunkIndex: 2,
      content: '这只是第一章的根节点导语，没有小节编号，不作正文抽样。',
      metadata: { chapterPath: '第一章 开篇', sectionPath: '第一章 开篇', sectionCode: '1', pageStart: 8 },
    },
    {
      id: 23,
      chunkIndex: 3,
      content: '这是第一个有明确父子章节编号的教学正文，用于验收开头内容。',
      metadata: { chapterPath: '第一章 开篇', sectionPath: '第一章 开篇 / 第一节 起点', sectionCode: '1-1', pageStart: 10 },
    },
    {
      id: 24,
      chunkIndex: 4,
      content: 'Read the lesson and explain how the characters solve the central problem together.',
      metadata: { chapterPath: 'UNIT 2 Growing Together', sectionPath: 'UNIT 2 Growing Together / LESSON 2 Work together', sectionCode: '2-LESSON 2', pageStart: 50 },
    },
    {
      id: 25,
      chunkIndex: 5,
      content: '这是末章中带正式小节编号的教学正文，用于验收末尾内容。',
      metadata: { chapterPath: '第三章 收束', sectionPath: '第三章 收束 / 第三节 应用', sectionCode: '3-3', pageStart: 90 },
    },
    {
      id: 26,
      chunkIndex: 6,
      content: '这是识字表、写字表和词语表的汇总内容，不应被选为末尾正文。',
      metadata: { chapterPath: '教材附录内容', sectionPath: '附录 / 词语表', sectionCode: '9-1', pageStart: 120 },
    },
    {
      id: 27,
      chunkIndex: 7,
      content: 'Vocabulary in alphabetical order and irregular verbs for reference after the lessons.',
      metadata: { chapterPath: 'Appendix', sectionPath: 'Appendix / Vocabulary Index', sectionCode: '9-2', pageStart: 130 },
    },
    {
      id: 28,
      chunkIndex: 8,
      content: '普通高中教科书绿色印刷产品出版社版权和印刷信息。',
      metadata: { chapterPath: '出版信息', sectionPath: '出版信息 / 绿色印刷', sectionCode: '9-3', pageStart: 140 },
    },
    {
      id: 29,
      chunkIndex: 9,
      content: '这是 OCR 在汉字之间加了空格的术语索引，仍然不是教学正文。',
      metadata: { chapterPath: '索 引', sectionPath: '索 引 / 术语表', sectionCode: '9-4', pageStart: 150 },
    },
    {
      id: 30,
      chunkIndex: 10,
      content: '绿 色 印 刷 产 品 ® SHENGWUXUE PUTONG GAOZHONG JIAOKESHU',
      metadata: { chapterPath: '第三章 收束', sectionPath: '第三章 收束 / 第三节 应用', sectionCode: '3-3', pageStart: 151 },
    },
    {
      id: 31,
      chunkIndex: 11,
      content: '谨向为本书提供照片的单位和人士致谢 东方 IC 封面 1 张。',
      metadata: { chapterPath: '第三章 收束', sectionPath: '第三章 收束 / 第三节 应用', sectionCode: '3-3', pageStart: 152 },
    },
    {
      id: 32,
      chunkIndex: 12,
      content: '® 七年级 上册 YIWU JIAOYU JIAOKESHU YUWEN 义务教育教科书。',
      metadata: { chapterPath: '第三章 收束', sectionPath: '第三章 收束 / 第三节 应用', sectionCode: '3-3', pageStart: 153 },
    },
    {
      id: 33,
      chunkIndex: 13,
      content: '后 记 《义务教育教科书语文》由教育部组织编写，本套教科书的编写工作历时多年。',
      metadata: { chapterPath: '第三章 收束', sectionPath: '第三章 收束 / 第三节 应用', sectionCode: '3-3', pageStart: 154 },
    },
    {
      id: 34,
      chunkIndex: 14,
      content: '本册封面及单元页图片说明 封面 第一单元 第二单元 其他图片均为出版单位组织绘制。',
      metadata: { chapterPath: '第三章 收束', sectionPath: '第三章 收束 / 第三节 应用', sectionCode: '3-3', pageStart: 155 },
    },
    {
      id: 35,
      chunkIndex: 15,
      content: '23 战役 战场 持续 占领 轰鸣 射击 突击 枪弹 摧毁 愤怒 注视 光荣 艰巨 炮弹 爆炸 烈火 顽强 不料 规定 惊天动地 消灭 弥漫 距离 山脉 行驶 起航 葬身 哭泣 混乱 绳索 维持 秩序',
      metadata: { chapterPath: '第三章 收束', sectionPath: '第三章 收束 / 第三节 应用', sectionCode: '3-3', pageStart: 156 },
    },
    {
      id: 36,
      chunkIndex: 16,
      content: '蹬 dEng 妨 fWng 搓 cuT 葵 kuI 祈 qI 遗 yI 憾 hSn 污 wO 屑 xiF 芙 fP 蓉 rYng 洛 luH 壶 hP 雁 ySn 砚 ySn 乾 qiWn 坤 kOn',
      metadata: { chapterPath: '第三章 收束', sectionPath: '第三章 收束 / 第三节 应用', sectionCode: '3-3', pageStart: 157 },
    },
    {
      id: 37,
      chunkIndex: 17,
      content: '识 字 表 1 杂 zW 篱 lI 徐 xP 疏 shO 锄 chP 剥 bT 构 gHu 冠 guSn 朴 pW 素 sM 率 shuSi',
      metadata: { chapterPath: '第三章 收束', sectionPath: '第三章 收束 / 第三节 应用', sectionCode: '3-3', pageStart: 158 },
    },
    {
      id: 38,
      chunkIndex: 18,
      content: '识字表中蓝色的字是多音字，不计入生字总数。 识 字 表 1 杂 zW 篱 lI 徐 xP 疏 shO 锄 chP 剥 bT 构 gHu 冠 guSn 朴 pW 素 sM 率 shuSi',
      metadata: { chapterPath: '第三章 收束', sectionPath: '第三章 收束 / 第三节 应用', sectionCode: '3-3', pageStart: 159 },
    },
  ]

  const targets = selectContentTargets(mixedChunks)

  assert.deepEqual(targets.map((target: any) => target.chunkId), [23, 24, 25])
  assert.deepEqual(targets.map((target: any) => target.sectionCode), ['1-1', '2-LESSON 2', '3-3'])
})

test('每本补充计划包含首中末正文题和固定四轮连续对话', () => {
  const book = {
    sourceDocumentId: 458,
    canonicalDocumentId: 382,
    knowledgeBaseId: 74,
    fileHash: 'a'.repeat(64),
    fileName: '【教材】七年级下册地理.pdf',
  }

  const plan = buildSupplementalBookPlan(book, selectContentTargets(chunks))

  assert.equal(plan.contentQuestions.length, 3)
  assert.deepEqual(plan.contentQuestions.map((item: any) => item.type), [
    'CONTENT_FIRST',
    'CONTENT_MIDDLE',
    'CONTENT_LAST',
  ])
  assert.equal(plan.continuousDialogue.questions.length, 4)
  assert.deepEqual(plan.continuousDialogue.questions.map((item: any) => item.type), [
    'CONTEXT_FULL_OUTLINE',
    'CONTEXT_PARENT_FOLLOWUP',
    'CONTEXT_CONTENT_FOLLOWUP',
    'CONTEXT_SOURCE_FOLLOWUP',
  ])
  assert.equal(plan.continuousDialogue.questions[2].assertions.sectionCode, '2-2')
  assert.deepEqual(plan.continuousDialogue.questions[3].assertions.pageRange, { start: 50, end: 51 })
  assert.ok(plan.contentQuestions.every((item: any) => (
    item.assertions.sourceClick.matchPolicy === 'SAME_SECTION'
  )))
  assert.equal(plan.continuousDialogue.questions[2].assertions.sourceClick.matchPolicy, 'SAME_SECTION')
  assert.equal(plan.continuousDialogue.questions[3].assertions.sourceClick.matchPolicy, 'SAME_SECTION')
  for (const item of [...plan.contentQuestions, ...plan.continuousDialogue.questions]) {
    assert.equal(item.assertions.documentId, 458)
    assert.equal(item.assertions.knowledgeBaseId, 74)
    assert.equal(item.assertions.fileHash, 'a'.repeat(64))
  }
})
