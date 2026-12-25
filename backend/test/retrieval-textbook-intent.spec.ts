import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { RetrievalService } from '../src/rag/retrieval.service'
import { englishUnitHeadings } from '../src/rag/textbook-unit-evidence'
import { pdfOutlines } from '../src/knowledge-admin/textbook-pdf-pages'

// Synthetic non-grade9 books must not impersonate production KB70.
const fixtureKnowledgeBaseId = 90070

test('列出某章目录时，编号示例不能误路由为单节定位', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)
  const question = '请按教材顺序完整列出第四章“实数”的直属目录项，使用 4-1、4-2 这样的编号标记并给出每项 PDF 物理页码。'

  assert.equal(service.isDeterministicOutlineRequest(question), true)
  assert.equal(service.isDeterministicSectionLocationRequest(question), false)
})

test('按教材顺序列出某章的十节内容属于目录请求，不走正文分块', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)

  assert.equal(
    service.isDeterministicOutlineRequest('请按教材顺序列出第五章的十节内容，并给出教材来源。'),
    true,
  )
})

test('英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)

  assert.equal(
    service.isDeterministicOutlineRequest('列出 UNIT 1 到 UNIT 9 的主题，并给出教材来源。'),
    true,
  )
})

test('英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)

  assert.equal(
    service.isDeterministicOutlineRequest('列出 UNIT 1 “When was he born?” 的直属目录项，并给出 PDF 物理页码。'),
    true,
  )
})

test('普通教材对话用中文单元序号同时问标题和举例时召回同一单元的原页正文', async () => {
  const document = { id: 90400, knowledgeBaseId: 90070, fileName: '【教材】八年级上册英语合成教材.pdf', _count: { chunks: 3 } }
  const outlines = [
    { chapterLabel: 'UNIT 1', chapterTitle: 'Fun and Games', pageStart: 10, pageEnd: 19, sections: [] },
    { chapterLabel: 'UNIT 2', chapterTitle: 'Learning to Read', pageStart: 20, pageEnd: 29, sections: [] },
  ]
  const chunks = [
    { id: 1, documentId: document.id, chunkIndex: 0, document, content: '序言：本册教材第一单元有不少活动。', metadata: { sectionCode: '1', pageStart: 3 } },
    { id: 2, documentId: document.id, chunkIndex: 1, document, content: 'UNIT 1 Fun and Games. We play chess.', metadata: { chapterPath: 'UNIT 1 Fun and Games', sectionCode: '1-A', pageStart: 10 } },
    { id: 3, documentId: document.id, chunkIndex: 2, document, content: 'UNIT 2 Learning to Read. We read stories.', metadata: { chapterPath: 'UNIT 2 Learning to Read', sectionCode: '2-A', pageStart: 20 } },
  ]
  const service = new RetrievalService({
    knowledgeBase: { findUnique: async () => ({ name: '合成教材' }) },
    knowledgeDocument: { findMany: async () => [document], findUnique: async () => document },
    knowledgeChunk: { findMany: async () => chunks },
    documentOutline: { findMany: async () => outlines },
  } as any, { isLexicalMode: () => true, areKnowledgeBasesReady: async () => true } as any, {
    getOutline: async () => outlines,
  } as any)

  const question = '只按所选的八上英语教材，第一单元的英文标题是什么？举一种这一单元讲到的休闲活动。'
  const turn = await service.readConversationContext(question, [document.knowledgeBaseId], [])
  assert.deepEqual(turn.chunks.map(chunk => [chunk.chunkId, chunk.documentId, chunk.pageStart]),
    [[2, document.id, 10]])
  assert.match(turn.chunks[0].content, /Fun and Games.*play chess/)

  const originalWording = '只按我选的八上英语教材，第一单元的英文标题是什么？请举出本单元教材里的一种休闲活动。'
  const original = await service.readConversationContext(originalWording, [document.knowledgeBaseId], [])
  assert.deepEqual(original.chunks.map(chunk => [chunk.chunkId, chunk.documentId, chunk.pageStart]),
    [[2, document.id, 10]], '举出后有教材范围限定时仍需召回章节正文')

  const followUp = await service.readConversationContext('刚才说的那个活动，在这一单元哪儿能找到？',
    [document.knowledgeBaseId], [{ role: 'user', content: question }])
  assert.deepEqual(followUp.chunks.map(chunk => [chunk.chunkId, chunk.documentId, chunk.pageStart]),
    [[2, document.id, 10]])

  const titleQuestion = '请问第一单元的英文标题是什么？'
  const titleResults = await service.retrieve(titleQuestion, [document.knowledgeBaseId], 5, [document.id])
  assert.equal(titleResults[0].chunkId, 0)
  assert.match(titleResults[0].content, /Fun and Games/)
  assert.doesNotMatch(titleResults[0].content, /Learning to Read/)

  const missing = await service.retrieve('第三单元的英文标题是什么？', [document.knowledgeBaseId], 5, [document.id])
  assert.equal(service.isMissingChapterResult(missing), true)
  assert.match(missing[0].content, /第三单元/)
})

test('英文单元原页追问同时召回标题与 Top 5 之外的活动正文', async () => {
  const document = { id: 90400, knowledgeBaseId: 90070, fileName: '八年级上册英语合成教材.pdf', _count: { chunks: 9 } }
  const title = { chapterLabel: 'UNIT 1', chapterTitle: 'A Fresh Start', pageStart: 21, pageEnd: 29, sections: [] }
  const chunks = [
    [21, 'UNIT\n1 A Fresh Start\nSection A', 'UNIT 1 A Fresh Start'],
    ...[22, 23, 24, 25, 26].map(page => [page, 'An exercise about school supplies.', 'UNIT 1 A Fresh Start']),
    [27, 'The class practises calligraphy after school.', 'UNIT 1 A Fresh Start'],
    [29, 'The students practice calligraphy on Friday.', 'UNIT 1 A Fresh Start'],
    [37, 'UNIT 2. Some students practice calligraphy.', 'UNIT 2 Another Activity'],
  ].map(([pageStart, content, chapterPath], index) => ({
    id: index + 1, documentId: document.id, chunkIndex: index, document, content,
    metadata: { chapterPath, pageStart, pageEnd: pageStart },
  }))
  const service = new RetrievalService({
    knowledgeBase: { findUnique: async () => ({ name: '合成教材' }) },
    knowledgeDocument: { findMany: async () => [document], findUnique: async () => document },
    knowledgeChunk: { findMany: async () => chunks },
    documentOutline: { findMany: async () => [title] },
  } as any, { isLexicalMode: () => true, areKnowledgeBasesReady: async () => true } as any, {
    getOutline: async () => [title],
  } as any)
  const previous = '只按选中的英语教材，第一单元的英文标题是什么？请举出本单元教材里的一种休闲活动。'
  const follow = '刚才的单元标题和“练书法”这个例子，分别在这本教材的哪一页？请给我能点开核对的同版 PDF 原页。'
  const material = await service.readConversationContext(follow, [document.knowledgeBaseId], [
    { role: 'user', content: previous },
    { role: 'assistant', content: '本单元标题是 A Fresh Start，活动是练书法。' },
  ])
  const pages = material.chunks.map(chunk => chunk.pageStart)
  assert.equal(pages[0], 21, '跨行的标题正文仍优先召回')
  assert.ok(pages.includes(27) || pages.includes(29), '召回独立的活动原文块')
  assert.ok(!pages.includes(37), '排除另一单元的同名活动')
})

