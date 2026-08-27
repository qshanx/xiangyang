const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { hasExpectedOcrFileSignature, prepareUploadedImagePage } = require('../ocr-batch')

test('JPEG, PNG and WebP uploads become one numbered OCR page', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ocr-image-'))
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }))
  const upload = path.join(directory, 'multer-upload')
  fs.writeFileSync(upload, Buffer.from('image-bytes'))

  for (const [mimeType, extension] of [
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
  ]) {
    const outputDirectory = fs.mkdtempSync(path.join(directory, 'pages-'))
    const pages = prepareUploadedImagePage(upload, mimeType, outputDirectory)
    assert.deepEqual(pages, [path.join(outputDirectory, `page_1.${extension}`)])
    assert.deepEqual(fs.readFileSync(pages[0]), Buffer.from('image-bytes'))
  }
  assert.equal(prepareUploadedImagePage(upload, 'application/pdf', directory), null)
})

test('OCR upload MIME declarations must match the file signature', () => {
  assert.equal(hasExpectedOcrFileSignature(Buffer.from('%PDF-1.7'), 'application/pdf'), true)
  assert.equal(hasExpectedOcrFileSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'), true)
  assert.equal(hasExpectedOcrFileSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'), true)
  assert.equal(hasExpectedOcrFileSignature(Buffer.from('RIFF0000WEBP'), 'image/webp'), true)
  assert.equal(hasExpectedOcrFileSignature(Buffer.from('%PDF-1.7'), 'image/png'), false)
  assert.equal(hasExpectedOcrFileSignature(Buffer.from('not-an-image'), 'image/jpeg'), false)
})
