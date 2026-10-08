import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { BlockifyService } from '../src/blockify/blockify.service'
import { DocumentVersionArtifactCompiler } from '../src/knowledge-admin/document-version-artifact-compiler'
import { VerifiedTextbookImportService } from '../src/knowledge-admin/verified-textbook-import.service'

test('PDF body blocks keep separate physical-page sources while chunks may span adjacent pages', async () => {
  const service = new BlockifyService({} as any)
  const blocks = await service.blockify({
    contents: [
      { type: 'PAGE', pageNumber: 8, content: '这是第八个物理页的正文内容。'.repeat(20) },
      { type: 'PAGE', pageNumber: 9, content: '这是第九个物理页的正文内容。'.repeat(20) },
    ],
    formatInfo: { parserVersion: 'pdfjs-dist' },
  }, {
    docType: 'textbook',
    fileName: '测试教材.pdf',
    parser: 'pdfjs-dist',
    parseVersion: 'v5',
    pageCount: 2,
  })

  assert.equal(blocks.length, 2)
  assert.deepEqual(blocks.map(block => block.source.pageNumber), [8, 9])

  const chunks = service.buildChunksFromBlocks(blocks, { docType: 'textbook' })
  assert.equal(chunks.length, 1)
  assert.deepEqual(chunks[0].blockIdRange.blockIndices, [0, 1])
  assert.deepEqual(
    { pageStart: chunks[0].metadata.pageStart, pageEnd: chunks[0].metadata.pageEnd },
    { pageStart: 8, pageEnd: 9 },
  )
})

test('structured import retains all contributing PDF pages through real blockification and chunk compilation', async () => {
  const importer = new VerifiedTextbookImportService({} as never)
  const draft = { sectionCode: '1-1', title: '合成跨页小节', blocks: [
    { key: '1-1:block:definition', role: 'explanation', pageNumber: 10, sourcePages: [10, 11], text: '跨页定义正文。'.repeat(30) },
  ], knowledgePoints: [{ key: '1-1:kp:definition', blockKeys: ['1-1:block:definition'] }] }
  const contents = (importer as any).structuredContents({ source: { sha256: 'a'.repeat(64) },
    outline: [{ chapterNo: 1, chapterLabel: '第一章', chapterTitle: '合成', sections: [{ sectionNo: '1' }] }], structureSections: [draft] },
    [{ type: 'PAGE', pageNumber: 99, content: '原页对照不属于实际贡献。'.repeat(30) }], 'b'.repeat(64))
  assert.deepEqual(contents[1].metadata.sourcePages, [10, 11])
  const blockify = new BlockifyService({} as any)
  const compiler = new DocumentVersionArtifactCompiler({
    parser: { parse: async () => ({ kind: 'parsed' as const, candidate: { contents, fullText: draft.blocks[0].text, pageCount: 99, documentType: 'textbook',
      reviewedOutline: [{ chapterNo: 1, chapterLabel: '第一章', chapterTitle: '合成', pageStart: 10, pageEnd: 11, sourceText: '合成目录', confidence: 'high' as const,
        sections: [{ sectionNo: '1', sectionTitle: draft.title, pageNumber: 10 }] }] } }) },
    blockify: { blockify: ((value: any, options: any) => blockify.blockify(value, options)) as any,
      buildChunksFromBlocks: ((value: any, options: any) => blockify.buildChunksFromBlocks(value, options)) as any },
    outline: { extractOutlineFromPages: () => [] },
  })
  const result = await compiler.compile({ documentId: 2, documentKind: 'textbook',
    source: { filePath: '/synthetic/test.pdf', storageObjectRef: 'sha256/aa/' + 'a'.repeat(64), fileName: 'synthetic.pdf', mediaType: 'application/pdf', sizeBytes: 1, sha256: 'a'.repeat(64) } })
  assert.equal(result.ok, true, result.ok ? undefined : JSON.stringify(result))
  if (!result.ok) return
  assert.equal(result.candidate.chunks.length, 1)
  const chunk = result.candidate.chunks[0]
  assert.deepEqual(chunk.metadata.sourcePages, [10, 11])
  assert.equal(chunk.metadata.pageStart, 10)
  assert.equal(chunk.metadata.pageEnd, 11)
  assert.deepEqual(chunk.metadata.textbookBlockKeys, ['1-1:block:definition'])
  assert.ok(chunk.blockIdRange.blockIndices.every(index => result.candidate.blocks.some(block => block.blockIndex === index && !block.source.sourceOnly)))
  assert.deepEqual(result.candidate.blocks.find(block => block.source.textbookBlockKey === '1-1:block:definition')?.source.sourcePages, [10, 11])
})

