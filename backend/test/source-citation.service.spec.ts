import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { SourceCitationService } from '../src/rag/source-citation.service'

test('resolve uses block pages and outline range to build durable citations', async () => {
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => [{
        id: 11,
        documentId: 7,
        chunkIndex: 4,
        content: '三角形任意两边之和大于第三边。',
        metadata: {},
        blockIdRange: { blockIndices: [20, 21] },
        document: {
          id: 7,
          fileName: '数学七年级下册.pdf',
          fileType: 'pdf',
          fileHash: 'abc123',
          knowledgeBaseId: 3,
          knowledgeBase: { id: 3, name: '七年级下册数学' },
        },
      }],
    },
    knowledgeDocument: { findMany: async () => [] },
    documentBlock: {
      findMany: async () => [
        { documentId: 7, blockIndex: 20, content: '三角形任意两边之和', source: { pageNumber: 42 } },
        { documentId: 7, blockIndex: 21, content: '大于第三边。', source: { pageNumber: 43 } },
      ],
    },
    documentOutline: {
      findMany: async () => [{
        documentId: 7,
        chapterLabel: '第十一章',
        chapterTitle: '三角形',
        chunkStartIndex: 2,
        chunkEndIndex: 8,
        pageStart: null,
        pageEnd: null,
      }],
    },
  }
  const service = new SourceCitationService(prisma)

  const sources = await service.resolve([{ chunkId: 11, documentId: 7, fileName: '数学七年级下册.pdf', content: '三角形任意两边之和大于第三边。', score: 0.9, knowledgeBaseId: 3 }])

  assert.deepEqual(sources, [{
    citationLabel: 'S1',
    knowledgeBaseId: 3,
    knowledgeBaseName: '七年级下册数学',
    documentId: 7,
    chunkId: 11,
    documentName: '数学七年级下册.pdf',
    fileType: 'pdf',
    fileHash: 'abc123',
    chapter: '第十一章 三角形',
    pageStart: 42,
    pageEnd: 43,
    snippet: '三角形任意两边之和\n大于第三边。',
  }])
})

test('citation uses every page of actual contributing structured blocks and excludes nearby unrelated pages', async () => {
  const document = { id: 7, fileName: '合成九上数学.pdf', fileType: 'pdf', fileHash: 'synthetic', knowledgeBaseId: 70,
    knowledgeBase: { id: 70, name: '合成九上数学' } }
  const service = new SourceCitationService({
    knowledgeChunk: { findMany: async () => [{ id: 11, documentId: 7, chunkIndex: 0, content: '跨页正文',
      metadata: { pageStart: 10, pageEnd: 10 }, blockIdRange: { blockIndices: [20] }, document }] },
    knowledgeDocument: { findMany: async () => [] },
    documentBlock: { findMany: async () => [
      { documentId: 7, blockIndex: 19, content: '旁页内容', source: { pageNumber: 99, sourcePages: [99] } },
      { documentId: 7, blockIndex: 20, content: '跨页正文', source: { pageNumber: 10, sourcePages: [10, 11] } },
    ] }, documentOutline: { findMany: async () => [] },
  } as any)
  const [citation] = await service.resolve([{ chunkId: 11, documentId: 7, fileName: document.fileName, content: '跨页正文', score: 0.9, knowledgeBaseId: 70 }])
  assert.equal(citation.pageStart, 10)
  assert.equal(citation.pageEnd, 11)
  assert.equal(citation.snippet, '跨页正文')
})

test('resolve projects a ready document version ref without deriving it from the row id', async () => {
  const versionQueries: any[] = []
  const prisma: any = {
    knowledgeDocumentVersion: {
      findFirst: async (query: any) => {
        versionQueries.push(query)
        return {
          id: 41,
          versionRef: 'document-version:7:3',
          documentId: 7,
          sourceFileNameSnapshot: '数学七年级下册.pdf',
          sourceFileType: 'application/pdf',
          sourceFileHash: 'version-hash',
          document: {
            id: 7,
            knowledgeBaseId: 3,
            knowledgeBase: { id: 3, name: '七年级下册数学' },
          },
        }
      },
    },
    documentVersionChunk: {
      findMany: async () => [{
        id: 11,
        chunkIndex: 4,
        content: '三角形任意两边之和大于第三边。',
        metadata: { pageStart: 42 },
        blockIdRange: { blockIndices: [] },
      }],
    },
    documentOutlineVersion: { findMany: async () => [] },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 11,
    documentId: 7,
    documentVersionId: 41,
    fileName: '数学七年级下册.pdf',
    content: '三角形任意两边之和大于第三边。',
    score: 0.9,
    knowledgeBaseId: 3,
  }])

  assert.equal(source.documentVersionId, 41)
  assert.equal(source.documentVersionRef, 'document-version:7:3')
  assert.equal(source.fileHash, 'version-hash')
  assert.equal(source.fileType, 'application/pdf')
  assert.deepEqual(service.selectForAnswer('正文没有明确引用。', [source], 'textbook-pdf'), [])
  assert.deepEqual(service.selectForAnswer('教材依据见 PDF 第 42 页。[S1]', [source], 'textbook-pdf'), [source])
  assert.deepEqual(versionQueries, [{
    where: { id: 41, documentId: { in: [7] }, status: 'ready' },
    include: { document: { include: { knowledgeBase: { select: { id: true, name: true } } } } },
  }])
})

test('resolve omits documentVersionRef when a ready source row cannot prove one', async () => {
  const prisma: any = {
    knowledgeDocumentVersion: {
      findFirst: async () => ({
        id: 41,
        documentId: 7,
        sourceFileNameSnapshot: '数学七年级下册.pdf',
        sourceFileType: 'pdf',
        sourceFileHash: 'version-hash',
        document: {
          id: 7,
          knowledgeBaseId: 3,
          knowledgeBase: { id: 3, name: '七年级下册数学' },
        },
      }),
    },
    documentVersionChunk: {
      findMany: async () => [{
        id: 11,
        chunkIndex: 4,
        content: '三角形任意两边之和大于第三边。',
        metadata: {},
        blockIdRange: { blockIndices: [] },
      }],
    },
    documentOutlineVersion: { findMany: async () => [] },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 11,
    documentId: 7,
    documentVersionId: 41,
    fileName: '数学七年级下册.pdf',
    content: '三角形任意两边之和大于第三边。',
    score: 0.9,
    knowledgeBaseId: 3,
  }])

  assert.equal(source.documentVersionId, 41)
  assert.equal(source.documentVersionRef, undefined)
  assert.equal(Object.prototype.hasOwnProperty.call(source, 'documentVersionRef'), false)
})

