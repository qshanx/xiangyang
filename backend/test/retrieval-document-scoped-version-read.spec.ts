import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { RetrievalService } from '../src/rag/retrieval.service'
import { OutlineService } from '../src/outline/outline.service'

test('direct physical-page reads stay inside the selected edition, page text and course range', async () => {
  const doc = { versionId: 7, knowledgeBaseId: 44, embeddingGenerationId: 2, chunkCount: 3, fileName: '合成.pdf', fileType: 'pdf', fileHash: 'a'.repeat(64) }
  const snapshot = new Map([[51, doc]])
  const originals = [{ pageNumber: 2, content: '一段原文。' }, { pageNumber: 3, content: '第二页之后的原文。' }]
  const rows = originals.map(({ pageNumber, content }, index) => ({ id: index + 10, chunkIndex: index, content, metadata: { pageStart: pageNumber, pageEnd: pageNumber } }))
  const service = new RetrievalService({
    documentVersionContent: { findMany: async ({ where }: any) => {
      assert.deepEqual([where.documentVersionId, where.documentVersion.documentId, where.documentVersion.sourceFileHash], [7, 51, doc.fileHash])
      return originals
    } },
    documentVersionChunk: { findMany: async () => [...rows, { ...rows[0], id: 100, content: '没有出现在原页的摘要' }] },
  } as any, {} as any, {} as any)
  const question = '请对照 PDF 物理第 2–3 页回答。'
  const evidence = await service.retrieve(question, [44], 5, [51], undefined, snapshot)
  assert.deepEqual(evidence.map(chunk => [chunk.chunkId, chunk.pageStart, chunk.documentVersionId]), [[10, 2, 7], [11, 3, 7]])
  assert.deepEqual(await service.retrieve(question, [44], 1, [51], undefined, snapshot), [])
  assert.deepEqual(await service.retrieve(question, [44], 5, [51], { documentId: 51, pageEnd: 2 }, snapshot), [])
  assert.deepEqual(await service.retrieve(question, [44], 5, [51, 52], undefined, new Map([[51, doc], [52, doc]])), [])
  assert.deepEqual(await service.retrieve('请讲解印刷第 2 页。', [44], 5, [51], undefined, snapshot), [])
})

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

function grade8Pdf() {
  const pdf = grade7Pdf()
  const fileHash = 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7'
  return { ...pdf, id: 392, knowledgeBaseId: 56, fileName: '八上数学.pdf', fileHash,
    currentReadyVersion: { ...pdf.currentReadyVersion, sourceFileHash: fileHash, sourceFileNameSnapshot: '八上数学.pdf' } }
}

