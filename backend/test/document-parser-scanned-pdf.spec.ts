import 'reflect-metadata'
import { test, type TestContext } from 'node:test'
import * as assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { PDFDocument } from 'pdf-lib'
import sharp = require('sharp')
import { DocumentParserService } from '../src/document-parser/document-parser.service'

test('treats a PDF with text only in its final pages as incomplete scanning', () => {
  const service = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
  const contents = Array.from({ length: 135 }, (_, index) => ({
    type: 'PAGE' as const,
    pageNumber: index + 1,
    content: index >= 99 ? '正文'.repeat(300) : '',
  }))
  const result = {
    fullText: contents.map(page => page.content).join('\n'),
    contents,
    pageCount: 135,
    formatInfo: { parserVersion: 'pdfjs-dist' },
  }

  assert.equal((service as any).isScannedPdf(result), true)
})

const firstText = 'The first physical page contains directions for comparing the lengths of three sides.'
const scannedText = 'The scanned triangle has three sides.'
const lastText = 'The final physical page explains how to check the answer.'

async function mixedPdf(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'coach-pdf-physical-pages-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const pdf = await PDFDocument.create()
  const first = pdf.addPage([320, 220])
  first.drawText(firstText, { x: 10, y: 140, size: 7 })
  pdf.addPage([320, 220])
  const scan = pdf.addPage([320, 220])
  const scanBytes = await sharp(Buffer.from(`<svg width="500" height="100"><text x="5" y="60" font-size="22">${scannedText}</text></svg>`)).png().toBuffer()
  scan.drawImage(await pdf.embedPng(scanBytes), { x: 10, y: 100, width: 300, height: 60 })
  pdf.addPage([320, 220]).drawText('x = 3', { x: 10, y: 140 })
  pdf.addPage([320, 220]).drawText(lastText, { x: 10, y: 140, size: 7 })
  const file = join(dir, 'mixed.pdf')
  await writeFile(file, await pdf.save({ useObjectStreams: false }))
  return file
}

function stubPageOcr(t: TestContext, reply: object) {
  const url = 'http://127.0.0.1:39101/ocr'
  const previous = process.env.OCR_SERVICE_URL
  process.env.OCR_SERVICE_URL = url
  t.after(() => {
    if (previous === undefined) delete process.env.OCR_SERVICE_URL
    else process.env.OCR_SERVICE_URL = previous
  })
  const images: Array<{ type: string; bytes: Buffer }> = []
  t.mock.method(globalThis, 'fetch', async (target: string, init: RequestInit) => {
    assert.equal(String(target), url)
    assert.equal(init.redirect, 'error')
    const file = (init.body as FormData).get('file') as Blob
    images.push({ type: file.type, bytes: Buffer.from(await file.arrayBuffer()) })
    return Response.json(reply)
  })
  return images
}

for (const parser of ['pdfjs-dist', 'pdf-parse']) {
  test(`${parser} preserves the blank, short and final physical pages and sends only the scanned page to OCR`, async t => {
    const service = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
    const file = await mixedPdf(t)
    if (parser === 'pdf-parse') t.mock.method(service as any, 'parsePdfWithPdfjs', async () => null)
    const transmitted = stubPageOcr(t, { success: true, pages: 1, text: '--- 第 1 页 ---\n' + scannedText })

    const result = await service.parseArtifactCandidate(file, 'mixed.pdf')
    assert.equal(result.kind, 'parsed')
    if (result.kind !== 'parsed') return
    assert.equal(result.candidate.pageCount, 5)
    assert.deepEqual(result.candidate.contents.map(p => [p.pageNumber, p.content]), [
      [1, firstText], [2, ''], [3, scannedText], [4, 'x = 3'], [5, lastText],
    ])
    assert.deepEqual(result.candidate.contents.map(p => p.metadata?.pdfTextStatus),
      ['text_layer', 'blank', 'ocr', 'text_layer', 'text_layer'])
    const rows = (service as any).buildDocumentContentRows(1, 2, result.candidate.contents)
    assert.deepEqual(rows.map(row => row.pageNumber), [1, 2, 3, 4, 5])
    assert.equal(rows[1].charCount, 0)
    assert.equal(transmitted.length, 1)
    assert.equal(transmitted[0].type, 'image/png')
    const expectedScan = await promisify(execFile)('pdftoppm', ['-f', '3', '-l', '3', '-scale-to', '1800', '-singlefile', '-png', file], { encoding: 'buffer' })
    assert.ok(transmitted[0].bytes.equals(expectedScan.stdout))
  })
}

