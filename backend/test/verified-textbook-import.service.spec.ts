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
