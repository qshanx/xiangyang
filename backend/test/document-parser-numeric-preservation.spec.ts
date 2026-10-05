import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DocumentParserService } from '../src/document-parser/document-parser.service'

test('Markdown 没有置信度来源标记时逐字保留数量、答案与运算数字', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'numeric-preservation-'))
  const source = join(directory, 'sample.md')
  const body = [
    '0.500 米',
    '长度为0.500米',
    '答案是0.500，请核对',
    '1.250 kg',
    '0.500% 是百分比',
    '比例为0.500：1.000',
    '0.500+1.000=1.5',
    '0.500',
    '0.500 平均数',
    '正文0.500与正文',
  ]
  try {
    writeFileSync(source, ['# 1.000 测量结果', '<!-- page 100 -->', ...body].join('\n'), 'utf8')
    const parser = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
    const result = await (parser as any).parseMd(source)
    assert.equal(result.contents[0].title, '1.000 测量结果')
    assert.equal(result.contents[1].content, body.join('\n'))
    assert.equal(result.contents[1].pageNumber, 100)
    assert.equal(result.pageCount, 100)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
