import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { KnowledgeAdminService } from '../src/knowledge-admin/knowledge-admin.service'

function versionedDocument() {
  return {
    id: 63,
    fileName: '七年级上册数学.pdf',
    fileType: 'pdf',
    chunkStatus: 2,
    totalChunks: 0,
    failureReason: null,
    currentReadyVersionId: 91,
  }
}

test('document preview reads current ready version blocks and never falls back to legacy blocks', async () => {
  let legacyRead = false
  let versionBlockQuery: any
  const prisma: any = {
    knowledgeDocument: { findUnique: async () => versionedDocument() },
    knowledgeDocumentVersion: { findFirst: async () => ({ id: 91, versionRef: 'document-version:63:2' }) },
    documentVersionBlock: { findMany: async (query: any) => {
      versionBlockQuery = query
      return [{
      blockIndex: 0, blockType: 'TEXTBOOK_SOURCE_BLOCK', content: '第 9 页教材原文', normalizedContent: '第 9 页教材原文',
      isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS',
      }]
    } },
    documentVersionChunk: { count: async () => 1 },
    documentBlock: { findMany: async () => { legacyRead = true; throw new Error('must not read legacy block') } },
  }
  const service = new KnowledgeAdminService(prisma, {} as any, { generatePreviewText: () => '版本化预览' } as any, {} as any, {} as any, {} as any)

  const result: any = await service.getDocumentContent(63)

  assert.equal(result.source, 'version_blocks')
  assert.equal(result.fileInfo.versionRef, 'document-version:63:2')
  assert.equal(result.totalChunks, 1)
  assert.equal(result.plainText, '第 9 页教材原文')
  assert.equal(versionBlockQuery.take, 5000)
  assert.equal(legacyRead, false)
})

test('document preview rejects a broken current version instead of exposing legacy content', async () => {
  let legacyRead = false
  const prisma: any = {
    knowledgeDocument: { findUnique: async () => versionedDocument() },
    knowledgeDocumentVersion: { findFirst: async () => null },
    documentBlock: { findMany: async () => { legacyRead = true; return [] } },
  }
  const service = new KnowledgeAdminService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any)

  await assert.rejects(service.getDocumentContent(63), (error: any) => error?.status === 409 && error?.message === 'versioned_document_content_not_ready')
  assert.equal(legacyRead, false)
})