test('明确知识点按正文排名并保留同版跨页，章名可用于整章总览', async t => {
  const documentId = 8801
  const knowledgeBaseId = 8047
  const versionId = 711
  const fileHash = 'a'.repeat(64)
  const fileName = '合成科学实验教材.pdf'
  const chapter = { chapterNo: 3, chapterLabel: '第三章', chapterTitle: '科学实验',
    pageStart: 10, pageEnd: 22, chunkStartIndex: 1, chunkEndIndex: 4, sections: [] }
  const chunks = [
    { id: 1, content: '目录\n第三章 科学实验 ........ 10\n第四章 记录方法 ........ 25', pageStart: 6 },
    { id: 2, content: '第三章 科学实验：本章介绍制作、测量和记录实验结果的方法。', pageStart: 10 },
    { id: 3, content: '折纸校验：先把纸样折成两半，确认蓝线重合。', pageStart: 14 },
    { id: 4, content: '折纸校验：蓝线重合后，用紫色校验条检查折痕有无偏移。', pageStart: 15 },
    { id: 5, content: '纸桥承重实验：承重条件是两端固定并逐级加载。', pageStart: 22 },
  ].map(({ id, content, pageStart }, chunkIndex) => ({
    id, documentVersionId: versionId, documentVersion: { documentId }, chunkIndex, content,
    metadata: { pageStart, pageEnd: pageStart, ...(id !== 1 && { chapterPath: '第三章 科学实验' }) },
  }))
  const root = {
    id: documentId, knowledgeBaseId, fileName, fileType: 'pdf', fileHash, currentReadyVersionId: versionId,
    _count: { chunks: 0 },
    currentReadyVersion: { id: versionId, status: 'ready', retrievalMode: 'lexical', parserVersion: 'synthetic/v1',
      sourceFileNameSnapshot: fileName, sourceFileType: 'pdf', sourceFileHash: fileHash, _count: { chunks: chunks.length } },
  }
  const prisma = {
    knowledgeBase: { findUnique: async () => ({ name: '合成科学实验' }) },
    knowledgeDocument: { findMany: async () => [root], findUnique: async () => root },
    knowledgeChunk: { findMany: async () => [] },
    documentOutlineVersion: { findMany: async () => [chapter] },
    documentVersionChunk: { findMany: async ({ where, take }) => {
      assert.ok(where.documentVersionId === versionId || where.documentVersionId.in.includes(versionId))
      const scope = where.chunkIndex
      return chunks.filter(chunk => !scope || (chunk.chunkIndex >= scope.gte && chunk.chunkIndex <= scope.lte))
        .slice(0, take)
    } },
  }
  const service = new RetrievalService(prisma as any, {
    isLexicalMode: () => true, areKnowledgeBasesReady: async () => true,
  } as any, { getOutline: async () => [chapter] } as any)
  const previousIds = process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
  process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = String(documentId)
  t.after(() => {
    if (previousIds === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
    else process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = previousIds
  })
  const ask = async (question: string, history: Array<{ role: string; content: string }> = []) =>
    (await service.readConversationContext(question, [knowledgeBaseId], history)).chunks

  const bodyQuestion = '解释第三章的折纸校验和蓝线重合。'
  const body = await ask(bodyQuestion)
  assert.deepEqual(body.slice(0, 2).map(chunk => [chunk.documentVersionId, chunk.pageStart]), [[versionId, 14], [versionId, 15]])

  const history = [{ role: 'user', content: bodyQuestion }]
  const followUp = await ask('为什么需要紫色校验条？', history)
  assert.equal(followUp[0]?.pageStart, 15)
  assert.equal(followUp[0]?.documentVersionId, versionId)

  const changedTopic = await ask('现在换到第三章的纸桥承重实验，解释承重条件。', history)
  assert.equal(changedTopic[0]?.pageStart, 22)
  assert.equal(changedTopic[0]?.documentVersionId, versionId)

  for (const question of ['第三章', '请概括第三章的主要内容。', '帮我总结一下第三章', '详细讲一下第三章']) {
    const overview = await ask(question, history)
    assert.deepEqual(overview.map(chunk => [chunk.documentVersionId, chunk.pageStart]), [[versionId, 6], [versionId, 10]])
  }
})

test('八上数学真实检索与带历史续问只读native-v3，并从清单定位空目录表中的合法小节', async () => {
  const pdf = grade8Pdf()
  const legacy = { id: 413, knowledgeBaseId: 56, fileName: 'old.md', _count: { chunks: 102 } }
  const chunks = [{ id: 71, chunkIndex: 0, documentVersionId: 27, documentVersion: { documentId: 392 }, content: '三角形的内角和', metadata: { chapterPath: '第一章 三角形', sectionPath: '认识三角形', sectionCode: '1-1', pageStart: 9, pageEnd: 10 } },
    { id: 72, chunkIndex: 1, documentVersionId: 27, documentVersion: { documentId: 392 }, content: '能够完全重合的两个图形叫全等图形。形状和大小都相同。', metadata: { chapterPath: '第一章 三角形', sectionPath: '图形的全等', sectionCode: '1-2', pageStart: 23, pageEnd: 24 } }]
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ name: '八上数学' }) },
    knowledgeDocument: { findMany: async ({ where }: any) => where.id?.in ? [legacy, pdf].filter(d => where.id.in.includes(d.id)) : [legacy, pdf] },
    knowledgeDocumentVersion: { findFirst: async () => ({ artifactManifest: { structuredTextbook: { schemaVersion: 'xiangyang.structured-textbook-rag/v3', chapters: [{ chapterRef: 'chapter:1', title: '第一章 三角形', lessons: [{ lessonRef: 'lesson:1-1', title: '认识三角形', sectionCode: '1-1' }, { lessonRef: 'lesson:1-2', title: '图形的全等', sectionCode: '1-2' }] }] } } }) },
    documentVersionContent: { findMany: async () => [{ pageNumber: 9, metadata: { lessonRef: 'lesson:1-1', sourcePages: [9,10] } }, { pageNumber: 23, metadata: { lessonRef: 'lesson:1-2', sourcePages: [23,24] } }] },
    documentOutlineVersion: { findMany: async () => [] },
    documentVersionChunk: { findMany: async () => chunks },
    documentOutline: { findMany: async () => { throw Error('legacy outline must not be read') } },
    knowledgeEmbedding: { findMany: async () => [] },
    knowledgeChunk: { findMany: async ({ where }: any) => {
      assert.deepEqual(where.document.AND[1].id.in, [], '旧Markdown不得进入正文候选集')
      return []
    } },
  }
  const embedder: any = { areKnowledgeBasesReady: async (_ids: number[], snapshot: Map<number, any>) => { assert.deepEqual([...snapshot.keys()], [392]); return true }, isLexicalMode: () => true }
  const service = new RetrievalService(prisma, embedder, new OutlineService(prisma))
  const locked = await (service as any).captureSnapshot([56])
  assert.ok(locked instanceof Map, '八上native-v3必须锁定版本，不能退回legacy候选')
  assert.equal(locked.get(392).versionId, 27)
  const history = [{ role: 'user', content: '解释全等图形的定义' }]
  for (const [question, messages] of [['解释全等图形的定义', []], ['继续说明这两个图形为什么要大小相同', history]] as const) {
    const context = await service.readConversationContext(question, [56], [...messages])
    assert.match(context.background, /全等图形/)
    assert.doesNotMatch(context.background, /old\.md|读取失败|检索失败/)
    assert.ok(context.chunks.length > 0)
    assert.ok(context.chunks.every(row => row.documentId === 392 && row.documentVersionId === 27))
    assert.ok(context.chunks.some(row => row.pageStart === 23))
  }
  const located = await service.retrieve('教材1-2的原文在哪页', [56])
  assert.equal(located[0].documentVersionId, 27)
  assert.equal(located[0].pageStart, 23)
  assert.match(located[0].content, /全等图形/)
  const chapter = await service.retrieve('请解释第一章的知识点', [56])
  assert.doesNotMatch(chapter.map(row => row.content).join('\n'), /不存在/)
  assert.ok(chapter.some(row => row.chunkId > 0 && row.documentVersionId === 27 && row.documentId === 392))
  const missingChapter = await service.retrieve('请解释第九章的知识点', [56])
  assert.match(missingChapter[0].content, /不存在/)
  assert.equal(missingChapter[0].documentVersionId, 27, '不存在章节的目录依据也必须钉住本轮版本')
})