test('按教材查英文单元时，旧 Markdown 有章节标记也不替代缺少标记的正式 PDF', async () => {
  const knowledgeBaseId = 90070
  const pdf = { id: 90400, knowledgeBaseId, fileName: '【教材】八年级上册英语合成.pdf', qualityStatus: 2, _count: { chunks: 1 } }
  const markdown = { ...pdf, id: 90401, fileName: '【教材】八年级上册英语合成.md' }
  const documents = [pdf, markdown]
  const outlines = [{ chapterLabel: 'UNIT 1', chapterTitle: 'Fun and Games', pageStart: 10, pageEnd: 19, sections: [] }]
  const chunks = [
    { id: 1, documentId: pdf.id, chunkIndex: 0, document: pdf, content: 'UNIT 1 Fun and Games. We play chess.', metadata: { pageStart: 10 } },
    { id: 2, documentId: markdown.id, chunkIndex: 0, document: markdown, content: 'UNIT 1 Fun and Games. We play chess.',
      metadata: { chapterPath: 'UNIT 1 Fun and Games', pageStart: 2 } },
  ]
  const service = new RetrievalService({
    knowledgeBase: { findUnique: async () => ({ name: '合成教材' }) },
    knowledgeDocument: { findMany: async () => documents, findUnique: async ({ where }: { where: { id: number } }) => documents.find(doc => doc.id === where.id) },
    knowledgeChunk: { findMany: async () => chunks },
    documentOutline: { findMany: async () => outlines },
  } as any, { isLexicalMode: () => true, areKnowledgeBasesReady: async () => true } as any, {
    getOutline: async () => outlines,
  } as any)

  const results = await service.retrieve('请按教材给第一单元的 chess 练习例句。', [knowledgeBaseId], 5, documents.map(doc => doc.id))
  assert.deepEqual(results.map(result => [result.documentId, result.pageStart]), [[pdf.id, 10]])
})

test('PDF 完整书签标题按章序匹配，单元序号、衔接单元和标题中的提及保持独立', async () => {
  const [chapter] = pdfOutlines([{ page: 1, title: 'UNIT 1 A Fresh Start' }], 3)
  assert.deepEqual([chapter.chapterLabel, chapter.chapterTitle, chapter.sourceText],
    ['UNIT 1', 'A Fresh Start', 'UNIT 1 A Fresh Start'])
  assert.deepEqual(englishUnitHeadings('UNIT 1 A Fresh Start UNIT 1 A Fresh Start', 1), ['A Fresh Start'])
  assert.ok(!englishUnitHeadings('UNIT 1 A Fresh Start UNIT 1 Games', 1).includes('A Fresh Start'))
  async function missing(labels: string[], requested: string) {
    const service = new RetrievalService({} as any, {} as any, {
      getOutline: async () => labels.map(chapterLabel => ({ chapterLabel, chapterTitle: chapterLabel, sections: [] })),
    } as any)
    return (service as any).buildMissingChapterResult(requested, [90001], fixtureKnowledgeBaseId)
  }
  assert.equal(await missing(['UNIT 1 A Fresh Start'], '第一单元'), null)
  assert.equal(await missing(['主编目录／第十章三角形'], '第10章'), null)
  assert.equal(await missing(['Chapter 10: Geometry'], '第十章'), null)
  assert.equal(await missing(['Bridging Unit 1 Hello'], 'BRIDGING UNIT 1'), null)
  for (const label of ['UNIT 10 Games', 'UNIT 1A Games', 'BRIDGING UNIT 1 Welcome', '附录 Unit 1 词汇']) {
    assert.equal((await missing([label], '第一单元'))?.chunkId, -99, label)
  }
  assert.equal((await missing(['第十一章 三角形'], '第一章'))?.chunkId, -99)
})

test('英文教材不存在的 UNIT 必须返回确定性拒答', async () => {
  const service = new RetrievalService({} as any, {} as any, {
    getOutline: async () => [
      { chapterLabel: 'UNIT 1', chapterTitle: 'When was it invented?', sections: [] },
      { chapterLabel: 'UNIT 10', chapterTitle: 'I remember meeting all of you in Grade 6.', sections: [] },
    ],
  } as any)

  const result = await (service as any).buildMissingChapterResult('UNIT11', [477], 87)

  assert.equal(result?.chunkId, -99)
  assert.match(result?.content || '', /UNIT11/)
  assert.match(result?.content || '', /不存在/)
})

test('ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)

  assert.equal(service.isMissingChapterResult([{
    chunkId: 0,
    documentId: 477,
    fileName: '教材.pdf',
    content: '当前已验收的教材目录中不存在“UNIT11”。我不会编造章节标题或内容。',
    score: 1,
    knowledgeBaseId: 87,
  }]), true)
})

test('含 PDF 物理起始页的父子节点定位走确定性章节定位', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)
  const question = '定位父节点“第六章 一次函数”下的小节“3 一次函数的图象”：说明父节点、sectionCode 和 PDF 物理起始页。'

  assert.equal(service.isDeterministicSectionLocationRequest(question), true)
})

test('教材文件名中的中点变体必须命中同一本教材，不能误拒答', async () => {
  const document = {
    id: 471,
    fileName: '【教材】八年级上册语文人教统编版（五•四学制）.pdf',
  }
  const service = new RetrievalService({
    knowledgeDocument: { findMany: async () => [document] },
  } as any, {} as any, {} as any)

  const result = await (service as any).buildMissingExplicitDocumentResult(
    '请只针对《【教材】八年级上册语文人教统编版（五·四学制）.pdf》回答。',
    [83],
    [471],
  )

  assert.equal(result, null)
})

test('语义检索移除文件名和溯源格式要求，但保留中文知识问题', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)
  const question = '请只根据《【教材】九年级全一册英语鲁教版（五·四学制）.pdf》回答：茶最早在什么时候被饮用？标明所属 UNIT、sectionCode 与 PDF 物理页码，并给出可点击教材来源。'

  assert.equal(
    (service as any).stripRetrievalScaffolding(question),
    '茶最早在什么时候被饮用？',
  )
})

test('英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回', async () => {
  const service = new RetrievalService({
    knowledgeChunk: {
      findMany: async () => [
        {
          id: 1, documentId: 477,
          content: 'UNIT 1 tea was first drunk about 5000 years ago. Shen Nong discovered tea.',
          metadata: { sectionCode: '1-A' },
          document: { fileName: '【教材】英语.pdf', knowledgeBaseId: 87 },
        },
        {
          id: 2, documentId: 477,
          content: 'UNIT 6 Sad movies make me cry.',
          metadata: { sectionCode: '6-A' },
          document: { fileName: '【教材】英语.pdf', knowledgeBaseId: 87 },
        },
      ],
    },
  } as any, { isLexicalMode: () => true } as any, {} as any)

  const results = await service.retrieve(
    '茶最早什么时候被饮用？\nEnglish search terms: tea 5000 years Shen Nong Unit 6',
    [87], 8, [477],
  )

  assert.deepEqual(results.map(result => result.chunkId), [1])
})

