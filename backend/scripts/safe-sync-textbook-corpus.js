#!/usr/bin/env node

/**
 * 教材知识库安全同步工具。
 *
 * 设计边界：
 * - 只处理固定的 90 本教材；
 * - 6 本替换解析主数据，62 本只替换目录与 chunk metadata，22 本只验证；
 * - 不复制目标环境的 filePath、PDF、用户、权限、项目绑定或对话正文；
 * - apply 前必须同时确认源 payload hash、目标快照 hash、6 本全替换清单；
 * - 所有数据库写入在同一事务内完成，事务内做最终断言。
 */

const { createHash } = require('node:crypto')
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const { dirname, resolve } = require('node:path')

require('dotenv').config({ path: resolve(__dirname, '../.env') })

const FULL_REPLACE_DOCUMENT_IDS = Object.freeze([439, 443, 446, 459, 466, 467])
const METADATA_DOCUMENT_IDS = Object.freeze([
  382, 383, 385, 386, 389, 390, 392, 393, 394, 395, 396, 398, 399, 400, 401,
  402, 404, 405, 406, 407, 408, 412, 413, 414, 415, 416, 417, 419, 423, 425,
  426, 427, 428, 429, 430, 431, 438, 440, 441, 442, 444, 445, 447, 448, 449,
  450, 453, 454, 457, 458, 462, 463, 468, 469, 470, 473, 474, 475, 476, 477,
  482, 483,
])
const VERIFY_ONLY_DOCUMENT_IDS = Object.freeze([
  420, 421, 422, 433, 434, 435, 436, 437, 451, 452, 455, 456, 460, 461, 464,
  465, 471, 472, 478, 479, 480, 481,
])
const ALL_DOCUMENT_IDS = Object.freeze([
  ...FULL_REPLACE_DOCUMENT_IDS,
  ...METADATA_DOCUMENT_IDS,
  ...VERIFY_ONLY_DOCUMENT_IDS,
].sort((left, right) => left - right))

const CATEGORY_BY_DOCUMENT_ID = new Map([
  ...FULL_REPLACE_DOCUMENT_IDS.map(id => [id, 'full-replace']),
  ...METADATA_DOCUMENT_IDS.map(id => [id, 'outline+metadata']),
  ...VERIFY_ONLY_DOCUMENT_IDS.map(id => [id, 'verify-only']),
])

const DOCUMENT_IDENTITY_KEYS = Object.freeze([
  'id', 'knowledgeBaseId', 'fileName', 'fileType', 'fileSizeBytes', 'fileHash',
  'totalPages', 'totalSheets', 'totalRows',
])
const DOCUMENT_MUTABLE_KEYS = Object.freeze([
  'chunkStatus', 'totalChunks', 'failureReason', 'qualityStatus', 'qualityCheckedAt',
])
const LEGACY_DOC439_CHUNK_INDEX_BY_PAGE = Object.freeze({ 103: 101, 120: 118 })

function assertStaticScope() {
  const union = [
    ...FULL_REPLACE_DOCUMENT_IDS,
    ...METADATA_DOCUMENT_IDS,
    ...VERIFY_ONLY_DOCUMENT_IDS,
  ]
  if (FULL_REPLACE_DOCUMENT_IDS.length !== 6
    || METADATA_DOCUMENT_IDS.length !== 62
    || VERIFY_ONLY_DOCUMENT_IDS.length !== 22
    || union.length !== 90
    || new Set(union).size !== 90) {
    throw new Error('教材同步白名单分组不是 6/62/22 或存在重复')
  }
}
assertStaticScope()

function normalizeForJson(value) {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'bigint') return value.toString()
  if (Array.isArray(value)) return value.map(normalizeForJson)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map(key => [key, normalizeForJson(value[key])]),
    )
  }
  return value
}

function stableStringify(value) {
  return JSON.stringify(normalizeForJson(value))
}

function sha256(value) {
  return createHash('sha256').update(
    typeof value === 'string' ? value : stableStringify(value),
  ).digest('hex')
}

function pick(source, keys) {
  return Object.fromEntries(keys.map(key => [key, source[key]]))
}

function sortRows(rows, keys) {
  return [...rows].sort((left, right) => {
    for (const key of keys) {
      const a = left[key] ?? ''
      const b = right[key] ?? ''
      if (a < b) return -1
      if (a > b) return 1
    }
    return 0
  })
}

