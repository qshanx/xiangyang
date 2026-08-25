import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'

function createHarness(initial: { fileType: string; totalChunks: number; qualityStatus: number | null }) {
  const document: any = {
    id: 9,
    knowledgeBaseId: 3,
    fileType: initial.fileType,
    chunkStatus: initial.totalChunks > 0 ? 2 : 3,
    totalChunks: initial.totalChunks,
    qualityStatus: initial.qualityStatus,
    failureReason: initial.totalChunks > 0 ? null : 'NO_TEXT_EXTRACTED',
  }
  const calls: string[] = []
  const updates: any[] = []
  const parser = {
    parseDocument: async () => {
      calls.push('parser')
    },
  }
  const ocr = {
    ocrDocument: async () => {
      calls.push('ocr')
      document.chunkStatus = 2
      document.totalChunks = 12
      document.qualityStatus = 2
      document.failureReason = null
      return { success: true, pagesProcessed: 4, textLength: 2400, chunksCreated: 12 }
    },
  }
  const prisma = {
    knowledgeDocument: { findUnique: async () => ({ ...document }) },
    knowledgeChunk: { aggregate: async () => ({ _count: document.totalChunks }) },
    knowledgeBase: { update: async (input: any) => { updates.push(input) } },
  }
  return { service: new DocumentImportService(prisma as any, parser as any, ocr as any), calls, updates, document }
}

test('automatic document import retries a poor PDF extraction with OCR and then syncs the KB', async () => {
  const harness = createHarness({ fileType: 'pdf', totalChunks: 0, qualityStatus: 3 })

  const result = await harness.service.run(9, 'automatic')

  assert.deepEqual(harness.calls, ['parser', 'ocr'])
  assert.equal(result.processedBy, 'parser_then_ocr')
  assert.equal(result.totalChunks, 12)
  assert.equal(result.pagesProcessed, 4)
  assert.deepEqual(harness.updates, [{
    where: { id: 3 },
    data: { totalChunks: 12, parseStatus: 2 },
  }])
})

test('standard document import does not trigger OCR and concurrent requests share one run', async () => {
  const harness = createHarness({ fileType: 'pdf', totalChunks: 5, qualityStatus: 1 })

  const first = harness.service.run(9, 'standard')
  const second = harness.service.run(9, 'automatic')
  assert.equal(first, second)
  const result = await first

  assert.deepEqual(harness.calls, ['parser'])
  assert.equal(result.processedBy, 'parser')
  assert.equal(result.ocrAttempted, false)
})

test('Knowledge Administration enters parser and OCR only through the import lifecycle', () => {
  const source = readFileSync(join(process.cwd(), 'src/knowledge-admin/knowledge-admin.service.ts'), 'utf8')

  assert.match(source, /documentImport\.runInBackground\(/)
  assert.match(source, /documentImport\.run\(doc\.id, 'automatic'\)/)
  assert.match(source, /documentImport\.run\(docId, 'ocr'\)/)
  assert.doesNotMatch(source, /this\.parser\.parseDocument\(/)
  assert.doesNotMatch(source, /this\.ocrService\./)
})
