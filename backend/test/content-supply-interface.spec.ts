import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { InMemoryContentSupply } from '../src/learning-core/content/adapters/in-memory-content-supply'
import { PrismaContentAccessAdapter } from '../src/learning-core/content/adapters/prisma-content-access'
import { PrismaContentSupplyAdapter } from '../src/learning-core/content/adapters/prisma-content-supply'
import { filterLegacyContentSources, toLegacyContentChunks, toLegacyContentSources } from '../src/learning-core/adapters/legacy/content-supply-compatibility'
import { SourceCitationService } from '../src/rag/source-citation.service'
import type { ChunkResult } from '../src/rag/retrieval.service'

test('a future Module resolves ready textbook material through stable content references', async () => {
  const supply = new InMemoryContentSupply([{
    requesterRef: 'student:8',
    result: {
      status: 'ready',
      contentRef: 'knowledge-base:46',
      retrievalMode: 'semantic',
      sources: [{
        sourceRef: 'chunk:11',
        contentRef: 'knowledge-base:46',
        contentTitle: '七年级下册地理',
        documentRef: 'document:382',
        revisionRef: 'sha256:book-hash',
        title: '七年级下册地理.pdf',
        mediaType: 'pdf',
        citationLabel: 'S1',
        pageStart: 13,
        pageEnd: 14,
        snippet: '南方地区的自然特征',
      }],
      excerpts: [{
        excerptRef: 'chunk:11',
        contentRef: 'knowledge-base:46',
        documentRef: 'document:382',
        title: '七年级下册地理.pdf',
        text: '南方地区气候湿热。',
        score: 0.91,
        pageStart: 13,
        pageEnd: 14,
      }],
    },
  }])

  const result = await supply.resolve({
    requesterRef: 'student:8',
    contentRef: 'knowledge-base:46',
    query: '南方地区有什么自然特征？',
  })

  assert.equal(result.status, 'ready')
  if (result.status !== 'ready') return
  assert.equal(result.contentRef, 'knowledge-base:46')
  assert.equal(result.sources[0].documentRef, 'document:382')
  assert.equal(result.sources[0].revisionRef, 'sha256:book-hash')
  assert.equal(result.excerpts[0].excerptRef, 'chunk:11')
  assert.equal('documentId' in result.sources[0], false)
  assert.equal('filePath' in result.sources[0], false)
})

test('content availability failures use stable typed results', async () => {
  const supply = new InMemoryContentSupply([{
    requesterRef: 'student:8',
    result: {
      status: 'not_ready',
      contentRef: 'knowledge-base:46',
      code: 'CONTENT_INDEX_NOT_READY',
    },
  }, {
    requesterRef: 'student:9',
    result: {
      status: 'failed',
      contentRef: 'knowledge-base:47',
      code: 'CONTENT_PROCESSING_FAILED',
    },
  }])

  const [notReady, failed, inaccessible] = await Promise.all([
    supply.resolve({ requesterRef: 'student:8', contentRef: 'knowledge-base:46', query: '问题' }),
    supply.resolve({ requesterRef: 'student:9', contentRef: 'knowledge-base:47', query: '问题' }),
    supply.resolve({ requesterRef: 'student:10', contentRef: 'knowledge-base:46', query: '问题' }),
  ])

  assert.deepEqual(notReady, {
    status: 'not_ready',
    contentRef: 'knowledge-base:46',
    code: 'CONTENT_INDEX_NOT_READY',
  })
  assert.deepEqual(failed, {
    status: 'failed',
    contentRef: 'knowledge-base:47',
    code: 'CONTENT_PROCESSING_FAILED',
  })
  assert.deepEqual(inaccessible, {
    status: 'not_accessible',
    contentRef: 'knowledge-base:46',
    code: 'CONTENT_ACCESS_DENIED',
  })
})