test('八上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown', async () => {
  const pdf = grade8Pdf()
  const service = new RetrievalService({ knowledgeDocument: { findMany: async () => [pdf] } } as any, {} as any, {} as any)
  const snapshot = await (service as any).captureSnapshot([56])
  assert.ok(snapshot instanceof Map, '八上native-v3必须有版本快照')
  assert.equal(snapshot.get(392).versionId, 27)
  for (const change of [{ status: 'building' }, { id: 28 }, { sourceFileHash: 'b'.repeat(64) }, { parserVersion: 'other' }]) {
    const before = { ...pdf.currentReadyVersion }
    Object.assign(pdf.currentReadyVersion, change)
    await assert.rejects((service as any).captureSnapshot([56]), /当前 PDF 来源暂不可用/)
    Object.assign(pdf.currentReadyVersion, before)
  }
  const missing = new RetrievalService({ knowledgeDocument: { findMany: async () => [] } } as any, {} as any, {} as any)
  await assert.rejects((missing as any).captureSnapshot([56]), /当前 PDF 来源暂不可用/)
})

test('七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节', async () => {
  const pdf = grade7Pdf()
  const legacy = { id: 404, knowledgeBaseId: 63, fileName: 'old.md', _count: { chunks: 102 } }
  const chunks = [{ id: 71, chunkIndex: 0, documentVersionId: 27, documentVersion: { documentId: 522 }, content: '三角形的内角和', metadata: { chapterPath: '第一章 三角形', sectionPath: '认识三角形', sectionCode: '1-1', pageStart: 9, pageEnd: 10 } },
    { id: 72, chunkIndex: 1, documentVersionId: 27, documentVersion: { documentId: 522 }, content: '能够完全重合的两个图形叫全等图形。形状和大小都相同。', metadata: { chapterPath: '第一章 三角形', sectionPath: '图形的全等', sectionCode: '1-2', pageStart: 23, pageEnd: 24 } }]
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ name: '七上数学' }) },
    knowledgeDocument: { findMany: async ({ where }: any) => where.id?.in ? [legacy, pdf].filter(d => where.id.in.includes(d.id)) : [legacy, pdf] },
    knowledgeDocumentVersion: { findFirst: async () => ({ artifactManifest: { structuredTextbook: { schemaVersion: 'xiangyang.structured-textbook-rag/v3', chapters: [{ chapterRef: 'chapter:1', title: '第一章 三角形', lessons: [{ lessonRef: 'lesson:1-1', title: '认识三角形', sectionCode: '1-1' }, { lessonRef: 'lesson:1-2', title: '图形的全等', sectionCode: '1-2' }] }] } } }) },
    documentVersionContent: { findMany: async () => [{ pageNumber: 9, metadata: { lessonRef: 'lesson:1-1', sourcePages: [9,10] } }, { pageNumber: 23, metadata: { lessonRef: 'lesson:1-2', sourcePages: [23,24] } }] },
    documentOutlineVersion: { findMany: async () => [] },
    documentVersionChunk: { findMany: async () => chunks },
    documentOutline: { findMany: async () => { throw Error('legacy outline must not be read') } },
    knowledgeEmbedding: { findMany: async () => [] },
    knowledgeChunk: { findMany: async ({ where }: any) => {
      assert.deepEqual(where.document.AND[1].id.in, [], '旧Markdown不得进入正文候选集')
      return []
    } },
  }
  const embedder: any = { areKnowledgeBasesReady: async (_ids: number[], snapshot: Map<number, any>) => { assert.deepEqual([...snapshot.keys()], [522]); return true }, isLexicalMode: () => true }
  const service = new RetrievalService(prisma, embedder, new OutlineService(prisma))
  const history = [{ role: 'user', content: '解释全等图形的定义' }]
  for (const [question, messages] of [['解释全等图形的定义', []], ['继续说明这两个图形为什么要大小相同', history]] as const) {
    const context = await service.readConversationContext(question, [63], [...messages])
    assert.match(context.background, /全等图形/)
    assert.doesNotMatch(context.background, /old\.md|读取失败|检索失败/)
    assert.ok(context.chunks.length > 0)
    assert.ok(context.chunks.every(row => row.documentId === 522 && row.documentVersionId === 27))
    assert.ok(context.chunks.some(row => row.pageStart === 23))
  }
  const located = await service.retrieve('教材1-2的原文在哪页', [63])
  assert.equal(located[0].documentVersionId, 27)
  assert.equal(located[0].pageStart, 23)
  assert.match(located[0].content, /全等图形/)
  const chapter = await service.retrieve('请解释第一章的知识点', [63])
  assert.doesNotMatch(chapter.map(row => row.content).join('\n'), /不存在/)
  assert.ok(chapter.some(row => row.chunkId > 0 && row.documentVersionId === 27 && row.documentId === 522))
  const missingChapter = await service.retrieve('请解释第九章的知识点', [63])
  assert.match(missingChapter[0].content, /不存在/)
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
  process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = '395'
  const service = new RetrievalService({
    knowledgeDocument: { findMany: async () => [
      { id: 395, fileName: '独立教材.pdf', fileType: 'pdf', fileHash: 'a'.repeat(64), knowledgeBaseId: 57, currentReadyVersionId: 601,
        _count: { chunks: 106 }, currentReadyVersion: { id: 601, status: 'ready', sourceFileNameSnapshot: '独立教材.pdf', sourceFileType: 'pdf', sourceFileHash: 'a'.repeat(64), _count: { chunks: 198 }, retrievalPointer: { embeddingGenerationId: 701 } } },
      { id: 390, fileName: '七上数学.pdf', fileType: 'pdf', fileHash: 'b'.repeat(64), knowledgeBaseId: 55, currentReadyVersionId: 602,
        _count: { chunks: 80 }, currentReadyVersion: { id: 602, status: 'ready', sourceFileNameSnapshot: '七上数学.pdf', sourceFileType: 'pdf', sourceFileHash: 'b'.repeat(64), _count: { chunks: 160 }, retrievalPointer: { embeddingGenerationId: 702 } } },
    ] },
  } as any, {} as any, {} as any)

  try {
    const snapshot = await (service as any).captureSnapshot([55, 57]) as Map<number, any>
    assert.equal(snapshot.get(395).versionId, 601)
    assert.equal(snapshot.get(395).chunkCount, 198)
    assert.equal(snapshot.get(390).versionId, null)
    assert.equal(snapshot.get(390).chunkCount, 80)
  } finally {
    if (previousGlobal === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previousGlobal
    if (previousIds === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
    else process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = previousIds
  }
})