test('selectForAnswer keeps the existing fallback and can require explicit citations for the pilot', () => {
  const service = new SourceCitationService({} as any)
  const sources = [1, 2, 3, 4].map(i => ({
    citationLabel: `S${i}`,
    knowledgeBaseId: 1,
    knowledgeBaseName: '数学',
    documentId: 2,
    chunkId: i,
    documentName: '教材.pdf',
    fileType: 'pdf',
    fileHash: 'hash',
    snippet: `片段${i}`,
  }))

  assert.deepEqual(service.selectForAnswer('结论一 [S2]。', sources).map(s => s.citationLabel), ['S2'])
  assert.deepEqual(service.selectForAnswer('结论一 [S2]，结论二 [S4]。', sources).map(s => s.citationLabel), ['S2', 'S4'])
  assert.deepEqual(service.selectForAnswer('DeepSeek 结论［S2］。', sources).map(s => s.citationLabel), ['S2'])
  assert.deepEqual(service.selectForAnswer('DeepSeek 结论【S4】。', sources).map(s => s.citationLabel), ['S4'])
  assert.deepEqual(service.selectForAnswer('教材原文说明集合的概念[1]。', sources).map(s => s.citationLabel), ['S1'])
  assert.deepEqual(service.selectForAnswer('先看定义［2］，再看例题[4]。', sources).map(s => s.citationLabel), ['S2', 'S4'])
  assert.deepEqual(service.selectForAnswer('《谈读书》(S1)(S3) 主要说明读书的作用。', sources).map(s => s.citationLabel), ['S1', 'S3'])
  assert.deepEqual(
    service.selectForAnswer('**可点击的原文来源**\n1. **S1**：第 46 页\n2. **S2**：第 45 页', sources).map(s => s.citationLabel),
    ['S1', 'S2'],
  )
  assert.deepEqual(
    service.selectForAnswer('教材要点见[^S1]，并据此完成统计表。', sources).map(s => s.citationLabel),
    ['S1'],
  )
  assert.deepEqual(
    service.selectForAnswer('平移不改变图形的形状和大小〔S1〕。', sources).map(s => s.citationLabel),
    ['S1'],
  )
  assert.deepEqual(
    service.selectForAnswer('[来源于 S1, S2, S4]', sources).map(s => s.citationLabel),
    ['S1', 'S2', 'S4'],
  )
  assert.deepEqual(
    service.selectForAnswer('模型没有输出编号。', sources).map(s => s.citationLabel),
    ['S1', 'S2', 'S3'],
  )
  assert.deepEqual(
    service.selectForAnswer('模型输出了无效编号 [S99]。', sources).map(s => s.citationLabel),
    ['S1', 'S2', 'S3'],
  )
  assert.deepEqual(service.selectForAnswer('模型没有输出编号。', sources, true), [])
  assert.deepEqual(service.selectForAnswer('教材资料不足以支持本题。[S1]', sources, true), [])
  assert.deepEqual(service.selectForAnswer('依据第 2 段。[S2]', sources, true), [sources[1]])
})

test('ordinary textbook answers retain only cited, compatible PDF pages without changing legacy text citations', () => {
  const service = new SourceCitationService({} as any)
  const sources = [33, 10, 12].map((pageStart, index) => ({
    citationLabel: `S${index + 1}`, knowledgeBaseId: 1, knowledgeBaseName: '合成数学',
    documentId: 2, chunkId: index + 1, documentName: '合成教材.pdf', fileType: 'pdf', fileHash: 'hash',
    pageStart, pageEnd: pageStart, snippet: `片段${index + 1}`,
  }))
  const choose = (answer: string, candidates = sources) =>
    service.selectForAnswer(answer, candidates, 'textbook-pdf').map(source => source.citationLabel)

  assert.deepEqual(choose('性质见 PDF 物理页第 10 页，判定见 PDF 物理第 12 页。'), [])
  assert.deepEqual(choose('性质见 PDF 物理页第 10 页，判定见 PDF 物理第 12 页。[S1]'), [])
  assert.deepEqual(choose('性质见 PDF 第 10 页 [S2]，判定见 PDF 物理页第 12—13 页 [S3]。'), ['S2', 'S3'])
  assert.deepEqual(choose('性质见 PDF **第 10 页** [S2]，判定见 PDF 第 12 页 [S3]。', [sources[2], sources[0], sources[1]]), ['S3', 'S2'])
  assert.deepEqual(choose('练习题位于书面第 2 页。根据相关例题可得 [S2]。'), ['S2'])
  assert.deepEqual(choose('教材资料不足以支持本题。[S1]'), [])
  assert.deepEqual(choose('旧文本的定义。', [{ ...sources[0], fileType: 'md', documentName: '合成教材.md' }]), ['S1'])
  assert.deepEqual(choose('目录显示第一章从 PDF 第 10 页开始。', [{ ...sources[0], chunkId: 0, pageStart: 4, pageEnd: 5 }]), ['S1'])
})

test('教材范围外的回答不引用旁支材料，有原文依据的否定结论照常引用', () => {
  const service = new SourceCitationService({} as any)
  const page = { citationLabel: 'S1', knowledgeBaseId: 1, knowledgeBaseName: '合成教材',
    documentId: 2, chunkId: 4, documentName: '教材.pdf', fileType: 'pdf', fileHash: 'hash',
    pageStart: 10, pageEnd: 10, snippet: '本单元介绍休闲活动。' }
  const choose = (text: string, source = page) => service.selectForAnswer(text, [source], 'textbook-pdf')
  const denied = '**没有。**\n\n本单元介绍休闲活动 [S1]。\n\n这个日期**不在教材内容里**。'
  assert.deepEqual(choose(denied), [])
  assert.deepEqual(choose('教材中没有提到这个日期。其他活动见 [S1]。'), [])
  assert.deepEqual(choose('这个问题不在本册教材的范围内。', { ...page, chunkId: 0 }), [])
  assert.deepEqual(choose('没有。文中明确说当天没有参加活动 [S1]。'), [page])
  assert.deepEqual(choose('不能。等号不成立，三点共线。[S1]'), [page])
  assert.deepEqual(choose('教材没有给出公式，但用例题说明了三角形两边之和大于第三边 [S1]。'), [page])
  assert.deepEqual(choose('这个公式不在教材中直接给出，但可以由教材的例题推导得到 [S1]。'), [page])
  assert.deepEqual(choose('没有。书中介绍了休闲活动 [S1]，但开园日期不在教材内容里。'), [])
  assert.deepEqual(choose('没有。这册八上英语教材里没有出现这类内容。第一单元谈休闲活动 [S1]。'), [])
  assert.deepEqual(choose('没有。第一单元谈休闲活动 [S1]。这个问题在教材范围内没有答案。'), [])
  assert.deepEqual(choose('教材里没有出现这类内容。导读见 [S1]。', { ...page, chunkId: 0 }), [])
  assert.deepEqual(service.selectForAnswer('教材范围内没有答案。', [{ ...page, verifiedPdfPage: true }], 'textbook-pdf'), [])
  assert.deepEqual(choose('这本书中未出现这个节日的日期。旁边的活动见 [S1]。'), [])
  assert.deepEqual(choose('教材中没有出现该术语，但例题展示了同一方法 [S1]。'), [page])
  assert.deepEqual(choose('教材中没有出现该术语。但例题展示了同一方法 [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出这个开园日期。但你可以去官方网站查询。本单元介绍休闲活动 [S1]。'), [])
  assert.deepEqual(choose('教材没有给出这个日期，不过你可以查询官网 [S1]。'), [])
  assert.deepEqual(choose('教材没有给出这个日期。但你可以去教材官网查询。本单元介绍休闲活动 [S1]。'), [])
  assert.deepEqual(choose('教材没有给出开园日期。但可以根据教材官网的说明查询。本单元介绍休闲活动 [S1]。'), [])
  assert.deepEqual(choose('教材没有给出标准答案，但原文是“We practice calligraphy.” [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出标准答案，但原文是“我们每天练习书法。” [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出标准答案，但原文是“请登录官方网站了解更多信息。” [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出标准答案，但课文介绍了官方网站的用途 [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出标准答案，但课文提到官方网站的用途 [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出日期，但建议到官方网站查询 [S1]。'), [])
  assert.deepEqual(choose('教材没有给出标准答案，但例句是 "Can we play? Yes!" [S1]。'), [page])
  assert.deepEqual(choose("教材没有给出答案，但例句是 'Why can't I?' [S1]。"), [page])
  assert.deepEqual(choose("教材没有给出日期，但这里用了 doesn't。另一个单元也用了 doesn't [S1]。"), [])
  assert.deepEqual(choose('教材没有给出标准答案，但对话是「今天去吗？」「好！」。【S1】'), [page])
  assert.deepEqual(choose('教材没有给出开园日期，但你可以问“何时开放？”。另外，导读见 [S1]。'), [])
  assert.deepEqual(choose('教材没有给出这个日期。但例题也没有提供时间。导读见 [S1]。'), [])
  assert.deepEqual(choose('教材没给出计算结果。不过根据图中的数据可算出答案 [S1]。'), [page])
  assert.deepEqual(choose('教材没给出通式。但例题说明这三条线段不能构成三角形 [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出一般结论，但例题证明了仅凭两边长度无法推导出第三边长度 [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出结论，但根据课文无法推出他去了学校 [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出计算结果，但可以利用图中的数据计算三角形面积 [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出结论，但例题采用了配方法求解 [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出结论，但由表格第二行就能得到 12【S1】。'), [page])
  assert.deepEqual(choose('教材没有给出结果，但例题中函数的定义域为 [0,1]。[S1]'), [page])
  assert.deepEqual(choose('教材没有给出结果，但根据例题可得 5! = 120 [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出计算结果，但根据例题可以列式：\n\\[S=\\frac{1}{2}\\times 3\\times 4=6\\] [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出计算结果，但根据例题可得 \\(S=6\\;\\mathrm{cm}^2\\) [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出结果，但例题给出 $5!\\;=120$ [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出结果，但例题给出 $5!\\;=120$；另一节见 [S1]。'), [])
  assert.deepEqual(choose('教材没有给出结果，但根据例题可得：\n\n$$\n5!=120\n$$\n[S1]。'), [page])
  assert.deepEqual(choose('教材没有给出结果，但根据例题可得：\n\\[5!=120\\]\n另一节例题见 [S1]。'), [])
  assert.deepEqual(choose('教材没有给出结果，但根据例题可得 (n+1)! / n! = n+1 [S1]。'), [page])
  assert.deepEqual(choose('教材没有给出结果，但请看第 5 题! 另一个单元有例题 [S1]。'), [])
  assert.deepEqual(choose('教材没有给出结果，但例题中函数的定义域为 [0,1]。[S1] 是另一个单元的导读。'), [])
  assert.deepEqual(choose('教材没有给出开园日期。但可以自行查询。书里的活动有练书法 [S1]。'), [])
  const aside = { ...page, citationLabel: 'S2', chunkId: 11, pageStart: 15, pageEnd: 15 }
  assert.deepEqual(service.selectForAnswer('教材没给出结果，但从表格可以计算 [S1]。另外，导读见 [S2]。', [page, aside], 'textbook-pdf'), [page])
  assert.deepEqual(service.selectForAnswer('教材没给出结果，但从表格可以计算 [S1]。[S2] 是另一个单元的导读。', [page, aside], 'textbook-pdf'), [page])
  assert.deepEqual(choose('教材没有给出开园日期，但例题也没有提到它。导读用活动说明主题 [S1]。'), [])
  assert.deepEqual(choose('教材没有直接给出结论。但从课本例题可以推导出这个结论。[S1]'), [page])
  assert.deepEqual(choose('没有。书中列举了活动 [S1]。但教材里没有出现开园日期。'), [])
  assert.deepEqual(choose('没有。文中的主人公没有出现过 [S1]。'), [page])
  assert.deepEqual(choose('没有。书中明确说他没参加活动 [S1]。至于开园日期，不在教材内容里。'), [page])
  assert.deepEqual(choose('活动是练书法 [S1]。另外，开园日期不在教材内容里。'), [page])
  assert.deepEqual(service.selectForAnswer(denied, [page]), [page])
})