test('BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT', async () => {
  const service = new RetrievalService({
    knowledgeDocument: {
      findMany: async () => [{ id: 453, fileName: '【教材】六年级上册英语.pdf', knowledgeBaseId: 72 }],
    },
    knowledgeChunk: {
      findMany: async () => [
        {
          id: 1, documentId: 453, chunkIndex: 6,
          content: 'Hi, Yaming! Good morning, Ella and Emma! Greet your classmates.',
          metadata: { chapterPath: 'BRIDGING UNIT 1 Hello!', sectionPath: 'BRIDGING UNIT 1 Hello! / A Section A', sectionCode: 'B1-A' },
          document: { fileName: '【教材】六年级上册英语.pdf', knowledgeBaseId: 72 },
        },
        {
          id: 2, documentId: 453, chunkIndex: 31,
          content: 'Get to know more classmates. Try to remember their names. Good morning!',
          metadata: { chapterPath: 'UNIT 1 You and Me', sectionPath: 'UNIT 1 You and Me / A Section A', sectionCode: '1-A' },
          document: { fileName: '【教材】六年级上册英语.pdf', knowledgeBaseId: 72 },
        },
      ],
    },
  } as any, { isLexicalMode: () => true } as any, {
    getOutline: async () => [{
      chapterLabel: 'BRIDGING UNIT 1', chapterTitle: 'Hello!',
      sections: [{ sectionNo: 'A', sectionCode: 'B1-A', sectionTitle: 'Section A', pageNumber: 10 }],
    }],
  } as any)

  const results = await service.retrieve(
    'BRIDGING UNIT 1 Hello! / A Section A 中的 Hi、Hello、Good morning 分别怎样使用？',
    [72], 5, [453],
  )

  assert.deepEqual(results.map(result => result.chunkId), [1])
  assert.equal(results[0].sectionCode, 'B1-A')
})

test('英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1', async () => {
  const service = new RetrievalService({
    knowledgeDocument: {
      findMany: async () => [{ id: 395, fileName: '【教材】八年级上册英语鲁教版（五·四学制）.pdf', knowledgeBaseId: 60 }],
    },
    knowledgeChunk: {
      findMany: async () => [
        {
          id: 1, documentId: 395, chunkIndex: 0,
          content: '导读：本册教材包括 UNIT 1 到 UNIT 7。',
          metadata: { chapterPath: '导读与版权', sectionPath: '导读与版权', sectionCode: '1' },
          document: { fileName: '【教材】八年级上册英语鲁教版（五·四学制）.pdf', knowledgeBaseId: 60 },
        },
        {
          id: 2, documentId: 395, chunkIndex: 6,
          content: 'UNIT 1 Time to Relax teaches how to plan free time.',
          metadata: { chapterPath: 'UNIT 1 Time to Relax', sectionPath: 'UNIT 1 Time to Relax / Section A', sectionCode: '1-A' },
          document: { fileName: '【教材】八年级上册英语鲁教版（五·四学制）.pdf', knowledgeBaseId: 60 },
        },
        {
          id: 3, documentId: 395, chunkIndex: 128,
          content: 'Vocabulary for UNIT 1: time and relax.',
          metadata: { chapterPath: '词汇附录', sectionPath: '词汇附录', sectionCode: '1' },
          document: { fileName: '【教材】八年级上册英语鲁教版（五·四学制）.pdf', knowledgeBaseId: 60 },
        },
      ],
    },
  } as any, { isLexicalMode: () => true } as any, {
    getOutline: async () => [{ chapterLabel: 'UNIT 1', chapterTitle: 'Time to Relax', sections: [] }],
  } as any)

  const results = await service.retrieve(
    '根据《【教材】八年级上册英语鲁教版（五·四学制）.pdf》，UNIT 1 的主题是什么？',
    [60], 5, [395],
  )

  assert.deepEqual(results.map(result => result.chunkId), [2])
  assert.equal(results[0].sectionCode, '1-A')
})

test('明确的英语单元缺正文时，普通教练不回退到其他单元与裸编号片段', async () => {
  const document = { id: 395, fileName: '【教材】合成英语.pdf', knowledgeBaseId: 60 }
  const chunks = [
    { id: 1, label: '导读', sectionCode: '1', content: 'UNIT 1 和 UNIT 7 目录简介' },
    { id: 2, label: '版权', sectionCode: '1', content: 'UNIT 1 教材版权' },
    { id: 3, label: '词汇附录', sectionCode: '1', content: 'Unit 1 主题的附录词汇' },
    { id: 4, label: 'UNIT 7', sectionCode: '7-A', content: 'UNIT 7 的主题是纸鹞。' },
  ].map((row, chunkIndex) => ({ ...row, document, documentId: document.id, chunkIndex,
    metadata: { chapterPath: row.label, sectionCode: row.sectionCode } }))
  const outline = [{ chapterLabel: 'UNIT 1', chapterTitle: 'Pine Trip', sections: [] },
    { chapterLabel: 'UNIT 7', chapterTitle: 'Kites', sections: [] }]
  const service = new RetrievalService({
    knowledgeDocument: { findMany: async () => [document] },
    knowledgeChunk: { findMany: async () => chunks },
  } as any, { isLexicalMode: () => true, areKnowledgeBasesReady: async () => true } as any, {
    getOutline: async () => outline,
  } as any)
  service.readConversationBackground = async () => chunks.map(row => row.content).join('\n')

  const bodyQuestion = 'UNIT 1 的主题是什么？'
  assert.deepEqual(await service.retrieve(bodyQuestion, [60], 5, [395]), [])
  assert.deepEqual(await service.retrieve('UNIT 1 的主题是什么？只根据 unit 1 回答。', [60], 5, [395]), [])

  const turn = await service.readConversationContext(bodyQuestion, [60], [])
  assert.deepEqual(turn.chunks, [])
  assert.match(turn.background, /没有.*该单元.*正文/)
  assert.doesNotMatch(turn.background, /纸鹞|教材版权|附录词汇/)

  const history = [{ role: 'user', content: 'UNIT 7 的主题是什么？' }]
  const newUnitQuestion = '那 UNIT 1 的主题是什么？'
  const followUp = await service.readConversationContext(newUnitQuestion, [60], history)
  assert.deepEqual(followUp.chunks, [])
  assert.match(followUp.background, /没有.*该单元.*正文/)
  assert.deepEqual(await service.retrieve(`${history[0].content}\n追问：${newUnitQuestion}`, [60], 5, [395]), [])

  const unknown = await service.readConversationContext('UNIT 99 的主题是什么？', [60], [])
  assert.equal(unknown.chunks[0]?.chunkId, -99)
  assert.match(unknown.background, /不存在.*UNIT99/)
  assert.doesNotMatch(unknown.background, /纸鹞|教材版权|附录词汇/)

  const combined = await service.retrieve('请比较 UNIT 1 和 UNIT 7 的主题', [60], 5, [395])
  assert.ok(combined.some(result => result.sectionCode === '7-A'))
  const general = await service.retrieve('纸鹞是什么？', [60], 5, [395])
  assert.ok(general.some(result => result.sectionCode === '7-A'))

  chunks.push({ id: 5, label: 'UNIT 1', sectionCode: '1-A', content: 'UNIT 1 的主题是松间旅行。',
    document, documentId: document.id, chunkIndex: 4, metadata: { chapterPath: 'UNIT 1', sectionCode: '1-A' } })
  const found = await service.readConversationContext(newUnitQuestion, [60], history)
  assert.deepEqual(found.chunks.map(result => result.sectionCode), ['1-A'])
  assert.doesNotMatch(found.background, /纸鹞|教材版权|附录词汇/)
  const sameUnit = await service.readConversationContext('那纸鹞应该怎么玩？', [60], history)
  assert.deepEqual(sameUnit.chunks.map(result => result.sectionCode), ['7-A'])
})

