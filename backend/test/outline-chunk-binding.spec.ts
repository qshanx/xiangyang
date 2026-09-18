import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  OutlineEntry,
  OutlineService,
  OutlineValidationError,
} from '../src/outline/outline.service'

const DOCUMENT_ID = 42
const FILE_HASH = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

function candidateOutline(): OutlineEntry[] {
  return [
    {
      chapterNo: 101,
      chapterLabel: '第一单元',
      chapterTitle: '',
      pageStart: 2,
      pageEnd: 7,
      sourceText: '第一单元 3* 春 写作 名著导读',
      confidence: 'high',
      sections: [
        { sectionNo: '3*', sectionTitle: '春', pageNumber: 3 },
        { sectionNo: '写作', sectionTitle: '热爱生活，热爱写作', pageNumber: 5 },
        { sectionNo: '名著导读', sectionTitle: '朝花夕拾', pageNumber: 6 },
      ],
    },
    {
      chapterNo: 102,
      chapterLabel: '第二单元',
      chapterTitle: '',
      pageStart: 8,
      pageEnd: 12,
      sourceText: '第二单元 5 秋天的怀念 6 散步',
      confidence: 'high',
      sections: [
        { sectionNo: '5', sectionTitle: '秋天的怀念', pageNumber: 9 },
        { sectionNo: '6', sectionTitle: '散步', pageNumber: 11 },
      ],
    },
  ]
}

function bodyChunks() {
  return [
    { id: 100, documentId: DOCUMENT_ID, chunkIndex: 0, content: '第一单元导语', blockIdRange: { blockIndices: [10] }, metadata: {
      contentType: 'body', retained: 'intro-one', fileHash: FILE_HASH,
      sourceUrl: `/api/student/sources/${DOCUMENT_ID}/file?fileHash=${FILE_HASH}#page=2`,
      sourcePath: '/legacy/textbook.pdf',
    } },
    { id: 101, documentId: DOCUMENT_ID, chunkIndex: 1, content: '3* 春', blockIdRange: { blockIndices: [11, 12] }, metadata: { contentType: 'body', retained: 'lesson-one' } },
    { id: 102, documentId: DOCUMENT_ID, chunkIndex: 2, content: '写作 热爱生活，热爱写作', blockIdRange: { blockIndices: [13] }, metadata: { contentType: 'body', retained: 'writing' } },
    { id: 103, documentId: DOCUMENT_ID, chunkIndex: 3, content: '名著导读 朝花夕拾', blockIdRange: { blockIndices: [14] }, metadata: { contentType: 'body', retained: 'reading' } },
    { id: 104, documentId: DOCUMENT_ID, chunkIndex: 4, content: '第二单元导语', blockIdRange: { blockIndices: [15] }, metadata: { contentType: 'body', retained: 'intro-two' } },
    { id: 105, documentId: DOCUMENT_ID, chunkIndex: 5, content: '5 秋天的怀念', blockIdRange: { blockIndices: [16] }, metadata: { contentType: 'body', retained: 'lesson-five' } },
    { id: 106, documentId: DOCUMENT_ID, chunkIndex: 6, content: '6 散步', blockIdRange: { blockIndices: [17] }, metadata: { contentType: 'body', retained: 'lesson-six' } },
  ]
}

function physicalBlocks() {
  return [
    { documentId: DOCUMENT_ID, blockIndex: 10, source: { pageNumber: 2 } },
    { documentId: DOCUMENT_ID, blockIndex: 11, source: { pageNumber: 3 } },
    { documentId: DOCUMENT_ID, blockIndex: 12, source: { pageNumber: 4 } },
    { documentId: DOCUMENT_ID, blockIndex: 13, source: { pageNumber: 5 } },
    { documentId: DOCUMENT_ID, blockIndex: 14, source: { pageNumber: 6 } },
    { documentId: DOCUMENT_ID, blockIndex: 15, source: { pageNumber: 8 } },
    { documentId: DOCUMENT_ID, blockIndex: 16, source: { pageNumber: 9 } },
    { documentId: DOCUMENT_ID, blockIndex: 17, source: { pageNumber: 11 } },
  ]
}

function clone<T>(value: T): T {
  return structuredClone(value)
}

