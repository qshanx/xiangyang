import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { isPdfTextItemInPageBody, orderPdfTextItemsForReading } from '../src/document-parser/document-parser.service'

test('PDF 图文混排页按页面坐标而不是绘制顺序组织正文', () => {
  const items = [
    { str: '插图说明', transform: [10, 0, 0, 200, 90, 217], height: 10 },
    { str: '照充足，太阳辐射强烈', transform: [12, 0, 0, 12, 197, 679], height: 12 },
    { str: '藏高原有“一年无四季”', transform: [12, 0, 0, 12, 197, 658], height: 12 },
  ]

  assert.deepEqual(
    orderPdfTextItemsForReading(items).map(item => item.str),
    ['照充足，太阳辐射强烈', '藏高原有“一年无四季”', '插图说明'],
  )
})

test('PDF 同一行的拆分文字按横坐标拼接', () => {
  const items = [
    { str: '强烈', transform: [12, 0, 0, 12, 260, 679], height: 12 },
    { str: '照充足，太阳辐射', transform: [12, 0, 0, 12, 197, 679], height: 12 },
  ]

  assert.equal(
    orderPdfTextItemsForReading(items).map(item => item.str).join(''),
    '照充足，太阳辐射强烈',
  )
})

test('PDF 页脚不插入跨页续写正文', () => {
  assert.equal(isPdfTextItemInPageBody({ str: '第一节 自然特征与农业 95', transform: [9, 0, 0, 9, 348, 55] }, 754), false)
  assert.equal(isPdfTextItemInPageBody({ str: '照充足，太阳辐射强烈', transform: [12, 0, 0, 12, 197, 679] }, 754), true)
})
