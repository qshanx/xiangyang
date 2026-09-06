import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { BadRequestException } from '@nestjs/common'
import { VerifiedTextbookImportService } from '../src/knowledge-admin/verified-textbook-import.service'

const source = { sha256: 'a'.repeat(64), pageCount: 2, grade: 7 as const, subject: 'math' as const, volume: 'upper' as const }
const pages = [{ pageNumber: 1, text: '第一章' }, { pageNumber: 2, text: '第一节' }]

function approved(review: unknown) {
  return { schemaVersion: 1, source, review, pages }
}

test('verified textbook import requires every physical page to be reviewed', () => {
  const service = new VerifiedTextbookImportService()
  assert.throws(() => (service as any).normalizeManifest(approved({ status: 'approved', checkedPageNumbers: [1], failedPageNumbers: [] })), BadRequestException)
})

test('verified textbook import rejects a failed physical page', () => {
  const service = new VerifiedTextbookImportService()
  assert.throws(() => (service as any).normalizeManifest(approved({ status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [2] })), BadRequestException)
})

test('grade 3 math textbook requires a reviewed outline and preserves it for compilation', () => {
  const service = new VerifiedTextbookImportService()
  const grade3Source = { ...source, grade: 3 as const }
  const outline = [{
    chapterNo: 1, chapterLabel: '第一单元', chapterTitle: '观察物体', pageStart: 1, pageEnd: 2, confidence: 'high' as const,
    sections: [{ sectionNo: '1.1', sectionTitle: '观察物体', pageNumber: 1 }],
  }]
  const manifest = { schemaVersion: 1, source: grade3Source, review: { status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [] }, pages, outline }

  assert.deepEqual((service as any).normalizeManifest(manifest).outline, outline)
  assert.throws(() => (service as any).normalizeManifest({ ...manifest, outline: undefined }), BadRequestException)
})

test('candidate textbook accepts a pending manifest only in candidate mode', () => {
  const service = new VerifiedTextbookImportService()
  assert.doesNotThrow(() => (service as any).normalizeManifest(approved({ status: 'pending', checkedPageNumbers: [], failedPageNumbers: [] }), true))
  assert.throws(() => (service as any).normalizeManifest(approved({ status: 'pending', checkedPageNumbers: [], failedPageNumbers: [] })), BadRequestException)
})

test('candidate textbook rejects an active knowledge base before reading files', async () => {
  const service = new VerifiedTextbookImportService({} as any, { knowledgeBase: { findUnique: async () => ({ isActive: 1 }) } } as any)
  await assert.rejects(service.importCandidate({ knowledgeBaseId: 3, actorId: 7, source: { originalname: 'textbook.pdf' } as Express.Multer.File, manifest: { originalname: 'manifest.json', size: 1 } as Express.Multer.File }), BadRequestException)
})