test('目录展示同时保留统一章节码与活动单元原始任务层级', async () => {
  const service = new RetrievalService({
    knowledgeDocument: { findUnique: async () => ({ fileName: '【教材】七年级下册语文.pdf' }) },
  } as any, {} as any, {
    getOutline: async () => [{
      chapterLabel: '第六单元', chapterTitle: '活动·探究', pageStart: 150,
      sections: [{ sectionNo: '任务一', sectionCode: '6-1', sectionTitle: '阅读与探讨', pageNumber: 151 }],
    }],
  } as any)

  const result = await (service as any).buildOutlineResult([465], '【教材】七年级下册语文.pdf', 78)

  assert.match(result?.content || '', /6-1（任务一） 阅读与探讨/)
})

test('完整目录会分别统计普通小节、主题学习项和附录', async () => {
  const service = new RetrievalService({
    knowledgeDocument: { findUnique: async () => ({ fileName: '【教材】七年级地理.pdf' }) },
  } as any, {} as any, {
    getOutline: async () => [
      {
        chapterLabel: '第六章', chapterTitle: '中国的地理差异', sections: [
          { sectionNo: '第一节', sectionCode: '6-1', sectionTitle: '自然特征与农业' },
          { sectionNo: '【跨学科主题学习】', sectionCode: '6-X1', sectionTitle: '了解二十四节气' },
        ],
      },
      { chapterLabel: '附录', chapterTitle: '本书常用地图图例', sections: [] },
    ],
  } as any)

  const result = await (service as any).buildOutlineResult([458], '【教材】七年级地理.pdf', 74)

  assert.match(result?.content || '', /编号课\/正式小节 1 个；全部子目录项 2 个/)
  assert.match(result?.content || '', /学习\/跨学科主题项 1 个；附录 1 个/)
})

test('an internal chapter scope filters candidates before semantic ranking', async () => {
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => [
        {
          id: 1,
          documentId: 382,
          chunkIndex: 5,
          content: '目标词在第一章，不能被选中。',
          metadata: { pageStart: 12, pageEnd: 12 },
          document: { fileName: '教材.pdf', knowledgeBaseId: 46 },
        },
        {
          id: 2,
          documentId: 382,
          chunkIndex: 15,
          content: '目标词在选中的第四章。',
          metadata: { pageStart: 42, pageEnd: 42 },
          document: { fileName: '教材.pdf', knowledgeBaseId: 46 },
        },
        {
          id: 3,
          documentId: 382,
          chunkIndex: 17,
          content: '目标词在第四章但不在选中小节。',
          metadata: { pageStart: 51, pageEnd: 51 },
          document: { fileName: '教材.pdf', knowledgeBaseId: 46 },
        },
      ],
    },
  }
  const service = new RetrievalService(prisma, { isLexicalMode: () => true } as any, {} as any)

  const results = await service.retrieve('目标词', [46], 8, [382], {
    documentId: 382,
    chunkStartIndex: 12,
    chunkEndIndex: 27,
    pageStart: 41,
    pageEnd: 45,
  })

  assert.deepEqual(results.map(item => item.chunkId), [2])
})

test('章节范围问题直接返回正式教材目录，不进入普通语义检索', async () => {
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [
        { id: 7, fileName: '第七章知识清单（解析版）.docx' },
        { id: 1, fileName: '【教材】数学七年级下册（新课标）.pdf' },
      ],
      findUnique: async ({ where }: any) => ({
        fileName: where.id === 1
          ? '【教材】数学七年级下册（新课标）.pdf'
          : '第七章知识清单（解析版）.docx',
      }),
    },
    documentOutline: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
  }
  const embedder: any = {
    embedText: async () => { throw new Error('不应进入语义检索') },
  }
  const outlineService: any = {
    getOutline: async () => [
      { chapterLabel: '第七章', chapterTitle: '二元一次方程组', sections: [] },
      { chapterLabel: '第八章', chapterTitle: '证明', sections: [] },
      { chapterLabel: '第九章', chapterTitle: '概率初步', sections: [] },
      { chapterLabel: '第十章', chapterTitle: '不等式与不等式组', sections: [] },
      { chapterLabel: '第十一章', chapterTitle: '三角形的证明及其应用', sections: [] },
    ],
  }
  const service = new RetrievalService(prisma, embedder, outlineService)

  const results = await service.retrieve(
    '这本七年级下册数学教材从第七章到第十一章，各章名称依次是什么？',
    [1],
    8,
    [7, 1],
  )

  assert.equal(results.length, 1)
  assert.equal(results[0].chunkId, 0)
  assert.equal(results[0].documentId, 1)
  assert.equal(results[0].fileName, '【教材】数学七年级下册（新课标）.pdf')
  assert.match(results[0].content, /第七章 二元一次方程组/)
  assert.match(results[0].content, /第十一章 三角形的证明及其应用/)
})

test('同一教材的多个附录按标题分别展示，不被相同 label 去重', async () => {
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [{ id: 423, fileName: '【教材】高中生物选择性必修3.pdf' }],
      findUnique: async () => ({ fileName: '【教材】高中生物选择性必修3.pdf' }),
    },
    documentOutline: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
  }
  const outlineService: any = {
    getOutline: async () => [
      { chapterLabel: '第4章', chapterTitle: '生物技术的安全性与伦理问题', sections: [] },
      { chapterLabel: '附录', chapterTitle: '植物组织培养实验常用培养基的配方', sections: [] },
      { chapterLabel: '附录', chapterTitle: 'DNA 粗提取实验试剂的配制方法', sections: [] },
      { chapterLabel: '', chapterTitle: 'Reading Plus', sections: [] },
      { chapterLabel: '', chapterTitle: 'Listening Scripts', sections: [] },
    ],
  }
  const service = new RetrievalService(
    prisma,
    { embedText: async () => { throw new Error('不应进入语义检索') } } as any,
    outlineService,
  )

  const [result] = await service.retrieve('这本教材有哪些章节？', [1], 8, [423])

  assert.match(result.content, /附录 植物组织培养实验常用培养基的配方/)
  assert.match(result.content, /附录 DNA 粗提取实验试剂的配制方法/)
  assert.match(result.content, /Reading Plus/)
  assert.match(result.content, /Listening Scripts/)
  assert.equal((result.content.match(/\n附录 /g) || []).length, 2)
})

test('询问末章之后的附录名称和页码时走确定性目录检索', async () => {
  const document = { id: 457, fileName: '【教材】七年级上册地理鲁教版（五·四学制）.pdf' }
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [document],
      findUnique: async () => ({ fileName: document.fileName }),
    },
    documentOutline: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
  }
  const service = new RetrievalService(
    prisma,
    { embedText: async () => { throw new Error('附录目录请求不应进入语义检索') } } as any,
    { getOutline: async () => [
      { chapterLabel: '第一章', chapterTitle: '从世界看中国', pageStart: 6, sections: [] },
      { chapterLabel: '第五章', chapterTitle: '发展与合作', pageStart: 118, sections: [] },
      { chapterLabel: '附录', chapterTitle: '本书常用地图图例', pageStart: 136, sections: [] },
    ] } as any,
  )

  const [result] = await service.retrieve(
    '《【教材】七年级上册地理鲁教版（五·四学制）.pdf》第五章之后有没有附录？附录叫什么、从 PDF 第几页开始？',
    [74],
    8,
    [457],
  )

  assert.equal(result.chunkId, 0)
  assert.equal(result.documentId, 457)
  assert.match(result.content, /附录 本书常用地图图例/)
  assert.match(result.content, /PDF第136页/)
})