test('已核首段与同版例题分别核对相邻标签，不让另一页覆盖已核原文', () => {
  const service = new SourceCitationService({} as any)
  const rule = { citationLabel: 'S1', knowledgeBaseId: 1, knowledgeBaseName: '合成数学',
    documentId: 2, documentVersionId: 3, chunkId: 4, documentName: '合成教材.pdf', fileType: 'pdf', fileHash: 'hash',
    pageStart: 29, pageEnd: 29, snippet: '三角形两边之和大于第三边。' }
  const example = { ...rule, citationLabel: 'S2', chunkId: 5, pageStart: 30, pageEnd: 30, snippet: '例题' }
  const choose = (reply: string, other = example) =>
    service.selectForAnswer(`教材依据：${rule.snippet}[S1]\n\n${reply}`, [rule, other], 'textbook-pdf').map(s => s.citationLabel)
  assert.deepEqual(choose('例题见 PDF 物理第 ３０ 页【S2】。'), ['S1', 'S2'])
  assert.deepEqual(choose('例题见 PDF 30 页[S2]。'), ['S1', 'S2'])
  assert.deepEqual(choose('PDF 第29–30页[S1][S2]。'), ['S1', 'S2'])
  assert.deepEqual(choose('见第29页[S1]，详见例题[S2]。'), ['S1', 'S2'])
  assert.deepEqual(choose('PDF 第29–31页[S1][S2]。', { ...example, pageStart: 31, pageEnd: 31 }), [])
  assert.deepEqual(choose('PDF 第29页[S1][S2]。'), [])
  assert.deepEqual(choose('例题见第 30 页。'), [])
  assert.deepEqual(choose('例题见第 29 页[S2]。'), [])
  assert.deepEqual(choose('见第 29 页[S1]，例题见物理页 99 页[S2]。'), [])
  assert.deepEqual(choose('见第 30 页[S2]。', { ...example, documentVersionId: 9 }), [])
  assert.deepEqual(choose('见第29页[S1]，详见例题[S2]。', { ...example, documentVersionId: 9 }), ['S1'])
  assert.deepEqual(choose('详见另一例题[S2]。', { ...example, documentId: 9 }), ['S1'])
  assert.deepEqual(choose('见第 30 页[S2]。', { ...example, fileHash: 'mismatch' }), [])
})

test('普通教材引用核验识别同一 PDF 标记下的物理页列表', async t => {
  const service = new SourceCitationService({} as any)
  const sources = [33, 10, 12, 13].map((pageStart, index) => ({
    citationLabel: `S${index + 1}`, knowledgeBaseId: 1, knowledgeBaseName: '合成数学',
    documentId: 2, chunkId: index + 1, documentName: '合成教材.pdf', fileType: 'pdf', fileHash: 'hash',
    pageStart, pageEnd: pageStart, snippet: `片段${index + 1}`,
  }))
  const choose = (answer: string) =>
    service.selectForAnswer(answer, sources, 'textbook-pdf').map(source => source.citationLabel)

  await t.test('顿号列表外的旧来源不能保存', () => {
    assert.deepEqual(choose('见 PDF 物理第 10、12 页。[S1]'), [])
  })
  await t.test('同一 PDF 下重复第几页的两处有效来源都保留', () => {
    assert.deepEqual(choose('PDF 物理第 10 页和第 12 页。[S2][S3]'), ['S2', 'S3'])
  })
  await t.test('列表可以含范围，印刷页和无关数字不能给旧页背书', () => {
    assert.deepEqual(choose('**PDF 物理页码**：第 10、12—13 页（印刷第 33 页），共 33 道题。[S1][S2][S3][S4]'), ['S2', 'S3', 'S4'])
  })
  await t.test('直接相连的页码和引用编号分别核验，不能互相替代', () => {
    assert.deepEqual(choose('PDF 第 10 页 [S3]，PDF 第 12 页 [S2]。'), [])
  })
  await t.test('解释教材写法的证据仍保留，明确缺少本题依据时不保存来源', () => {
    assert.deepEqual(choose('本书没有把它写成公式，正文用实例解释这个概念。[S2]'), ['S2'])
    assert.deepEqual(choose('所选教材未找到支持本题的原文。[S1]'), [])
  })
})

test('ordinary textbook PDF citations reject invalid page claims without skipping valid list entries', () => {
  const sources = [{ citationLabel: 'S1', knowledgeBaseId: 1, knowledgeBaseName: '合成数学', documentId: 2,
    chunkId: 1, documentName: '合成教材.pdf', fileType: 'application/pdf', fileHash: 'synthetic',
    pageStart: 12, pageEnd: 13, snippet: '合成正文' }]
  const service = new SourceCitationService({} as any)
  const choose = (claim: string) => service.selectForAnswer(claim, sources, 'textbook-pdf')
  for (const invalid of ['13—12', '0—13', '-1—12', '12—−13', '12.5', '12—9007199254740992']) {
    assert.deepEqual(choose('PDF 第 ' + invalid + ' 页 [S1]。'), [], invalid)
  }
  assert.deepEqual(choose('PDF 第 13—12、12 页 [S1]。'), sources)
  assert.deepEqual(choose('PDF 第 12—13 页 [S1]。'), sources)
  assert.deepEqual(choose('PDF 第 12-13 页 [S1]。'), sources)
  assert.deepEqual(choose('PDF 第 13—12 页 [S1]，另见 PDF 第 12 页 [S2]。'), [])
})