test('an unsuccessful page OCR keeps its physical number and refuses the incomplete candidate', async t => {
  const file = await mixedPdf(t)
  const service = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
  const images = stubPageOcr(t, { success: false, pages: 0, text: '' })
  const result = await service.parsePdf(file)
  assert.deepEqual(result.pdfPageFailures, [{ pageNumber: 3, reason: 'PDF_PAGE_OCR_FAILED' }])
  assert.equal(result.contents[2].content, '')
  assert.equal(result.contents[4].content, lastText)
  assert.deepEqual(await service.parseArtifactCandidate(file, 'mixed.pdf'), { kind: 'failed', failureCode: 'PDF_PAGE_OCR_FAILED:3' })
  assert.ok(images.length === 2 && images.every(file => file.type === 'image/png'))
})

test('missing OCR configuration leaves only the scanned page pending and makes no request', async t => {
  const file = await mixedPdf(t)
  const images = stubPageOcr(t, {})
  delete process.env.OCR_SERVICE_URL
  const service = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
  const result = await service.parsePdf(file)
  assert.deepEqual(result.pdfPageFailures, [{ pageNumber: 3, reason: 'PDF_PAGE_OCR_UNAVAILABLE' }])
  assert.deepEqual(result.contents.map(page => page.metadata.pdfTextStatus),
    ['text_layer', 'blank', 'unprocessed', 'text_layer', 'text_layer'])
  assert.equal(result.contents[2].metadata.pdfOcrAttempted, false)
  assert.equal(images.length, 0)
})

test('the PDF fallback refuses to assign pages when a physical page callback is missing', async t => {
  const file = await mixedPdf(t)
  const service = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
  t.mock.method(service as any, 'parsePdfWithPdfjs', async () => null)
  const readPage = (service as any).readPdfTextPage.bind(service)
  t.mock.method(service as any, 'readPdfTextPage', async (page, parser) => {
    if (page.pageNumber === 2) throw new Error('missing fallback page')
    return readPage(page, parser)
  })
  const images = stubPageOcr(t, {})
  assert.deepEqual(await service.parseArtifactCandidate(file, 'mixed.pdf'), { kind: 'failed', failureCode: 'PDF_PAGE_BOUNDARIES_UNAVAILABLE' })
  assert.equal(images.length, 0)
})

test('legacy PDF processing reports actual OCR attempts separately from successfully recognised pages', async t => {
  const filePath = await mixedPdf(t)
  const images = stubPageOcr(t, { success: false, pages: 0, text: '' })
  const updates: any[] = []
  const prisma = { knowledgeDocument: {
    findUnique: async () => ({ id: 1, filePath, fileName: 'mixed.pdf' }),
    update: async ({ data }) => updates.push(data),
  } }
  const service = new DocumentParserService(prisma as any, {} as any, {} as any, {} as any)
  t.mock.method(service as any, 'clearDocumentParseArtifacts', async () => undefined)
  assert.deepEqual(await service.parseDocument(1), { pdfPages: { total: 5, processed: 4, ocrPages: 1, ocrSucceeded: 0, unavailablePages: 1 } })
  assert.equal(updates.at(-1).failureReason, 'PDF_PAGE_OCR_FAILED:3')
  assert.equal(images.length, 1)
})