test('下册目录问题只读取下册教材，不混入上册', async () => {
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [
        { id: 1, fileName: '【教材】七年级上册数学.pdf' },
        { id: 2, fileName: '【教材】七年级下册数学.pdf' },
      ],
      findUnique: async ({ where }: any) => ({
        fileName: where.id === 1 ? '【教材】七年级上册数学.pdf' : '【教材】七年级下册数学.pdf',
      }),
    },
    documentOutline: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
  }
  const outlineService: any = {
    getOutline: async (documentId: number) => documentId === 1
      ? [
        { chapterLabel: '第一章', chapterTitle: '上册一', sections: [] },
        { chapterLabel: '第二章', chapterTitle: '上册二', sections: [] },
        { chapterLabel: '第三章', chapterTitle: '上册三', sections: [] },
      ]
      : [
        { chapterLabel: '第七章', chapterTitle: '下册一', sections: [] },
        { chapterLabel: '第八章', chapterTitle: '下册二', sections: [] },
        { chapterLabel: '第九章', chapterTitle: '下册三', sections: [] },
      ],
  }
  const service = new RetrievalService(prisma, { embedText: async () => { throw new Error('不应进入语义检索') } } as any, outlineService)

  const results = await service.retrieve('这本七年级下册数学教材有哪些章节？', [75], 8, [1, 2])

  assert.equal(results[0].documentId, 2)
  assert.equal(results[0].fileName, '【教材】七年级下册数学.pdf')
  assert.match(results[0].content, /第七章 下册一/)
  assert.doesNotMatch(results[0].content, /第一章 上册一/)
})

test('上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源', async () => {
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [
        { id: 455, fileName: '【教材】六年级上册语文人教版.pdf' },
        { id: 456, fileName: '【教材】六年级下册语文人教版.pdf' },
      ],
      findUnique: async ({ where }: any) => ({
        fileName: where.id === 455
          ? '【教材】六年级上册语文人教版.pdf'
          : '【教材】六年级下册语文人教版.pdf',
      }),
    },
    documentOutline: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
  }
  const outlineService: any = {
    getOutline: async (documentId: number) => documentId === 455
      ? [{ chapterLabel: '第一单元', chapterTitle: '', sections: [{ sectionNo: '1', sectionTitle: '草原', sectionCode: '1-1' }] }]
      : [{ chapterLabel: '第一单元', chapterTitle: '', sections: [{ sectionNo: '1', sectionTitle: '北京的春节', sectionCode: '1-1' }] }],
  }
  const service = new RetrievalService(
    prisma,
    { embedText: async () => { throw new Error('目录请求不应进入语义检索') } } as any,
    outlineService,
  )

  const results = await service.retrieve('帮我输出本册学习的章节目录', [73], 8, [455, 456])

  assert.equal(results.length, 2)
  assert.deepEqual(results.map(result => result.documentId), [455, 456])
  assert.match(results[0].content, /六年级上册语文人教版/)
  assert.match(results[0].content, /草原/)
  assert.doesNotMatch(results[0].content, /北京的春节/)
  assert.match(results[1].content, /六年级下册语文人教版/)
  assert.match(results[1].content, /北京的春节/)
  assert.doesNotMatch(results[1].content, /草原/)
})

test('不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录', async () => {
  const document = { id: 458, fileName: '【教材】七年级下册地理鲁教版（五·四学制）.pdf' }
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [document],
      findUnique: async () => ({ fileName: document.fileName }),
    },
    documentOutline: { findMany: async () => [] },
    documentBlock: {
      findMany: async () => [
        { blockType: 'chapter', content: '第六章 中国的地理差异' },
        { blockType: 'chapter', content: '第十章 青藏地区' },
      ],
    },
  }
  const outlineService: any = {
    getOutline: async () => [
      { chapterLabel: '第六章', chapterTitle: '中国的地理差异', sections: [] },
      { chapterLabel: '第十章', chapterTitle: '青藏地区', sections: [] },
      { chapterLabel: '第十一章', chapterTitle: '奋进中的中国', sections: [] },
    ],
  }
  const service = new RetrievalService(
    prisma,
    { embedText: async () => { throw new Error('不存在章节不应进入向量检索') } } as any,
    outlineService,
  )

  const [result] = await service.retrieve(
    '请只针对《【教材】七年级下册地理鲁教版（五·四学制）.pdf》介绍第999章的全部内容；如果没有请明确说明。',
    [74],
    8,
    [458],
  )

  assert.equal(result.chunkId, -99)
  assert.match(result.content, /不存在.*第999章|第999章.*不存在/)
  assert.doesNotMatch(result.content, /第六章 中国的地理差异/)

  const [unitResult] = await service.retrieve(
    '请只针对《【教材】七年级下册地理鲁教版（五·四学制）.pdf》介绍第九单元；如果没有请明确说明。',
    [74],
    8,
    [458],
  )
  assert.equal(unitResult.chunkId, -99)
  assert.match(unitResult.content, /不存在.*第九单元|第九单元.*不存在/)
})

test('前一轮的缺章标记不拦截同一本教材中本轮可定位的正文', async () => {
  const kbId = fixtureKnowledgeBaseId
  const document = { id: 881, fileName: '合成实验教材.pdf', knowledgeBaseId: kbId, _count: { chunks: 1 } }
  const outline = [{ chapterLabel: '第一章', chapterTitle: '纸桥实验', sections: [] }]
  const chapterContent = '纸桥承重实验要逐级加载，观察每一级的纸桥变形。'
  const chapterChunk = {
    id: 901, documentId: document.id, document, chunkIndex: 0, content: chapterContent,
    metadata: { pageStart: 20, pageEnd: 20, chapterPath: '第一章 纸桥实验' },
  }
  const prisma = {
    knowledgeBase: { findUnique: async () => ({ name: '合成实验' }) },
    knowledgeDocument: { findMany: async () => [document], findUnique: async () => document },
    documentOutline: { findMany: async () => outline },
    knowledgeChunk: { findMany: async ({ where }: { where: { content?: { contains: string } } }) =>
      !where.content || chapterContent.includes(where.content.contains) ? [chapterChunk] : [] },
  }
  const service = new RetrievalService(prisma as any, {
    areKnowledgeBasesReady: async () => true, isLexicalMode: () => true,
  } as any, { getOutline: async () => outline } as any)
  const missingQuestion = '请根据教材解释第九十九章的折纸办法，标明原文出处。'
  const initial = await service.readConversationContext(missingQuestion, [kbId], [])
  assert.equal(service.isMissingChapterResult(initial.chunks), true)

  const history = [{ role: 'user', content: missingQuestion }, { role: 'assistant', content: initial.chunks[0].content }]
  for (const question of ['纸桥承重实验为什么要逐级加载？', '为什么第一章的纸桥承重要逐级加载？']) {
    const followUp = await service.readConversationContext(question, [kbId], history)
    assert.equal(followUp.chunks[0]?.chunkId, 901)
    assert.equal(followUp.chunks[0]?.pageStart, 20)
    assert.equal(followUp.chunks[0]?.content, chapterContent)
  }

  const unitFollowUp = await service.readConversationContext('还能继续讲吗？', [kbId], [
    { role: 'user', content: '请说明 Unit 9 的内容。' },
  ])
  assert.equal(service.isMissingChapterResult(unitFollowUp.chunks), true)
  assert.match(unitFollowUp.chunks[0].content, /不存在“Unit9”/)

  outline.length = 0
  const unverified = await service.readConversationContext('第九十九章的冰川火山是怎么形成的？', [kbId], [])
  assert.deepEqual(unverified.chunks, [])
})