test('resolving unavailable material preserves the surviving chunk labels and never cites a refusal as an outline', async () => {
  const document = { id: 2, fileType: 'pdf', fileName: '合成教材.pdf', fileHash: 'hash', knowledgeBaseId: 1,
    knowledgeBase: { name: '合成数学' } }
  const service = new SourceCitationService({
    knowledgeDocument: { findMany: async () => [document] },
    knowledgeDocumentVersion: { findFirst: async () => null },
    knowledgeChunk: { findMany: async () => [{ id: 12, documentId: 2, chunkIndex: 2, document, metadata: { pageStart: 10 } }] },
    documentOutline: { findMany: async () => [{ documentId: 2, pageStart: 10, pageEnd: 15 }] },
  } as any)
  const base = { documentId: 2, fileName: document.fileName, knowledgeBaseId: 1, score: 1 }
  const results = await service.resolve([
    { ...base, chunkId: 11, documentVersionId: 9, content: '不可用的历史版本' },
    { ...base, chunkId: 12, content: '唯一可核对的正文' },
    { ...base, chunkId: -99, content: '当前已验收的教材目录中不存在“第九十九章”。' },
  ])
  assert.deepEqual(results.map(source => [source.citationLabel, source.chunkId, source.pageStart]), [['S2', 12, 10]])
})

test('resolve gives synthetic outline results a durable textbook page range', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 1,
        knowledgeBaseId: 1,
        fileName: '数学七年级下册.pdf',
        fileType: 'pdf',
        fileHash: 'book-hash',
        knowledgeBase: { id: 1, name: '数学·七年级下册' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: {
      findMany: async () => [
        { documentId: 1, pageNumber: 4, content: '1 目录 教材中设置的主要栏目及说明' },
        { documentId: 1, pageNumber: 5, content: '本书介绍二元一次方程组、证明、概率初步等内容，并非教材目录页。' },
        { documentId: 1, pageNumber: 6, content: '目录 第七章 二元一次方程组 第八章 证明 第九章 概率初步' },
        { documentId: 1, pageNumber: 7, content: '第十章 不等式与不等式组 第十一章 三角形的证明及其应用' },
        { documentId: 1, pageNumber: 8, content: '目录 古诗词诵读，本页不属于已返回的根级章节树。' },
      ],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 1, chapterLabel: '第七章', chapterTitle: '二元一次方程组', pageStart: 9, pageEnd: 43 },
        { documentId: 1, chapterLabel: '总复习题', chapterTitle: '', pageStart: 188, pageEnd: 193 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 0,
    documentId: 1,
    fileName: '数学七年级下册.pdf',
    content: '【教材目录】第七章 二元一次方程组',
    score: 999999,
    knowledgeBaseId: 1,
  }])

  assert.equal(source.chapter, '教材目录与章节结构')
  assert.equal(source.pageStart, 6)
  assert.equal(source.pageEnd, 7)
})

test('resolve treats English CONTENTS continuations as the durable outline source range', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 462,
        knowledgeBaseId: 78,
        fileName: '【教材】七年级上册英语鲁教版.pdf',
        fileType: 'pdf',
        fileHash: 'english-book-hash',
        knowledgeBase: { id: 78, name: '七年级英语' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: {
      findMany: async () => [
        { documentId: 462, pageNumber: 4, content: '亲爱的同学们：七年级上册共有七个单元。第一单元学习时间，第二单元学习生日，第三单元学习动物，第四单元学习规则。' },
        { documentId: 462, pageNumber: 5, content: 'Unit Section A CONTENTS Here and Now 1 Rain or Shine 2' },
        { documentId: 462, pageNumber: 6, content: 'Section B Over to You Project Reading Writing' },
        { documentId: 462, pageNumber: 7, content: 'Unit Section A Happy Holiday 5 Home Sweet Home 6 Avoid Danger 7' },
        { documentId: 462, pageNumber: 8, content: 'Section B Grammar Vocabulary Irregular Verbs' },
        { documentId: 462, pageNumber: 9, content: 'List of the Main Characters Fu Xing Teng Fei Wang Yangming' },
      ],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 462, chapterLabel: 'UNIT 1', chapterTitle: 'Here and Now', pageStart: 10, pageEnd: 19 },
        { documentId: 462, chapterLabel: 'UNIT 5', chapterTitle: 'Happy Holiday', pageStart: 50, pageEnd: 59 },
        { documentId: 462, chapterLabel: 'UNIT 6', chapterTitle: 'Home Sweet Home', pageStart: 60, pageEnd: 69 },
        { documentId: 462, chapterLabel: 'UNIT 7', chapterTitle: 'Avoid Danger, Keep Safe', pageStart: 70, pageEnd: 79 },
        { documentId: 462, chapterLabel: '', chapterTitle: 'Vocabulary in Each Unit', pageStart: 108, pageEnd: 114 },
        { documentId: 462, chapterLabel: '', chapterTitle: 'Vocabulary A–Z', pageStart: 115, pageEnd: 123 },
        { documentId: 462, chapterLabel: 'Irregular Verbs', chapterTitle: '', pageStart: 125, pageEnd: 129 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 0,
    documentId: 462,
    fileName: '【教材】七年级上册英语鲁教版.pdf',
    content: '【教材目录】UNIT 1 Here and Now',
    score: 999999,
    knowledgeBaseId: 78,
  }])

  assert.equal(source.chapter, '教材目录与章节结构')
  assert.equal(source.pageStart, 5)
  assert.equal(source.pageEnd, 8)
})

test('resolve keeps a sparse English table continuation immediately before the first unit', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 425,
        knowledgeBaseId: 71,
        fileName: '【教材】人教版·英语必修 第二册.pdf',
        fileType: 'pdf',
        fileHash: 'english-table-book-hash',
        knowledgeBase: { id: 71, name: '英语必修第二册' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: {
      findMany: async () => [
        { documentId: 425, pageNumber: 5, content: 'CONTENTS' },
        { documentId: 425, pageNumber: 6, content: '人民教育出版社' },
      ],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 425, chapterLabel: 'UNIT 1', chapterTitle: 'CULTURAL HERITAGE', pageStart: 7, pageEnd: 27 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 0,
    documentId: 425,
    fileName: '【教材】人教版·英语必修 第二册.pdf',
    content: '【教材目录】UNIT 1 CULTURAL HERITAGE',
    score: 999999,
    knowledgeBaseId: 71,
  }])

  assert.equal(source.pageStart, 5)
  assert.equal(source.pageEnd, 6)
})

test('resolve recognizes Unit/Lesson table pages without a CONTENTS heading', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 440,
        knowledgeBaseId: 64,
        fileName: '【教材】四年级上册英语鲁科版（五四学制）.pdf',
        fileType: 'pdf',
        fileHash: 'elementary-english-book-hash',
        knowledgeBase: { id: 64, name: '四年级英语' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: {
      findMany: async () => [
        { documentId: 440, pageNumber: 7, content: 'Unit 1 School life Lesson 1 A Lesson 2 B Lesson 3 C Unit 2 Days of the week' },
        { documentId: 440, pageNumber: 8, content: 'Unit 4 Weather Lesson 1 A Lesson 2 B Lesson 3 C Unit 5 Hobbies' },
        { documentId: 440, pageNumber: 9, content: 'Unit 7 Ways of communication Lesson 1 A Lesson 2 B Lesson 3 C Lesson 4 D' },
      ],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 440, chapterLabel: 'UNIT 1', chapterTitle: 'School life', pageStart: 10, pageEnd: 22 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 0,
    documentId: 440,
    fileName: '【教材】四年级上册英语鲁科版（五四学制）.pdf',
    content: '【教材目录】UNIT 1 School life',
    score: 999999,
    knowledgeBaseId: 64,
  }])

  assert.equal(source.pageStart, 7)
  assert.equal(source.pageEnd, 9)
})

