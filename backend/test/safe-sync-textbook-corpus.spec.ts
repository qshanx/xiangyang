import * as assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const {
  ALL_DOCUMENT_IDS,
  FULL_REPLACE_DOCUMENT_IDS,
  METADATA_DOCUMENT_IDS,
  VERIFY_ONLY_DOCUMENT_IDS,
  assertApplyOptions,
  atomicVerifiedMutation,
  buildPayload,
  classifyTargetSnapshot,
  executeSafeSync,
  migrateDoc439HistoricalSources,
  sha256,
  stableStringify,
  validatePayload,
  writeBackupExclusive,
} = require('../scripts/safe-sync-textbook-corpus.js')

function book(documentId: number, category: string) {
  const full = category === 'full-replace'
  const metadata = category === 'outline+metadata'
  const rows = {
    contents: full ? [{ documentId, knowledgeBaseId: documentId + 1000, contentType: 'PAGE', pageNumber: 1, sheetName: null, rowIndex: null, sectionIndex: null, title: null, content: `content-${documentId}`, charCount: 11, sortOrder: 0, metadata: null }] : [],
    blocks: full ? [{ documentId, knowledgeBaseId: documentId + 1000, blockIndex: 0, blockType: 'PARAGRAPH', content: `content-${documentId}`, normalizedContent: `content-${documentId}`, isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: null, stats: null, source: { pageNumber: 1 } }] : [],
    chunks: (full || metadata) ? [{ documentId, chunkIndex: 0, content: `content-${documentId}`, contentHash: sha256(`content-${documentId}`), tokenCount: 3, blockIdRange: { blockIndices: [0] }, metadata: { pageStart: 1, pageEnd: 1 } }] : [],
    outlines: (full || metadata) ? [{ documentId, chapterNo: 1, chapterLabel: '第一章', chapterTitle: `标题-${documentId}`, chunkStartIndex: 0, chunkEndIndex: 0, pageStart: 1, pageEnd: 1, sourceText: '目录', confidence: 'high', sortOrder: 0, sections: [{ sectionNo: '1', sectionTitle: '第一节', pageNumber: 1, sortOrder: 0 }] }] : [],
  }
  return {
    category,
    document: {
      id: documentId,
      knowledgeBaseId: documentId + 1000,
      fileName: `${documentId}.pdf`,
      fileType: 'pdf',
      fileSizeBytes: 100,
      fileHash: String(documentId).padStart(64, '0'),
      totalPages: 1,
      totalSheets: 0,
      totalRows: 0,
      chunkStatus: 2,
      totalChunks: full || metadata ? 1 : 0,
      failureReason: null,
      qualityStatus: 1,
      qualityCheckedAt: null,
    },
    rows,
    expected: {
      counts: { contents: full ? 1 : 0, blocks: full ? 1 : 0, chunks: full || metadata ? 1 : 0, outlines: full || metadata ? 1 : 0 },
      hashes: {
        contents: sha256(rows.contents),
        blocks: sha256(rows.blocks),
        chunks: sha256(rows.chunks),
        chunkCore: sha256(rows.chunks.map(({ metadata: _ignored, ...chunk }: any) => chunk)),
        chunkMetadata: sha256(rows.chunks.map((chunk: any) => ({ documentId: chunk.documentId, chunkIndex: chunk.chunkIndex, metadata: chunk.metadata }))),
        outlines: sha256(rows.outlines),
      },
    },
  }
}

function payloadFixture() {
  return buildPayload(ALL_DOCUMENT_IDS.map((documentId: number) => {
    const category = FULL_REPLACE_DOCUMENT_IDS.includes(documentId)
      ? 'full-replace'
      : METADATA_DOCUMENT_IDS.includes(documentId)
        ? 'outline+metadata'
        : 'verify-only'
    return book(documentId, category)
  }))
}

test('固定白名单恰好由 6 本全替换、62 本元数据同步、22 本只验证组成', () => {
  assert.equal(FULL_REPLACE_DOCUMENT_IDS.length, 6)
  assert.equal(METADATA_DOCUMENT_IDS.length, 62)
  assert.equal(VERIFY_ONLY_DOCUMENT_IDS.length, 22)
  assert.equal(ALL_DOCUMENT_IDS.length, 90)
  assert.equal(new Set([
    ...FULL_REPLACE_DOCUMENT_IDS,
    ...METADATA_DOCUMENT_IDS,
    ...VERIFY_ONLY_DOCUMENT_IDS,
  ]).size, 90)
  assert.deepEqual(FULL_REPLACE_DOCUMENT_IDS, [439, 443, 446, 459, 466, 467])
})