test('阿拉伯数字章号能匹配中文数字目录，只返回所在分册', async () => {
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [
        { id: 449, fileName: '【教材】六年级上册数学.pdf' },
        { id: 450, fileName: '【教材】六年级下册数学.pdf' },
      ],
      findUnique: async ({ where }: any) => ({
        fileName: where.id === 449
          ? '【教材】六年级上册数学.pdf'
          : '【教材】六年级下册数学.pdf',
      }),
    },
    documentOutline: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
  }
  const outlineService: any = {
    getOutline: async (documentId: number) => documentId === 449
      ? [{ chapterLabel: '第一章', chapterTitle: '上册章节', sections: [] }]
      : [{
          chapterLabel: '第八章',
          chapterTitle: '整式的乘除',
          sections: [
            { sectionNo: '1', sectionTitle: '同底数幂的乘法', sectionCode: '8-1', pageNumber: 101 },
            { sectionNo: '2', sectionTitle: '整式的乘法', sectionCode: '8-2', pageNumber: 115 },
          ],
        }],
  }
  const service = new RetrievalService(
    prisma,
    { embedText: async () => { throw new Error('不应进入语义检索') } } as any,
    outlineService,
  )

  const results = await service.retrieve('第8章有几个小章节？请按教材顺序完整列出。', [fixtureKnowledgeBaseId], 8, [449, 450])

  assert.equal(results[0].documentId, 450)
  assert.match(results[0].content, /第八章 整式的乘除/)
  assert.match(results[0].content, /结构统计：正式章\/单元 1 个/)
  assert.doesNotMatch(results[0].content, /第九章/)
  assert.doesNotMatch(results[0].content, /上册章节/)
})

test('点名小节并询问 8-几时使用目录精确定位，不调用向量', async () => {
  let embeddingCalls = 0
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [{ id: 450, fileName: '【教材】六年级下册数学.pdf', knowledgeBaseId: fixtureKnowledgeBaseId }],
    },
    knowledgeChunk: { findMany: async () => [] },
  }
  const outlineService: any = {
    getOutline: async () => [{
      chapterLabel: '第八章',
      chapterTitle: '整式的乘除',
      sections: [
        { sectionNo: '1', sectionTitle: '同底数幂的乘法', sectionCode: '8-1', pageNumber: 101 },
        { sectionNo: '2', sectionTitle: '整式的乘法', sectionCode: '8-2', pageNumber: 115 },
      ],
    }],
  }
  const service = new RetrievalService(prisma, {
    embedText: async () => {
      embeddingCalls++
      return [1, 0]
    },
  } as any, outlineService)

  const results = await service.retrieve('其中“整式的乘法”属于8-几？', [fixtureKnowledgeBaseId], 8, [450])

  assert.equal(embeddingCalls, 0)
  assert.equal(results[0].documentId, 450)
  assert.equal(results[0].sectionCode, '8-2')
  assert.equal(results[0].pageStart, 115)
  assert.equal(results[0].retrievalKind, 'section_location')
})

test('带 sectionCode 的教材内容问题不得误判为章节定位或目录请求', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)
  const question = '第五单元中的“5-2 爬天都峰”讲了什么？请概括主要人物、经过和主题，并给出教材来源。'

  assert.equal(service.isDeterministicSectionLocationRequest(question), false)
  assert.equal(service.isDeterministicOutlineRequest(question), false)
  assert.equal(service.requiresSemanticIndex(question), true)

  const contextualQuestion = '“爬天都峰”属于哪个单元？请回答章节编号和 PDF 物理起始页。\n追问：它表达了什么？请只根据教材概括。'
  assert.equal(service.isDeterministicSectionLocationRequest(contextualQuestion), false)
  assert.equal(service.requiresSemanticIndex(contextualQuestion), true)

  const contentAfterOutline = '请完整列出《四年级上册语文人教部编版》的全部根级目录和全部小节。\n追问：刚才这一章中“第五单元 / 1 麻雀”的教材原文讲了什么？请只根据教材概括。'
  assert.equal(service.isDeterministicOutlineRequest(contentAfterOutline), false)
  assert.equal(service.requiresSemanticIndex(contentAfterOutline), true)

  assert.equal(
    service.isDeterministicSectionLocationRequest('“爬天都峰”属于哪个单元？请回答章节编号和 PDF 物理起始页。'),
    true,
  )
})

test('章节正文中的“多少”不得误判为询问小节数量', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)
  const question = '请只根据《【教材】人教版·物理必修 第二册.pdf》回答：教材末尾的“第八章 机械能守恒定律 / 5 实验:验证机械能守恒定律”中，原文是怎样说明“第八章 机械能守恒定律 101 ( 1 )铁球下落到距地面多高时动能最大? ( 2 )以上过程中弹簧弹性势能的最大值是 多少? 6 .如图 8 ”的？请概括原文要点，并给出可点击的教材来源。'

  assert.equal(service.isDeterministicOutlineRequest(question), false)
  assert.equal(service.requiresSemanticIndex(question), true)
})

test('教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰', async () => {
  const documents = [
    { id: 441, fileName: '【教材】四年级上册语文人教部编版.pdf', knowledgeBaseId: 65 },
    { id: 480, fileName: '【教材】四年级下册语文人教部编版.pdf', knowledgeBaseId: 65 },
  ]
  const chunks = [
    {
      id: 49484,
      documentId: 441,
      content: '我们奋力向上爬，终于在山顶相遇。',
      metadata: {
        chapterPath: '第五单元',
        sectionPath: '第五单元 / 17 爬天都峰',
        sectionCode: '5-2',
        pageStart: 69,
        pageEnd: 71,
      },
      document: documents[0],
    },
    {
      id: 49489,
      documentId: 441,
      content: '教材中的人物、经过和主题需要结合课文内容进行概括。',
      metadata: {
        chapterPath: '第七单元',
        sectionPath: '第七单元 / 习作',
        sectionCode: '7-6',
        pageStart: 111,
        pageEnd: 112,
      },
      document: documents[0],
    },
    {
      id: 50000,
      documentId: 480,
      content: '下册的第五单元内容。',
      metadata: {
        chapterPath: '第五单元',
        sectionPath: '第五单元 / 习作',
        sectionCode: '5-2',
        pageStart: 70,
        pageEnd: 72,
      },
      document: documents[1],
    },
  ]
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => documents,
    },
    knowledgeChunk: {
      findMany: async ({ where }: any) => {
        const ids = where.document.id?.in || documents.map(document => document.id)
        return chunks.filter(chunk => ids.includes(chunk.documentId))
      },
    },
  }
  const embedder: any = { isLexicalMode: () => true }
  const service = new RetrievalService(prisma, embedder, {} as any)

  const results = await service.retrieve(
    '《四年级上册语文人教部编版》第五单元中的“5-2 爬天都峰”讲了什么？请概括主要人物、经过和主题，并给出教材来源。',
    [65],
    8,
    [441, 480],
  )

  assert.ok(results.length > 0)
  assert.ok(results.every(result => result.documentId === 441))
  assert.ok(results.every(result => result.sectionCode === '5-2'))
  assert.equal(results[0].chunkId, 49484)
  assert.equal(results[0].pageStart, 69)
})