test('resolve recognizes a one-page Unit index even when OCR omits all Lesson rows', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 444,
        knowledgeBaseId: 65,
        fileName: '【教材】五年级上册英语鲁科版（五四学制）.pdf',
        fileType: 'pdf',
        fileHash: 'single-page-english-index-hash',
        knowledgeBase: { id: 65, name: '五年级英语' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: {
      findMany: async () => [{
        documentId: 444,
        pageNumber: 7,
        content: 'Unit 1 Teachers’ Day Unit 2 Feelings Unit 3 Birthday Unit 4 School Unit 5 Sports Unit 6 Christmas Unit 7 Spring Festival Review Words in Each Unit Vocabulary',
      }],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 444, chapterLabel: 'UNIT 1', chapterTitle: 'Teachers’ Day', pageStart: 9, pageEnd: 21 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 0,
    documentId: 444,
    fileName: '【教材】五年级上册英语鲁科版（五四学制）.pdf',
    content: '【教材目录】UNIT 1 Teachers’ Day',
    score: 999999,
    knowledgeBaseId: 65,
  }])

  assert.equal(source.pageStart, 7)
  assert.equal(source.pageEnd, 7)
})

test('resolve recognizes spaced Chinese TOC headings and chapter labels across continuation pages', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 419,
        knowledgeBaseId: 70,
        fileName: '【教材】人教版·生物学必修1 分子与细胞.pdf',
        fileType: 'pdf',
        fileHash: 'biology-book-hash',
        knowledgeBase: { id: 70, name: '生物学必修1' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: {
      findMany: async () => [
        { documentId: 419, pageNumber: 3, content: '编写说明' },
        { documentId: 419, pageNumber: 4, content: '目 录 第 1 章 走近细胞 第 2 章 组成细胞的分子' },
        { documentId: 419, pageNumber: 5, content: '第 3 章 细胞的基本结构 第 4 章 细胞的物质输入和输出' },
        { documentId: 419, pageNumber: 6, content: '第 6 章 细胞的生命历程 第 1 节 细胞的增殖 第 2 节 细胞的分化' },
        { documentId: 419, pageNumber: 7, content: '科学家访谈 探索生物大分子的奥秘' },
      ],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 419, chapterLabel: '第1章', chapterTitle: '走近细胞', pageStart: 10, pageEnd: 19 },
        { documentId: 419, chapterLabel: '第6章', chapterTitle: '细胞的生命历程', pageStart: 136, pageEnd: 146 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 0,
    documentId: 419,
    fileName: '【教材】人教版·生物学必修1 分子与细胞.pdf',
    content: '【教材目录】第1章 走近细胞',
    score: 999999,
    knowledgeBaseId: 70,
  }])

  assert.equal(source.chapter, '教材目录与章节结构')
  assert.equal(source.pageStart, 4)
  assert.equal(source.pageEnd, 6)
})

test('resolve includes the adjacent self-reading footnote of a one-page Chinese TOC', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 436,
        knowledgeBaseId: 62,
        fileName: '【教材】人教版语文选择性必修 下册.pdf',
        fileType: 'pdf',
        fileHash: 'chinese-selection-book-hash',
        knowledgeBase: { id: 62, name: '高中语文' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: {
      findMany: async () => [
        { documentId: 436, pageNumber: 4, content: '目录 第一单元 第二单元 第三单元 第四单元' },
        { documentId: 436, pageNumber: 5, content: '第四单元 13 自然选择的证明 单元研习任务 注：篇名前标有 * 的为自读课文。' },
      ],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 436, chapterLabel: '第一单元', chapterTitle: '', pageStart: 6, pageEnd: 27 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 0,
    documentId: 436,
    fileName: '【教材】人教版语文选择性必修 下册.pdf',
    content: '【教材目录】第一单元',
    score: 999999,
    knowledgeBaseId: 62,
  }])

  assert.equal(source.pageStart, 4)
  assert.equal(source.pageEnd, 5)
})

test('resolve includes final Chinese unit and tail TOC pages', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 471,
        knowledgeBaseId: 86,
        fileName: '【教材】八年级上册语文人教统编版.pdf',
        fileType: 'pdf',
        fileHash: 'chinese-unit-continuation-hash',
        knowledgeBase: { id: 86, name: '八年级语文' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: {
      findMany: async () => [
        { documentId: 471, pageNumber: 4, content: '目录 第一单元 第二单元' },
        { documentId: 471, pageNumber: 5, content: '第三单元 第四单元 阅读 15 背影 16 白杨礼赞' },
        { documentId: 471, pageNumber: 6, content: '第四单元 第五单元 阅读 19 中国石拱桥 20 苏州园林' },
        { documentId: 471, pageNumber: 7, content: '第六单元 阅读 23 《孟子》三章 24 愚公移山 25 周亚夫军细柳 写作 表达要得体' },
        { documentId: 471, pageNumber: 8, content: '专题学习活动 以和为贵 151 课外古诗词诵读 156' },
      ],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 471, chapterLabel: '第一单元', chapterTitle: '', pageStart: 9, pageEnd: 31 },
        { documentId: 471, chapterLabel: '第六单元', chapterTitle: '', pageStart: 143, pageEnd: 166 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 0,
    documentId: 471,
    fileName: '【教材】八年级上册语文人教统编版.pdf',
    content: '【教材目录】第一单元',
    score: 999999,
    knowledgeBaseId: 86,
  }])

  assert.equal(source.pageStart, 4)
  assert.equal(source.pageEnd, 8)
})

test('resolve recognizes bare Chinese numeral roots on an elementary math TOC continuation', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 438,
        knowledgeBaseId: 63,
        fileName: '【教材】四年级上册数学青岛版.pdf',
        fileType: 'pdf',
        fileHash: 'elementary-math-book-hash',
        knowledgeBase: { id: 63, name: '四年级数学' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: {
      findMany: async () => [
        { documentId: 438, pageNumber: 5, content: '目 录 一 大数知多少 ⋯⋯⋯ 2 二 繁忙的工地 ⋯⋯⋯ 22' },
        { documentId: 438, pageNumber: 6, content: '六 快捷的物流运输 ••••• 80 七 小小志愿者 ⋯•• 85 八 新校服 ••••• 95' },
      ],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 438, chapterLabel: '一', chapterTitle: '大数知多少', pageStart: 7, pageEnd: 21 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 0,
    documentId: 438,
    fileName: '【教材】四年级上册数学青岛版.pdf',
    content: '【教材目录】一 大数知多少',
    score: 999999,
    knowledgeBaseId: 63,
  }])

  assert.equal(source.pageStart, 5)
  assert.equal(source.pageEnd, 6)
})

test('resolve prefers verified PDF page ranges when legacy chunk ranges overlap', async () => {
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => [{
        id: 7,
        documentId: 1,
        chunkIndex: 6,
        content: '二元一次方程组定义',
        metadata: {},
        blockIdRange: { blockIndices: [12] },
        document: {
          id: 1,
          fileName: '数学七年级下册.pdf',
          fileType: 'pdf',
          fileHash: 'book-hash',
          knowledgeBaseId: 1,
          knowledgeBase: { id: 1, name: '数学·七年级下册' },
        },
      }],
    },
    knowledgeDocument: { findMany: async () => [] },
    documentBlock: {
      findMany: async () => [{ documentId: 1, blockIndex: 12, content: '二元一次方程组定义', source: { pageNumber: 8 } }],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 1, chapterLabel: '第七章', chapterTitle: '二元一次方程组', pageStart: 8, pageEnd: 43, chunkStartIndex: 1, chunkEndIndex: 1 },
        { documentId: 1, chapterLabel: '总复习题', chapterTitle: '', pageStart: 188, pageEnd: 193, chunkStartIndex: 4, chunkEndIndex: 94 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{ chunkId: 7, documentId: 1, fileName: '数学七年级下册.pdf', content: '二元一次方程组定义', score: 0.9, knowledgeBaseId: 1 }])

  assert.equal(source.chapter, '第七章 二元一次方程组')
  assert.equal(source.pageStart, 8)
})

