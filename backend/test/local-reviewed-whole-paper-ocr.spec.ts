import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { LocalReviewedWholePaperOcr } from '../src/learning-core/adapters/ocr/local-reviewed-whole-paper-ocr'

const capability = {} as any
const assets = { readReviewedWholePaperIntakeOnce: async () => ({ mimeType: 'image/png', bytes: Buffer.from('paper') }) }
const response = (payload: unknown) => new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } })

test('local whole-paper OCR fails closed when the seam cannot prove every page', async () => {
  const ocr = new LocalReviewedWholePaperOcr(assets as any, async () => response({ success: true, text: '旧 OCR 单段文本' }) as any)
  assert.deepEqual(await ocr.recognize({ capability }), { status: 'failed' })
})

test('local whole-paper OCR retains an explicitly marked empty page', async () => {
  const ocr = new LocalReviewedWholePaperOcr(assets as any, async () => response({ success: true, text: '--- 第 1 页 ---\n\n--- 第 2 页 ---\n第二页内容' }) as any)
  assert.deepEqual(await ocr.recognize({ capability }), {
    status: 'completed', pageCount: 2,
    pages: [{ pageNumber: 1, text: '' }, { pageNumber: 2, text: '第二页内容' }],
  })
})