function createPersistenceHarness(options?: {
  blocks?: ReturnType<typeof physicalBlocks>
  chunks?: ReturnType<typeof bodyChunks>
  fileHash?: string
}) {
  const chunks = options?.chunks || bodyChunks()
  const chunkMetadata = new Map(chunks.map(chunk => [chunk.id, clone(chunk.metadata)]))
  const state = {
    outlines: [{ id: 700, documentId: DOCUMENT_ID, chapterLabel: '旧目录' }],
    sections: [{ id: 701, outlineId: 700, sectionTitle: '旧小节' }],
  }
  let nextOutlineId = 900
  let transactionCalls = 0

  const transactionClient = {
    documentOutline: {
      deleteMany: async () => {
        state.outlines = []
        state.sections = []
      },
      create: async ({ data }: any) => {
        const outline = { id: nextOutlineId++, ...clone(data) }
        state.outlines.push(outline)
        return outline
      },
    },
    documentSection: {
      createMany: async ({ data }: any) => {
        state.sections.push(...clone(data))
      },
    },
    knowledgeChunk: {
      update: async ({ where, data }: any) => {
        chunkMetadata.set(where.id, clone(data.metadata))
      },
    },
    documentBlock: {
      findMany: async () => clone(options?.blocks || physicalBlocks()),
    },
  }

  const prisma = {
    knowledgeDocument: {
      findUnique: async () => ({
        id: DOCUMENT_ID,
        totalPages: 12,
        fileType: 'pdf',
        fileHash: options?.fileHash ?? FILE_HASH,
      }),
    },
    knowledgeChunk: {
      findMany: async () => clone(chunks),
      update: async () => assert.fail('chunk metadata 不能在目录事务外更新'),
    },
    documentBlock: {
      findMany: async () => clone(options?.blocks || physicalBlocks()),
    },
    documentOutline: {
      deleteMany: async () => assert.fail('不能在事务外删除旧目录'),
      create: async () => assert.fail('不能在事务外激活新目录'),
    },
    documentSection: {
      createMany: async () => assert.fail('不能在事务外激活新小节'),
    },
    $transaction: async (callback: (tx: any) => Promise<void>) => {
      transactionCalls += 1
      const snapshot = {
        outlines: clone(state.outlines),
        sections: clone(state.sections),
        chunkMetadata: clone([...chunkMetadata.entries()]),
      }
      try {
        await callback(transactionClient)
      } catch (error) {
        state.outlines = snapshot.outlines
        state.sections = snapshot.sections
        chunkMetadata.clear()
        for (const [id, metadata] of snapshot.chunkMetadata) chunkMetadata.set(id, metadata)
        throw error
      }
    },
  }

  return {
    prisma,
    state,
    chunkMetadata,
    transactionCalls: () => transactionCalls,
  }
}

test('合格目录在同一事务内按物理页给全部正文 chunk 绑定两级章节、稳定显示码和 canonical 来源引用', async () => {
  const harness = createPersistenceHarness()
  const service = new OutlineService(harness.prisma as any)

  await service.saveOutline(DOCUMENT_ID, candidateOutline())

  assert.equal(harness.transactionCalls(), 1)
  assert.deepEqual([...harness.chunkMetadata.entries()], [
    [100, {
      contentType: 'body',
      pageStart: 2, pageEnd: 2,
      chapterPath: '第一单元', sectionPath: '第一单元', sectionCode: '1',
      documentRef: `document:${DOCUMENT_ID}`, revisionRef: `sha256:${FILE_HASH}`,
    }],
    [101, {
      contentType: 'body',
      pageStart: 3, pageEnd: 4,
      chapterPath: '第一单元', sectionPath: '第一单元 / 3* 春', sectionCode: '1-1',
      documentRef: `document:${DOCUMENT_ID}`, revisionRef: `sha256:${FILE_HASH}`,
    }],
    [102, {
      contentType: 'body',
      pageStart: 5, pageEnd: 5,
      chapterPath: '第一单元', sectionPath: '第一单元 / 写作 热爱生活，热爱写作', sectionCode: '1-2',
      documentRef: `document:${DOCUMENT_ID}`, revisionRef: `sha256:${FILE_HASH}`,
    }],
    [103, {
      contentType: 'body',
      pageStart: 6, pageEnd: 6,
      chapterPath: '第一单元', sectionPath: '第一单元 / 名著导读 朝花夕拾', sectionCode: '1-3',
      documentRef: `document:${DOCUMENT_ID}`, revisionRef: `sha256:${FILE_HASH}`,
    }],
    [104, {
      contentType: 'body',
      pageStart: 8, pageEnd: 8,
      chapterPath: '第二单元', sectionPath: '第二单元', sectionCode: '2',
      documentRef: `document:${DOCUMENT_ID}`, revisionRef: `sha256:${FILE_HASH}`,
    }],
    [105, {
      contentType: 'body',
      pageStart: 9, pageEnd: 9,
      chapterPath: '第二单元', sectionPath: '第二单元 / 5 秋天的怀念', sectionCode: '2-1',
      documentRef: `document:${DOCUMENT_ID}`, revisionRef: `sha256:${FILE_HASH}`,
    }],
    [106, {
      contentType: 'body',
      pageStart: 11, pageEnd: 11,
      chapterPath: '第二单元', sectionPath: '第二单元 / 6 散步', sectionCode: '2-2',
      documentRef: `document:${DOCUMENT_ID}`, revisionRef: `sha256:${FILE_HASH}`,
    }],
  ])
})