test('已审核独立教材原 PDF 的 ready 版本自动切换，不依赖生产全局 .env', async () => {
  const previousGlobal = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  const previousIds = process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
  delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  delete process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
  const sourceHash = '383051f1fbed0db9898105940cb335b46c0b3fe2261ab1b874e39725aed73c81'
  const service = new RetrievalService({
    knowledgeDocument: { findMany: async () => [
      { id: 395, fileName: '独立教材.pdf', fileType: 'pdf', fileHash: sourceHash, knowledgeBaseId: 57, currentReadyVersionId: 601,
        _count: { chunks: 106 }, currentReadyVersion: { id: 601, status: 'ready', parserVersion: 'codex-page-reviewed-textbook/v1', sourceFileNameSnapshot: '独立教材.pdf', sourceFileType: 'pdf', sourceFileHash: sourceHash, _count: { chunks: 198 }, retrievalPointer: { embeddingGenerationId: 701 } } },
      { id: 390, fileName: '七上数学.pdf', fileType: 'pdf', fileHash: 'b'.repeat(64), knowledgeBaseId: 55, currentReadyVersionId: 602,
        _count: { chunks: 80 }, currentReadyVersion: { id: 602, status: 'ready', parserVersion: 'other-parser/v1', sourceFileNameSnapshot: '七上数学.pdf', sourceFileType: 'pdf', sourceFileHash: 'b'.repeat(64), _count: { chunks: 160 }, retrievalPointer: { embeddingGenerationId: 702 } } },
    ] },
  } as any, {} as any, {} as any)

  try {
    const snapshot = await (service as any).captureSnapshot([55, 57]) as Map<number, any>
    assert.equal(snapshot.get(395).versionId, 601)
    assert.equal(snapshot.get(395).chunkCount, 198)
    assert.equal(snapshot.get(390).versionId, null)
    assert.equal(snapshot.get(390).chunkCount, 80)
  } finally {
    if (previousGlobal === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previousGlobal
    if (previousIds === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
    else process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = previousIds
  }
})

test('native目录起页使用本节原栏目，前置知识仍可引用原来的页码', async () => {
  const pdf = grade7Pdf()
  const chapters = [
    { title: '第一章 三角形', lessons: [{ lessonRef: 'lesson:1-4', sectionCode: '1-4', title: '利用三角形全等测距离' }, { lessonRef: 'lesson:1-5', sectionCode: '1-5', title: '特殊化' }] },
    { title: '第三章 勾股定理', lessons: [{ lessonRef: 'lesson:3-3', sectionCode: '3-3', title: '勾股定理的应用举例' }] },
    { title: '第四章 实数', lessons: [{ lessonRef: 'lesson:4-1', sectionCode: '4-1', title: '无理数' }] },
  ]
  const sources = [
    { pageNumber: 24, metadata: { lessonRef: 'lesson:1-4', sourcePages: [24], ragEligible: true } },
    { pageNumber: 40, metadata: { lessonRef: 'lesson:1-4', sourcePages: [40, 41, 42], sourceOnly: true } },
    { pageNumber: 43, metadata: { lessonRef: 'lesson:1-5', sourcePages: [43], sourceOnly: true } },
    { pageNumber: 85, metadata: { lessonRef: 'lesson:3-3', sourcePages: [85], ragEligible: true } },
    { pageNumber: 92, metadata: { lessonRef: 'lesson:3-3', sourcePages: [92, 93], sourceOnly: true } },
    { pageNumber: 103, metadata: { lessonRef: 'lesson:4-1', sourcePages: [103], ragEligible: true } },
  ]
  const originalSources = structuredClone(sources)
  const chunks = [
    { id: 71, chunkIndex: 0, documentVersionId: 27, documentVersion: { documentId: 522 }, content: '全等三角形的对应边相等，对应角相等。', metadata: { sectionCode: '1-4', sectionPath: '利用三角形全等测距离', pageStart: 24, pageEnd: 24 } },
    { id: 72, chunkIndex: 1, documentVersionId: 27, documentVersion: { documentId: 522 }, content: '利用三角形全等测距离的本节正文。', metadata: { sectionCode: '1-4', sectionPath: '利用三角形全等测距离', pageStart: 40, pageEnd: 42 } },
  ]
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ name: '七上数学' }) },
    knowledgeDocument: { findMany: async () => [pdf] },
    documentOutlineVersion: { findMany: async () => [] },
    knowledgeDocumentVersion: { findFirst: async () => ({ artifactManifest: { structuredTextbook: { schemaVersion: 'xiangyang.structured-textbook-rag/v3', chapters } } }) },
    documentVersionContent: { findMany: async () => sources },
    documentVersionChunk: { findMany: async () => chunks },
    knowledgeChunk: { findMany: async () => [] }, knowledgeEmbedding: { findMany: async () => [] },
  }
  const outline = new OutlineService(prisma)
  const rows = await outline.getOutline(522, 27)
  assert.deepEqual(rows.map(row => row.sections.map(section => section.pageNumber)), [[40, 43], [92], [103]])
  assert.equal(rows[0].pageStart, 40)
  assert.equal(rows[1].pageStart, 92)
  const service = new RetrievalService(prisma, { areKnowledgeBasesReady: async () => true, isLexicalMode: () => true } as any, outline)
  const located = await service.retrieve('教材1-4的原文在哪页', [63])
  assert.equal(located[0].pageStart, 40)
  assert.equal(located[0].pageEnd, 42)
  assert.equal(located[0].documentVersionId, 27)
  const prerequisite = await service.retrieve('全等三角形的对应边相等，对应角相等', [63], 1)
  assert.equal(prerequisite[0].pageStart, 24, '前置知识依据保留真正原页，不能迁移或伪造引用')
  assert.deepEqual(sources, originalSources, '只读投影不得改写任何ready来源元数据')
})


