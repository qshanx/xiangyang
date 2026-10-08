import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { BlockifyService } from '../src/blockify/blockify.service'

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