test('目录页提前出现后续章节名时，章节 chunk 范围仍按物理页计算', async () => {
  const chunks = bodyChunks()
  chunks[0].content = '目录：第一单元、第二单元；第一单元导语'
  const harness = createPersistenceHarness({ chunks })
  const service = new OutlineService(harness.prisma as any)

  await service.saveOutline(DOCUMENT_ID, candidateOutline())

  assert.deepEqual(
    harness.state.outlines.map(outline => [
      outline.chapterLabel,
      (outline as any).chunkStartIndex,
      (outline as any).chunkEndIndex,
    ]),
    [['第一单元', 0, 3], ['第二单元', 4, 6]],
  )
})

test('畸形 revision 在事务写入前失败关闭并保留旧目录和 metadata', async () => {
  const harness = createPersistenceHarness({ fileHash: FILE_HASH.toUpperCase() })
  const service = new OutlineService(harness.prisma as any)
  const oldOutlines = clone(harness.state.outlines)
  const oldSections = clone(harness.state.sections)
  const oldMetadata = clone([...harness.chunkMetadata.entries()])

  await assert.rejects(
    service.saveOutline(DOCUMENT_ID, candidateOutline()),
    (error: unknown) => error instanceof OutlineValidationError
      && error.issues.some(issue => issue.code === 'DOCUMENT_REVISION_INVALID'),
  )

  assert.equal(harness.transactionCalls(), 0)
  assert.deepEqual(harness.state.outlines, oldOutlines)
  assert.deepEqual(harness.state.sections, oldSections)
  assert.deepEqual([...harness.chunkMetadata.entries()], oldMetadata)
})

test('任一正文 chunk 无可核验物理页时拒绝激活并保留旧目录和旧 metadata', async () => {
  const blocks = physicalBlocks()
  blocks[12 - 10] = { documentId: DOCUMENT_ID, blockIndex: 12, source: {} as any }
  const harness = createPersistenceHarness({ blocks })
  const service = new OutlineService(harness.prisma as any)
  const oldOutlines = clone(harness.state.outlines)
  const oldSections = clone(harness.state.sections)
  const oldMetadata = clone([...harness.chunkMetadata.entries()])

  await assert.rejects(
    service.saveOutline(DOCUMENT_ID, candidateOutline()),
    (error: unknown) => error instanceof OutlineValidationError
      && error.issues.some(issue => issue.code === 'CHUNK_PHYSICAL_PAGE_MISSING'),
  )

  assert.deepEqual(harness.state.outlines, oldOutlines)
  assert.deepEqual(harness.state.sections, oldSections)
  assert.deepEqual([...harness.chunkMetadata.entries()], oldMetadata)
})

test('dry-run 执行完整门禁但不开启事务、不改章节和 chunk metadata', async () => {
  const harness = createPersistenceHarness()
  const service = new OutlineService(harness.prisma as any)
  const oldOutlines = clone(harness.state.outlines)
  const oldSections = clone(harness.state.sections)
  const oldMetadata = clone([...harness.chunkMetadata.entries()])

  await service.saveOutline(DOCUMENT_ID, candidateOutline(), { dryRun: true })

  assert.equal(harness.transactionCalls(), 0)
  assert.deepEqual(harness.state.outlines, oldOutlines)
  assert.deepEqual(harness.state.sections, oldSections)
  assert.deepEqual([...harness.chunkMetadata.entries()], oldMetadata)
})
