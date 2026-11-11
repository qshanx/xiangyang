import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { RetrievalService } from '../src/rag/retrieval.service'

function fixture(fail = false) {
  const prisma: any = {
    knowledgeBase: { findUnique: async ({ where }: any) => ({ name: `库${where.id}` }) },
    knowledgeDocument: { findMany: async ({ where }: any) => {
      if (fail) throw new Error('offline')
      return [1, 2].map(id => ({ id, fileName: `文档${id}`, _count: { chunks: 1 } }))
    } },
    documentOutline: { findMany: async () => [{ chapterLabel: '第一章', chapterTitle: '等式' }] },
    knowledgeChunk: { findMany: async ({ where }: any) => [{ content: `正文${where.documentId}：两边相等。` }] },
  }
  return new RetrievalService(prisma, { areKnowledgeBasesReady: async () => true } as any, {} as any)
}

test('背景覆盖多个知识库和文档，并在预算内带上短资料全部已解析内容', async () => {
  const service = fixture()
  const result = await service.readConversationBackground([11, 12])
  for (const text of ['库11', '库12', '文档1', '文档2', '第一章 等式', '正文2', '已解析正文全部片段']) assert.ok(result.includes(text))
  assert.ok(result.length < 24010)
})

test('无索引也保留必读背景，不把不可检索当作拒答', async () => {
  const service = fixture()
  ;(service as any).embedder.areKnowledgeBasesReady = async () => false
  ;(service as any).retrieve = async () => { throw new Error('must not retrieve') }
  const result = await service.readConversationContext('你好', [11], [])
  assert.match(result.background, /正文1/)
  assert.match(result.background, /未就绪/)
  assert.deepEqual(result.chunks, [])
})

test('连续追问使用前文帮助检索，每轮仍重新读取背景', async () => {
  const service = fixture()
  const queries: string[] = []
  ;(service as any).retrieve = async (query: string, ids: number[], _count: number, docIds: number[]) => {
    queries.push(query); assert.deepEqual(ids, [11]); assert.deepEqual(docIds, [1, 2]); return []
  }
  const result = await service.readConversationContext('这一步为什么？', [11], [{ role: 'user', content: '怎样解一元一次方程' }])
  assert.match(queries[0], /一元一次方程\n追问：这一步为什么/)
  assert.match(result.background, /正文2/)
})

test('选了教材也不把一般性的分段请求当成课文逐段讲解', async () => {
  const turn = await fixture().readConversationContext('请按段落整理这份作文提纲', [11], [])
  assert.equal(turn.articleFocused, undefined)
  assert.match(turn.background, /正文1/)
})

test('读取失败明确标记不可用，不泄露异常详情或伪造教材内容', async () => {
  const result = await fixture(true).readConversationContext('你好', [11], [])
  assert.match(result.background, /背景读取失败/)
  assert.doesNotMatch(result.background, /offline/)
})

test('长资料有总预算且明确节选，不能冒充完整阅读', async () => {
  const service = fixture()
  ;(service as any).prisma.knowledgeChunk.findMany = async () => [{ content: '长教材'.repeat(20000) }]
  const result = await service.readConversationBackground([11, 12, 13])
  assert.ok(result.length <= 24010)
  for (const id of [11, 12, 13]) assert.ok(result.includes(`库${id}`))
  assert.match(result, /正文节选（非全文）/)
  assert.doesNotMatch(result, /已解析正文全部片段/)
})

test('空授权范围不读取任何知识库', async () => {
  assert.equal(await fixture(true).readConversationBackground([]), '')
})

