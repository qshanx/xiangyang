import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { KnowledgeAdminService } from '../src/knowledge-admin/knowledge-admin.service'
import { OutlineService } from '../src/outline/outline.service'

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

test('教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权', async () => {
  const calls: unknown[] = []
  const legacy = { id: 64, currentReadyVersionId: null, outlines: [{ chapterTitle: '旧资料' }] }
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ id: 11, documents: [{ ...versionedDocument(), outlines: [] }, legacy], instructions: [] }) },
    knowledgeDocumentVersion: { findFirst: async (query: any) => {
      assert.deepEqual(query.where, { id: 91, documentId: 63, status: 'ready' })
      return { id: 91, versionRef: 'document-version:63:2', outlines: [], artifactManifest: { structuredTextbook: {
        schemaVersion: 'xiangyang.structured-textbook-rag/v3', chapters: [{ chapterRef: 'chapter:1', title: '第一章 三角形', lessons: [{ lessonRef: 'lesson:1-2', title: '图形的全等', sectionCode: '1-2' }] }],
      } } }
    } },
    documentVersionContent: { findMany: async () => [{ pageNumber: 23, metadata: { lessonRef: 'lesson:1-2', sourcePages: [23, 24] } }] },
    documentOutlineVersion: { findMany: async () => [] }, documentVersionChunk: { findMany: async () => [] },
  }
  const service = new KnowledgeAdminService(prisma, {} as any, {} as any, {} as any, new OutlineService(prisma), {} as any,
  { authorizeDocument: async (...args: unknown[]) => { calls.push(args) } } as any)
  const result = await (service as any).findOne(11, 7, 'admin_super')
  assert.deepEqual(calls, [[63, 'user:7', 'admin_super']])
  assert.equal(result.documents[0].versionRef, 'document-version:63:2')
  assert.equal(result.documents[0].outlines[0].sections[0].pageNumber, 23)
  assert.equal(result.documents[1], legacy)
})

test('教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退', async () => {
  let versionReads = 0
  const prisma: any = {
    knowledgeBase: { findUnique: async () => ({ id: 11, documents: [{ ...versionedDocument(), outlines: [{ chapterTitle: 'stale' }] }], instructions: [] }) },
    knowledgeDocumentVersion: { findFirst: async () => { versionReads++; return null } },
  }
  const denied = new KnowledgeAdminService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any,
    { authorizeDocument: async () => { throw new Error('grant denied') } } as any)
  await assert.rejects((denied as any).findOne(11, 7, 'teacher'), /grant denied/)
  assert.equal(versionReads, 0)
  const broken = new KnowledgeAdminService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any,
    { authorizeDocument: async () => undefined } as any)
  await assert.rejects((broken as any).findOne(11, 7, 'admin_super'), /versioned_document_content_not_ready/)
})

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