test('native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片', async () => {
  const pdf = grade7Pdf()
  const chapters = [{ title: '第一章 三角形', lessons: [{ lessonRef: 'lesson:1-2', sectionCode: '1-2', title: '图形的全等' }, { lessonRef: 'lesson:1-3', sectionCode: '1-3', title: '全等的条件' }] }]
  const structured = { schemaVersion: 'xiangyang.structured-textbook-rag/v3', chapters, figures: [{ caption: '图1-23 三组图形的比较', figureRef: 'fixture:f1', physicalPageNumber: 24, description: '不得把题卡或描述加入普通RAG', dataUrl: 'data:image/webp;base64,PRIVATE' }] }
  const sources = [{ pageNumber: 23, metadata: { lessonRef: 'lesson:1-2', sourcePages: [23,24,25,26], sourceOnly: true } }, { pageNumber: 26, metadata: { lessonRef: 'lesson:1-3', sourcePages: [26,27], sourceOnly: true } }]
  const chunks = [{ id: 71, chunkIndex: 0, documentVersionId: 27, documentVersion: { documentId: 522 }, content: '能够完全重合的两个图形称为全等图形。', metadata: { sectionCode: '1-2', sectionPath: '图形的全等', pageStart: 23, pageEnd: 25, sourcePages: [23, 24, 25] } }]
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [pdf] }, documentOutlineVersion: { findMany: async () => [] },
    knowledgeDocumentVersion: { findFirst: async () => ({ artifactManifest: { structuredTextbook: structured } }) },
    documentVersionContent: { findMany: async () => sources }, documentVersionChunk: { findMany: async () => chunks },
    knowledgeChunk: { findMany: async () => [] }, knowledgeEmbedding: { findMany: async () => [] },
  }
  const before = structuredClone({ structured, sources, chunks })
  const outline = new OutlineService(prisma)
  const service = new RetrievalService(prisma, { areKnowledgeBasesReady: async () => true, isLexicalMode: () => true } as any, outline)
  const located = await service.retrieve('请定位本册1-2图形的全等，告诉我原文的PDF物理页范围和来源。', [63])
  assert.equal(located[0].pageEnd, 26, '本节原练习延伸到与下节共用的26页')
  const figure = await service.retrieve('七上数学图1-23如何判断？请说明是否看到原图，并给出本册PDF物理页。', [63])
  assert.equal(figure[0].pageStart, 24)
  assert.equal(figure[0].pageEnd, 24)
  assert.equal(figure[0].documentVersionId, 27)
  assert.equal(figure[0].chunkId, 71)
  assert.match(figure[0].content, /图1-23.*PDF.*24/)
  assert.match(figure[0].content, /未传.*图像.*不能.*看过/)
  assert.match(figure[0].content, /点击.*教材来源.*原页/)
  assert.match(figure[0].content, /整理.*正文/)
  assert.doesNotMatch(figure[0].content, /PRIVATE|不得把题卡|data:image/)
  structured.figures.push({ ...structured.figures[0], figureRef: 'fixture:ambiguous', physicalPageNumber: 30 })
  const ambiguous = await service.retrieve('图1-23在第几页？', [63])
  assert.ok(ambiguous.every(row => row.retrievalKind !== 'figure_location'), '同图号不唯一不能假报准确定位')
  structured.figures.pop()
  chunks[0].metadata.sourcePages = [23, 25]
  const gap = await service.retrieve('图1-23在哪页？', [63])
  assert.ok(gap.every(row => row.retrievalKind !== 'figure_location'), '范围中的空缺页不是chunk实际正文页')
  chunks[0].metadata.sourcePages = []
  const empty = await service.retrieve('图1-23在哪页？', [63])
  assert.ok(empty.every(row => row.retrievalKind !== 'figure_location'), '空的明确来源集合不能回退范围')
  delete (chunks[0].metadata as any).sourcePages
  const unknown = await service.retrieve('图1-23在哪页？', [63])
  assert.ok(unknown.every(row => row.retrievalKind !== 'figure_location'), '多页范围缺精确来源时不能伪造图页')
  chunks[0].metadata.sourcePages = [23, 24, 25]
  const restored = await service.retrieve('图1-23在哪页？', [63])
  assert.equal(restored[0].retrievalKind, 'figure_location')
  assert.equal(restored[0].pageStart, 24)
  assert.deepEqual({ structured, sources, chunks }, before)
})

