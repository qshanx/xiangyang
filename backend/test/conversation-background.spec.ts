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