test('the Prisma Adapter hides authorization, readiness, retrieval and storage identities', async () => {
  const retrievalCalls: any[] = []
  const supply = new PrismaContentSupplyAdapter({
    store: {
      knowledgeBase: {
        findUnique: async () => ({ id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2 }),
      },
      knowledgeDocument: {
        findMany: async () => [{ id: 382 }],
      },
    } as any,
    canRead: async (requesterRef, contentId) => requesterRef === 'student:8' && contentId === 46,
    isReady: async () => true,
    retrieval: {
      requiresSemanticIndex: () => true,
      isDeterministicOutlineRequest: () => false,
      isDeterministicSectionLocationRequest: () => false,
      retrieve: async (...args: any[]) => {
        retrievalCalls.push(args)
        return [{
          chunkId: 11,
          documentId: 382,
          fileName: '七年级下册地理.pdf',
          content: '南方地区气候湿热。',
          score: 0.91,
          knowledgeBaseId: 46,
          pageStart: 13,
          pageEnd: 14,
        }]
      },
    } as any,
    citations: {
      resolve: async () => [{
        citationLabel: 'S1',
        knowledgeBaseId: 46,
        knowledgeBaseName: '七年级下册地理',
        documentId: 382,
        chunkId: 11,
        documentVersionId: 29,
        documentVersionRef: 'document-version:382:4',
        documentName: '七年级下册地理.pdf',
        fileType: 'pdf',
        fileHash: 'book-hash',
        pageStart: 13,
        pageEnd: 14,
        snippet: '南方地区气候湿热。',
      }],
    } as any,
  })

  const result = await supply.resolve({
    requesterRef: 'student:8',
    contentRef: 'knowledge-base:46',
    query: '南方地区有什么自然特征？',
    limit: 8,
  })

  assert.equal(result.status, 'ready')
  if (result.status !== 'ready') return
  assert.deepEqual(retrievalCalls, [[
    '南方地区有什么自然特征？',
    [46],
    8,
    [382],
  ]])
  assert.deepEqual(result.sources[0], {
    sourceRef: 'chunk:11',
    contentRef: 'knowledge-base:46',
    contentTitle: '七年级下册地理',
    documentRef: 'document:382',
    documentVersionId: 29,
    documentVersionRef: 'document-version:382:4',
    revisionRef: 'sha256:book-hash',
    title: '七年级下册地理.pdf',
    mediaType: 'pdf',
    citationLabel: 'S1',
    pageStart: 13,
    pageEnd: 14,
    snippet: '南方地区气候湿热。',
  })
  assert.equal(result.excerpts[0].excerptRef, 'chunk:11')
  assert.equal('knowledgeBaseId' in result, false)
})