test('payload 使用递归稳定序列化并拒绝任何篡改或越界教材', () => {
  assert.equal(stableStringify({ b: 1, a: { d: 2, c: 3 } }), '{"a":{"c":3,"d":2},"b":1}')
  const payload = payloadFixture()
  assert.doesNotThrow(() => validatePayload(payload))

  const tampered = structuredClone(payload)
  tampered.books[0].document.fileHash = 'f'.repeat(64)
  assert.throws(() => validatePayload(tampered), /payload hash/i)

  const outOfScope = structuredClone(payload)
  outOfScope.books[0].document.id = 999
  outOfScope.payloadHash = sha256({
    schemaVersion: outOfScope.schemaVersion,
    exportType: outOfScope.exportType,
    categories: outOfScope.categories,
    books: outOfScope.books,
  })
  assert.throws(() => validatePayload(outOfScope), /白名单/)
})

test('目标分类拒绝元数据组的正文漂移和 verify-only 组的任意漂移', () => {
  const payload = payloadFixture()
  const snapshot = { books: structuredClone(payload.books) }
  const plan = classifyTargetSnapshot(payload, snapshot)
  assert.equal(plan.fullReplace.length, 6)
  assert.equal(plan.metadataOnly.length, 62)
  assert.equal(plan.verifyOnly.length, 22)

  const metadataDrift = structuredClone(snapshot)
  const metadataBook = metadataDrift.books.find((item: any) => item.category === 'outline+metadata')
  metadataBook.expected.hashes.chunkCore = '0'.repeat(64)
  assert.throws(() => classifyTargetSnapshot(payload, metadataDrift), /正文.*漂移/)

  const verifyDrift = structuredClone(snapshot)
  const verifyBook = verifyDrift.books.find((item: any) => item.category === 'verify-only')
  verifyBook.expected.hashes.outlines = '0'.repeat(64)
  assert.throws(() => classifyTargetSnapshot(payload, verifyDrift), /verify-only.*不一致/)
})

test('apply 必须同时确认 payload hash、目标快照 hash 和 6 本全替换清单', () => {
  const sourceHash = 'a'.repeat(64)
  const targetHash = 'b'.repeat(64)
  assert.doesNotThrow(() => assertApplyOptions({
    expectedSourceHash: sourceHash,
    actualSourceHash: sourceHash,
    expectedTargetHash: targetHash,
    actualTargetHash: targetHash,
    confirmFullReplaceDocumentIds: FULL_REPLACE_DOCUMENT_IDS.join(','),
    backupPath: '/tmp/corpus-backup.json',
  }))
  assert.throws(() => assertApplyOptions({
    expectedSourceHash: sourceHash,
    actualSourceHash: sourceHash,
    expectedTargetHash: targetHash,
    actualTargetHash: targetHash,
    confirmFullReplaceDocumentIds: '439',
    backupPath: '/tmp/corpus-backup.json',
  }), /6 本/)
})

