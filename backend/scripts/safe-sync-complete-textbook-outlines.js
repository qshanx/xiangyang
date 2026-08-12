#!/usr/bin/env node

const { createHash } = require('node:crypto')
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const { dirname, resolve } = require('node:path')

const SAFE_DOCUMENT_IDS = Object.freeze([439, 443, 446, 459, 466, 467])
const BINDING_KEYS = Object.freeze([
  'chapterPath',
  'sectionPath',
  'sectionCode',
  'pageStart',
  'pageEnd',
  'fileHash',
  'sourceUrl',
  'contentType',
  'documentType',
])

const sha256 = value => createHash('sha256').update(
  typeof value === 'string' ? value : JSON.stringify(value),
).digest('hex')

const jsonObject = value => (
  value && typeof value === 'object' && !Array.isArray(value) ? value : {}
)

function selectBinding(metadata) {
  const source = jsonObject(metadata)
  const binding = {}
  for (const key of BINDING_KEYS) {
    if (source[key] !== undefined && source[key] !== null && source[key] !== '') {
      binding[key] = source[key]
    }
  }
  return binding
}

function normalizeOutline(outline) {
  return {
    chapterNo: outline.chapterNo,
    chapterLabel: outline.chapterLabel,
    chapterTitle: outline.chapterTitle,
    chunkStartIndex: outline.chunkStartIndex,
    chunkEndIndex: outline.chunkEndIndex,
    pageStart: outline.pageStart,
    pageEnd: outline.pageEnd,
    sourceText: outline.sourceText,
    confidence: outline.confidence,
    sortOrder: outline.sortOrder,
    sections: (outline.sections || []).map(section => ({
      sectionNo: section.sectionNo,
      sectionTitle: section.sectionTitle,
      pageNumber: section.pageNumber,
      sortOrder: section.sortOrder,
    })),
  }
}

function canonicalBooks(books) {
  return books.map(book => ({
    document: {
      id: book.document.id,
      knowledgeBaseId: book.document.knowledgeBaseId,
      fileName: book.document.fileName,
      fileHash: book.document.fileHash,
      totalPages: book.document.totalPages,
    },
    outlines: book.outlines.map(normalizeOutline),
    chunks: book.chunks.map(chunk => ({
      documentId: chunk.documentId,
      chunkIndex: chunk.chunkIndex,
      contentHash: chunk.contentHash,
      binding: selectBinding(chunk.binding || chunk.metadata),
    })),
  }))
}

function assertPayloadHash(payload) {
  if (payload.schemaVersion !== 1 || payload.exportType !== 'TEXTBOOK_OUTLINE_AND_CHUNK_BINDINGS') {
    throw new Error('基础数据包类型不正确')
  }
  if (!payload.payloadHash || sha256(payload.books) !== payload.payloadHash) {
    throw new Error('基础数据包哈希不一致')
  }
}

function uniqueRecord(records, documentId, label) {
  const matches = records.filter(record => record.documentId === documentId)
  if (matches.length !== 1) throw new Error(`文档 ${documentId} ${label}记录不唯一`)
  return matches[0]
}

function buildCompleteOutlineBook(baseBook, golden) {
  const outlines = golden.outline.map((chapter, index) => {
    const existing = baseBook.outlines.find(outline => (
      outline.chapterLabel === chapter.chapterLabel
      && outline.chapterTitle === chapter.chapterTitle
    ))
    return {
      chapterNo: index + 1,
      chapterLabel: chapter.chapterLabel,
      chapterTitle: chapter.chapterTitle,
      chunkStartIndex: existing?.chunkStartIndex ?? null,
      chunkEndIndex: existing?.chunkEndIndex ?? null,
      pageStart: chapter.pageStart,
      pageEnd: chapter.pageEnd,
      sourceText: '目录布局 + 正文标题锚点金标准',
      confidence: 'high',
      sortOrder: index,
      sections: chapter.sections.map((section, sectionIndex) => ({
        sectionNo: section.sectionNo,
        sectionTitle: section.sectionTitle,
        pageNumber: section.pageNumber,
        sortOrder: sectionIndex,
      })),
    }
  })
  return {
    document: structuredClone(baseBook.document),
    outlines,
    // 这一批只替换完整目录。旧 chunk 页码是本次问题的不可信输入，必须原样保留。
    chunks: structuredClone(baseBook.chunks),
  }
}

