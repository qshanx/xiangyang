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