function normalizeDocument(document) {
  return {
    ...pick(document, DOCUMENT_IDENTITY_KEYS),
    ...pick(document, DOCUMENT_MUTABLE_KEYS),
  }
}

function normalizeContents(rows) {
  return sortRows(rows.map(row => pick(row, [
    'documentId', 'knowledgeBaseId', 'contentType', 'pageNumber', 'sheetName',
    'rowIndex', 'sectionIndex', 'title', 'content', 'charCount', 'sortOrder', 'metadata',
  ])), ['sortOrder', 'pageNumber', 'sectionIndex'])
}

function normalizeBlocks(rows) {
  return sortRows(rows.map(row => pick(row, [
    'documentId', 'knowledgeBaseId', 'blockIndex', 'blockType', 'content',
    'normalizedContent', 'isPreviewVisible', 'isRagEligible', 'qualityLevel',
    'issueReasons', 'stats', 'source',
  ])), ['blockIndex'])
}

function normalizeChunks(rows) {
  return sortRows(rows.map(row => pick(row, [
    'documentId', 'chunkIndex', 'content', 'contentHash', 'tokenCount',
    'blockIdRange', 'metadata',
  ])), ['chunkIndex'])
}

function normalizeOutlines(rows) {
  return sortRows(rows.map(row => ({
    ...pick(row, [
      'documentId', 'chapterNo', 'chapterLabel', 'chapterTitle', 'chunkStartIndex',
      'chunkEndIndex', 'pageStart', 'pageEnd', 'sourceText', 'confidence', 'sortOrder',
    ]),
    sections: sortRows((row.sections || []).map(section => pick(section, [
      'sectionNo', 'sectionTitle', 'pageNumber', 'sortOrder',
    ])), ['sortOrder', 'sectionNo']),
  })), ['sortOrder', 'chapterNo'])
}

function expectedFromRows(rows) {
  const contents = normalizeContents(rows.contents || [])
  const blocks = normalizeBlocks(rows.blocks || [])
  const chunks = normalizeChunks(rows.chunks || [])
  const outlines = normalizeOutlines(rows.outlines || [])
  const chunkCore = chunks.map(({ metadata: _ignored, ...chunk }) => chunk)
  const chunkMetadata = chunks.map(chunk => pick(chunk, ['documentId', 'chunkIndex', 'metadata']))
  return {
    counts: {
      contents: contents.length,
      blocks: blocks.length,
      chunks: chunks.length,
      outlines: outlines.length,
    },
    hashes: {
      contents: sha256(contents),
      blocks: sha256(blocks),
      chunks: sha256(chunks),
      chunkCore: sha256(chunkCore),
      chunkMetadata: sha256(chunkMetadata),
      outlines: sha256(outlines),
    },
  }
}

function payloadHashInput(payload) {
  return pick(payload, ['schemaVersion', 'exportType', 'categories', 'books'])
}

function buildPayload(books) {
  const payload = {
    schemaVersion: 1,
    exportType: 'SAFE_TEXTBOOK_CORPUS_SYNC',
    categories: {
      fullReplace: [...FULL_REPLACE_DOCUMENT_IDS],
      outlineAndMetadata: [...METADATA_DOCUMENT_IDS],
      verifyOnly: [...VERIFY_ONLY_DOCUMENT_IDS],
    },
    books: [...books].sort((left, right) => left.document.id - right.document.id),
  }
  payload.payloadHash = sha256(payloadHashInput(payload))
  return payload
}

function assertExactIds(actualIds, expectedIds, label) {
  if (stableStringify([...actualIds].sort((a, b) => a - b)) !== stableStringify(expectedIds)) {
    throw new Error(`${label}不等于固定白名单`)
  }
}