function prepareSafeSync({ basePayload, goldenReport, approvalReport }) {
  assertPayloadHash(basePayload)
  if (approvalReport.schemaVersion !== 2
    || approvalReport.approvalType !== 'GOLDEN_OUTLINE_EXACT_MATCH') {
    throw new Error('审批报告类型不正确')
  }
  const targetBooks = []
  const sourceBooks = []

  for (const documentId of SAFE_DOCUMENT_IDS) {
    const baseMatches = basePayload.books.filter(book => book.document.id === documentId)
    if (baseMatches.length !== 1) throw new Error(`文档 ${documentId} 基础快照记录不唯一`)
    const golden = uniqueRecord(goldenReport.results || [], documentId, '完整解析')
    const approval = uniqueRecord(approvalReport.results || [], documentId, '审批')
    if (golden.status !== 'GOLDEN_READY' || sha256(golden.outline) !== golden.goldenOutlineHash) {
      throw new Error(`文档 ${documentId} 完整解析哈希不一致`)
    }
    if (approval.status !== 'ACCEPTED') throw new Error(`文档 ${documentId} 未通过审批`)
    if (approval.goldenOutlineHash !== golden.goldenOutlineHash) {
      throw new Error(`文档 ${documentId} 审批哈希与完整解析不一致`)
    }
    if (approval.fileHash !== golden.fileHash || approval.totalPages !== golden.totalPages) {
      throw new Error(`文档 ${documentId} 审批的 PDF 身份不一致`)
    }
    if (baseMatches[0].document.fileHash !== golden.fileHash
      || baseMatches[0].document.totalPages !== golden.totalPages) {
      throw new Error(`文档 ${documentId} 目标快照的 PDF 身份不一致`)
    }

    targetBooks.push(structuredClone(baseMatches[0]))
    sourceBooks.push(buildCompleteOutlineBook(baseMatches[0], golden))
  }

  const canonicalSourceBooks = canonicalBooks(sourceBooks)
  const canonicalTargetBooks = canonicalBooks(targetBooks)
  return {
    schemaVersion: 1,
    planType: 'SAFE_COMPLETE_TEXTBOOK_OUTLINE_SYNC',
    generatedAt: new Date().toISOString(),
    documentIds: [...SAFE_DOCUMENT_IDS],
    sourcePayloadHash: sha256(canonicalSourceBooks),
    targetSnapshotHash: sha256(canonicalTargetBooks),
    basePayloadHash: basePayload.payloadHash,
    books: sourceBooks,
    targetBooks,
  }
}

function assertExactBookScope(books, label) {
  if (!Array.isArray(books)) throw new Error(`${label} books 不是数组`)
  const ids = books.map(book => book?.document?.id)
  if (new Set(ids).size !== ids.length
    || JSON.stringify(ids) !== JSON.stringify(SAFE_DOCUMENT_IDS)) {
    throw new Error(`${label} books 的 documentIds 不是固定白名单`)
  }
}

function validatePlan(plan) {
  if (plan.schemaVersion !== 1 || plan.planType !== 'SAFE_COMPLETE_TEXTBOOK_OUTLINE_SYNC') {
    throw new Error('安全同步计划类型不正确')
  }
  if (JSON.stringify(plan.documentIds) !== JSON.stringify(SAFE_DOCUMENT_IDS)) {
    throw new Error('安全同步计划的 documentIds 不是固定白名单')
  }
  assertExactBookScope(plan.books, '源数据')
  assertExactBookScope(plan.targetBooks, '目标快照')
  for (let index = 0; index < SAFE_DOCUMENT_IDS.length; index += 1) {
    const source = plan.books[index].document
    const target = plan.targetBooks[index].document
    for (const key of ['id', 'knowledgeBaseId', 'fileName', 'fileHash', 'totalPages']) {
      if (source[key] !== target[key]) throw new Error(`源数据与目标快照的 ${key} 不一致`)
    }
  }
  if (sha256(canonicalBooks(plan.books)) !== plan.sourcePayloadHash) {
    throw new Error('安全同步计划源哈希不一致')
  }
  if (sha256(canonicalBooks(plan.targetBooks)) !== plan.targetSnapshotHash) {
    throw new Error('安全同步计划目标快照哈希不一致')
  }
}

