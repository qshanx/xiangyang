import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { RetrievalService } from '../src/rag/retrieval.service'

function grade9Pdf() {
  const fileHash = '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75'
  return { id: 519, knowledgeBaseId: 70, fileName: 'current.pdf', fileType: 'pdf', fileHash, currentReadyVersionId: 18, _count: { chunks: 0 },
    currentReadyVersion: { id: 18, status: 'ready', parserVersion: 'codex-page-reviewed-textbook/v1', sourceFileHash: fileHash, sourceFileNameSnapshot: 'current.pdf', sourceFileType: 'pdf', _count: { chunks: 1 }, retrievalPointer: null } }
}

function grade7Pdf() {
  const fileHash = '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea'
  return { id: 522, knowledgeBaseId: 63, fileName: '七上数学.pdf', fileType: 'pdf', fileHash, currentReadyVersionId: 27, _count: { chunks: 0 },
    currentReadyVersion: { id: 27, status: 'ready', parserVersion: 'codex-structured-textbook-rag/v3', sourceFileHash: fileHash, sourceFileNameSnapshot: '七上数学.pdf', sourceFileType: 'pdf', _count: { chunks: 39 }, retrievalPointer: { embeddingGenerationId: 31 } } }
}

test('七上数学首问与续问只读取已发布的V18当前PDF，保留版本引用和原页', async () => {
  const pdf = grade7Pdf()
  const documents = [{ id: 421, knowledgeBaseId: 63, fileName: 'old.md', _count: { chunks: 102 } }, pdf]
  const service = new RetrievalService({
    knowledgeBase: { findUnique: async () => ({ name: '七上数学' }) },
    knowledgeDocument: { findMany: async ({ where }: any) => where.id?.in ? documents.filter(d => where.id.in.includes(d.id)) : documents },
    documentOutlineVersion: { findMany: async () => [] },
    documentVersionChunk: { findMany: async ({ where }: any) => { assert.equal(where.documentVersionId, 27); return [{ content: '全等图形的定义，原图见PDF第23页' }] } },
    documentOutline: { findMany: async () => { throw Error('legacy outline must not be read') } },
    knowledgeChunk: { findMany: async () => { throw Error('legacy content must not be read') } },
  } as any, { areKnowledgeBasesReady: async (_ids: number[], snapshot: Map<number, any>) => {
    assert.deepEqual([...snapshot.keys()], [522]); assert.equal(snapshot.get(522).versionId, 27); return true
  } } as any, {} as any)
  ;(service as any).retrieve = async (_query: string, _ids: number[], _limit: number, docIds: number[], _scope: unknown, snapshot: Map<number, any>) => {
    assert.deepEqual(docIds, [522]); assert.equal(snapshot.get(522).embeddingGenerationId, 31)
    return [{ documentId: 522, documentVersionId: 27, pageStart: 23, content: '全等图形定义' }]
  }
  for (const question of ['解释全等图形的定义', '继续说明为什么']) {
    const context = await service.readConversationContext(question, [63], [])
    assert.match(context.background, /全等图形的定义/)
    assert.doesNotMatch(context.background, /old\.md|读取失败/)
    assert.equal(context.chunks[0]?.documentVersionId, 27)
    assert.equal(context.chunks[0]?.pageStart, 23)
  }
})

test('七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown', async () => {
  const pdf = grade7Pdf()
  const service = new RetrievalService({ knowledgeDocument: { findMany: async () => [pdf] } } as any, {} as any, {} as any)
  const snapshot = await (service as any).captureSnapshot([63])
  assert.equal(snapshot?.get(522).versionId, 27)
  for (const change of [{ status: 'building' }, { id: 28 }, { sourceFileHash: 'b'.repeat(64) }, { parserVersion: 'other' }]) {
    const before = { ...pdf.currentReadyVersion }
    Object.assign(pdf.currentReadyVersion, change)
    await assert.rejects((service as any).captureSnapshot([63]), /当前 PDF 来源暂不可用/)
    Object.assign(pdf.currentReadyVersion, before)
  }
  const missing = new RetrievalService({ knowledgeDocument: { findMany: async () => [] } } as any, {} as any, {} as any)
  await assert.rejects((missing as any).captureSnapshot([63]), /当前 PDF 来源暂不可用/)
})

test('九上数学的新检索快照只保留current PDF，其他教材不扩大切流', async () => {
  const pdf = grade9Pdf()
  const legacy = { id: 421, knowledgeBaseId: 70, fileName: 'old.md', fileType: 'md', fileHash: 'b'.repeat(64), currentReadyVersionId: null, _count: { chunks: 1 } }
  const other = { ...legacy, id: 390, knowledgeBaseId: 55 }
  const service = new RetrievalService({ knowledgeDocument: { findMany: async () => [legacy, pdf, other] } } as any, {} as any, {} as any)
  const snapshot = await (service as any).captureSnapshot([70, 55])
  assert.deepEqual([...snapshot.keys()], [519, 390])
  assert.equal(snapshot.get(519).versionId, 18)
  assert.equal(snapshot.get(390).versionId, null)
  for (const change of [{ status: 'building' }, { id: 19 }, { sourceFileHash: 'b'.repeat(64) }, { parserVersion: 'other' }]) {
    const before = { ...pdf.currentReadyVersion }
    Object.assign(pdf.currentReadyVersion, change)
    await assert.rejects((service as any).captureSnapshot([70]), /当前 PDF 来源暂不可用/)
    Object.assign(pdf.currentReadyVersion, before)
  }
  const missing = new RetrievalService({ knowledgeDocument: { findMany: async () => [legacy] } } as any, {} as any, {} as any)
  await assert.rejects((missing as any).captureSnapshot([70]), /当前 PDF 来源暂不可用/)
})

