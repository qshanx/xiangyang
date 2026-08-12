import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { OcrService } from '../src/ocr/ocr.service'
import { splitOcrPages } from '../src/ocr/ocr-pages.util'

test('OCR completion stores the original PDF page count', async () => {
  const tempFile = path.join(os.tmpdir(), `ocr-pages-${process.pid}.pdf`)
  fs.writeFileSync(tempFile, 'pdf')
  let updatedData: any

  const prisma: any = {
    knowledgeDocument: {
      findUnique: async () => ({
        id: 1,
        knowledgeBaseId: 2,
        fileName: '【教材】测试.pdf',
        fileType: 'pdf',
        filePath: tempFile,
      }),
      update: async ({ data }: any) => { updatedData = data },
    },
    documentContent: { deleteMany: async () => undefined, createMany: async () => undefined },
    knowledgeChunk: { deleteMany: async () => undefined, createMany: async () => undefined },
    documentBlock: { deleteMany: async () => undefined, createMany: async () => undefined },
    documentOutline: { deleteMany: async () => undefined },
  }
  prisma.$transaction = async (callback: any) => callback(prisma)
  const blockify: any = {
    blockify: async () => [{ blockIndex: 0, content: '正文' }],
    saveBlocks: async () => undefined,
    buildChunksFromBlocks: () => [{
      content: '正文'.repeat(60),
      metadata: {},
      blockIdRange: { blockIndices: [0] },
    }],
  }
  const service = new OcrService(
    prisma,
    { extractOutlineFromPages: () => [] } as any,
    { embedDocument: async () => undefined } as any,
    blockify,
  )
  ;(service as any).callOcrService = async () => ({
    success: true,
    text: '--- 第 1 页 ---\n' + '正文'.repeat(60),
    pages: 7,
  })

  try {
    const result = await service.ocrDocument(1)
    assert.equal(result.success, true)
    assert.equal(updatedData.totalPages, 7)
  } finally {
    fs.rmSync(tempFile, { force: true })
  }
})

test('OCR cleaning preserves one, two and three digit physical-page markers', () => {
  const service = new OcrService({} as any, {} as any, {} as any, {} as any)
  const raw = [
    '--- 第 1 页 ---\n封面',
    '--- 第 10 页 ---\n第一单元',
    '--- 第 100 页 ---\n为中华之崛起而读书',
  ].join('\n\n')

  const cleaned = (service as any).cleanText(raw)
  assert.deepEqual(splitOcrPages(cleaned, 100).map(page => page.pageNumber), [1, 10, 100])
})