test('resolve prefers a nearby printed chapter heading over a stale TOC chunk range', async () => {
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => [{
        id: 46466,
        documentId: 468,
        chunkIndex: 191,
        content: '第一节 牛顿第一定律',
        metadata: {},
        blockIdRange: { blockIndices: [309] },
        document: {
          id: 468,
          fileName: '八年级物理沪科版.pdf',
          fileType: 'pdf',
          fileHash: 'physics-hash',
          knowledgeBaseId: 81,
          knowledgeBase: { id: 81, name: '八年级物理' },
        },
      }],
    },
    knowledgeDocument: { findMany: async () => [] },
    documentBlock: {
      findMany: async () => [
        { documentId: 468, blockIndex: 307, content: '第七章 力与运动 牛顿第一定律', source: { pageNumber: 169 } },
        { documentId: 468, blockIndex: 309, content: '第一节 牛顿第一定律', source: { pageNumber: 170 } },
      ],
    },
    documentOutline: {
      findMany: async () => [
        { documentId: 468, chapterLabel: '第七章', chapterTitle: '力与运动', pageStart: null, pageEnd: null, chunkStartIndex: 6, chunkEndIndex: 6 },
        { documentId: 468, chapterLabel: '第十章', chapterTitle: '功与机械能', pageStart: null, pageEnd: null, chunkStartIndex: 8, chunkEndIndex: 351 },
      ],
    },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 46466,
    documentId: 468,
    fileName: '八年级物理沪科版.pdf',
    content: '第一节 牛顿第一定律',
    score: 1,
    knowledgeBaseId: 81,
  }])

  assert.equal(source.chapter, '第七章 力与运动')
  assert.equal(source.pageStart, 170)
})

test('resolve exposes the persisted chapter path, section display code and physical page range', async () => {
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => [{
        id: 92,
        documentId: 450,
        chunkIndex: 19,
        content: '用关系式表示变量之间的关系',
        metadata: {
          chapterPath: '第九章 变量之间的关系',
          sectionPath: '第九章 变量之间的关系 / 2 用关系式表示变量之间的关系',
          sectionCode: '9-2',
          pageStart: 149,
          pageEnd: 150,
        },
        blockIdRange: { blockIndices: [] },
        document: {
          id: 450,
          fileName: '六年级下册数学.pdf',
          fileType: 'pdf',
          fileHash: 'math-six-lower-hash',
          knowledgeBaseId: 70,
          knowledgeBase: { id: 70, name: '六年级数学' },
        },
      }],
    },
    knowledgeDocument: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
    documentOutline: { findMany: async () => [] },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 92,
    documentId: 450,
    fileName: '六年级下册数学.pdf',
    content: '用关系式表示变量之间的关系',
    score: 1,
    knowledgeBaseId: 70,
  }])

  assert.equal(source.chapter, '第九章 变量之间的关系')
  assert.equal(source.sectionCode, '9-2')
  assert.equal(source.section, '第九章 变量之间的关系 / 2 用关系式表示变量之间的关系')
  assert.equal(source.pageStart, 149)
  assert.equal(source.pageEnd, 150)
})

test('deterministic section location keeps the verified outline start page when the body chunk starts later', async () => {
  const prisma: any = {
    knowledgeChunk: {
      findMany: async () => [{
        id: 901,
        documentId: 408,
        chunkIndex: 8,
        content: '空间向量及其运算正文',
        metadata: {
          chapterPath: '第一章 空间向量与立体几何',
          sectionPath: '第一章 / 1.1 空间向量及其运算',
          sectionCode: '1-1',
          pageStart: 8,
          pageEnd: 8,
        },
        blockIdRange: { blockIndices: [] },
        document: {
          id: 408,
          fileName: '【教材】人教A版数学选择性必修 第一册.pdf',
          fileType: 'pdf',
          fileHash: 'math-hash',
          knowledgeBaseId: 58,
          knowledgeBase: { id: 58, name: '高中数学' },
        },
      }],
    },
    knowledgeDocument: { findMany: async () => [] },
    documentBlock: { findMany: async () => [] },
    documentOutline: { findMany: async () => [] },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: 901,
    documentId: 408,
    fileName: '【教材】人教A版数学选择性必修 第一册.pdf',
    content: '空间向量及其运算正文',
    score: 999997,
    knowledgeBaseId: 58,
    chapterPath: '第一章 空间向量与立体几何',
    sectionPath: '第一章 / 1.1 空间向量及其运算',
    sectionCode: '1-1',
    pageStart: 7,
    pageEnd: 8,
    retrievalKind: 'section_location',
  }])

  assert.equal(source.pageStart, 7)
  assert.equal(source.pageEnd, 8)
  assert.equal(source.sectionCode, '1-1')
})

test('synthetic section location opens the original PDF even when OCR produced no body chunk', async () => {
  const prisma: any = {
    knowledgeChunk: { findMany: async () => [] },
    knowledgeDocument: {
      findMany: async () => [{
        id: 439,
        fileName: '【教材】四年级下册数学青岛版.pdf',
        fileType: 'pdf',
        fileHash: 'ocr-book-hash',
        knowledgeBaseId: 62,
        knowledgeBase: { id: 62, name: '四年级数学' },
      }],
    },
    documentBlock: { findMany: async () => [] },
    documentContent: { findMany: async () => [] },
    documentOutline: { findMany: async () => [] },
  }
  const service = new SourceCitationService(prisma)

  const [source] = await service.resolve([{
    chunkId: -439,
    documentId: 439,
    fileName: '【教材】四年级下册数学青岛版.pdf',
    content: '【教材章节定位】一 泰山古树 / 1 计算器 (1-1)，PDF 第 7 页',
    score: 999997,
    knowledgeBaseId: 62,
    chapterPath: '一 泰山古树',
    sectionPath: '一 泰山古树 / 1 计算器',
    sectionCode: '1-1',
    pageStart: 7,
    pageEnd: 7,
    retrievalKind: 'section_location',
  }])

  assert.equal(source.chunkId, -439)
  assert.equal(source.chapter, '一 泰山古树')
  assert.equal(source.section, '一 泰山古树 / 1 计算器')
  assert.equal(source.sectionCode, '1-1')
  assert.equal(source.pageStart, 7)
})

test('triangle rule needs a unique original page in the current authorized PDF chunk', async () => {
  const identity = { knowledgeBaseId: 6, documentId: 23, documentVersionId: 17, chunkId: 81 }
  const chunk = { ...identity, fileName: 'synthetic.pdf', score: 1, content: '三角形任意两边之和大于第三边。', pageStart: 28, pageEnd: 31 }
  const source = { ...identity, fileHash: 'a'.repeat(64), fileType: 'pdf', documentName: chunk.fileName,
    knowledgeBaseName: '合成数学', citationLabel: 'S4', snippet: chunk.content, pageStart: 28, pageEnd: 31 }
  const rule = { content: '三角形任意两边的长度之和必须大于第三边。', source: { pageNumber: 29 } }
  let blocks: { content: string; source: object }[] = [rule]
  const service = new SourceCitationService({
    documentVersionChunk: { findFirst: async ({ where }: any) => {
      assert.deepEqual(where, { id: 81, documentVersionId: 17, documentVersion: {
        documentId: 23, status: 'ready', sourceFileHash: source.fileHash, document: { knowledgeBaseId: 6 },
      } })
      return { blockIdRange: { blockIndices: [1, 2] } }
    } },
    documentVersionBlock: { findMany: async ({ where }: any) => {
      assert.deepEqual(where, { documentVersionId: 17, blockIndex: { in: [1, 2] }, isRagEligible: true })
      return blocks
    } },
  } as any)
  const find = () => service.findTriangleRuleSource([chunk], [source], 6)
  assert.deepEqual(await find(), { ...source, pageStart: 29, pageEnd: 29, snippet: rule.content })
  assert.equal(await service.findTriangleRuleSource([chunk], [source], 7), undefined)
  assert.equal(await service.findTriangleRuleSource([{ ...chunk, documentVersionId: 18 }], [source], 6), undefined)
  assert.equal(await service.findTriangleRuleSource([{ ...chunk, evidenceFileHash: 'b'.repeat(64) }], [source], 6), undefined)
  for (const content of ['三角形任意两边之和大于第三边。', '三角形中，两边的和大于第三边。',
    'Triangle inequalities: a + b > c, a + c > b, and b + c > a.']) {
    blocks = [{ ...rule, content }]
    assert.equal((await find())?.snippet, content)
  }
  blocks = [rule, { ...rule, source: { pageNumber: 30 } }]
  assert.equal(await find(), undefined)
  for (const metadata of [{ sourcePages: [29, 30] }, { pageNumber: 27 }, { pageNumber: 29, sourceOnly: true },
    { pageNumber: 29, contentRole: 'knowledge_point_ai_summary' }, { pageNumber: 29, ragEligible: false }]) {
    blocks = [{ ...rule, source: metadata }]
    assert.equal(await find(), undefined)
  }
  for (const content of ['三角形任意两边之和是否大于第三边？', '三角形任意两边之和大于第三边吗？',
    '三角形任意两边之和不大于第三边。', '错误说法：三角形任意两边之和大于第三边。',
    '三角形两边之和大于第三边的两倍。', '三角形两边的和大于等于第三边。', 'Triangle inequalities: a+b>c, a+c>b, a+b>c.',
    'Triangle inequalities: a+b>=c, a+c>b, b+c>a.', '三角形内角和为 180 度。']) {
    blocks = [{ ...rule, content }]
    assert.equal(await find(), undefined, content)
  }
})