test('学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面', async () => {
  const pdf = grade7Pdf()
  const chunks = [
    { id: 71, chunkIndex: 0, documentVersionId: 27, documentVersion: { documentId: 522 }, content: '由不在同一直线上的三条线段首尾顺次相接所组成的图形叫作三角形（triangle）。', metadata: { sectionCode: '1-1', pageStart: 9, pageEnd: 9 } },
    { id: 72, chunkIndex: 1, documentVersionId: 27, documentVersion: { documentId: 522 }, content: '三角形有什么角？刚开始学习需要分清这个图形，有点不清楚的可以先看例子。全等三角形是完全重合的三角形。', metadata: { sectionCode: '3-2', pageStart: 89, pageEnd: 89 } },
  ]
  const prisma: any = { knowledgeDocument: { findMany: async () => [pdf] }, knowledgeChunk: { findMany: async () => [] }, documentVersionChunk: { findMany: async () => chunks } }
  const service = new RetrievalService(prisma, { isLexicalMode: () => true } as any, {} as any)
  assert.equal((await service.retrieve('三角形是什么？我刚开始学，有点分不清。', [63]))[0].pageStart, 9)
  assert.equal((await service.retrieve('三角形是什么？\n追问：有点分不清这个图形，可以看例子吗？', [63]))[0].pageStart, 89, '不能用上一轮定义问题覆盖当前追问')
})

