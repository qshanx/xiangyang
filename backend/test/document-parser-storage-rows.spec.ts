import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { DocumentParserService } from '../src/document-parser/document-parser.service'

test('bounds parsed-content rows without truncating Markdown text', () => {
  const parser = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
  const title = '标题'.repeat(400)
  const body = `${'正文。'.repeat(20_000)}\\x尾部残留`
  const rows = (parser as any).buildDocumentContentRows(9, 4, [{
    type: 'PARAGRAPH', sectionIndex: 7, pageNumber: 12, title, content: body,
  }])

  assert.ok(rows.length > 1)
  assert.ok(rows.every((row: any) => row.content.length <= 48_000))
  assert.equal(rows[0].title.length, 500)
  assert.ok(rows.every((row: any) => row.pageNumber === 12 && row.sectionIndex === 7))
  assert.equal(rows.map((row: any) => row.content).join('').replace(/\\\\x/g, '\\x'), body)
  assert.ok(rows.every((row: any) => row.charCount === row.content.length))
})
