import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DocumentParserService } from '../src/document-parser/document-parser.service'
import { BlockifyService } from '../src/blockify/blockify.service'

async function parseThroughPublicDocumentEntry(body: string | string[]) {
  const directory = mkdtempSync(join(tmpdir(), 'numeric-public-parser-'))
  const source = join(directory, '教材数学.md')
  const contents: any[] = [], blocks: any[] = [], chunks: any[] = [], updates: any[] = []
  const prisma: any = {
    knowledgeDocument: {
      findUnique: async () => ({ id: 1, knowledgeBaseId: 2, filePath: source, fileName: '教材数学.md' }),
      update: async ({ data }: any) => { updates.push(data); return data },
    },
    documentOutline: { deleteMany: async () => ({ count: 0 }) },
    documentContent: { deleteMany: async () => ({ count: 0 }), createMany: async ({ data }: any) => { contents.push(...data); return { count: data.length } } },
    documentBlock: { deleteMany: async () => ({ count: 0 }), createMany: async ({ data }: any) => { blocks.push(...data); return { count: data.length } } },
    knowledgeChunk: { deleteMany: async () => ({ count: 0 }), create: async ({ data }: any) => { chunks.push(data); return data }, aggregate: async () => ({ _count: chunks.length }) },
    knowledgeBase: { update: async () => ({}) },
  }
  try {
    const lines = Array.isArray(body)
      ? ['# 数学数值保留练习', ...body.flatMap(paragraph => ['<!-- page 100 -->', '', paragraph, ''])]
      : ['# 数学数值保留练习', '本页记录题目里的实际数值，请按照原文逐项核对，不得猜测或删去。', '<!-- page 100 -->', body]
    writeFileSync(source, lines.join('\n'), 'utf8')
    const parser = new DocumentParserService(prisma, {} as any, new BlockifyService(prisma), { embedDocument: async () => {} } as any)
    await parser.parseDocument(1)
    assert.ok(updates.some(update => update.chunkStatus === 2), '公共解析入口正常完成')
    return { contents, blocks, chunks }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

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

for (const body of [
  '0.500', '0', '42', '-0.500', '0.500%', '2+3', '0.500+1.000=1.5', '1/2', '12-34', '12元',
  '123456789012345678901234567890', '1+2+3+4+5+6+7+8+9+10=55', '0.500 米', '长度为0.500米',
]) {
  test(`公共 parseDocument 保留独立数值段落：${body}`, async () => {
    const result = await parseThroughPublicDocumentEntry(body)
    assert.ok(result.contents.some(content => content.pageNumber === 100 && content.content === body), '完整清理后的存储内容保留原数值')
    assert.ok(result.blocks.some(block => block.source.pageNumber === 100 && block.content === body), '真实 Blockify 收到并保存原数值')
    if (['12元', '0.500 米', '长度为0.500米'].includes(body)) {
      assert.ok(result.chunks.some(chunk => chunk.content.includes(body)), '数值自身的中文上下文进入真实 Chunk')
    }
  })
}

test('公共 parseDocument 保留正文中的分数和范围，不按无标签页码删除', async () => {
  const body = '请核对下面的分数与取值范围。\n1/2\n12-34\n继续按题目原始数值计算。'
  const result = await parseThroughPublicDocumentEntry(body)
  assert.ok(result.contents.some(content => content.pageNumber === 100 && content.content === body))
  assert.ok(result.chunks.some(chunk => chunk.content.includes('1/2') && chunk.content.includes('12-34')), '实际 RAG chunk 保留带上下文的数学事实')
})

test('公共 parseDocument 仍移除有明确来源标签的元数据', async () => {
  const body = '请阅读本页正文并逐项核对算式。\n页码:1/100\n继续学习，不应把页码当作题目。'
  const result = await parseThroughPublicDocumentEntry(body)
  assert.ok(result.contents.some(content => content.pageNumber === 100 && content.content.includes('请阅读本页正文')))
  assert.ok(result.contents.every(content => !content.content.includes('页码:1/100')))
})

test('公共 parseDocument 同一页中文上下文中的独立数字段落进入真实 RAG Chunk', async () => {
  const values = ['0.500', '0', '42', '-0.500', '0.500%', '2+3', '1/2', '12-34', '123456789012345678901234567890', '1+2+3+4+5+6+7+8+9+10=55']
  const result = await parseThroughPublicDocumentEntry([
    '下面分别列出本题的数值、比例和计算式，请保持原文并按条件计算。'.repeat(8),
    ...values,
    '以上是同一页题目中的事实，不应因数字密度或段落长度而忽略。'.repeat(8),
  ])
  for (const value of values) {
    assert.ok(result.contents.some(content => content.pageNumber === 100 && content.content === value), `独立解析段落：${value}`)
    assert.ok(result.chunks.some(chunk => chunk.content.split(/\s+/).includes(value)), `真实 Chunk 数值：${value}`)
  }
})

test('公共 parseDocument 同一页题目里的数列和百分比不能被图表密度规则删去', async () => {
  const values = ['100 200 300 400 500', '10% 20% 30%', '1920 1930 1940']
  const result = await parseThroughPublicDocumentEntry([
    '本题给定如下数列、比例和年份，请按实际题面分析，不将其猜测为坐标轴。'.repeat(8),
    ...values,
    '继续按照原数列求解，保留每一个用于计算的数据。'.repeat(8),
  ])
  for (const value of values) {
    assert.ok(result.contents.some(content => content.pageNumber === 100 && content.content === value), `独立解析段落：${value}`)
    assert.ok(result.chunks.some(chunk => chunk.content.includes(value)), `真实 Chunk 数列：${value}`)
  }
})

test('公共 parseDocument 高数字密度段落自身有中文题面上下文时进入 Chunk', async () => {
  const body = `计算：${'1234567890'.repeat(40)}`
  const result = await parseThroughPublicDocumentEntry(body)
  assert.ok(result.contents.some(content => content.pageNumber === 100 && content.content === body))
  assert.ok(result.chunks.some(chunk => chunk.content.includes(body)))
})