test('original English unit locations and model context never combine evidence across editions', async () => {
  const knowledgeBaseId = 11
  const versions = [7, 8]
  const chapter = 'Unit 1 A Fresh Start'
  const chunks = [chapter, 'Students practice calligraphy after school.'].map((content, index) => ({
    chunkId: index + 51, documentId: 21, documentVersionId: versions[index], knowledgeBaseId,
    fileName: 'synthetic.pdf', content, score: 1, chapterPath: chapter, pageStart: index + 21, pageEnd: index + 21,
  }))
  const candidates = chunks.map((chunk, index) => ({
    citationLabel: `S${index + 1}`, documentName: chunk.fileName, fileType: 'pdf', fileHash: String(index + 1).repeat(64),
    knowledgeBaseName: '合成教材', snippet: chunk.content, ...chunk,
  }))
  const service = new SourceCitationService({
    documentVersionChunk: { findFirst: async ({ where }: any) => ({ blockIdRange: { blockIndices: [where.id] } }) },
    documentVersionBlock: { findMany: async ({ where }: any) => chunks
      .filter(chunk => where.documentVersionId === chunk.documentVersionId && where.blockIndex.in.includes(chunk.chunkId))
      .map(chunk => ({ content: chunk.content, source: { pageNumber: chunk.pageStart } })) },
  } as any)
  assert.deepEqual(await service.prepareUnitExamplePages(1, knowledgeBaseId, chunks, candidates), { chunks: [], sources: [] })
  const reply = await service.completeOriginalPageReply({
    previousQuestion: '第一单元的英文标题是什么？请举出本单元的一种活动。',
    previousAnswer: 'A Fresh Start，练书法。',
    question: '刚才的标题和练书法分别在哪一页？请给可点开的同版 PDF 原页。',
    chunks, candidates, knowledgeBaseId,
  })
  assert.match(reply?.content || '', /未能核验/)
  assert.deepEqual(reply?.sources, [])
})

test('eligible unpaginated originals reach the model without source cards, but summaries and other units do not', async () => {
  const sameBook = { documentId: 7, documentVersionId: 8, knowledgeBaseId: 4 }
  const chapter = 'Unit 3 Fresh Air'
  const text = [chapter, 'We practice calligraphy after school.', 'Unit 4 Other Topics. We play cricket.']
  const chunks = text.map((content, i) => ({ ...sameBook, chunkId: i + 1, chapterPath: chapter,
    score: 1, fileName: 'synthetic.pdf', content }))
  const candidates = chunks.map((c, i) => ({ ...c, chapter, fileHash: 'a'.repeat(64), citationLabel: 'S' + (i + 1),
    documentName: c.fileName, fileType: 'pdf', knowledgeBaseName: 'test', snippet: c.content }))
  let summary = false
  const service = new SourceCitationService({
    documentOutlineVersion: { findMany: async () => [] },
    documentVersionChunk: { findFirst: async ({ where }: any) => ({ blockIdRange: { blockIndices: [where.id] } }) },
    documentVersionBlock: { findMany: async ({ where }: any) => {
      const id = where.blockIndex.in[0]
      return [{ content: text[id - 1], source: summary && id === 2 ? { contentRole: 'knowledge_point_ai_summary' } : {} }]
    } },
  } as any)
  const prepare = () => service.prepareUnitExamplePages(3, 4, chunks, candidates)
  const result = await prepare()
  assert.deepEqual(result.sources, [])
  assert.deepEqual(result.chunks.map(c => [c.content, c.pageStart, c.citationUnavailable]),
    [[text[0], undefined, true], [text[1], undefined, true]])
  summary = true
  assert.deepEqual((await prepare()).chunks.map(c => c.content), [text[0]])
  assert.deepEqual(await service.prepareUnitExamplePages(3, 9, chunks, candidates), { chunks: [], sources: [] })
})

