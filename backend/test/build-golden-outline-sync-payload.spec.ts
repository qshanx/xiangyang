import * as assert from 'node:assert/strict'
import { test } from 'node:test'

const { buildPayload } = require('../scripts/build-golden-outline-sync-payload.js')

test('金标准同步包按物理页重绑辅助目录和书级根节点', () => {
  const fileHash = 'a'.repeat(64)
  const base: any = {
    schemaVersion: 1,
    exportType: 'TEXTBOOK_OUTLINE_AND_CHUNK_BINDINGS',
    books: [{
      document: { id: 450, fileHash, totalPages: 20 },
      outlines: [],
      chunks: [
        { id: 1, documentId: 450, chunkIndex: 0, contentHash: 'h1', binding: { pageStart: 10, pageEnd: 10 } },
        { id: 2, documentId: 450, chunkIndex: 1, contentHash: 'h2', binding: { pageStart: 15, pageEnd: 15 } },
        { id: 3, documentId: 450, chunkIndex: 2, contentHash: 'h3', binding: { pageStart: 18, pageEnd: 18 } },
      ],
    }],
  }
  const outline = [
    {
      chapterLabel: '第八章', chapterTitle: '整式的乘除', pageStart: 10, pageEnd: 17,
      sections: [
        { sectionNo: '1', sectionTitle: '幂的乘除', sectionCode: '8-1', pageNumber: 10 },
        { sectionNo: '回顾', sectionTitle: '回顾与思考', sectionCode: '8-2', pageNumber: 15 },
      ],
    },
    { chapterLabel: '总复习题', chapterTitle: '', pageStart: 18, pageEnd: 20, sections: [] },
  ]
  const crypto = require('node:crypto')
  const golden = {
    results: [{
      documentId: 450,
      status: 'GOLDEN_READY',
      fileHash,
      totalPages: 20,
      outline,
      goldenOutlineHash: crypto.createHash('sha256').update(JSON.stringify(outline)).digest('hex'),
    }],
  }

  const payload = buildPayload(base, golden, 450)

  assert.equal(payload.books.length, 1)
  assert.deepEqual(payload.books[0].outlines.map((item: any) => item.chapterLabel), ['第八章', '总复习题'])
  assert.equal(payload.books[0].chunks[1].binding.sectionCode, '8-2')
  assert.equal(payload.books[0].chunks[1].binding.sectionPath, '第八章 整式的乘除 / 回顾 回顾与思考')
  assert.equal(payload.books[0].chunks[2].binding.chapterPath, '总复习题')
  assert.equal(payload.books[0].chunks[2].binding.sectionCode, 'R2')
})
