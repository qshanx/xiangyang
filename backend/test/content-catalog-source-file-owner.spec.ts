import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaContentCatalog } from '../src/learning-core/content/adapters/prisma-content-catalog'
import { SourceFileReaderError } from '../src/learning-core/content/adapters/private-source-file-reader'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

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