test('a selected textbook retains the original page evidence across the V1/V2 content adapter', async () => {
  const fileHash = '8'.repeat(64)
  const chapter = 'Unit 3 Fresh Ideas'
  const chunk: ChunkResult = {
    chunkId: 15, documentId: 34, documentVersionId: 51, knowledgeBaseId: 7,
    fileName: 'synthetic.pdf', chapterPath: chapter, content: chapter, score: 0.76, pageStart: 6, pageEnd: 6,
  }
  const page: ChunkResult = {
    ...chunk, chunkId: -1001, retrievalKind: 'page_evidence', evidenceFileHash: fileHash,
    pageStart: 8, pageEnd: 8, content: 'Students play instruments after school.', score: 0,
  }
  const source = {
    citationLabel: 'S1', knowledgeBaseId: 7, knowledgeBaseName: '合成教材', documentId: 34, documentVersionId: 51,
    documentVersionRef: 'document-version:34:2', chunkId: 15, documentName: 'synthetic.pdf',
    fileType: 'pdf', fileHash, pageStart: 6, pageEnd: 6, snippet: chapter,
  }
  const pageSource = { ...source, citationLabel: 'S2', chunkId: 0, verifiedPdfPage: true as const,
    pageStart: 8, pageEnd: 8, snippet: page.content }
  const adapter = new PrismaContentSupplyAdapter({
    store: {
      knowledgeBase: { findUnique: async () => ({ id: 7, isActive: 1, parseStatus: 2, embeddingStatus: 2 }) },
      knowledgeDocument: { findMany: async () => [{ id: 34 }] },
    },
    canRead: async actor => actor === 'student:8', isReady: async () => true,
    retrieval: { retrieve: async () => [chunk, page] },
    citations: { resolve: async () => [source, pageSource] },
  })
  const result = await adapter.resolve({ requesterRef: 'student:8', contentRef: 'knowledge-base:7', query: 'Unit 3' })
  assert.equal(result.status, 'ready')
  if (result.status !== 'ready') return
  const chunks = toLegacyContentChunks(result)
  const sources = toLegacyContentSources(result)
  let blockSource: { sourcePages: number[]; contentRole?: string } = { sourcePages: [6] }
  const citationService = new SourceCitationService({
    documentVersionChunk: { findFirst: async ({ where }: any) => {
      assert.deepEqual(where, { id: 15, documentVersionId: 51,
        documentVersion: { documentId: 34, status: 'ready', sourceFileHash: fileHash, document: { knowledgeBaseId: 7 } } })
      return { blockIdRange: { blockIndices: [4] } }
    } },
    documentVersionBlock: { findMany: async () => [{ content: chapter, source: blockSource }] },
  } as any)
  const unit = await citationService.prepareUnitExamplePages(3, 7, chunks, sources)
  assert.deepEqual(unit.sources.map(s => [s.documentVersionId, s.pageStart, s.pageEnd]), [[51, 6, 6]])
  blockSource = { sourcePages: [6], contentRole: 'knowledge_point_ai_summary' }
  assert.deepEqual(await citationService.prepareUnitExamplePages(3, 7, chunks, sources), { chunks: [], sources: [] })
  assert.deepEqual(chunks, [chunk, { ...page, chunkId: 0 }])
  assert.deepEqual(sources, [source, pageSource])
  assert.deepEqual(filterLegacyContentSources([
    source, { ...source, documentVersionId: 50 }, { ...source, documentVersionId: undefined },
    pageSource, { ...pageSource, pageStart: 9, pageEnd: 9 }, { ...pageSource, fileHash: '9'.repeat(64) },
  ], chunks), [source, pageSource])
})

test('a selected chapter is verified inside ContentSupply and becomes one internal retrieval scope', async () => {
  const retrievalCalls: any[] = []
  const supply = new PrismaContentSupplyAdapter({
    store: {
      knowledgeBase: { findUnique: async () => ({ id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2 }) },
      knowledgeDocument: {
        findMany: async ({ where }: any) => where.id?.in?.includes(382) ? [{ id: 382 }] : [],
      },
      documentOutline: {
        findUnique: async () => ({
          id: 101,
          documentId: 382,
          chunkStartIndex: 12,
          chunkEndIndex: 27,
          pageStart: 41,
          pageEnd: 68,
          sections: [],
        }),
      },
      documentSection: { findUnique: async () => null },
    } as any,
    canRead: async () => true,
    isReady: async () => true,
    retrieval: {
      retrieve: async (...args: any[]) => {
        retrievalCalls.push(args)
        return []
      },
    } as any,
    citations: { resolve: async () => [] } as any,
  })

  assert.equal((await supply.resolve({
    requesterRef: 'student:8',
    contentRef: 'knowledge-base:46',
    query: '这一章主要讲什么？',
    scope: { documentRef: 'document:382', chapterRef: 'document-outline:101' },
  })).status, 'ready')
  assert.deepEqual(retrievalCalls, [[
    '这一章主要讲什么？',
    [46],
    8,
    [382],
    { documentId: 382, chunkStartIndex: 12, chunkEndIndex: 27, pageStart: 41, pageEnd: 68 },
  ]])
})