function resolveActualChunks(payloadBook, actualChunks, environmentLabel) {
  const actualByHash = new Map()
  for (const chunk of actualChunks) {
    const matches = actualByHash.get(chunk.contentHash) || []
    matches.push(chunk)
    actualByHash.set(chunk.contentHash, matches)
  }
  const payloadHashCount = new Map()
  for (const chunk of payloadBook.chunks) {
    payloadHashCount.set(chunk.contentHash, (payloadHashCount.get(chunk.contentHash) || 0) + 1)
  }
  return payloadBook.chunks.map(chunk => {
    if (payloadHashCount.get(chunk.contentHash) !== 1) {
      throw new Error(`数据包文档 ${chunk.documentId} 的 contentHash 不唯一`)
    }
    const matches = actualByHash.get(chunk.contentHash) || []
    if (matches.length !== 1) {
      throw new Error(`${environmentLabel}文档 ${chunk.documentId} 的 contentHash 无法唯一映射`)
    }
    const actual = matches[0]
    if (actual.documentId !== chunk.documentId || actual.chunkIndex !== chunk.chunkIndex) {
      throw new Error(`${environmentLabel}文档 ${chunk.documentId} 的 chunk 身份不一致`)
    }
    return { payload: chunk, actual }
  })
}

async function loadSnapshot(client, planBooks, environmentLabel) {
  const documentIds = planBooks.map(book => book.document.id)
  const documents = await client.knowledgeDocument.findMany({
    where: { id: { in: documentIds } },
    select: {
      id: true,
      knowledgeBaseId: true,
      fileName: true,
      fileHash: true,
      totalPages: true,
    },
  })
  const documentById = new Map(documents.map(document => [document.id, document]))
  const books = []

  for (const planBook of planBooks) {
    const document = documentById.get(planBook.document.id)
    if (!document) throw new Error(`${environmentLabel}缺少文档 ${planBook.document.id}`)
    for (const key of ['knowledgeBaseId', 'fileName', 'fileHash', 'totalPages']) {
      if (document[key] !== planBook.document[key]) {
        throw new Error(`${environmentLabel}文档 ${document.id} 的 ${key} 不一致`)
      }
    }
    const outlines = await client.documentOutline.findMany({
      where: { documentId: document.id },
      orderBy: { sortOrder: 'asc' },
      include: { sections: { orderBy: { sortOrder: 'asc' } } },
    })
    const actualChunks = planBook.chunks.length
      ? await client.knowledgeChunk.findMany({
        where: { documentId: document.id },
        orderBy: { chunkIndex: 'asc' },
        select: { id: true, documentId: true, chunkIndex: true, contentHash: true, metadata: true },
      })
      : []
    const chunks = resolveActualChunks(planBook, actualChunks, environmentLabel).map(({ actual }) => ({
      id: actual.id,
      documentId: actual.documentId,
      chunkIndex: actual.chunkIndex,
      contentHash: actual.contentHash,
      binding: selectBinding(actual.metadata),
      metadata: actual.metadata,
    }))
    books.push({ document, outlines: outlines.map(normalizeOutline), chunks })
  }
  return books
}

async function replaceOutlines(tx, book) {
  await tx.documentOutline.deleteMany({ where: { documentId: book.document.id } })
  for (const outline of book.outlines) {
    const { sections, ...chapter } = outline
    await tx.documentOutline.create({
      data: {
        documentId: book.document.id,
        ...chapter,
        sections: { create: sections },
      },
    })
  }
}

function writeBackup(books, backupPath) {
  const backup = {
    schemaVersion: 1,
    exportType: 'TEXTBOOK_OUTLINE_SYNC_BACKUP',
    exportedAt: new Date().toISOString(),
    documentIds: [...SAFE_DOCUMENT_IDS],
    books,
  }
  backup.payloadHash = sha256(backup.books)
  mkdirSync(dirname(backupPath), { recursive: true })
  writeFileSync(backupPath, `${JSON.stringify(backup, null, 2)}\n`, { flag: 'wx' })
  const written = JSON.parse(readFileSync(backupPath, 'utf8'))
  if (written.payloadHash !== sha256(written.books)) throw new Error('备份文件写入后哈希复核失败')
  return backup.payloadHash
}