test('same-page reviewed sections never merge into one RAG chunk', async () => {
  const service = new BlockifyService({} as any)
  const blocks = await service.blockify({
    contents: [
      { type: 'PAGE', pageNumber: 46, content: '回顾与思考\n' + '回顾内容。'.repeat(30), metadata: { sectionCode: '1-6', sectionPath: '第一章 三角形 / 回顾与思考', chapterPath: '第一章 三角形' } },
      { type: 'PAGE', pageNumber: 46, content: '复习题\n' + '复习内容。'.repeat(30), metadata: { sectionCode: '1-7', sectionPath: '第一章 三角形 / 复习题', chapterPath: '第一章 三角形' } },
    ],
    formatInfo: { parserVersion: 'reviewed-manifest' },
  }, {
    docType: 'textbook', fileName: '测试教材.pdf', parser: 'reviewed-manifest', parseVersion: 'v5', pageCount: 46,
  })

  assert.deepEqual(blocks.map(block => block.source.sectionCode), ['1-6', '1-7'])
  const chunks = service.buildChunksFromBlocks(blocks, { docType: 'textbook' })
  assert.equal(chunks.length, 2)
  assert.deepEqual(chunks.map(chunk => chunk.blockIdRange.blockIndices), [[0], [1]])
})

test('reviewed short definitions and formulas survive OCR caption and noise heuristics without exposing source-only pages', async () => {
  const service = new BlockifyService({} as any)
  const definition = '图2-22中，仰角是视线在水平线上方时与水平线所成的角。'
  const blocks = await service.blockify({ contents: [
    { type: 'PAGE', pageNumber: 53, content: definition, metadata: { textbookBlockKey: '2-5:block:definition', contentRole: 'explanation', knowledgePointKeys: ['2-5:kp:elevation'] } },
    { type: 'PAGE', pageNumber: 53, content: 'y=k/x', metadata: { textbookBlockKey: '2-5:block:formula', contentRole: 'explanation', knowledgePointKeys: ['2-5:kp:formula'] } },
    { type: 'PAGE', pageNumber: 53, content: '图2-22', metadata: {} },
    { type: 'PAGE', pageNumber: 53, content: definition, metadata: { textbookBlockKey: 'raw:53', contentRole: 'explanation', sourceOnly: true } },
  ] }, { docType: 'textbook', fileName: '合成教材.pdf', parser: 'reviewed-manifest', parseVersion: 'v1', pageCount: 53 })
  assert.equal(blocks[0].blockType, 'body')
  assert.equal(blocks[1].blockType, 'body')
  assert.equal(blocks[0].isRagEligible, true)
  assert.equal(blocks[1].isRagEligible, true)
  assert.equal(blocks[2].isRagEligible, false)
  assert.equal(blocks[3].isRagEligible, false)
  const chunks = service.buildChunksFromBlocks(blocks, { docType: 'textbook' })
  assert.match(chunks.map(chunk => chunk.content).join('\n'), /仰角是视线/)
  assert.match(chunks.map(chunk => chunk.content).join('\n'), /y=k\/x/)
  assert.deepEqual([...new Set(chunks.flatMap(chunk => chunk.blockIdRange.blockIndices))], [0, 1])
})

