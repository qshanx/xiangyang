import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeReviewedWholePaperOcrPages } from '../src/learning-core/implementation/reviewed-whole-paper-ocr-port'

test('整卷 OCR 仅接受可证明连续的完整 pages，并保留空页', () => {
  const pages = normalizeReviewedWholePaperOcrPages({
    status: 'completed', pageCount: 2,
    pages: [{ pageNumber: 2, text: '第二页' }, { pageNumber: 1, text: '' }],
  })
  assert.deepEqual(pages, [{ pageNumber: 1, text: '' }, { pageNumber: 2, text: '第二页' }])
})

test('整卷 OCR 缺页、重复页或未声明总页数时不产生可完成的 pages', () => {
  assert.equal(normalizeReviewedWholePaperOcrPages({
    status: 'completed', pageCount: 2, pages: [{ pageNumber: 2, text: '缺第一页' }],
  }), undefined)
  assert.equal(normalizeReviewedWholePaperOcrPages({
    status: 'completed', pageCount: 2, pages: [{ pageNumber: 1, text: '第一页' }, { pageNumber: 1, text: '重复' }],
  }), undefined)
  assert.equal(normalizeReviewedWholePaperOcrPages({ status: 'failed' }), undefined)
})