test('the first Unit page can be verified in a boundary chunk outside the ranked activity results', async t => {
  const chapter = 'Unit 1 A Fresh Start'
  const identity = { documentId: 21, documentVersionId: 7, knowledgeBaseId: 11 }
  const activity = 'The class practises calligraphy after school.'
  const activityChunk = { ...identity, chunkId: 52, content: activity, fileName: 'synthetic.pdf',
    score: 1, chapterPath: chapter, pageStart: 12, pageEnd: 12 }
  const source = { ...identity, chunkId: 52, citationLabel: 'S1', fileHash: 'a'.repeat(64),
    documentName: 'synthetic.pdf', fileType: 'pdf', knowledgeBaseName: '合成教材',
    chapter, pageStart: 12, pageEnd: 12, snippet: activity }
  const headingPage = { content: 'What do you do after school? UNIT • 1 Introduction A Fresh Start', source: { pageNumber: 9 } }
  let openingBlock = headingPage
  let outlineTitle = 'A Fresh Start'
  let openingRange = { pageStart: 8, pageEnd: 9 }
  let activityText = activity
  const matchesOpeningRange = (where: any): boolean => {
    if (where.metadata) {
      const { path, equals, lte, gte } = where.metadata
      const value = openingRange[path[0] as keyof typeof openingRange]
      return (equals === undefined || value === equals) && (lte === undefined || value <= lte)
        && (gte === undefined || value >= gte)
    }
    return (!where.OR || where.OR.some(matchesOpeningRange)) && (!where.AND || where.AND.every(matchesOpeningRange))
  }
  const service = new SourceCitationService({
    documentOutlineVersion: { findMany: async ({ where }: any) => {
      assert.equal(where.documentVersionId, 7)
      return [{ chapterLabel: 'UNIT 1', chapterTitle: outlineTitle, pageStart: 9, pageEnd: 20 }]
    } },
    documentVersionChunk: {
      findMany: async ({ where }: any) => {
        assert.equal(where.documentVersionId, 7)
        return matchesOpeningRange(where) ? [{ id: 51 }] : []
      },
      findFirst: async ({ where }: any) => {
        assert.deepEqual(where.documentVersion, {
          documentId: 21, status: 'ready', sourceFileHash: source.fileHash, document: { knowledgeBaseId: 11 },
        })
        return { blockIdRange: { blockIndices: where.id === 51 ? [7, 9] : where.id === 53 ? [13] : [12] } }
      },
    },
    documentVersionBlock: { findMany: async ({ where }: any) => {
      assert.deepEqual([where.documentVersionId, where.isRagEligible], [7, true])
      if (where.blockIndex.in.includes(13)) return [{ content: chapter, source: {} }]
      return where.blockIndex.in.includes(9)
        ? [{ content: 'Contents: A Fresh Start', source: { pageNumber: 7 } }, openingBlock]
        : [{ content: activityText, source: { pageNumber: 12 } }]
    } },
  } as any)
  const scope = { chunks: [activityChunk], candidates: [source], knowledgeBaseId: 11 }
  const prepared = await service.prepareUnitExamplePages(1, scope.knowledgeBaseId, scope.chunks, scope.candidates)
  assert.deepEqual(prepared.sources.map(s => [s.chunkId, s.pageStart, s.pageEnd]), [[51, 9, 9], [52, 12, 12]])
  assert.deepEqual(prepared.chunks.map(c => c.content), [headingPage.content, activity])
  await t.test('an unpaginated duplicate title cannot mask a verified same-edition opening', async () => {
    const duplicate = { ...activityChunk, chunkId: 53, content: chapter, pageStart: undefined, pageEnd: undefined }
    const unlocated = { ...source, chunkId: 53, snippet: chapter, pageStart: undefined, pageEnd: undefined }
    const first = await service.prepareUnitExamplePages(1, 11, [duplicate, activityChunk], [unlocated, source])
    assert.deepEqual(first.sources.map(s => [s.documentVersionId, s.chunkId, s.pageStart]), [[7, 51, 9], [7, 52, 12]])
    assert.deepEqual(first.chunks.map(c => c.content), [headingPage.content, activity])
  })
  const follow = (previousAnswer = 'A Fresh Start，练书法。') => service.completeOriginalPageReply({ ...scope,
    previousQuestion: '第一单元的英文标题是什么？请举出本单元的一种活动。',
    previousAnswer,
    question: '刚才的标题和练书法分别在哪一页？请给可点开的同版 PDF 原页。',
  })
  assert.deepEqual((await follow())?.sources.map(s => [s.documentVersionId, s.pageStart]), [[7, 9], [7, 12]])
  openingBlock = { ...headingPage, content: 'What do you do after school?\nUNIT\n•\n1 Introduction\nA Fresh\nStart\nSection A' }
  assert.deepEqual((await follow())?.sources.map(s => [s.documentVersionId, s.pageStart]), [[7, 9], [7, 12]])
  for (const content of [
    'In this review, we mention A Fresh Start in an exercise.',
    'UNIT • 1 Introduction\nThis exercise mentions A Fresh Start without a heading.',
    'UNIT • 2 Introduction\nA Fresh Start',
  ]) {
    openingBlock = { ...headingPage, content }
    assert.deepEqual(await service.prepareUnitExamplePages(1, scope.knowledgeBaseId, scope.chunks, scope.candidates), { chunks: [], sources: [] })
    assert.deepEqual((await follow())?.sources, [])
  }
  openingBlock = { ...headingPage, content: 'Contents: A Fresh Start' }
  assert.deepEqual((await follow())?.sources, [])
  openingBlock = { ...headingPage, source: { pageNumber: 8 } }
  assert.deepEqual((await follow())?.sources, [])
  openingBlock = { ...headingPage, content: 'Read the instructions on this page.' }
  assert.deepEqual((await follow())?.sources, [])

  const prepare = () => service.prepareUnitExamplePages(1, scope.knowledgeBaseId, scope.chunks, scope.candidates)
  await t.test('flattened opening with repeated title before its number is backed by the unique outline', async () => {
    const printed = 'What do you enjoy? UNIT   A Fresh Start 1 A Fresh Start  1'
    try {
      openingBlock = { ...headingPage, content: printed }
      const first = await prepare()
      assert.deepEqual(first.chunks.map(c => c.content), [printed, activity])
      assert.deepEqual(first.sources.map(s => [s.documentVersionId, s.pageStart]), [[7, 9], [7, 12]])
      assert.deepEqual((await follow())?.sources.map(s => s.pageStart), [9, 12])
      for (const content of [
        'Contents: UNIT A Fresh Start 1 A Fresh Start 1',
        'UNIT A Fresh Start 2 A Fresh Start 2',
        'UNIT A Fresh Start 1 A Fresh Start 2',
        'UNIT 2 Another Chapter. UNIT A Fresh Start 1 A Fresh Start 1',
        'Review the phrase A Fresh Start 1 A Fresh Start 1',
        'UNIT A Fresh Start 1 Another Chapter 1',
      ]) {
        openingBlock = { ...headingPage, content }
        assert.deepEqual(await prepare(), { chunks: [], sources: [] })
        assert.deepEqual((await follow())?.sources, [])
      }
    } finally { openingBlock = headingPage }
  })

  await t.test('the original source follow-up verifies the printed title after a saved refusal', async () => {
    openingBlock = headingPage
    const reply = await service.completeOriginalPageReply({ ...scope,
      previousQuestion: '只按我选的八上英语教材，第一单元的英文标题是什么？请举出本单元教材里的一种休闲活动。',
      previousAnswer: '当前无法核验所选教材的相关原文和来源，请稍后重试或换个问题。',
      previousAnswerWasUnverified: true,
      question: '刚才的单元标题和“练书法”这个例子，分别在这本教材的哪一页？请给我能点开核对的同版 PDF 原页。',
    })
    assert.deepEqual(reply?.sources.map(item => [item.documentVersionId, item.pageStart]), [[7, 9], [7, 12]])
    assert.deepEqual((await follow('课本说标题是 A Very Different Place。'))?.sources, [])
  })

  await t.test('title text survives a page-range conflict without citing the conflicting page', async () => {
    openingBlock = { ...headingPage, source: { pageNumber: 8 } }
    try {
      const first = await prepare()
      assert.deepEqual(first.chunks.map(chunk => [chunk.content, chunk.pageStart]), [[activity, 12], [headingPage.content, undefined]])
      assert.deepEqual(first.sources.map(source => [source.documentVersionId, source.pageStart]), [[7, 12]])
      assert.deepEqual((await follow())?.sources, [])
    } finally {
      openingBlock = headingPage
    }
  })
  await t.test('a verified page inside a cross-page chunk is available to both turns', async () => {
    openingRange = { pageStart: 8, pageEnd: 10 }
    openingBlock = headingPage
    try {
      const [first, reply] = await Promise.all([prepare(), follow()])
      assert.deepEqual([first.sources, reply?.sources].map(sources => sources?.map(s => [s.pageStart, s.pageEnd])),
        [[[9, 9], [12, 12]], [[9, 9], [12, 12]]])
      openingBlock = { ...headingPage, source: { pageNumber: 10 } }
      assert.deepEqual((await prepare()).sources.map(source => source.pageStart), [12])
      assert.deepEqual((await follow())?.sources, [])
    } finally {
      openingRange = { pageStart: 8, pageEnd: 9 }
    }
  })
  await t.test('a running Unit header and Reading subsection cannot stand in for the chapter title', async () => {
    openingBlock = headingPage
    activityText = `UNIT 1\nReading\n${activity}`
    const previousAnswer = '单元标题是 A Fresh Start，Reading 小节有练书法。'
    try {
      const [first, reply] = await Promise.all([prepare(), follow(previousAnswer)])
      assert.deepEqual([first.sources.map(s => s.pageStart), reply?.sources.map(s => s.pageStart)], [[9, 12], [9, 12]])
      openingBlock = { ...headingPage, content: 'UNIT 2 A Fresh Start' }
      assert.deepEqual((await prepare()).sources, [])
      assert.deepEqual((await follow(previousAnswer))?.sources, [])
    } finally {
      activityText = activity
    }
  })

  for (const title of ['Introduction', 'Introduction to Drawing']) {
    outlineTitle = title
    openingBlock = { ...headingPage, content: `UNIT\n1 ${title}\nSection A` }
    assert.deepEqual((await service.prepareUnitExamplePages(1, scope.knowledgeBaseId, scope.chunks, scope.candidates))
      .sources.map(s => s.pageStart), [9, 12])
  }
})
