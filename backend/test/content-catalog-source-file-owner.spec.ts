import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaContentCatalog } from '../src/learning-core/content/adapters/prisma-content-catalog'
import { SourceFileReaderError } from '../src/learning-core/content/adapters/private-source-file-reader'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'
import { StudentLearningSourceAvailabilityController } from '../src/student/student-learning-material-catalog.controller'

const hash = 'a'.repeat(64)
const document = {
  id: 382,
  fileName: '五年级数学.xlsx',
  fileType: 'xlsx',
  filePath: 'sha256/aa/' + hash,
  fileSizeBytes: 4,
  fileHash: hash,
  qualityStatus: 1,
  chunkStatus: 2,
  knowledgeBase: { id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2, totalChunks: 1 },
}

test('ContentCatalog owns authorized, revision-bound source bytes and rechecks before its first byte', async () => {
  const accessCalls: unknown[] = []
  const readerCalls: any[] = []
  const catalog = new PrismaContentCatalog({
    knowledgeDocument: { findUnique: async () => document },
  } as any, {
    canAccess: async (query: unknown) => { accessCalls.push(query); return true },
  }, undefined, undefined, undefined, {}, undefined, {
    open: async (input: any) => {
      readerCalls.push(input)
      return {
        mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', fileType: 'xlsx', sizeBytes: 4,
        rangeStart: 1, rangeEndInclusive: 3, contentLength: 3, partial: true,
        bytes: (async function* () { await input.beforeFirstByte(); yield new Uint8Array([1, 2, 3]) })(),
      }
    },
  } as any)

  const file = await catalog.openSourceFile({
    requesterRef: 'student:8', documentRef: 'document:382', revisionRef: `sha256:${hash}`,
    range: { kind: 'absolute', start: 1, endInclusive: 3 },
  })

  assert.deepEqual({ ...file, bytes: undefined }, {
    documentRef: 'document:382', revisionRef: `sha256:${hash}`, documentName: '五年级数学.xlsx',
    fileType: 'xlsx', mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    sizeBytes: 4, rangeStart: 1, rangeEndInclusive: 3, contentLength: 3, partial: true, bytes: undefined,
  })
  assert.deepEqual(readerCalls.map(call => ({ locator: call.locator, expectedHash: call.expectedHash, expectedSize: call.expectedSize, expectedFileType: call.expectedFileType, range: call.range })), [{
    locator: 'sha256/aa/' + hash, expectedHash: hash, expectedSize: 4, expectedFileType: 'xlsx', range: { kind: 'absolute', start: 1, endInclusive: 3 },
  }])
  assert.equal(accessCalls.length, 1)
  const bytes: Uint8Array[] = []
  for await (const chunk of file.bytes) bytes.push(chunk)
  assert.deepEqual(bytes, [new Uint8Array([1, 2, 3])])
  assert.equal(accessCalls.length, 2)
})

test('ContentCatalog maps only reader-owned range and version failures without exposing storage details', async () => {
  const catalog = new PrismaContentCatalog({
    knowledgeDocument: { findUnique: async () => document },
  } as any, { canAccess: async () => true }, undefined, undefined, undefined, {}, undefined, {
    open: async () => { throw new SourceFileReaderError('invalid_range', 4) },
  } as any)

  await assert.rejects(
    () => catalog.openSourceFile({ requesterRef: 'student:8', documentRef: 'document:382', revisionRef: `sha256:${hash}`, range: { kind: 'suffix', length: 1 } }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_range' && error.details?.sizeBytes === 4,
  )
})

test('versioned source-file HTTP path opens the cited immutable source after the root advances', async () => {
  const oldHash = 'b'.repeat(64)
  const readerCalls: any[] = []
  const catalog = new PrismaContentCatalog({
    knowledgeDocumentVersion: {
      findFirst: async ({ where }: any) => where.id === 19 && where.documentId === 382 ? {
        id: 19, documentId: 382, sourceFileNameSnapshot: '教材-v19.pdf', sourceFileType: 'pdf', sourceFileSizeBytes: 3, sourceFileHash: oldHash,
        source: { storageObjectRef: 'immutable/textbook-v19.pdf' },
        document: { qualityStatus: 1, chunkStatus: 2, knowledgeBase: { id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2, totalChunks: 1 } },
      } : null,
    },
  } as any, { canAccess: async () => true }, undefined, undefined, undefined, {}, undefined, {
    open: async (input: any) => {
      readerCalls.push(input)
      return {
        mediaType: 'application/pdf', fileType: 'pdf', sizeBytes: 3,
        rangeStart: 0, rangeEndInclusive: 2, contentLength: 3, partial: false,
        bytes: (async function* () { await input.beforeFirstByte(); yield new Uint8Array([0x25, 0x50, 0x44]) })(),
      }
    },
  } as any)
  const controller = new StudentLearningSourceAvailabilityController(catalog)
  const headers: Record<string, string> = {}
  const chunks: Uint8Array[] = []
  let status = 0
  await controller.file(
    { documentRef: 'document:382', documentVersionId: '19', revisionRef: `sha256:${oldHash}` },
    { user: { id: 8, roles: ['student'] }, headers: {} },
    { setHeader(name, value) { headers[name] = value }, status(code) { status = code; return this }, write(chunk) { chunks.push(chunk); return true }, end() {}, destroy() {} },
  )
  assert.equal(status, 200)
  assert.equal(headers.ETag, `"sha256-${oldHash}"`)
  assert.deepEqual(chunks, [new Uint8Array([0x25, 0x50, 0x44])])
  assert.deepEqual(readerCalls.map(call => ({ locator: call.locator, expectedHash: call.expectedHash })), [{ locator: 'immutable/textbook-v19.pdf', expectedHash: oldHash }])
})

test('versioned source-file path rejects revoked access or an unmatched immutable hash', async () => {
  const oldHash = 'c'.repeat(64)
  const version = {
    id: 19, documentId: 382, sourceFileNameSnapshot: '教材-v19.pdf', sourceFileType: 'pdf', sourceFileSizeBytes: 3, sourceFileHash: oldHash,
    source: { storageObjectRef: 'immutable/textbook-v19.pdf' },
    document: { qualityStatus: 1, chunkStatus: 2, knowledgeBase: { id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2, totalChunks: 1 } },
  }
  const denied = new PrismaContentCatalog({ knowledgeDocumentVersion: { findFirst: async () => version } } as any, { canAccess: async () => false })
  await assert.rejects(
    () => denied.openSourceFile({ requesterRef: 'student:8', documentRef: 'document:382', documentVersionId: 19, revisionRef: `sha256:${oldHash}`, range: { kind: 'full' } }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
  )
  const mismatch = new PrismaContentCatalog({ knowledgeDocumentVersion: { findFirst: async () => version } } as any, { canAccess: async () => true })
  await assert.rejects(
    () => mismatch.openSourceFile({ requesterRef: 'student:8', documentRef: 'document:382', documentVersionId: 19, revisionRef: `sha256:${'d'.repeat(64)}`, range: { kind: 'full' } }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'source_version_changed',
  )
})
