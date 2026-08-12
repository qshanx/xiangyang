import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { splitOcrPages } from '../src/ocr/ocr-pages.util'

test('splitOcrPages preserves page numbers emitted by OCR service', () => {
  const pages = splitOcrPages('--- 第 1 页 ---\n第一页正文\n\n--- 第 2 页 ---\n第二页正文', 2)

  assert.deepEqual(pages, [
    { pageNumber: 1, content: '第一页正文' },
    { pageNumber: 2, content: '第二页正文' },
  ])
})

test('splitOcrPages keeps a usable fallback when legacy OCR has no markers', () => {
  assert.deepEqual(splitOcrPages('整本旧格式 OCR 文本', 9), [
    { pageNumber: undefined, content: '整本旧格式 OCR 文本' },
  ])
})
