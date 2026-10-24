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
    knowledgeDocumentVersion: { findFirst: async () => ({ id: 91, versionRef: 'document-version:63:2', artifactManifest: { structuredTextbook: { schemaVersion: 'xiangyang.structured-textbook-rag/v3', revision: 'v18', figures: [{ figureRef: 'same-version-figure' }] } } }) },
    documentVersionBlock: { findMany: async (query: any) => {
      versionBlockQuery = query
      return [{
      blockRef: 'block:63:0', blockIndex: 0, blockType: 'TEXTBOOK_SOURCE_BLOCK', content: '第 9 页教材原文', normalizedContent: '第 9 页教材原文',
      isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: [], stats: {}, source: { sourcePageRefs: ['source-page:009'] },
      }]
    } },
    documentVersionContent: { findMany: async () => [{
      contentRef: 'content:63:source-page:009', contentType: 'TEXTBOOK_SOURCE_PAGE', pageNumber: 9, sheetName: null, rowIndex: null,
      title: '原书第 9 页', content: '第 9 页完整原书内容', charCount: 10, metadata: { sourceOnly: true, sourcePageRef: 'source-page:009' }, sortOrder: 0,
    }, {
      contentRef: 'content:63:question:1', contentType: 'TEXTBOOK_QUESTION_CARD', pageNumber: 9, sheetName: null, rowIndex: null,
      title: '原书题卡', content: '教材原题 JSON', charCount: 8, metadata: { questionRef: 'question:1', ragEligible: false }, sortOrder: 1,
    }] },
    documentVersionChunk: { count: async () => 1 },
    documentBlock: { findMany: async () => { legacyRead = true; throw new Error('must not read legacy block') } },
  }
  const service = new KnowledgeAdminService(
    prisma, {} as any, { generatePreviewText: () => '版本化预览' } as any, {} as any, {} as any, {} as any,
    { authorizeDocument: async () => undefined } as any,
  )

  const result: any = await service.getDocumentContent(63, undefined, 7, 'admin_super')

  assert.equal(result.source, 'version_blocks')
  assert.equal(result.fileInfo.versionRef, 'document-version:63:2')
  assert.equal(result.structuredTextbook.revision, 'v18')
  assert.equal(result.structuredTextbook.figures[0].figureRef, 'same-version-figure')
  assert.equal(result.totalChunks, 1)
    assert.equal(result.totalRows, 2)
  assert.equal(result.plainText, '[第9页]\n第 9 页完整原书内容')
  assert.equal(versionBlockQuery.take, 5000)
    assert.deepEqual(result.blocks[0].source, { sourcePageRefs: ['source-page:009'] })
    assert.equal(result.contents[0].contentRef, 'content:63:source-page:009')
    assert.equal(result.contents[1].metadata.questionRef, 'question:1')
  assert.equal(legacyRead, false)
})

test('versioned document content cannot be saved through the legacy editor', async () => {
  const prisma: any = {
    knowledgeDocument: { findUnique: async () => ({ ...versionedDocument(), knowledgeBaseId: 11 }) },
  }
  const service = new KnowledgeAdminService(
    prisma, {} as any, {} as any, {} as any, {} as any, {} as any,
    { authorizeDocument: async () => undefined } as any,
  )

  await assert.rejects(
    service.saveDocumentContent(63, '不应写入旧表'),
    (error: any) => error?.status === 409 && error?.message === 'versioned_document_content_immutable',
  )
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
