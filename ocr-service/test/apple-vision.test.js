const test = require('node:test')
const assert = require('node:assert/strict')

test('文本层覆盖不足 95% 时必须进入 OCR，不得只保留后半册', () => {
  const { hasSufficientTextLayer } = require('../ocr-batch')
  assert.equal(hasSufficientTextLayer({ textPages: 111, pageCount: 210, totalText: 50000 }), false)
  assert.equal(hasSufficientTextLayer({ textPages: 115, pageCount: 122, totalText: 50000 }), false)
  assert.equal(hasSufficientTextLayer({ textPages: 116, pageCount: 122, totalText: 50000 }), true)
})

test('Apple Vision 输出按 PDF 物理页聚合并保留页标记', () => {
  const {
    aggregatePhysicalPages,
    normalizeAppleVisionPages,
  } = require('../ocr-batch')
  const pageImages = [
    '/tmp/page-3.jpg',
    '/tmp/page-1.jpg',
    '/tmp/page-2.jpg',
  ]
  const visionOutput = [
    { imagePath: '/tmp/page-2.jpg', text: '第二页' },
    { imagePath: '/tmp/page-3.jpg', text: '第三页' },
    { imagePath: '/tmp/page-1.jpg', text: '第一页' },
  ]

  const pages = normalizeAppleVisionPages(pageImages, visionOutput)

  assert.deepEqual(pages, [
    { pageNumber: 1, text: '第一页' },
    { pageNumber: 2, text: '第二页' },
    { pageNumber: 3, text: '第三页' },
  ])
  assert.equal(
    aggregatePhysicalPages(pages),
    '--- 第 1 页 ---\n第一页\n\n--- 第 2 页 ---\n第二页\n\n--- 第 3 页 ---\n第三页',
  )
})

test('macOS Apple Vision 失败时回退 Tesseract 并保留页序', async () => {
  const { recognizeWithPlatformFallback } = require('../ocr-batch')
  const calls = []

  const result = await recognizeWithPlatformFallback(
    ['/tmp/page-2.jpg', '/tmp/page-1.jpg'],
    {
      platform: 'darwin',
      recognizeAppleVision: async () => {
        calls.push('apple-vision')
        throw new Error('VISION_BATCH_FAILED')
      },
      recognizeTesseract: async (images) => {
        calls.push(`tesseract:${images.join(',')}`)
        return ['Tesseract 第一页', 'Tesseract 第二页']
      },
    },
  )

  assert.deepEqual(calls, [
    'apple-vision',
    'tesseract:/tmp/page-1.jpg,/tmp/page-2.jpg',
  ])
  assert.deepEqual(result, {
    source: 'tesseract',
    fallbackReason: 'VISION_BATCH_FAILED',
    pages: [
      { pageNumber: 1, text: 'Tesseract 第一页' },
      { pageNumber: 2, text: 'Tesseract 第二页' },
    ],
  })
})

test('Apple Vision 按批处理所有页且不受批内输出顺序影响', async () => {
  const { recognizeAppleVisionBatches } = require('../ocr-batch')
  const batches = []
  const pageImages = Array.from({ length: 5 }, (_, index) => `/tmp/page-${index + 1}.jpg`)

  const pages = await recognizeAppleVisionBatches(pageImages, {
    batchSize: 2,
    runBatch: async (batch) => {
      batches.push(batch)
      return [...batch].reverse().map(imagePath => ({
        imagePath,
        text: `Vision ${imagePath.match(/(\d+)\.jpg$/)[1]}`,
      }))
    },
  })

  assert.deepEqual(batches.map(batch => batch.length), [2, 2, 1])
  assert.deepEqual(pages.map(page => page.pageNumber), [1, 2, 3, 4, 5])
  assert.deepEqual(pages.map(page => page.text), [
    'Vision 1', 'Vision 2', 'Vision 3', 'Vision 4', 'Vision 5',
  ])
})

test('PDF 渲染结果缺页时拒绝继续 OCR，避免物理页错位', () => {
  const { validateRenderedPages } = require('../ocr-batch')

  assert.throws(
    () => validateRenderedPages(
      ['/tmp/page-1.jpg', '/tmp/page-3.jpg'],
      3,
    ),
    /RENDERED_PAGE_SET_INVALID:expected=3:actual=1,3/,
  )
})
