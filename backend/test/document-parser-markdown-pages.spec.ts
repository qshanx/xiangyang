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
    assert.deepEqual(result.contents.map((item: any) => ({ type: item.type, title: item.title, pageNumber: item.pageNumber, content: item.content })), [
      { type: 'SECTION', title: '第一单元 山水', pageNumber: 5, content: '第一单元 山水' },
      { type: 'PARAGRAPH', title: undefined, pageNumber: 5, content: '正文第一段。' },
      { type: 'PARAGRAPH', title: undefined, pageNumber: 6, content: '第二页正文。' },
    ])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