test('reviewed textbook block metadata survives only with valid types, keeps semantic blocks separate, and excludes source-only pages from RAG', async () => {
  const service = new BlockifyService({} as any)
  const blocks = await service.blockify({
    contents: [
      { type: 'PAGE', pageNumber: 4, content: '原始页对照内容。'.repeat(30), metadata: { sectionCode: '9-1', textbookBlockKey: 'raw-page:4', knowledgePointKeys: ['kp:triangle'], contentRole: 'source_page', sourceOnly: true } },
      { type: 'PAGE', pageNumber: 4, content: '三角形定义第一段。'.repeat(30), metadata: { sectionCode: '9-1', textbookBlockKey: 'block:definition', knowledgePointKeys: ['kp:triangle'], contentRole: 'definition' } },
      { type: 'PAGE', pageNumber: 4, content: '三角形定义第二段。'.repeat(30), metadata: { sectionCode: '9-1', textbookBlockKey: 'block:definition', knowledgePointKeys: ['kp:triangle'], contentRole: 'definition' } },
      { type: 'PAGE', pageNumber: 4, content: '三角形例题。'.repeat(30), metadata: { sectionCode: '9-1', textbookBlockKey: 'block:example', knowledgePointKeys: ['kp:triangle'], contentRole: 'example' } },
    ],
    formatInfo: { parserVersion: 'reviewed-manifest' },
  }, {
    docType: 'textbook', fileName: '九上数学.pdf', parser: 'reviewed-manifest', parseVersion: 'v5', pageCount: 4,
  })

  assert.equal(blocks.length, 3)
  assert.deepEqual(blocks.map(block => block.source.textbookBlockKey), ['raw-page:4', 'block:definition', 'block:example'])
  assert.deepEqual(blocks[1].source.knowledgePointKeys, ['kp:triangle'])
  assert.equal(blocks[1].source.contentRole, 'definition')
  assert.equal(blocks[0].source.sourceOnly, true)
  assert.equal(blocks[0].isRagEligible, false)
  assert.equal(blocks[1].isRagEligible, true)
  assert.match(blocks[1].content, /定义第一段/)
  assert.match(blocks[1].content, /定义第二段/)

  const chunks = service.buildChunksFromBlocks(blocks, { docType: 'textbook' })
  assert.deepEqual(chunks.map(chunk => chunk.blockIdRange.blockIndices), [[1, 2]])
})

test('reviewed textbook source metadata rejects non-whitelisted field types', async () => {
  const service = new BlockifyService({} as any)
  const [block] = await service.blockify({
    contents: [{
      type: 'PAGE', pageNumber: 5, content: '有效正文。'.repeat(30), metadata: {
        textbookBlockKey: 1,
        knowledgePointKeys: ['kp:triangle', 2],
        contentRole: { role: 'definition' },
        sourceOnly: 'true',
      },
    }],
    formatInfo: { parserVersion: 'reviewed-manifest' },
  }, {
    docType: 'textbook', fileName: '九上数学.pdf', parser: 'reviewed-manifest', parseVersion: 'v5', pageCount: 5,
  })

  assert.equal(block.source.textbookBlockKey, undefined)
  assert.equal(block.source.knowledgePointKeys, undefined)
  assert.equal(block.source.contentRole, undefined)
  assert.equal(block.source.sourceOnly, undefined)
  assert.equal(block.isRagEligible, true)
})