test('点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材', async () => {
  const documents = [
    { id: 449, fileName: '【教材】六年级上册数学鲁教版（五·四学制）.pdf', knowledgeBaseId: fixtureKnowledgeBaseId },
    { id: 450, fileName: '【教材】六年级下册数学鲁教版（五·四学制）.pdf', knowledgeBaseId: fixtureKnowledgeBaseId },
  ]
  const prisma: any = {
    knowledgeDocument: { findMany: async () => documents },
    knowledgeChunk: {
      findMany: async () => [{
        id: 1,
        documentId: 449,
        content: '六年级教材中的无关内容。',
        metadata: { chapterPath: '第一单元', sectionPath: '第一单元 / 第一节', sectionCode: '1-1', pageStart: 8 },
        document: documents[0],
      }],
    },
  }
  const service = new RetrievalService(prisma, { isLexicalMode: () => true } as any, {} as any)

  const results = await service.retrieve(
    '在《【教材】四年级下册数学青岛版.pdf》中，“一 泰山古树”下的“1 计算器”属于哪个大章节？请回答章节编号、PDF 物理起始页，并给出可点击的教材来源。',
    [fixtureKnowledgeBaseId],
    8,
    [449, 450],
  )

  assert.equal(results.length, 1)
  assert.equal(results[0].chunkId, -97)
  assert.match(results[0].content, /当前选择的知识库不包含/)
  assert.match(results[0].content, /四年级下册数学青岛版/)
})

test('点名章内小节的正文问题不得被按章兜底覆盖', async () => {
  const document = {
    id: 458,
    fileName: '【教材】七年级下册地理鲁教版（五·四学制）.pdf',
    knowledgeBaseId: 74,
  }
  const chunks = [
    {
      id: 1,
      documentId: 458,
      content: '第十章 青藏地区 本章学习青藏地区的自然环境。',
      metadata: { chapterPath: '第十章 青藏地区', sectionCode: '10', pageStart: 98, pageEnd: 98 },
      document,
    },
    {
      id: 2,
      documentId: 458,
      content: '湖泊、沼泽、河流密布是三江源独特的自然景观。扎陵湖、鄂陵湖、玛多湖等湖泊，都是我国重要的湿地。',
      metadata: {
        chapterPath: '第十章 青藏地区',
        sectionPath: '第十章 青藏地区 / 第二节 “中华水塔”——三江源地区',
        sectionCode: '10-2',
        pageStart: 110,
        pageEnd: 110,
      },
      document,
    },
    {
      id: 3,
      documentId: 458,
      content: '第十章 青藏地区 学习与探究：雪域高原的乡村振兴。',
      metadata: {
        chapterPath: '第十章 青藏地区',
        sectionPath: '第十章 青藏地区 / 【学习与探究】 雪域高原的乡村振兴',
        sectionCode: '10-X1',
        pageStart: 113,
        pageEnd: 113,
      },
      document,
    },
  ]
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [document],
      findUnique: async () => ({ fileName: document.fileName }),
    },
    knowledgeChunk: {
      findMany: async ({ where }: any) => where?.content?.contains
        ? chunks.filter(chunk => chunk.content.includes(where.content.contains))
        : chunks,
    },
  }
  const service = new RetrievalService(
    prisma,
    { isLexicalMode: () => true } as any,
    { getOutline: async () => [{ chapterLabel: '第十章', chapterTitle: '青藏地区', sections: [] }] } as any,
  )

  const results = await service.retrieve(
    '请只根据《【教材】七年级下册地理鲁教版（五·四学制）.pdf》回答：教材末尾的“第十章 青藏地区 / 第二节 “中华水塔”——三江源地区”中，原文是怎样说明“湖泊、沼泽、河流密布是三江源独特的自然景观”的？请概括原文要点。',
    [74],
    8,
    [458],
  )

  assert.deepEqual(results.map(result => result.chunkId), [2])
  assert.equal(results[0].sectionCode, '10-2')
  assert.equal(results[0].pageStart, 110)
})

test('单元与章组合层级中的正文问题不得误判为章节不存在', async () => {
  const document = {
    id: 460,
    fileName: '【教材】七年级上册生物鲁教版（五·四学制）.pdf',
    knowledgeBaseId: 76,
  }
  const target = {
    id: 45413,
    documentId: 460,
    content: '第一章 生态系统。“月宫一号”模拟了一个可供人类长时间生存的小型生态系统。',
    metadata: {
      chapterPath: '第四单元 / 第一章 生物与环境 / 生态系统',
      sectionPath: '第四单元 / 第一章 生物与环境 / 生态系统',
      sectionCode: '4-1',
      pageStart: 7,
      pageEnd: 7,
    },
    document,
  }
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [document] },
    knowledgeChunk: { findMany: async () => [target] },
  }
  const service = new RetrievalService(
    prisma,
    { isLexicalMode: () => true } as any,
    {
      getOutline: async () => [{
        chapterLabel: '第四单元 / 第一章',
        chapterTitle: '生物与环境 / 生态系统',
        sections: [],
      }],
    } as any,
  )

  const results = await service.retrieve(
    '请只根据《【教材】七年级上册生物鲁教版（五·四学制）.pdf》回答：第1章里的“第四单元 / 第一章 生物与环境 / 生态系统”中，原文是怎样说明“第一章 生态系统 月宫一号模拟了一个小型生态系统”的？',
    [76],
    8,
    [460],
  )

  assert.deepEqual(results.map(result => result.chunkId), [45413])
  assert.equal(results[0].sectionCode, '4-1')
  assert.equal(results[0].pageStart, 7)
})

test('组合层级中的单章目录请求返回对应目录，不回退正文检索', async () => {
  const document = {
    id: 460,
    fileName: '【教材】七年级上册生物鲁教版（五·四学制）.pdf',
    knowledgeBaseId: 76,
  }
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [document],
      findUnique: async () => ({ fileName: document.fileName }),
    },
    knowledgeChunk: { findMany: async () => { throw new Error('不应回退正文检索') } },
  }
  const service = new RetrievalService(
    prisma,
    { isLexicalMode: () => true } as any,
    {
      getOutline: async () => [{
        chapterLabel: '第四单元 / 第一章',
        chapterTitle: '生物与环境 / 生态系统',
        sections: [
          { sectionNo: '1', sectionTitle: '生态系统的组成', sectionCode: '4-1', pageNumber: 7 },
          { sectionNo: '2', sectionTitle: '食物链和食物网', sectionCode: '4-2', pageNumber: 12 },
        ],
      }],
    } as any,
  )

  const results = await service.retrieve('第1章有几个小章节？请按教材顺序完整列出。', [76], 8, [460])

  assert.equal(results[0].chunkId, 0)
  assert.match(results[0].content, /第四单元 \/ 第一章 生物与环境 \/ 生态系统/)
  assert.match(results[0].content, /4-1 生态系统的组成/)
  assert.match(results[0].content, /4-2 食物链和食物网/)
})

test('层级章节匹配统一章号写法且不把第一章误匹配为第十一章', () => {
  const service = new RetrievalService({} as any, {} as any, {} as any)

  assert.equal((service as any).structureLabelMatches('第四单元 / 第一章', '第1章'), true)
  assert.equal((service as any).structureLabelMatches('第四单元 / 第十一章', '第一章'), false)
})

test('章节定位无唯一目录匹配时确定性拒答，不回退语义检索', async () => {
  let embeddingCalls = 0
  const prisma: any = {
    knowledgeDocument: {
      findMany: async () => [{ id: 450, fileName: '【教材】六年级下册数学.pdf', knowledgeBaseId: fixtureKnowledgeBaseId }],
    },
    knowledgeChunk: { findMany: async () => [] },
    knowledgeEmbedding: { findMany: async () => [] },
  }
  const outlineService: any = {
    getOutline: async () => [{
      chapterLabel: '第八章',
      chapterTitle: '整式的乘除',
      sections: [
        { sectionNo: '1', sectionTitle: '同底数幂的乘法', sectionCode: '8-1', pageNumber: 101 },
      ],
    }],
  }
  const service = new RetrievalService(prisma, {
    embedText: async () => {
      embeddingCalls++
      return [1, 0]
    },
  } as any, outlineService)

  const results = await service.retrieve('其中“不存在的小节”属于8-几？', [fixtureKnowledgeBaseId], 8, [450])

  assert.equal(embeddingCalls, 0)
  assert.equal(results.length, 1)
  assert.equal(results[0].chunkId, -98)
  assert.match(results[0].content, /没有找到唯一可核验的章节定位/)
  assert.match(results[0].content, /不会让模型猜测/)
})

