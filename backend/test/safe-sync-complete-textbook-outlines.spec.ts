import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const {
  SAFE_DOCUMENT_IDS,
  canonicalBooks,
  executeSafeSync,
  prepareSafeSync,
} = require('../scripts/safe-sync-complete-textbook-outlines.js')

const sha256 = (value: unknown) => createHash('sha256').update(
  typeof value === 'string' ? value : JSON.stringify(value),
).digest('hex')

function fixtures() {
  const books = SAFE_DOCUMENT_IDS.map((documentId: number, index: number) => {
    const fileHash = String(index + 1).repeat(64).slice(0, 64)
    return {
      document: {
        id: documentId,
        knowledgeBaseId: 100 + index,
        fileName: `book-${documentId}.pdf`,
        fileHash,
        totalPages: 20,
      },
      outlines: [{
        chapterNo: 1,
        chapterLabel: '第一章',
        chapterTitle: '旧目录',
        chunkStartIndex: 0,
        chunkEndIndex: 0,
        pageStart: 1,
        pageEnd: 20,
        sourceText: '旧目录',
        confidence: 'high',
        sortOrder: 0,
        sections: [],
      }],
      chunks: [{
        id: 1000 + index,
        documentId,
        chunkIndex: 0,
        contentHash: `chunk-${documentId}`,
        binding: { pageStart: 1, pageEnd: 20, chapterPath: '第一章 旧目录' },
      }],
    }
  })
  const basePayload: any = {
    schemaVersion: 1,
    exportType: 'TEXTBOOK_OUTLINE_AND_CHUNK_BINDINGS',
    books,
  }
  basePayload.payloadHash = sha256(basePayload.books)

  const results = books.map((book: any) => {
    const outline = [{
      chapterLabel: '第一章',
      chapterTitle: `完整目录-${book.document.id}`,
      pageStart: 1,
      pageEnd: 20,
      sections: [{
        sectionNo: '1',
        sectionTitle: '第一节',
        sectionCode: '1-1',
        pageNumber: 1,
      }],
    }]
    return {
      documentId: book.document.id,
      status: 'GOLDEN_READY',
      fileHash: book.document.fileHash,
      totalPages: book.document.totalPages,
      outline,
      goldenOutlineHash: sha256(outline),
    }
  })
  const approvalReport = {
    schemaVersion: 2,
    approvalType: 'GOLDEN_OUTLINE_EXACT_MATCH',
    results: results.map((result: any) => ({
      status: 'ACCEPTED',
      documentId: result.documentId,
      fileHash: result.fileHash,
      totalPages: result.totalPages,
      goldenOutlineHash: result.goldenOutlineHash,
    })),
  }
  return { basePayload, goldenReport: { results }, approvalReport }
}

test('离线预检只生成 6 本白名单教材的完整目录同步计划', () => {
  const plan = prepareSafeSync(fixtures())

  assert.deepEqual(plan.documentIds, [439, 443, 446, 459, 466, 467])
  assert.equal(plan.books.length, 6)
  assert.equal(plan.books[0].outlines[0].chapterTitle, '完整目录-439')
  assert.match(plan.sourcePayloadHash, /^[a-f0-9]{64}$/)
  assert.match(plan.targetSnapshotHash, /^[a-f0-9]{64}$/)
})

test('离线预检拒绝缺失白名单教材或审批哈希不一致', () => {
  const missing = fixtures()
  missing.basePayload.books.pop()
  missing.basePayload.payloadHash = sha256(missing.basePayload.books)
  assert.throws(() => prepareSafeSync(missing), /467/)

  const mismatched = fixtures()
  mismatched.approvalReport.results[0].goldenOutlineHash = '0'.repeat(64)
  assert.throws(() => prepareSafeSync(mismatched), /审批哈希/)

  const tampered = fixtures()
  tampered.goldenReport.results[0].outline[0].chapterTitle = '未审批的修改'
  assert.throws(() => prepareSafeSync(tampered), /完整解析哈希/)
})

test('完整目录同步不依赖旧 chunk 的错误页码绑定', () => {
  const input = fixtures()
  for (const book of input.basePayload.books) {
    book.chunks[0].binding.pageStart = 100
    book.chunks[0].binding.pageEnd = 100
  }
  input.basePayload.payloadHash = sha256(input.basePayload.books)

  const plan = prepareSafeSync(input)

  assert.equal(plan.books[0].outlines[0].pageStart, 1)
  assert.equal(plan.books[0].chunks[0].binding.pageStart, 100)
})

