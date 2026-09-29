import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanOcrConfidenceMarkers, cleanOcrConfidenceLine } from '../src/document-parser/ocr-confidence-cleaner'
import { DocumentParserService } from '../src/document-parser/document-parser.service'

test('行首置信度标记被删除：0.500 平均数 → 平均数', () => {
  assert.equal(cleanOcrConfidenceMarkers('0.500 平均数'), '平均数')
})

test('行首置信度标记删除章号前缀：1.000 第三章 → 第三章', () => {
  assert.equal(cleanOcrConfidenceMarkers('1.000 第三章'), '第三章')
})

test('普通小数不被动：0.3 米 / 1.5 倍 / 3.14 保持原样', () => {
  assert.equal(cleanOcrConfidenceMarkers('0.3 米'), '0.3 米')
  assert.equal(cleanOcrConfidenceMarkers('1.5 倍'), '1.5 倍')
  assert.equal(cleanOcrConfidenceMarkers('3.14'), '3.14')
})

test('算式中的置信度形态数字保留：0.500+1.000=1.5 不变', () => {
  assert.equal(cleanOcrConfidenceMarkers('0.500+1.000=1.5'), '0.500+1.000=1.5')
})

test('行内置信度标记：前后都是中文时删除，前后是空白/运算符时保留', () => {
  assert.equal(cleanOcrConfidenceLine('正文0.500与正文'), '正文与正文')
  assert.equal(cleanOcrConfidenceLine('正文 0.500 与正文'), '正文 0.500 与正文')
  assert.equal(cleanOcrConfidenceLine('答案是0.500，请核对'), '答案是，请核对')
})

test('多位小数不误删：0.5001 与 10.500 保持原样', () => {
  assert.equal(cleanOcrConfidenceLine('0.5001 是四位小数'), '0.5001 是四位小数')
  assert.equal(cleanOcrConfidenceLine('10.500 是价格'), '10.500 是价格')
})

test('多行文本逐行清洗且保留行结构', () => {
  assert.equal(
    cleanOcrConfidenceMarkers('第一章 概述\n0.500 平均数\n这行没有标记\n1.000 第三章'),
    '第一章 概述\n平均数\n这行没有标记\n第三章',
  )
})

test('parseMd 在解析 md 时清洗 OCR 置信度标记（标题与正文都生效）', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ocr-clean-'))
  const filePath = join(dir, 'sample.md')
  try {
    writeFileSync(filePath, [
      '0.500 第三章 数据分析',
      '<!-- page 100 -->',
      '0.500 平均数与方差',
      '正文里出现0.500粘在文字中间的情况',
      '0.3 米不应被清洗',
    ].join('\n'), 'utf8')
    const service = new DocumentParserService({} as any, {} as any, {} as any, {} as any)
    const result = await (service as any).parseMd(filePath)
    const contents = (result.contents as Array<{ title?: string; content: string }>)
      .map(item => `${item.title || ''}|${item.content}`)
      .join('\n')

    // parseMd 标题分支自身会压缩空白，故用 \s* 匹配
    assert.match(contents, /第三章\s*数据分析/)
    assert.doesNotMatch(contents, /0\.500 第三章/)
    assert.match(contents, /平均数与方差/)
    assert.doesNotMatch(contents, /0\.500 平均数/)
    assert.match(contents, /正文里出现粘在文字中间的情况/)
    assert.match(contents, /0\.3 米不应被清洗/)
    // 页标记被转为 pageNumber 元数据而非保留在正文
    assert.equal(result.pageCount, 100)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