test('a chapter reference from another document is rejected before retrieval', async () => {
  let retrievalCalls = 0
  const supply = new PrismaContentSupplyAdapter({
    store: {
      knowledgeBase: { findUnique: async () => ({ id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2 }) },
      knowledgeDocument: { findMany: async () => [{ id: 382 }] },
      documentOutline: {
        findUnique: async () => ({
          id: 101,
          documentId: 999,
          chunkStartIndex: 1,
          chunkEndIndex: 2,
          pageStart: 1,
          pageEnd: 2,
          sections: [],
        }),
      },
      documentSection: { findUnique: async () => null },
    } as any,
    canRead: async () => true,
    isReady: async () => true,
    retrieval: { retrieve: async () => { retrievalCalls++ ; return [] } } as any,
    citations: { resolve: async () => [] } as any,
  })

  assert.deepEqual(await supply.resolve({
    requesterRef: 'student:8',
    contentRef: 'knowledge-base:46',
    query: '这一章主要讲什么？',
    scope: { documentRef: 'document:382', chapterRef: 'document-outline:101' },
  }), {
    status: 'failed',
    contentRef: 'knowledge-base:46',
    code: 'CONTENT_SCOPE_INVALID',
  })
  assert.equal(retrievalCalls, 0)
})

test('the public v1 Interface does not expose persistence, parser or vector implementation fields', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/content/public/v1/content-supply.interface.ts',
  ), 'utf8')

  for (const forbidden of [
    'Prisma',
    'filePath',
    'parseStatus',
    'embeddingStatus',
    'knowledgeBaseId',
    'documentId',
    'chunkId',
  ]) {
    assert.doesNotMatch(source, new RegExp(forbidden))
  }
})

test('the Prisma Adapter returns stable unavailable results before retrieval', async () => {
  let content = { id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2 }
  let canRead = false
  let ready = true
  let retrievalCalls = 0
  const supply = new PrismaContentSupplyAdapter({
    store: {
      knowledgeBase: { findUnique: async () => content },
      knowledgeDocument: {
        findMany: async ({ where }: any) => where.id?.in?.length === 0 ? [] : [{ id: 382 }],
      },
    } as any,
    canRead: async () => canRead,
    isReady: async () => ready,
    retrieval: {
      retrieve: async () => {
        retrievalCalls++
        return []
      },
    } as any,
    citations: { resolve: async () => [] } as any,
  })
  const request = {
    requesterRef: 'student:8',
    contentRef: 'knowledge-base:46',
    query: '语义问题',
  }

  assert.deepEqual(await supply.resolve(request), {
    status: 'not_accessible',
    contentRef: 'knowledge-base:46',
    code: 'CONTENT_ACCESS_DENIED',
  })

  canRead = true
  ready = false
  assert.deepEqual(await supply.resolve(request), {
    status: 'not_ready',
    contentRef: 'knowledge-base:46',
    code: 'CONTENT_INDEX_NOT_READY',
  })

  ready = true
  content = { ...content, embeddingStatus: 3 }
  assert.deepEqual(await supply.resolve(request), {
    status: 'failed',
    contentRef: 'knowledge-base:46',
    code: 'CONTENT_PROCESSING_FAILED',
  })

  content = { ...content, embeddingStatus: 2 }
  assert.deepEqual(await supply.resolve({
    ...request,
    sourceRefs: ['invalid-document-reference'],
  }), {
    status: 'ready',
    contentRef: 'knowledge-base:46',
    retrievalMode: 'semantic',
    sources: [],
    excerpts: [],
  })
  assert.equal(retrievalCalls, 0)
})