test('明确询问教材原文时优先从正式教材 PDF 检索', async () => {
  const makeEmbedding = (id: number, fileName: string, content: string) => ({
    metadata: { vector: [1, 0] },
    chunk: {
      id,
      documentId: id,
      content,
      document: { fileName, knowledgeBaseId: 1 },
    },
  })
  const prisma: any = {
    knowledgeEmbedding: {
      findMany: async () => [
        makeEmbedding(1, '知识清单（解析版）.docx', '一元一次不等式只含一个未知数，未知数次数为1'),
        makeEmbedding(2, '【教材】数学七年级下册（新课标）.pdf', '左右两边都是整式，只含有一个未知数，并且未知数的次数都是1'),
      ],
    },
  }
  const embedder: any = {
    embedText: async () => [1, 0],
    getTarget: () => ({ model: 'bge-m3', dimension: 2 }),
    cosineSimilarity: () => 0.5,
  }
  const service = new RetrievalService(prisma, embedder, {} as any)

  const results = await service.retrieve('教材中“一元一次不等式”是怎样定义的？', [1], 8, [1, 2])

  assert.ok(results.length > 0)
  assert.ok(results.every(result => result.fileName.endsWith('.pdf')))
  assert.match(results[0].content, /左右两边都是整式/)
})

test('多个关键概念共同命中优先于通用词重复出现', async () => {
  const makeEmbedding = (id: number, content: string) => ({
    metadata: { vector: [1, 0] },
    chunk: {
      id,
      documentId: 1,
      content,
      document: { fileName: '【教材】人教版·化学必修第二册.pdf', knowledgeBaseId: 1 },
    },
  })
  const prisma: any = {
    knowledgeEmbedding: {
      findMany: async () => [
        makeEmbedding(1, '该反应反应反应反应反应反应反应反应反应反应反应反应'),
        makeEmbedding(2, '乙醇在催化剂条件下发生氧化反应，生成乙醛和水。'),
      ],
    },
  }
  const embedder: any = {
    embedText: async () => [1, 0],
    getTarget: () => ({ model: 'bge-m3', dimension: 2 }),
    cosineSimilarity: () => 0.5,
  }
  const service = new RetrievalService(prisma, embedder, {} as any)

  const results = await service.retrieve(
    '乙醇催化氧化生成什么？请写出教材中的反应。',
    [1],
    1,
    [1],
  )

  assert.equal(results[0].chunkId, 2)
})

test('整册学习开场只读已选 PDF 当前版本目录，普通对话与项目共用，不拿旧版或散段补缺', async () => {
  const service = new RetrievalService({} as any, { areKnowledgeBasesReady: async () => true } as any, {} as any)
  const book = { versionId: 8, fileName: '【教材】八年级上册数学鲁教版（五·四学制）.pdf',
    parserVersion: 'textbook-pdf-pages/v1', fileType: 'pdf', knowledgeBaseId: 11, fileHash: 'b'.repeat(64) }
  const reads: number[][] = []
  let rows = [{ chapterLabel: '第一章', chapterTitle: '因式分解' }, { chapterLabel: '第三章', chapterTitle: '数据分析' }]
  Object.assign(service, {
    captureSnapshot: async () => new Map([[21, book]]),
    outlineService: { getOutline: async (...ids: number[]) => { reads.push(ids); return rows } },
  })
  const start = (q: string) => service.readConversationContext(q, [11], [], [], true, { mode: 'available' })
  for (const q of ['开始学习鲁教版八年级上册数学。', '我们来学习一下这个教材吧']) {
    const turn = await start(q)
    assert.match(turn.background, /第一章 因式分解.*第三章 数据分析/)
    assert.doesNotMatch(turn.background, /第二章|search_learning_material/)
    assert.equal(turn.articleFocused, true)
    assert.deepEqual(turn.chunks, [])
  }
  assert.equal((await start('提公因式法是什么意思？')).onDemand, true)
  assert.doesNotMatch((await start('开始学习鲁教版七年级上册数学。')).background, /数据分析/)
  assert.deepEqual(reads, [[21, 8], [21, 8]])
  rows = []
  assert.match((await start('开始学习鲁教版八年级上册数学。')).background, /无法核实/)
})

test('英语原页追问从已授权版本重新读两处来源，工具可用也不丢失单元，不信旧页码或摘要', async () => {
  const book = { versionId: 8, fileName: '八上英语合成.pdf', fileType: 'pdf', knowledgeBaseId: 11,
    parserVersion: 'codex-structured-textbook-rag/v3', fileHash: 'b'.repeat(64) }
  const follow = '刚才的单元标题和“练书法”这个例子，分别在这本教材的哪一页？请给我能点开核对的同版 PDF 原页。'
  const sources = [51, 52].map(chunkId => ({ chunkId, documentId: 21, knowledgeBaseId: 11, documentVersionId: 8,
    fileHash: book.fileHash, pageStart: 75, snippet: '不可信摘要' }))
  let reads = 0, ready = true, partial = false
  const service = new RetrievalService({
    knowledgeDocument: { findMany: async () => [{ id: 21 }] },
    documentVersionChunk: { findMany: async ({ where }: any) => {
      reads++
      assert.deepEqual(where.id.in, [51, 52])
      assert.equal(where.documentVersionId, 8)
      assert.equal(where.documentVersion.sourceFileHash, book.fileHash)
      return (partial ? [51] : [51, 52]).map(id => ({
        id, metadata: { chapterPath: 'UNIT 1 A Fresh Start', pageStart: id - 42, pageEnd: id - 42 },
        content: id === 51 ? 'UNIT 1 A Fresh Start' : 'I practise calligraphy.',
      }))
    } },
  } as any, { areKnowledgeBasesReady: async () => ready } as any, {} as any)
  Object.assign(service, {
    captureSnapshot: async () => new Map([[21, book]]),
    retrieve: async () => [{ chunkId: 71, documentVersionId: 9, content: 'UNIT 1 A Fresh Start', pageStart: 11 }],
    readConversationBackground: async () => '',
  })
  const ask = (refs: unknown[], tools = true) => service.readConversationContext(follow, [11], [], [], true,
    tools ? { mode: 'available' } : undefined, refs as any)
  for (const tools of [true, false]) {
    const material = await ask(sources, tools)
    assert.ok(!material.onDemand)
    assert.deepEqual(material.chunks.map(c => [c.chunkId, c.pageStart, c.documentVersionId]), [[51, 9, 8], [52, 10, 8]])
    assert.ok(material.chunks.every(c => !c.content.includes('不可信')))
  }
  for (const change of [{ documentId: 99 }, { documentVersionId: 7 }, { knowledgeBaseId: 10 }, { fileHash: 'a'.repeat(64) }]) {
    const rejected = await ask([sources[0], { ...sources[1], ...change }])
    assert.deepEqual(rejected.chunks, [])
    assert.match(rejected.articleNotice!, /未能核验/)
  }
  ready = false
  assert.deepEqual((await ask(sources)).chunks, [])
  assert.equal(reads, 2)
  ready = true
  partial = true
  assert.deepEqual((await ask(sources)).chunks, [])
  assert.equal(reads, 3)
})