function fakeClientFromPlan(plan: any, options: { transformCreatedOutline?: (value: any) => any } = {}) {
  let books = structuredClone(plan.targetBooks)
  let transactionCalls = 0
  let writeCalls = 0

  const makeClient = (transaction = false): any => ({
    knowledgeDocument: {
      findMany: async ({ where }: any) => books
        .filter((book: any) => where.id.in.includes(book.document.id))
        .map((book: any) => structuredClone(book.document)),
    },
    documentOutline: {
      findMany: async ({ where }: any) => structuredClone(
        books.find((book: any) => book.document.id === where.documentId)?.outlines || [],
      ),
      deleteMany: async ({ where }: any) => {
        assert.equal(transaction, true)
        writeCalls += 1
        const book = books.find((item: any) => item.document.id === where.documentId)
        book.outlines = []
      },
      create: async ({ data }: any) => {
        assert.equal(transaction, true)
        writeCalls += 1
        const { documentId, sections, ...outline } = data
        const created = {
          ...outline,
          sections: sections.create,
        }
        books.find((item: any) => item.document.id === documentId).outlines.push(
          options.transformCreatedOutline?.(created) || created,
        )
      },
    },
    knowledgeChunk: {
      findMany: async ({ where }: any) => structuredClone(
        books.find((book: any) => book.document.id === where.documentId)?.chunks.map((chunk: any) => ({
          ...chunk,
          metadata: chunk.binding,
        })) || [],
      ),
      update: async ({ where, data }: any) => {
        assert.equal(transaction, true)
        writeCalls += 1
        for (const book of books) {
          const chunk = book.chunks.find((item: any) => item.id === where.id)
          if (chunk) chunk.binding = data.metadata
        }
      },
    },
    $transaction: async (work: (tx: any) => Promise<void>) => {
      transactionCalls += 1
      const before = structuredClone(books)
      try {
        await work(makeClient(true))
      } catch (error) {
        books = before
        throw error
      }
    },
  })

  return {
    client: makeClient(),
    state: () => structuredClone(books),
    transactionCalls: () => transactionCalls,
    writeCalls: () => writeCalls,
  }
}

test('dry-run 只做目标快照哈希复核，不备份、不开事务', async () => {
  const plan = prepareSafeSync(fixtures())
  const fake = fakeClientFromPlan(plan)
  const backupPath = join(mkdtempSync(join(tmpdir(), 'safe-outline-sync-')), 'backup.json')

  const result = await executeSafeSync(fake.client, plan, { backupPath })

  assert.equal(result.mode, 'dry-run')
  assert.equal(fake.transactionCalls(), 0)
  assert.equal(fake.writeCalls(), 0)
  assert.equal(existsSync(backupPath), false)
})

test('显式 apply 在备份后用单事务替换，并复核写入后源哈希', async () => {
  const plan = prepareSafeSync(fixtures())
  const fake = fakeClientFromPlan(plan)
  const backupPath = join(mkdtempSync(join(tmpdir(), 'safe-outline-sync-')), 'backup.json')

  const result = await executeSafeSync(fake.client, plan, {
    apply: true,
    backupPath,
    expectedSourcePayloadHash: plan.sourcePayloadHash,
    expectedTargetSnapshotHash: plan.targetSnapshotHash,
  })

  assert.equal(result.mode, 'apply')
  assert.equal(fake.transactionCalls(), 1)
  assert.ok(fake.writeCalls() > 0)
  assert.equal(JSON.parse(readFileSync(backupPath, 'utf8')).payloadHash, result.backupHash)
  assert.equal(fake.state()[0].outlines[0].chapterTitle, '完整目录-439')
  assert.equal(result.afterHash, plan.sourcePayloadHash)
})

test('apply 拒绝覆盖已有备份文件，且不开事务', async () => {
  const plan = prepareSafeSync(fixtures())
  const fake = fakeClientFromPlan(plan)
  const directory = mkdtempSync(join(tmpdir(), 'safe-outline-sync-'))
  const backupPath = join(directory, 'backup.json')
  require('node:fs').writeFileSync(backupPath, 'existing backup')

  await assert.rejects(() => executeSafeSync(fake.client, plan, {
    apply: true,
    backupPath,
    expectedSourcePayloadHash: plan.sourcePayloadHash,
    expectedTargetSnapshotHash: plan.targetSnapshotHash,
  }), /EEXIST/)

  assert.equal(fake.transactionCalls(), 0)
  assert.equal(readFileSync(backupPath, 'utf8'), 'existing backup')
})

test('执行入口不信任计划自报的 documentIds，拒绝夹带非白名单文档', async () => {
  const plan = prepareSafeSync(fixtures())
  plan.books[0].document.id = 999
  plan.books[0].chunks[0].documentId = 999
  plan.sourcePayloadHash = sha256(canonicalBooks(plan.books))
  const fake = fakeClientFromPlan(prepareSafeSync(fixtures()))

  await assert.rejects(() => executeSafeSync(fake.client, plan), /源数据.*documentIds/)
  assert.equal(fake.transactionCalls(), 0)
})

test('事务内写入后源哈希不一致时回滚，不留下半完成目录', async () => {
  const plan = prepareSafeSync(fixtures())
  const fake = fakeClientFromPlan(plan, {
    transformCreatedOutline: value => ({ ...value, chapterTitle: '事务内被篡改' }),
  })
  const backupPath = join(mkdtempSync(join(tmpdir(), 'safe-outline-sync-')), 'backup.json')

  await assert.rejects(() => executeSafeSync(fake.client, plan, {
    apply: true,
    backupPath,
    expectedSourcePayloadHash: plan.sourcePayloadHash,
    expectedTargetSnapshotHash: plan.targetSnapshotHash,
  }), /事务内写入后源哈希/)

  assert.equal(fake.state()[0].outlines[0].chapterTitle, '旧目录')
})