test('overlap keeps every actual textbook-block contributor through the artifact compiler', async () => {
  const service = new BlockifyService({} as any)
  const contents = [
    { type: 'PAGE', pageNumber: 10, content: '甲'.repeat(1200), metadata: { sectionCode: '9-1', textbookBlockKey: '9-1:block:a', knowledgePointKeys: ['9-1:kp:a'], contentRole: 'definition' } },
    { type: 'PAGE', pageNumber: 10, content: '乙'.repeat(50), metadata: { sectionCode: '9-1', textbookBlockKey: '9-1:block:b', knowledgePointKeys: ['9-1:kp:b'], contentRole: 'example' } },
    { type: 'PAGE', pageNumber: 10, content: '丙'.repeat(1200), metadata: { sectionCode: '9-1', textbookBlockKey: '9-1:block:c', knowledgePointKeys: ['9-1:kp:c'], contentRole: 'exercise' } },
  ]
  const parsed = {
    fullText: contents.map(item => item.content).join('\n\n'), contents, pageCount: 10,
    parserVersion: 'reviewed-manifest', documentType: 'textbook',
    reviewedOutline: [{ chapterNo: 1, chapterLabel: '第一章', chapterTitle: '测试', pageStart: 10, pageEnd: 10, sourceText: '第一章 测试', confidence: 'high' as const, sections: [{ sectionNo: '1', sectionCode: '9-1', sectionTitle: '测试小节', pageNumber: 10 }] }],
  }
  const blocks = await service.blockify({ contents, formatInfo: { parserVersion: 'reviewed-manifest' } }, {
    docType: 'textbook', fileName: '测试教材.pdf', parser: 'reviewed-manifest', parseVersion: 'v5', pageCount: 10,
  })
  const chunks = service.buildChunksFromBlocks(blocks, { docType: 'textbook', maxChunkSize: 1200, minChunkSize: 200 })
  assert.equal(chunks.length, 3)
  assert.match(chunks[2].content, /甲/)
  assert.match(chunks[2].content, /乙/)
  assert.match(chunks[2].content, /丙/)
  assert.deepEqual(chunks.map(chunk => chunk.blockIdRange.blockIndices), [[0], [0, 1], [0, 1, 2]])

  const compiler = new DocumentVersionArtifactCompiler({
    parser: { parse: async () => ({ kind: 'parsed' as const, candidate: parsed }) },
    blockify: {
      blockify: ((value: any, options: any) => service.blockify(value, options)) as any,
      buildChunksFromBlocks: ((value: any, options: any) => service.buildChunksFromBlocks(value, options)) as any,
    },
    outline: { extractOutlineFromPages: () => [] },
    now: () => new Date('2026-10-08T00:00:00.000Z'),
  })
  const result = await compiler.compile({
    documentId: 1, documentKind: 'textbook',
    source: { filePath: '/staging/test.pdf', storageObjectRef: 'sha256/aa/' + 'a'.repeat(64), fileName: 'test.pdf', mediaType: 'application/pdf', sizeBytes: 1, sha256: 'a'.repeat(64) },
  })
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.deepEqual(result.candidate.chunks.map(chunk => ({
    textbookBlockKeys: chunk.metadata.textbookBlockKeys,
    knowledgePointKeys: chunk.metadata.knowledgePointKeys,
    contentRoles: chunk.metadata.contentRoles,
    pageStart: chunk.metadata.pageStart,
    pageEnd: chunk.metadata.pageEnd,
  })), [
    { textbookBlockKeys: ['9-1:block:a'], knowledgePointKeys: ['9-1:kp:a'], contentRoles: ['definition'], pageStart: 10, pageEnd: 10 },
    { textbookBlockKeys: ['9-1:block:a', '9-1:block:b'], knowledgePointKeys: ['9-1:kp:a', '9-1:kp:b'], contentRoles: ['definition', 'example'], pageStart: 10, pageEnd: 10 },
    { textbookBlockKeys: ['9-1:block:a', '9-1:block:b', '9-1:block:c'], knowledgePointKeys: ['9-1:kp:a', '9-1:kp:b', '9-1:kp:c'], contentRoles: ['definition', 'example', 'exercise'], pageStart: 10, pageEnd: 10 },
  ])
})