test('图号定位遵循点名教材，不能用另一册的同号图替代', async () => {
  const first = grade7Pdf()
  first.fileName = first.currentReadyVersion.sourceFileNameSnapshot = '七年级上册数学.pdf'
  const second = { ...grade7Pdf(), id: 523, knowledgeBaseId: 64, fileName: '八年级上册数学.pdf', fileHash: 'b'.repeat(64), currentReadyVersionId: 28,
    currentReadyVersion: { ...first.currentReadyVersion, id: 28, sourceFileHash: 'b'.repeat(64), sourceFileNameSnapshot: '八年级上册数学.pdf' } }
  const documents = [first, second]
  const chunks = documents.map((document, i) => ({ id: 71 + i, chunkIndex: 0, documentVersionId: document.currentReadyVersionId, documentVersion: { documentId: document.id }, content: `图形的全等定义：能够完全重合的两个图形称为全等图形。${document.fileName}`, metadata: { pageStart: i ? 88 : 24, pageEnd: i ? 88 : 24 } }))
  const figurePages = new Map([[27, 24], [28, 88]])
  const manifests = new Map(documents.map(document => [document.currentReadyVersionId, { structuredTextbook: { schemaVersion: 'xiangyang.structured-textbook-rag/v3', figures: [{ caption: '图1-23', physicalPageNumber: figurePages.get(document.currentReadyVersionId) }] } }]))
  manifests.get(28)!.structuredTextbook.figures = []
  const prisma: any = {
    knowledgeDocument: { findMany: async ({ where }: any) => documents.filter(document => !where.id?.in || where.id.in.includes(document.id)) },
    knowledgeDocumentVersion: { findFirst: async ({ where }: any) => ({ artifactManifest: manifests.get(where.id) }) },
    documentVersionChunk: { findMany: async ({ where }: any) => chunks.filter(chunk => (!where.documentVersionId?.in || where.documentVersionId.in.includes(chunk.documentVersionId)) && (!where.documentVersion?.document?.id?.in || where.documentVersion.document.id.in.includes(chunk.documentVersion.documentId))) },
    knowledgeChunk: { findMany: async () => [] }, knowledgeEmbedding: { findMany: async () => [] },
  }
  const service = new RetrievalService(prisma, { areKnowledgeBasesReady: async () => true, isLexicalMode: () => true } as any, {} as any)
  // Synthetic already-resolved ready snapshot explicitly opts both books into
  // versioned reads; production's per-book cutover policy remains unchanged.
  const snapshot = new Map(documents.map(document => [document.id, { versionId: document.currentReadyVersionId, embeddingGenerationId: 31, fileName: document.fileName, fileType: 'pdf', fileHash: document.fileHash, knowledgeBaseId: document.knowledgeBaseId, chunkCount: 1, parserVersion: 'codex-structured-textbook-rag/v3' }]))
  const retrieve = (question: string) => service.retrieve(question, [63, 64], 5, undefined, undefined, snapshot)
  for (const question of ['请解释《八年级上册数学.pdf》图1-23的全等图形定义', '八年级上册数学.pdf 的图1-23和全等图形定义', '请在八年级上册数学.pdf中解释图1-23的全等图形定义']) {
    const result = await retrieve(question)
    assert.ok(result.length > 0)
    assert.ok(result.every(row => row.documentId === 523), `点名八上时不能借用七上的唯一同号图：${question}`)
  }
  manifests.get(28)!.structuredTextbook.figures = [{ caption: '图1-23', physicalPageNumber: 88 }]
  for (const question of ['《八年级上册数学.pdf》图1-23在哪页？', '八年级上册数学.pdf 的图1-23在哪页？']) {
    const located = await retrieve(question)
    assert.equal(located[0].documentId, 523)
    assert.equal(located[0].documentVersionId, 28)
    assert.equal(located[0].pageStart, 88)
    assert.equal(located[0].retrievalKind, 'figure_location')
  }
  const ambiguous = await retrieve('图1-23在哪页？')
  assert.ok(ambiguous.every(row => row.retrievalKind !== 'figure_location'), '未点名且两册同号不伪造唯一位置')
  manifests.get(28)!.structuredTextbook.figures = []
  const missing = await retrieve('九年级上册数学.pdf 的图1-23在哪页？')
  assert.match(missing[0].content, /不包含/)
  assert.notEqual(missing[0].retrievalKind, 'figure_location')
})


