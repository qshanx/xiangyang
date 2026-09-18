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