test('真实执行入口的 dry-run 只读加载 90 本并给出目标快照 hash', async () => {
  const payload = payloadFixture()
  const byId = new Map(payload.books.map((item: any) => [item.document.id, item]))
  const rowModel = (name: string) => ({
    findMany: async ({ where }: any) => structuredClone((byId.get(where.documentId) as any).rows[name]),
  })
  const doc439Sources = Array.from({ length: 7 }, (_, index) => ({
    documentId: 439,
    chunkId: 48000 + index,
    pageStart: index < 3 ? 103 : 120,
  }))
  let transactionCalls = 0
  const fake: any = {
    knowledgeDocument: {
      findMany: async () => payload.books.map((item: any) => ({
        ...structuredClone(item.document),
        filePath: `/cloud/${item.document.id}.pdf`,
        uploadedById: 1,
      })),
    },
    documentContent: rowModel('contents'),
    documentBlock: rowModel('blocks'),
    knowledgeChunk: rowModel('chunks'),
    documentOutline: rowModel('outlines'),
    knowledgeEmbedding: {
      findMany: async ({ select }: any) => {
        assert.deepEqual(select, {
          id: true,
          chunkId: true,
          vectorId: true,
          embeddingModel: true,
          dimension: true,
        })
        return []
      },
    },
    knowledgeBase: {
      findMany: async ({ where }: any) => where.id.in.map((id: number) => ({ id, totalChunks: 1, parseStatus: 2, embeddingStatus: 2 })),
    },
    knowledgeBasePermission: { findMany: async () => [] },
    projectKnowledgeBase: { findMany: async () => [] },
    chatMessage: { findMany: async () => [] },
    chatMessageV2: {
      findMany: async () => [{ id: 1, sessionId: 1, role: 'assistant', content: '旧回答', sources: doc439Sources, sequence: 1 }],
    },
    $transaction: async () => { transactionCalls += 1 },
  }

  const result = await executeSafeSync(fake, payload)
  assert.equal(result.mode, 'dry-run')
  assert.equal(result.plan.fullReplace.length, 6)
  assert.equal(result.plan.metadataOnly.length, 62)
  assert.equal(result.plan.verifyOnly.length, 22)
  assert.match(result.targetSnapshotHash, /^[a-f0-9]{64}$/)
  assert.equal(transactionCalls, 0)
})

test('doc439 的 7 条历史来源按页码迁移且只改 chunkId', async () => {
  const messages = [
    { id: 1, content: '回答一', sources: Array.from({ length: 4 }, (_, index) => ({ documentId: 439, chunkId: 48000 + index, pageStart: index < 2 ? 103 : 120, fileHash: 'hash', label: `S${index}` })) },
    { id: 2, content: '回答二', sources: Array.from({ length: 3 }, (_, index) => ({ documentId: 439, chunkId: 49000 + index, pageStart: index === 0 ? 103 : 120, fileHash: 'hash', label: `T${index}` })) },
  ]
  const original = structuredClone(messages)
  const fake: any = {
    knowledgeChunk: { findMany: async () => [
      { id: 9001, documentId: 439, chunkIndex: 101, metadata: { pageStart: 103 } },
      { id: 9002, documentId: 439, chunkIndex: 118, metadata: { pageStart: 120 } },
    ] },
    chatMessage: { findMany: async () => [], update: async () => assert.fail('V1 不应写入') },
    chatMessageV2: {
      findMany: async () => structuredClone(messages),
      update: async ({ where, data }: any) => {
        messages.find(message => message.id === where.id)!.sources = data.sources
      },
    },
  }

  const result = await migrateDoc439HistoricalSources(fake)
  assert.deepEqual(result, { references: 7, messages: 2 })
  assert.deepEqual(messages.flatMap(message => message.sources.map((source: any) => source.chunkId)), [9001, 9001, 9002, 9002, 9001, 9002, 9002])
  assert.deepEqual(messages.map(message => message.content), original.map(message => message.content))
  for (let messageIndex = 0; messageIndex < messages.length; messageIndex += 1) {
    for (let sourceIndex = 0; sourceIndex < messages[messageIndex].sources.length; sourceIndex += 1) {
      const { chunkId: _before, ...before } = original[messageIndex].sources[sourceIndex]
      const { chunkId: _after, ...after } = messages[messageIndex].sources[sourceIndex]
      assert.deepEqual(after, before)
    }
  }
})

test('事务后断言失败时由数据库事务回滚', async () => {
  const state = { value: 1 }
  const client = {
    $transaction: async (work: (tx: any) => Promise<void>) => {
      const before = structuredClone(state)
      try {
        await work({ state })
      } catch (error) {
        state.value = before.value
        throw error
      }
    },
  }
  await assert.rejects(
    atomicVerifiedMutation(client, async (tx: any) => { tx.state.value = 2 }, async () => { throw new Error('断言失败') }),
    /断言失败/,
  )
  assert.equal(state.value, 1)
})

test('备份文件禁止覆盖并写后复核 hash', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'safe-corpus-')), 'backup.json')
  const hash = writeBackupExclusive(path, { books: [{ id: 439 }] })
  assert.equal(existsSync(path), true)
  assert.equal(statSync(path).mode & 0o777, 0o600)
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).payloadHash, hash)
  assert.throws(() => writeBackupExclusive(path, { books: [] }), /EEXIST|已存在/)
})