test('forced chunk splits keep only sources whose spans occur in each child', async () => {
  const service = new BlockifyService({} as any)
  const blocks = await service.blockify({
    contents: [
      { type: 'PAGE', pageNumber: 20, content: '甲'.repeat(50), metadata: { sectionCode: '9-2', textbookBlockKey: '9-2:block:intro', knowledgePointKeys: ['9-2:kp:intro'], contentRole: 'activity' } },
      { type: 'PAGE', pageNumber: 21, content: ['乙'.repeat(800) + '。', '丙'.repeat(800) + '。', '丁'.repeat(800) + '。'].join(' '), metadata: { sectionCode: '9-2', textbookBlockKey: '9-2:block:body', knowledgePointKeys: ['9-2:kp:body'], contentRole: 'explanation' } },
    ],
    formatInfo: { parserVersion: 'reviewed-manifest' },
  }, {
    docType: 'textbook', fileName: '测试教材.pdf', parser: 'reviewed-manifest', parseVersion: 'v5', pageCount: 21,
  })

  const chunks = service.buildChunksFromBlocks(blocks, { docType: 'textbook', maxChunkSize: 1000, minChunkSize: 200 })
  assert.equal(chunks.length, 3)
  assert.deepEqual(chunks.map(chunk => chunk.blockIdRange.blockIndices), [[0, 1], [1], [1]])
  assert.match(chunks[0].content, /甲/)
  assert.doesNotMatch(chunks[1].content, /甲/)
  assert.doesNotMatch(chunks[2].content, /甲/)

  const compiler = new DocumentVersionArtifactCompiler({
    parser: { parse: async () => ({ kind: 'parsed' as const, candidate: {
      fullText: blocks.map(block => block.content).join('\n\n'), contents: [
        { type: 'PAGE', pageNumber: 20, content: '甲'.repeat(50), metadata: { sectionCode: '9-2', textbookBlockKey: '9-2:block:intro', knowledgePointKeys: ['9-2:kp:intro'], contentRole: 'activity' } },
        { type: 'PAGE', pageNumber: 21, content: ['乙'.repeat(800) + '。', '丙'.repeat(800) + '。', '丁'.repeat(800) + '。'].join(' '), metadata: { sectionCode: '9-2', textbookBlockKey: '9-2:block:body', knowledgePointKeys: ['9-2:kp:body'], contentRole: 'explanation' } },
      ], pageCount: 21, parserVersion: 'reviewed-manifest', documentType: 'textbook',
      reviewedOutline: [{ chapterNo: 1, chapterLabel: '第一章', chapterTitle: '测试', pageStart: 20, pageEnd: 21, sourceText: '第一章 测试', confidence: 'high' as const, sections: [{ sectionNo: '2', sectionCode: '9-2', sectionTitle: '测试小节', pageNumber: 20 }] }],
    } }) },
    blockify: {
      blockify: ((value: any, options: any) => service.blockify(value, options)) as any,
      buildChunksFromBlocks: ((value: any, options: any) => service.buildChunksFromBlocks(value, options)) as any,
    },
    outline: { extractOutlineFromPages: () => [] },
    now: () => new Date('2026-10-08T00:00:00.000Z'),
  })
  const result = await compiler.compile({
    documentId: 2, documentKind: 'textbook',
    source: { filePath: '/staging/test.pdf', storageObjectRef: 'sha256/bb/' + 'b'.repeat(64), fileName: 'test.pdf', mediaType: 'application/pdf', sizeBytes: 1, sha256: 'b'.repeat(64) },
  })
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.deepEqual(result.candidate.chunks.map(chunk => ({
    textbookBlockKeys: chunk.metadata.textbookBlockKeys,
    knowledgePointKeys: chunk.metadata.knowledgePointKeys,
    contentRoles: chunk.metadata.contentRoles,
    pageStart: chunk.metadata.pageStart,
    pageEnd: chunk.metadata.pageEnd,
  })), [
    { textbookBlockKeys: ['9-2:block:intro', '9-2:block:body'], knowledgePointKeys: ['9-2:kp:intro', '9-2:kp:body'], contentRoles: ['activity', 'explanation'], pageStart: 20, pageEnd: 21 },
    { textbookBlockKeys: ['9-2:block:body'], knowledgePointKeys: ['9-2:kp:body'], contentRoles: ['explanation'], pageStart: 21, pageEnd: 21 },
    { textbookBlockKeys: ['9-2:block:body'], knowledgePointKeys: ['9-2:kp:body'], contentRoles: ['explanation'], pageStart: 21, pageEnd: 21 },
  ])
})