test('non-student actors cannot inherit student content access through a numeric ID collision', async () => {
  let retrievalCalls = 0
  let directPermissions: Array<{ knowledgeBaseId: number }> = []
  const access = new PrismaContentAccessAdapter({
    userRole: { findMany: async () => [] },
    knowledgeBase: { findMany: async () => [{ id: 46 }] },
    knowledgeBasePermission: { findMany: async () => directPermissions },
  })
  const supply = new PrismaContentSupplyAdapter({
    store: {
      knowledgeBase: {
        findUnique: async () => ({ id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2 }),
      },
      knowledgeDocument: { findMany: async () => [{ id: 382 }] },
    } as any,
    canRead: async (actorRef, contentId) => access.canAccess({
      actorRef,
      action: 'content.read',
      targetRef: `knowledge-base:${contentId}`,
    }),
    isReady: async () => true,
    retrieval: {
      retrieve: async () => {
        retrievalCalls++
        return []
      },
    } as any,
    citations: { resolve: async () => [] } as any,
  })

  for (const requesterRef of ['parent:8', 'teacher:8']) {
    directPermissions = []
    const callsBeforeDenial = retrievalCalls

    assert.deepEqual(await supply.resolve({
      requesterRef,
      contentRef: 'knowledge-base:46',
      query: '这一节讲了什么？',
    }), {
      status: 'not_accessible',
      contentRef: 'knowledge-base:46',
      code: 'CONTENT_ACCESS_DENIED',
    })
    assert.equal(retrievalCalls, callsBeforeDenial)

    directPermissions = [{ knowledgeBaseId: 46 }]
    assert.equal((await supply.resolve({
      requesterRef,
      contentRef: 'knowledge-base:46',
      query: '这一节讲了什么？',
    })).status, 'ready')
    assert.equal(retrievalCalls, callsBeforeDenial + 1)
  }

  directPermissions = []
  assert.equal((await supply.resolve({
    requesterRef: 'student:8',
    contentRef: 'knowledge-base:46',
    query: '这一节讲了什么？',
  })).status, 'ready')
  assert.equal(retrievalCalls, 3)
})

test('a student can read an active textbook without an assigned course', async () => {
  const access = new PrismaContentAccessAdapter({
    userRole: { findMany: async () => [] },
    knowledgeBase: { findMany: async () => [{ id: 46 }] },
    knowledgeBasePermission: { findMany: async () => [] },
  })

  assert.equal(await access.canAccess({
    actorRef: 'student:8',
    action: 'content.read',
    targetRef: 'knowledge-base:46',
  }), true)
})

test('admin content access requires an admin actor, a persisted admin role and active content', async () => {
  let userRoles: Array<{ roleId: number, role: { name: string } }> = []
  let contentActive = true
  let roleGrant = false
  let userGrant = false
  const access = new PrismaContentAccessAdapter({
    userRole: { findMany: async () => userRoles },
    knowledgeBase: {
      findMany: async () => contentActive ? [{ id: 46 }] : [],
    },
    knowledgeBasePermission: {
      findMany: async ({ where }: any) => (userGrant
        && where.OR.some((grant: any) => grant.grantType === 'user' && grant.grantId === 9))
        || (roleGrant
          && where.OR.some((grant: any) => grant.grantType === 'role'
            && grant.grantId.in.includes(27)))
        ? [{ knowledgeBaseId: 46 }]
        : [],
    },
  })
  const request = (actorRef: string) => access.canAccess({
    actorRef,
    action: 'content.read',
    targetRef: 'knowledge-base:46',
  })

  assert.equal(await request('admin:9'), false)
  userGrant = true
  assert.equal(await request('admin:9'), false)
  userGrant = false

  userRoles = [{ roleId: 1, role: { name: 'admin_regular' } }]
  assert.equal(await request('parent:9'), false)
  assert.equal(await request('teacher:9'), false)
  assert.equal(await request('admin:9'), true)

  contentActive = false
  assert.equal(await request('admin:9'), false)

  contentActive = true
  roleGrant = true
  userRoles = [{ roleId: 27, role: { name: 'guardian' } }]
  assert.equal(await request('parent:9'), true)
})