test('九上数学首问与续问的每轮背景和检索不混入旧Markdown', async () => {
  const pdf = grade9Pdf()
  const documents = [{ id: 421, knowledgeBaseId: 70, fileName: 'old.md', _count: { chunks: 1 } }, pdf]
  const reads: number[] = []
  const service = new RetrievalService({
    knowledgeBase: { findUnique: async () => ({ name: 'fixture' }) },
    knowledgeDocument: { findMany: async ({ where }: any) => where.id?.in ? documents.filter(d => where.id.in.includes(d.id)) : documents },
    documentOutlineVersion: { findMany: async () => [] },
    documentVersionChunk: { findMany: async ({ where }: any) => { reads.push(where.documentVersionId); return [{ content: 'new PDF fixture' }] } },
    documentOutline: { findMany: async () => { throw Error('legacy outline must not be read') } },
    knowledgeChunk: { findMany: async () => { throw Error('legacy content must not be read') } },
  } as any, { areKnowledgeBasesReady: async () => true } as any, {} as any)
  const scopes: number[][] = []
  ;(service as any).retrieve = async (_query: string, _kbIds: number[], _limit: number, docIds: number[]) => { scopes.push(docIds); return [{ documentId: 519, documentVersionId: 18, content: 'new PDF fixture' }] }
  for (const question of ['解释定义', '继续说明为什么']) {
    const context = await service.readConversationContext(question, [70], [{ role: 'user', content: '解释定义' }])
    assert.match(context.background, /new PDF fixture/)
    assert.doesNotMatch(context.background, /old\.md/)
    assert.equal(context.chunks[0].documentId, 519)
  }
  assert.deepEqual(scopes, [[519], [519]])
  assert.ok(reads.length > 0 && reads.every(id => id === 18))
})

test('逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG', async () => {
  const previousGlobal = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  const previousIds = process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
  delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = '392'
  const service = new RetrievalService({
    knowledgeDocument: { findMany: async () => [
      { id: 392, fileName: '八上数学.pdf', fileType: 'pdf', fileHash: 'a'.repeat(64), knowledgeBaseId: 56, currentReadyVersionId: 601,
        _count: { chunks: 106 }, currentReadyVersion: { id: 601, status: 'ready', sourceFileNameSnapshot: '八上数学.pdf', sourceFileType: 'pdf', sourceFileHash: 'a'.repeat(64), _count: { chunks: 198 }, retrievalPointer: { embeddingGenerationId: 701 } } },
      { id: 390, fileName: '七上数学.pdf', fileType: 'pdf', fileHash: 'b'.repeat(64), knowledgeBaseId: 55, currentReadyVersionId: 602,
        _count: { chunks: 80 }, currentReadyVersion: { id: 602, status: 'ready', sourceFileNameSnapshot: '七上数学.pdf', sourceFileType: 'pdf', sourceFileHash: 'b'.repeat(64), _count: { chunks: 160 }, retrievalPointer: { embeddingGenerationId: 702 } } },
    ] },
  } as any, {} as any, {} as any)

  try {
    const snapshot = await (service as any).captureSnapshot([55, 56]) as Map<number, any>
    assert.equal(snapshot.get(392).versionId, 601)
    assert.equal(snapshot.get(392).chunkCount, 198)
    assert.equal(snapshot.get(390).versionId, null)
    assert.equal(snapshot.get(390).chunkCount, 80)
  } finally {
    if (previousGlobal === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previousGlobal
    if (previousIds === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
    else process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = previousIds
  }
})

test('已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env', async () => {
  const previousGlobal = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  const previousIds = process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
  delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  delete process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
  const sourceHash = 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7'
  const service = new RetrievalService({
    knowledgeDocument: { findMany: async () => [
      { id: 392, fileName: '八上数学.pdf', fileType: 'pdf', fileHash: sourceHash, knowledgeBaseId: 56, currentReadyVersionId: 601,
        _count: { chunks: 106 }, currentReadyVersion: { id: 601, status: 'ready', parserVersion: 'codex-page-reviewed-textbook/v1', sourceFileNameSnapshot: '八上数学.pdf', sourceFileType: 'pdf', sourceFileHash: sourceHash, _count: { chunks: 198 }, retrievalPointer: { embeddingGenerationId: 701 } } },
      { id: 390, fileName: '七上数学.pdf', fileType: 'pdf', fileHash: 'b'.repeat(64), knowledgeBaseId: 55, currentReadyVersionId: 602,
        _count: { chunks: 80 }, currentReadyVersion: { id: 602, status: 'ready', parserVersion: 'other-parser/v1', sourceFileNameSnapshot: '七上数学.pdf', sourceFileType: 'pdf', sourceFileHash: 'b'.repeat(64), _count: { chunks: 160 }, retrievalPointer: { embeddingGenerationId: 702 } } },
    ] },
  } as any, {} as any, {} as any)

  try {
    const snapshot = await (service as any).captureSnapshot([55, 56]) as Map<number, any>
    assert.equal(snapshot.get(392).versionId, 601)
    assert.equal(snapshot.get(392).chunkCount, 198)
    assert.equal(snapshot.get(390).versionId, null)
    assert.equal(snapshot.get(390).chunkCount, 80)
  } finally {
    if (previousGlobal === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previousGlobal
    if (previousIds === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
    else process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = previousIds
  }
})