async function executeSafeSync(client, plan, options = {}) {
  validatePlan(plan)
  const before = await loadSnapshot(client, plan.targetBooks, '目标环境')
  const beforeHash = sha256(canonicalBooks(before))
  if (beforeHash !== plan.targetSnapshotHash) throw new Error('目标环境哈希与预检快照不一致')

  if (!options.apply) {
    return { mode: 'dry-run', status: 'PASS', documentIds: [...SAFE_DOCUMENT_IDS], beforeHash }
  }
  if (options.expectedSourcePayloadHash !== plan.sourcePayloadHash) {
    throw new Error('--apply 的预期源哈希不一致')
  }
  if (options.expectedTargetSnapshotHash !== plan.targetSnapshotHash) {
    throw new Error('--apply 的预期目标哈希不一致')
  }
  if (!options.backupPath) throw new Error('--apply 必须提供备份路径')

  const backupHash = writeBackup(before, resolve(options.backupPath))
  await client.$transaction(async tx => {
    const transactionBefore = await loadSnapshot(tx, plan.targetBooks, '事务内目标环境')
    if (sha256(canonicalBooks(transactionBefore)) !== plan.targetSnapshotHash) {
      throw new Error('事务内目标哈希已变化，拒绝替换')
    }
    for (const book of plan.books) {
      await replaceOutlines(tx, book)
    }
    const transactionAfter = await loadSnapshot(tx, plan.books, '事务内写入后目标环境')
    if (sha256(canonicalBooks(transactionAfter)) !== plan.sourcePayloadHash) {
      throw new Error('事务内写入后源哈希复核失败')
    }
  }, { maxWait: 30_000, timeout: 600_000 })

  const after = await loadSnapshot(client, plan.books, '写入后目标环境')
  const afterHash = sha256(canonicalBooks(after))
  if (afterHash !== plan.sourcePayloadHash) throw new Error('写入后源哈希复核失败')
  return {
    mode: 'apply',
    status: 'PASS',
    documentIds: [...SAFE_DOCUMENT_IDS],
    beforeHash,
    afterHash,
    backupPath: resolve(options.backupPath),
    backupHash,
  }
}

function argument(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

function readJson(filePath) {
  return JSON.parse(readFileSync(resolve(filePath), 'utf8'))
}

async function main() {
  const basePath = argument('--base')
  const goldenPath = argument('--golden')
  const approvalPath = argument('--approval')
  if (!basePath || !goldenPath || !approvalPath) {
    throw new Error('必须提供 --base --golden --approval')
  }
  const plan = prepareSafeSync({
    basePayload: readJson(basePath),
    goldenReport: readJson(goldenPath),
    approvalReport: readJson(approvalPath),
  })
  const planOutput = argument('--plan-output')
  if (planOutput) {
    const outputPath = resolve(planOutput)
    mkdirSync(dirname(outputPath), { recursive: true })
    writeFileSync(outputPath, `${JSON.stringify(plan, null, 2)}\n`)
  }

  if (!process.argv.includes('--apply')) {
    process.stdout.write(`${JSON.stringify({
      mode: 'offline-dry-run',
      status: 'PASS',
      documentIds: plan.documentIds,
      sourcePayloadHash: plan.sourcePayloadHash,
      targetSnapshotHash: plan.targetSnapshotHash,
      planOutput: planOutput ? resolve(planOutput) : null,
    }, null, 2)}\n`)
    return
  }

  if (argument('--confirm-document-ids') !== SAFE_DOCUMENT_IDS.join(',')) {
    throw new Error(`--apply 必须传入 --confirm-document-ids ${SAFE_DOCUMENT_IDS.join(',')}`)
  }
  const { PrismaClient } = require('@prisma/client')
  const client = new PrismaClient()
  try {
    const result = await executeSafeSync(client, plan, {
      apply: true,
      backupPath: argument('--backup'),
      expectedSourcePayloadHash: argument('--expected-source-hash'),
      expectedTargetSnapshotHash: argument('--expected-target-hash'),
    })
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
  } finally {
    await client.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.stack || error.message)
    process.exitCode = 1
  })
}

module.exports = {
  SAFE_DOCUMENT_IDS,
  canonicalBooks,
  executeSafeSync,
  prepareSafeSync,
}