test('按课文名定位并在刷新后的追问里复用同版出处，排除目录、词汇及相邻文章', async () => {
  const service = fixture()
  const metadata = { chapterPath: 'Unit 4 Stories', sectionPath: '4-B Section B', sectionCode: '3', contentType: 'body' }
  const story = 'Once upon a time a child made a paper boat. The boat carried a message to a friend across the stream. The two friends laughed when the wind brought it back.'
  const chunk = (id: number, content: string, meta = metadata) => ({ id, content, metadata: meta })
  const rows = [
    chunk(1, `1a Read the story The Synthetic Story. 1b The Synthetic Story ${story} 1c Read these unrelated instructions.`),
    chunk(2, 'Contents: The Synthetic Story ................................ 12', { ...metadata, sectionPath: 'Table of Contents' }),
    chunk(3, 'Vocabulary for The Synthetic Story: boat, friend, message.'),
    chunk(4, `1b Another Story ${story}`),
    chunk(5, 'The Synthetic Story is discussed in the previous activity. Once upon a time a different character opened the door.'),
  ]
  let versionId = 101
  const prisma = (service as any).prisma
  ;(service as any).captureSnapshot = async (ids: number[]) => new Map(ids.length ? [[21, { fileName: '合成教材', fileHash: 'hash', knowledgeBaseId: 11, versionId }]] : [])
  prisma.documentVersionChunk = { findMany: async ({ where, take }: any) => {
    assert.equal(where.documentVersionId, versionId)
    assert.equal(take, 13)
    return rows.filter(row => row.content.toLowerCase().includes(where.content.contains.toLowerCase()))
  } }
  ;(service as any).readConversationBackground = async () => assert.fail('不得加载全书背景')
  ;(service as any).retrieve = async () => assert.fail('不得退回全书语义搜索')
  const question = '概括 Unit 4 Section B 1b 的「The Synthetic Story」'
  const first = await service.readConversationContext(question, [11], [])
  assert.deepEqual(first.chunks.map(row => row.chunkId), [1])
  assert.equal(first.chunks[0].content, story)
  const history = [
    { role: 'user', content: question },
    { role: 'assistant', content: '摘要', sources: [{ chunkId: 1, documentId: 21, documentVersionId: 101, knowledgeBaseId: 11, fileHash: 'hash' }] },
    { role: 'user', content: '谢谢！' },
    { role: 'assistant', content: '不用谢。' },
  ]
  const followUp = '一段一段地讲解，提取词组、语法和关键句'
  const next = await service.readConversationContext(followUp, [11], history)
  assert.deepEqual(next.chunks.map(row => row.content), [story])
  assert.match(next.background, /可能不是全文/)
  assert.deepEqual((await service.readConversationContext('逐段讲解《Another Story》', [11], history)).chunks.map(row => row.chunkId), [4])
  versionId++
  const changed = await service.readConversationContext(followUp, [11], history)
  assert.deepEqual(changed.chunks, [])
  assert.match(changed.articleNotice || '', /没有找到能核对/)
  assert.deepEqual((await service.readConversationContext(followUp, [], history)).chunks, [])
})

test('只有目录、词汇或索引不可用时，不生成教材正文依据', async () => {
  const service = fixture()
  const history = [{ role: 'user', content: '概括《合成课文》' }]
  const prisma = (service as any).prisma
  ;(service as any).captureSnapshot = async () => new Map([[21, { fileName: '合成教材', fileHash: 'hash', knowledgeBaseId: 11, versionId: 101 }]])
  prisma.documentVersionChunk = { findMany: async () => [{ id: 3, content: '目录与合成课文词汇', metadata: { sectionPath: '合成课文' } }] }
  const missing = await service.readConversationContext('逐段讲解', [11], history)
  assert.deepEqual(missing.chunks, [])
  assert.match(missing.articleNotice || '', /没有找到能核对/)
  prisma.documentVersionChunk.findMany = async () => { throw new Error('internal failure') }
  const unavailable = await service.readConversationContext('逐段讲解', [11], history)
  assert.deepEqual(unavailable.chunks, [])
  assert.match(unavailable.articleNotice || '', /暂时读不到/)
  assert.doesNotMatch(unavailable.articleNotice || '', /internal failure/)
})
