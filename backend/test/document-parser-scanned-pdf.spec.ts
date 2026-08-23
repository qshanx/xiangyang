import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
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
