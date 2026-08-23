const test = require('node:test')
const assert = require('node:assert/strict')

test('多页 OCR 在一次请求中复用同一个识别引擎', async () => {
  let createCalls = 0
  let recognizeCalls = 0
  let terminateCalls = 0
  const worker = {
    async recognize(imagePath) {
      recognizeCalls += 1
      return { data: { text: `识别:${imagePath}` } }
    },
    async terminate() {
      terminateCalls += 1
    },
  }
  const createWorker = async () => {
    createCalls += 1
    return worker
  }

  const { recognizePageImages } = require('../ocr-batch')
  const texts = await recognizePageImages(['page-1.png', 'page-2.png', 'page-3.png'], {
    createWorker,
    timeoutMs: 1000,
  })

  assert.deepEqual(texts, ['识别:page-1.png', '识别:page-2.png', '识别:page-3.png'])
  assert.equal(createCalls, 1)
  assert.equal(recognizeCalls, 3)
  assert.equal(terminateCalls, 1)
})

test('Tesseract 任一物理页识别异常时拒绝返回不完整整本结果', async () => {
  let terminateCalls = 0
  const worker = {
    async recognize(imagePath) {
      if (imagePath.endsWith('2.jpg')) throw new Error('PAGE_BROKEN')
      return { data: { text: `识别:${imagePath}` } }
    },
    async terminate() {
      terminateCalls += 1
    },
  }

  const { recognizePageImages } = require('../ocr-batch')
  await assert.rejects(
    recognizePageImages(['page-1.jpg', 'page-2.jpg'], {
      createWorker: async () => worker,
      timeoutMs: 1000,
    }),
    /TESSERACT_PAGES_FAILED:2/,
  )
  assert.equal(terminateCalls, 1)
})