function validatePayload(payload) {
  if (!payload || payload.schemaVersion !== 1 || payload.exportType !== 'SAFE_TEXTBOOK_CORPUS_SYNC') {
    throw new Error('同步 payload 类型或版本不正确')
  }
  assertExactIds(payload.categories?.fullReplace || [], FULL_REPLACE_DOCUMENT_IDS, 'full-replace 白名单')
  assertExactIds(payload.categories?.outlineAndMetadata || [], METADATA_DOCUMENT_IDS, 'outline+metadata 白名单')
  assertExactIds(payload.categories?.verifyOnly || [], VERIFY_ONLY_DOCUMENT_IDS, 'verify-only 白名单')
  if (!Array.isArray(payload.books) || payload.books.length !== 90) {
    throw new Error('payload 必须恰好包含白名单 90 本教材')
  }
  assertExactIds(payload.books.map(book => book?.document?.id), ALL_DOCUMENT_IDS, 'payload 教材白名单')
  if (payload.payloadHash !== sha256(payloadHashInput(payload))) {
    throw new Error('payload hash 不一致，数据可能已被篡改')
  }

  for (const book of payload.books) {
    const documentId = book.document.id
    const expectedCategory = CATEGORY_BY_DOCUMENT_ID.get(documentId)
    if (book.category !== expectedCategory) throw new Error(`文档 ${documentId} 的同步类别错误`)
    for (const key of DOCUMENT_IDENTITY_KEYS) {
      if (book.document[key] === undefined) throw new Error(`文档 ${documentId} 缺少身份字段 ${key}`)
    }
    if (!book.expected?.counts || !book.expected?.hashes) {
      throw new Error(`文档 ${documentId} 缺少期望计数或哈希`)
    }
    if (book.category !== 'verify-only') {
      const rowsExpected = expectedFromRows(book.rows || {})
      for (const key of ['chunks', 'outlines']) {
        if (rowsExpected.counts[key] !== book.expected.counts[key]) {
          throw new Error(`文档 ${documentId} payload ${key} count 不一致`)
        }
      }
      for (const key of ['chunks', 'chunkCore', 'chunkMetadata', 'outlines']) {
        if (rowsExpected.hashes[key] !== book.expected.hashes[key]) {
          throw new Error(`文档 ${documentId} payload ${key} hash 不一致`)
        }
      }
      if (book.category === 'full-replace') {
        for (const key of ['contents', 'blocks']) {
          if (rowsExpected.counts[key] !== book.expected.counts[key]) {
            throw new Error(`文档 ${documentId} payload ${key} count 不一致`)
          }
          if (rowsExpected.hashes[key] !== book.expected.hashes[key]) {
            throw new Error(`文档 ${documentId} payload ${key} hash 不一致`)
          }
        }
      }
    }
  }
  return payload
}

function identityDiff(source, target) {
  return DOCUMENT_IDENTITY_KEYS.filter(key => source[key] !== target[key])
}

function classifyTargetSnapshot(payload, snapshot) {
  validatePayload(payload)
  if (!snapshot || !Array.isArray(snapshot.books)) throw new Error('目标快照格式错误')
  const targetById = new Map(snapshot.books.map(book => [book.document.id, book]))
  assertExactIds([...targetById.keys()], ALL_DOCUMENT_IDS, '目标快照教材白名单')
  const plan = { fullReplace: [], metadataOnly: [], verifyOnly: [] }

  for (const source of payload.books) {
    const documentId = source.document.id
    const target = targetById.get(documentId)
    const differences = identityDiff(source.document, target.document)
    if (differences.length) {
      throw new Error(`文档 ${documentId} PDF 身份不一致：${differences.join(',')}`)
    }
    const sourceHashes = source.expected.hashes
    const targetHashes = target.expected.hashes
    if (source.category === 'full-replace') {
      plan.fullReplace.push(documentId)
      continue
    }
    if (source.category === 'outline+metadata') {
      const protectedKeys = ['contents', 'blocks', 'chunkCore']
      const drift = protectedKeys.filter(key => sourceHashes[key] !== targetHashes[key])
      if (drift.length) {
        throw new Error(`文档 ${documentId} 正文主数据漂移（${drift.join(',')}），禁止按元数据模式覆盖`)
      }
      plan.metadataOnly.push(documentId)
      continue
    }
    const allKeys = ['contents', 'blocks', 'chunks', 'outlines']
    const drift = allKeys.filter(key => sourceHashes[key] !== targetHashes[key])
    if (drift.length) {
      throw new Error(`文档 ${documentId} verify-only 数据不一致（${drift.join(',')}）`)
    }
    plan.verifyOnly.push(documentId)
  }
  return plan
}

