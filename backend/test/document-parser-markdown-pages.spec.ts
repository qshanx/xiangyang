import * as assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DocumentParserService } from '../src/document-parser/document-parser.service'

test('keeps physical Markdown page markers on headings and body chunks', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'xiangyang-md-pages-'))
  const source = join(directory, 'book.md')
  await writeFile(source, [
    '## 第 5 页',
    '# 第一单元 山水',
    '正文第一段。',
    '## 第 6 页',
    '第二页正文。',
  ].join('\n'), 'utf8')
  try {
    const parser = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
    const result = await (parser as any).parseMd(source)
    assert.equal(result.pageCount, 6)
    assert.deepEqual(result.contents.map((item: any) => ({ type: item.type, title: item.title, pageNumber: item.pageNumber, content: item.content })), [
      { type: 'SECTION', title: '第一单元 山水', pageNumber: 5, content: '第一单元 山水' },
      { type: 'PARAGRAPH', title: undefined, pageNumber: 5, content: '正文第一段。' },
      { type: 'PARAGRAPH', title: undefined, pageNumber: 6, content: '第二页正文。' },
    ])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('keeps MinerU HTML-comment page markers as physical page metadata', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'xiangyang-md-comment-pages-'))
  const source = join(directory, 'book.md')
  await writeFile(source, [
    '<!-- page 1 -->',
    '# 第一单元 山水',
    '正文第一段。',
    '<!-- page 2 -->',
    '第二页正文。',
  ].join('\n'), 'utf8')
  try {
    const parser = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
    const result = await (parser as any).parseMd(source)
    assert.equal(result.pageCount, 2)
    assert.deepEqual(result.contents.map((item: any) => ({ type: item.type, pageNumber: item.pageNumber, content: item.content })), [
      { type: 'SECTION', pageNumber: 1, content: '第一单元 山水' },
      { type: 'PARAGRAPH', pageNumber: 1, content: '正文第一段。' },
      { type: 'PARAGRAPH', pageNumber: 2, content: '第二页正文。' },
    ])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('cleans invalid UTF-16 and bounds headings for document-content storage', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'xiangyang-md-storage-safe-'))
  const source = join(directory, 'book.md')
  const longTitle = `# ${'标题'.repeat(300)}`
  await writeFile(source, [
    longTitle,
    '正文内容。',
  ].join('\n'), 'utf8')
  try {
    const parser = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
    const result = await (parser as any).parseMd(source)
    ;(parser as any).cleanParseResult(result, 'textbook')
    const section = result.contents[0]
    assert.equal(section.title.length, 500)
    const cleaned = (parser as any).cleanLine(`正文${String.fromCharCode(0xD800)}内容。`)
    assert.equal(cleaned.includes(String.fromCharCode(0xD800)), false)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