test('历史选中教材不能放行本轮未选PDF的图号续问', async () => {
  const pdf = grade7Pdf()
  pdf.fileName = pdf.currentReadyVersion.sourceFileNameSnapshot = '七年级上册数学.pdf'
  const chunks = [{ id: 71, chunkIndex: 0, documentVersionId: 27, documentVersion: { documentId: 522 }, content: '能够完全重合的两个图形称为全等图形。', metadata: { sectionCode: '1-2', pageStart: 24, pageEnd: 24 } }]
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ name: '七上数学' }) },
    knowledgeDocument: { findMany: async ({ where }: any) => !where.id?.in || where.id.in.includes(522) ? [pdf] : [] },
    knowledgeDocumentVersion: { findFirst: async () => ({ artifactManifest: { structuredTextbook: { schemaVersion: 'xiangyang.structured-textbook-rag/v3', chapters: [], figures: [{ caption: '图1-23', physicalPageNumber: 24 }] } } }) },
    documentVersionContent: { findMany: async () => [] }, documentOutlineVersion: { findMany: async () => [] },
    documentVersionChunk: { findMany: async () => chunks }, knowledgeChunk: { findMany: async () => [] }, knowledgeEmbedding: { findMany: async () => [] },
  }
  const service = new RetrievalService(prisma, { areKnowledgeBasesReady: async () => true, isLexicalMode: () => true } as any, new OutlineService(prisma))
  const history = [{ role: 'user', content: '《七年级上册数学.pdf》全等图形是什么？' }]
  for (const question of ['为什么《九年级上册数学.pdf》的图1-23这样画？', '为什么九年级上册数学.pdf 的图1-23这样画？']) {
    const context = await service.readConversationContext(question, [63], history)
    assert.ok(context.chunks.length > 0)
    assert.match(context.chunks[0].content, /不包含《.*九年级/)
    assert.equal(context.chunks[0].chunkId, -97)
    assert.ok(context.chunks.every(row => row.retrievalKind !== 'figure_location' && row.pageStart === undefined))
  }
  const unselectedHistory = [{ role: 'user', content: '《九年级上册数学.pdf》图1-23是什么？' }]
  const implicit = await service.readConversationContext('为什么图1-23这样画？', [63], unselectedHistory)
  assert.match(implicit.chunks[0].content, /不包含《九年级/)
  const changed = await service.readConversationContext('为什么《七年级上册数学.pdf》的图1-23这样画？', [63], unselectedHistory)
  assert.equal(changed.chunks[0].retrievalKind, 'figure_location')
  const mixed = await service.retrieve('比较《七年级上册数学.pdf》和《九年级上册数学.pdf》的图1-23', [63])
  assert.match(mixed[0].content, /不包含《九年级/)
  for (const question of ['比较七年级上册数学.pdf和九年级上册数学.pdf的图1-23', '比较九年级上册数学.pdf和七年级上册数学.pdf的图1-23', '比较《七年级上册数学.pdf》和九年级上册数学.pdf的图1-23', '比较七年级上册数学.pdf和《九年级上册数学.pdf》的图1-23']) {
    const result = await service.retrieve(question, [63])
    assert.equal(result[0].chunkId, -97, question)
    assert.match(result[0].content, /不包含《.*九年级/)
  }
  const selected = await service.readConversationContext('为什么《七年级上册数学.pdf》的图1-23这样画？', [63], history)
  assert.equal(selected.chunks[0].retrievalKind, 'figure_location')
  assert.equal(selected.chunks[0].pageStart, 24)
})

test('native missing-chapter evidence distinguishes five numbered chapters from practice and review groups', async () => {
  const pdf = grade8Pdf()
  const titles = ['第一章 因式分解', '第二章 分式与分式方程', '第三章 数据分析', '第四章 图形的平移与旋转', '第五章 四边形', '综合与实践', '总复习题']
  const prisma: any = { knowledgeDocument: { findMany: async () => [pdf] },
    knowledgeDocumentVersion: { findFirst: async () => ({ artifactManifest: { structuredTextbook: { schemaVersion: 'xiangyang.structured-textbook-rag/v3',
      chapters: titles.map((title, index) => ({ chapterRef: `chapter:${index + 1}`, title, lessons: [] })) } } }) },
    documentVersionContent: { findMany: async () => [] }, documentOutlineVersion: { findMany: async () => [] },
    documentVersionChunk: { findMany: async () => [] },
  }
  const service = new RetrievalService(prisma, { isLexicalMode: () => true } as any, new OutlineService(prisma))
  const results = await service.retrieve('本册第九章讲什么？', [56], 5, [392])
  assert.equal(results[0].chunkId, -99)
  assert.match(results[0].content, /正式章节共5章/)
  assert.match(results[0].content, /第五章 四边形/)
  assert.match(results[0].content, /综合与实践.*总复习题.*不计入正式章数/)
  assert.equal(results[0].documentVersionId, 27)
})