function assertApplyOptions(options) {
  if (!options.backupPath) throw new Error('--apply 必须提供 --backup')
  if (options.expectedSourceHash !== options.actualSourceHash) {
    throw new Error('--expected-source-hash 与 payload hash 不一致')
  }
  if (options.expectedTargetHash !== options.actualTargetHash) {
    throw new Error('--expected-target-hash 与目标快照 hash 不一致')
  }
  if (options.confirmFullReplaceDocumentIds !== FULL_REPLACE_DOCUMENT_IDS.join(',')) {
    throw new Error(`必须明确确认 6 本全替换清单：${FULL_REPLACE_DOCUMENT_IDS.join(',')}`)
  }
}

function writeBackupExclusive(filePath, data) {
  const absolutePath = resolve(filePath)
  const payload = {
    schemaVersion: 1,
    exportType: 'SAFE_TEXTBOOK_CORPUS_TARGET_BACKUP',
    exportedAt: new Date().toISOString(),
    data,
  }
  payload.payloadHash = sha256(payload.data)
  mkdirSync(dirname(absolutePath), { recursive: true })
  try {
    writeFileSync(absolutePath, `${stableStringify(payload)}\n`, { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error && error.code === 'EEXIST') throw new Error(`备份文件已存在：${absolutePath}`)
    throw error
  }
  const written = JSON.parse(readFileSync(absolutePath, 'utf8'))
  if (written.payloadHash !== sha256(written.data)) throw new Error('备份写后 hash 复核失败')
  return payload.payloadHash
}

async function atomicVerifiedMutation(client, mutate, verify) {
  return client.$transaction(async tx => {
    await mutate(tx)
    await verify(tx)
  }, { maxWait: 30_000, timeout: 1_200_000 })
}

function sourceArray(sources) {
  if (Array.isArray(sources)) return { list: sources, wrap: list => list }
  if (sources && typeof sources === 'object' && Array.isArray(sources.sources)) {
    return { list: sources.sources, wrap: list => ({ ...sources, sources: list }) }
  }
  return { list: [], wrap: list => list }
}

async function migrateDoc439HistoricalSources(tx) {
  const chunks = await tx.knowledgeChunk.findMany({
    where: { documentId: 439, chunkIndex: { in: Object.values(LEGACY_DOC439_CHUNK_INDEX_BY_PAGE) } },
    select: { id: true, documentId: true, chunkIndex: true, metadata: true },
  })
  const chunkByIndex = new Map(chunks.map(chunk => [chunk.chunkIndex, chunk]))
  for (const [pageText, chunkIndex] of Object.entries(LEGACY_DOC439_CHUNK_INDEX_BY_PAGE)) {
    const chunk = chunkByIndex.get(chunkIndex)
    if (!chunk || Number(chunk.metadata?.pageStart) !== Number(pageText)) {
      throw new Error(`文档 439 缺少历史来源页 ${pageText} 对应的 chunkIndex ${chunkIndex}`)
    }
  }

  let references = 0
  let changedMessages = 0
  for (const [modelName, clientModel] of [
    ['chatMessage', tx.chatMessage],
    ['chatMessageV2', tx.chatMessageV2],
  ]) {
    const messages = await clientModel.findMany({ select: { id: true, content: true, sources: true } })
    for (const message of messages) {
      const parsed = sourceArray(message.sources)
      let changed = false
      const next = parsed.list.map(source => {
        if (!source || Number(source.documentId) !== 439) return source
        references += 1
        const chunkIndex = LEGACY_DOC439_CHUNK_INDEX_BY_PAGE[Number(source.pageStart)]
        const chunk = chunkByIndex.get(chunkIndex)
        if (!chunk) throw new Error(`${modelName} ${message.id} 的文档 439 来源无法按页码迁移`)
        if (source.chunkId === chunk.id) return source
        changed = true
        return { ...source, chunkId: chunk.id }
      })
      if (changed) {
        await clientModel.update({ where: { id: message.id }, data: { sources: parsed.wrap(next) } })
        changedMessages += 1
      }
    }
  }
  if (references !== 7) throw new Error(`文档 439 历史来源应为 7 条，实际 ${references} 条`)
  return { references, messages: changedMessages }
}

async function readBookRows(client, documentId) {
  const [contents, blocks, chunks, outlines] = await Promise.all([
    client.documentContent.findMany({ where: { documentId }, orderBy: { sortOrder: 'asc' } }),
    client.documentBlock.findMany({ where: { documentId }, orderBy: { blockIndex: 'asc' } }),
    client.knowledgeChunk.findMany({ where: { documentId }, orderBy: { chunkIndex: 'asc' } }),
    client.documentOutline.findMany({
      where: { documentId },
      orderBy: { sortOrder: 'asc' },
      include: { sections: { orderBy: { sortOrder: 'asc' } } },
    }),
  ])
  return {
    contents: normalizeContents(contents),
    blocks: normalizeBlocks(blocks),
    chunks: normalizeChunks(chunks),
    outlines: normalizeOutlines(outlines),
  }
}

async function loadCorpusBooks(client, { forPayload = false } = {}) {
  const documents = await client.knowledgeDocument.findMany({
    where: { id: { in: [...ALL_DOCUMENT_IDS] } },
    orderBy: { id: 'asc' },
  })
  assertExactIds(documents.map(document => document.id), ALL_DOCUMENT_IDS, '数据库教材白名单')
  const books = []
  for (const document of documents) {
    const category = CATEGORY_BY_DOCUMENT_ID.get(document.id)
    const allRows = await readBookRows(client, document.id)
    const expected = expectedFromRows(allRows)
    let rows = allRows
    if (forPayload && category === 'outline+metadata') {
      rows = { contents: [], blocks: [], chunks: allRows.chunks, outlines: allRows.outlines }
    } else if (forPayload && category === 'verify-only') {
      rows = { contents: [], blocks: [], chunks: [], outlines: [] }
    }
    books.push({
      category,
      document: normalizeDocument(document),
      rows,
      expected,
      targetOnly: forPayload ? undefined : {
        filePath: document.filePath,
        uploadedById: document.uploadedById,
      },
    })
  }
  return books
}

async function exportPayload(client, outputPath) {
  const payload = buildPayload(await loadCorpusBooks(client, { forPayload: true }))
  validatePayload(payload)
  const absolutePath = resolve(outputPath)
  mkdirSync(dirname(absolutePath), { recursive: true })
  writeFileSync(absolutePath, `${stableStringify(payload)}\n`, { flag: 'wx', mode: 0o600 })
  const written = JSON.parse(readFileSync(absolutePath, 'utf8'))
  validatePayload(written)
  return { outputPath: absolutePath, payloadHash: payload.payloadHash, books: payload.books.length }
}

async function loadProtectedState(client, knowledgeBaseIds) {
  const [permissions, projectBindings, v1Messages, v2Messages] = await Promise.all([
    client.knowledgeBasePermission.findMany({
      where: { knowledgeBaseId: { in: knowledgeBaseIds } },
      orderBy: { id: 'asc' },
    }),
    client.projectKnowledgeBase.findMany({
      where: { knowledgeBaseId: { in: knowledgeBaseIds } },
      orderBy: { id: 'asc' },
    }),
    client.chatMessage.findMany({ orderBy: { id: 'asc' } }),
    client.chatMessageV2.findMany({ orderBy: { id: 'asc' } }),
  ])
  const withoutSources = rows => rows.map(({ sources: _sources, ...row }) => row)
  const withoutDoc439Sources = rows => rows.map(message => {
    const parsed = sourceArray(message.sources)
    return {
      id: message.id,
      sources: parsed.wrap(parsed.list.filter(source => Number(source?.documentId) !== 439)),
    }
  })
  const fullReplaceReferenceCounts = Object.fromEntries(
    FULL_REPLACE_DOCUMENT_IDS.map(documentId => [documentId, 0]),
  )
  for (const message of [...v1Messages, ...v2Messages]) {
    for (const source of sourceArray(message.sources).list) {
      const documentId = Number(source?.documentId)
      if (Object.hasOwn(fullReplaceReferenceCounts, documentId)) {
        fullReplaceReferenceCounts[documentId] += 1
      }
    }
  }
  return {
    permissionHash: sha256({ permissions, projectBindings }),
    conversationCoreHash: sha256({
      v1: withoutSources(v1Messages),
      v2: withoutSources(v2Messages),
    }),
    nonDoc439SourcesHash: sha256({
      v1: withoutDoc439Sources(v1Messages),
      v2: withoutDoc439Sources(v2Messages),
    }),
    fullReplaceReferenceCounts,
    permissions,
    projectBindings,
    doc439Messages: {
      v1: v1Messages.filter(message => sourceArray(message.sources).list.some(source => Number(source?.documentId) === 439)),
      v2: v2Messages.filter(message => sourceArray(message.sources).list.some(source => Number(source?.documentId) === 439)),
    },
  }
}

function assertHistoricalReferenceScope(protectedState) {
  for (const documentId of FULL_REPLACE_DOCUMENT_IDS) {
    const expected = documentId === 439 ? 7 : 0
    const actual = Number(protectedState.fullReplaceReferenceCounts?.[documentId] || 0)
    if (actual !== expected) {
      throw new Error(`全替换文档 ${documentId} 的历史来源应为 ${expected} 条，实际 ${actual} 条`)
    }
  }
}

async function loadTargetSnapshot(client) {
  const books = await loadCorpusBooks(client)
  const knowledgeBaseIds = [...new Set(books.map(book => book.document.knowledgeBaseId))].sort((a, b) => a - b)
  const [embeddings, knowledgeBases, protectedState] = await Promise.all([
    client.knowledgeEmbedding.findMany({
      where: { chunk: { documentId: { in: [...ALL_DOCUMENT_IDS] } } },
      orderBy: { id: 'asc' },
      // 向量本体可能占用数百 MB；预检只需证明集合身份与数量，不应把 metadata.vector 载入内存。
      select: {
        id: true,
        chunkId: true,
        vectorId: true,
        embeddingModel: true,
        dimension: true,
      },
    }),
    client.knowledgeBase.findMany({ where: { id: { in: knowledgeBaseIds } }, orderBy: { id: 'asc' } }),
    loadProtectedState(client, knowledgeBaseIds),
  ])
  const snapshot = { books, embeddings, knowledgeBases, protectedState }
  return { snapshot, targetSnapshotHash: sha256(snapshot), knowledgeBaseIds }
}

async function replaceOutlines(tx, book) {
  await tx.documentOutline.deleteMany({ where: { documentId: book.document.id } })
  for (const outline of book.rows.outlines) {
    const { sections, documentId: _documentId, ...chapter } = outline
    await tx.documentOutline.create({
      data: {
        documentId: book.document.id,
        ...chapter,
        sections: { create: sections },
      },
    })
  }
}

async function replaceFullBook(tx, book) {
  const documentId = book.document.id
  await tx.documentOutline.deleteMany({ where: { documentId } })
  await tx.knowledgeChunk.deleteMany({ where: { documentId } })
  await tx.documentBlock.deleteMany({ where: { documentId } })
  await tx.documentContent.deleteMany({ where: { documentId } })
  const { Prisma } = require('@prisma/client')
  const dbNull = value => value === null ? Prisma.DbNull : value
  const contents = book.rows.contents.map(row => ({ ...row, metadata: dbNull(row.metadata) }))
  const blocks = book.rows.blocks.map(row => ({
    ...row,
    issueReasons: dbNull(row.issueReasons),
    stats: dbNull(row.stats),
    source: dbNull(row.source),
  }))
  const chunks = book.rows.chunks.map(row => ({
    ...row,
    blockIdRange: dbNull(row.blockIdRange),
    metadata: dbNull(row.metadata),
  }))
  if (contents.length) await tx.documentContent.createMany({ data: contents })
  if (blocks.length) await tx.documentBlock.createMany({ data: blocks })
  if (chunks.length) await tx.knowledgeChunk.createMany({ data: chunks })
  await replaceOutlines(tx, book)
  await tx.knowledgeDocument.update({
    where: { id: documentId },
    data: pick(book.document, DOCUMENT_MUTABLE_KEYS),
  })
}

async function replaceMetadata(tx, book) {
  const documentId = book.document.id
  const { Prisma } = require('@prisma/client')
  const existing = await tx.knowledgeChunk.findMany({
    where: { documentId },
    select: { id: true, chunkIndex: true },
  })
  const idByIndex = new Map(existing.map(chunk => [chunk.chunkIndex, chunk.id]))
  if (existing.length !== book.rows.chunks.length) {
    throw new Error(`文档 ${documentId} chunk 数量变化，拒绝只更新 metadata`)
  }
  for (const chunk of book.rows.chunks) {
    const id = idByIndex.get(chunk.chunkIndex)
    if (!id) throw new Error(`文档 ${documentId} 缺少 chunkIndex ${chunk.chunkIndex}`)
    await tx.knowledgeChunk.update({
      where: { id },
      data: { metadata: chunk.metadata === null ? Prisma.DbNull : chunk.metadata },
    })
  }
  await replaceOutlines(tx, book)
}

async function recomputeKnowledgeBaseStates(tx, knowledgeBaseIds) {
  for (const knowledgeBaseId of knowledgeBaseIds) {
    const totalChunks = await tx.knowledgeChunk.count({
      where: { document: { knowledgeBaseId } },
    })
    await tx.knowledgeBase.update({
      where: { id: knowledgeBaseId },
      data: {
        totalChunks,
        parseStatus: totalChunks > 0 ? 2 : 0,
        // 本同步只允许 lexical 模式；该状态表示知识库可检索，不表示仍有向量。
        embeddingStatus: totalChunks > 0 ? 2 : 0,
      },
    })
  }
  for (const documentId of ALL_DOCUMENT_IDS) {
    const totalChunks = await tx.knowledgeChunk.count({ where: { documentId } })
    await tx.knowledgeDocument.update({
      where: { id: documentId },
      data: { totalChunks, chunkStatus: totalChunks > 0 ? 2 : 0 },
    })
  }
}

function assertSourceMatchesTarget(payload, snapshot) {
  const targetById = new Map(snapshot.books.map(book => [book.document.id, book]))
  for (const source of payload.books) {
    const target = targetById.get(source.document.id)
    for (const key of ['contents', 'blocks', 'chunks', 'outlines']) {
      if (source.expected.hashes[key] !== target.expected.hashes[key]) {
        throw new Error(`写入后文档 ${source.document.id} 的 ${key} hash 未达到源数据`)
      }
    }
  }
}

async function assertDoc439SourcesResolvable(client) {
  const existingChunkIds = new Set((await client.knowledgeChunk.findMany({
    where: { documentId: 439 },
    select: { id: true },
  })).map(chunk => chunk.id))
  let references = 0
  for (const model of [client.chatMessage, client.chatMessageV2]) {
    const messages = await model.findMany({ select: { id: true, sources: true } })
    for (const message of messages) {
      for (const source of sourceArray(message.sources).list) {
        if (Number(source?.documentId) !== 439) continue
        references += 1
        if (!existingChunkIds.has(source.chunkId)) {
          throw new Error(`历史消息 ${message.id} 的文档 439 chunkId 不可解析`)
        }
      }
    }
  }
  if (references !== 7) throw new Error(`写入后文档 439 历史来源不是 7 条`)
}

async function executeSafeSync(client, payload, options = {}) {
  validatePayload(payload)
  const before = await loadTargetSnapshot(client)
  const plan = classifyTargetSnapshot(payload, before.snapshot)
  assertHistoricalReferenceScope(before.snapshot.protectedState)
  if (!options.apply) {
    return {
      mode: 'dry-run',
      status: 'PASS',
      payloadHash: payload.payloadHash,
      targetSnapshotHash: before.targetSnapshotHash,
      plan,
      embeddingsToDelete: before.snapshot.embeddings.length,
      knowledgeBaseIds: before.knowledgeBaseIds,
    }
  }
  if ((options.embeddingProvider || process.env.EMBEDDING_PROVIDER) !== 'lexical') {
    throw new Error('--apply 仅允许在 EMBEDDING_PROVIDER=lexical 时执行')
  }
  assertApplyOptions({
    expectedSourceHash: options.expectedSourceHash,
    actualSourceHash: payload.payloadHash,
    expectedTargetHash: options.expectedTargetHash,
    actualTargetHash: before.targetSnapshotHash,
    confirmFullReplaceDocumentIds: options.confirmFullReplaceDocumentIds,
    backupPath: options.backupPath,
  })
  const backupHash = writeBackupExclusive(options.backupPath, before.snapshot)
  const protectedBefore = before.snapshot.protectedState

  await atomicVerifiedMutation(client, async tx => {
    const transactionBefore = await loadTargetSnapshot(tx)
    if (transactionBefore.targetSnapshotHash !== before.targetSnapshotHash) {
      throw new Error('事务内目标快照已变化，拒绝执行')
    }
    await tx.knowledgeEmbedding.deleteMany({
      where: { chunk: { documentId: { in: [...ALL_DOCUMENT_IDS] } } },
    })
    const sourceById = new Map(payload.books.map(book => [book.document.id, book]))
    for (const documentId of FULL_REPLACE_DOCUMENT_IDS) {
      await replaceFullBook(tx, sourceById.get(documentId))
    }
    for (const documentId of METADATA_DOCUMENT_IDS) {
      await replaceMetadata(tx, sourceById.get(documentId))
    }
    await migrateDoc439HistoricalSources(tx)
    await recomputeKnowledgeBaseStates(tx, before.knowledgeBaseIds)
  }, async tx => {
    const after = await loadTargetSnapshot(tx)
    assertSourceMatchesTarget(payload, after.snapshot)
    if (after.snapshot.embeddings.length !== 0) throw new Error('写入后 90 本教材 embedding 未清零')
    if (after.snapshot.protectedState.permissionHash !== protectedBefore.permissionHash) {
      throw new Error('权限或项目知识库绑定在事务中发生变化')
    }
    if (after.snapshot.protectedState.conversationCoreHash !== protectedBefore.conversationCoreHash) {
      throw new Error('历史对话正文或非来源字段在事务中发生变化')
    }
    if (after.snapshot.protectedState.nonDoc439SourcesHash !== protectedBefore.nonDoc439SourcesHash) {
      throw new Error('文档 439 之外的历史来源在事务中发生变化')
    }
    assertHistoricalReferenceScope(after.snapshot.protectedState)
    for (const book of after.snapshot.books) {
      const beforeBook = before.snapshot.books.find(item => item.document.id === book.document.id)
      if (book.targetOnly.filePath !== beforeBook.targetOnly.filePath
        || book.targetOnly.uploadedById !== beforeBook.targetOnly.uploadedById) {
        throw new Error(`文档 ${book.document.id} 的 filePath 或 uploader 被修改`)
      }
    }
    await assertDoc439SourcesResolvable(tx)
  })

  const after = await loadTargetSnapshot(client)
  assertSourceMatchesTarget(payload, after.snapshot)
  return {
    mode: 'apply',
    status: 'PASS',
    payloadHash: payload.payloadHash,
    beforeTargetSnapshotHash: before.targetSnapshotHash,
    afterTargetSnapshotHash: after.targetSnapshotHash,
    backupPath: resolve(options.backupPath),
    backupHash,
    plan,
  }
}

function argument(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

function readJson(filePath) {
  return JSON.parse(readFileSync(resolve(filePath), 'utf8'))
}

function usage() {
  return [
    '导出：node scripts/safe-sync-textbook-corpus.js --export <payload.json>',
    '预检：node scripts/safe-sync-textbook-corpus.js --input <payload.json> --dry-run',
    '执行：EMBEDDING_PROVIDER=lexical node scripts/safe-sync-textbook-corpus.js --input <payload.json> --apply',
    '      --backup <backup.json> --expected-source-hash <hash> --expected-target-hash <hash>',
    `      --confirm-full-replace-document-ids ${FULL_REPLACE_DOCUMENT_IDS.join(',')}`,
  ].join('\n')
}

async function main() {
  const exportPath = argument('--export')
  const inputPath = argument('--input')
  const apply = process.argv.includes('--apply')
  const dryRun = process.argv.includes('--dry-run')
  if (Boolean(exportPath) === Boolean(inputPath) || (inputPath && apply === dryRun)) {
    throw new Error(`参数组合错误\n${usage()}`)
  }
  const { PrismaClient } = require('@prisma/client')
  const client = new PrismaClient()
  try {
    if (exportPath) {
      process.stdout.write(`${stableStringify({ mode: 'export', status: 'PASS', ...await exportPayload(client, exportPath) })}\n`)
      return
    }
    const payload = readJson(inputPath)
    const result = await executeSafeSync(client, payload, {
      apply,
      backupPath: argument('--backup'),
      expectedSourceHash: argument('--expected-source-hash'),
      expectedTargetHash: argument('--expected-target-hash'),
      confirmFullReplaceDocumentIds: argument('--confirm-full-replace-document-ids'),
    })
    process.stdout.write(`${stableStringify(result)}\n`)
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
  ALL_DOCUMENT_IDS,
  FULL_REPLACE_DOCUMENT_IDS,
  METADATA_DOCUMENT_IDS,
  VERIFY_ONLY_DOCUMENT_IDS,
  assertApplyOptions,
  atomicVerifiedMutation,
  buildPayload,
  classifyTargetSnapshot,
  executeSafeSync,
  exportPayload,
  migrateDoc439HistoricalSources,
  sha256,
  stableStringify,
  validatePayload,
  writeBackupExclusive,
}
