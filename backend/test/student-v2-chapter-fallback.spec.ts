import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentV2Service } from '../src/student-v2/student-v2.service'

test('falls back to ordinary retrieval when a legacy textbook has no detectable chapter map', async () => {
  const service = Object.create(StudentV2Service.prototype) as any
  service.buildChapterRangeMap = async () => new Map()
  const result = await service.queryChapterContent(
    1,
    1,
    { content: '第一单元 邓稼先' },
    { isChapter: true, chapterName: '第一单元', chapterNum: '一', isDirectory: false },
    { name: '测试教材', totalChunks: 10 },
    [403],
  )
  assert.equal(result, null)
})

test('does not deny a unit query from an unrelated chapter-only map', async () => {
  const service = Object.create(StudentV2Service.prototype) as any
  service.buildChapterRangeMap = async () => new Map([
    ['第一章', { startChunk: 0, endChunk: 4, sections: [] }],
    ['第二章', { startChunk: 5, endChunk: 9, sections: [] }],
  ])
  const result = await service.queryChapterContent(
    1,
    1,
    { content: '第四单元有什么内容' },
    { isChapter: true, chapterName: '第四单元', chapterNum: '四', isDirectory: false },
    { name: '测试教材', totalChunks: 10 },
    [410],
  )
  assert.equal(result, null)
})
