import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common'
import { TestCenterService } from '../src/test-center/test-center.service'

const service = new TestCenterService({} as any, {} as any)
async function pdf(pageCount: number) {
  const document = await PDFDocument.create()
  for (let i = 0; i < pageCount; i++) document.addPage([320, 200]).drawText(`Question ${i + 1}: 12 + 3 = ?`)
  return Buffer.from(await document.save())
}
test('PDF conversion preserves every page until all PNG bytes have been read', async () => {
  for (const count of [1, 3]) {
    const pages = await service.pages(await pdf(count), 'application/pdf')
    assert.equal(pages.length, count)
    for (const page of pages) assert.equal(page.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  }
})
test('images bypass PDF conversion without changing the original bytes', async () => {
  const bytes = Buffer.from('image fixture')
  assert.deepEqual(await service.pages(bytes, 'image/png'), [bytes])
})
test('missing pdftoppm returns an actionable 503 instead of an internal error', async () => {
  const previous = process.env.PATH
  try {
    process.env.PATH = '/nonexistent-test-center-path'
    await assert.rejects(service.pages(await pdf(1), 'application/pdf'), (error: unknown) => {
      assert.ok(error instanceof ServiceUnavailableException)
      assert.match(error.message, /pdftoppm.*原始文件已保留/)
      return true
    })
  } finally { process.env.PATH = previous }
})
test('invalid PDF returns a recoverable input error', async () => {
  await assert.rejects(service.pages(Buffer.from('%PDF-invalid'), 'application/pdf'), BadRequestException)
})
