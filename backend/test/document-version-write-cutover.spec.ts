import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { DocumentVersionWriteCutover } from '../src/knowledge-admin/document-version-write-cutover.service'
import { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { createHash } from 'node:crypto'
import { DocumentVersioningService } from '../src/knowledge-admin/document-versioning.service'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const issue128DatabaseUrl = process.env.ISSUE_B2B_DATABASE_URL

async function createReceiptBoundBuildingAttempt(prisma: PrismaClient, suffix: string, leaseExpiresAt = new Date(Date.now() + 5 * 60_000)) {
  const sourceHash = hash('source:' + suffix)
  const user = await prisma.user.create({ data: { username: 'issue128receipt_' + suffix, password: 'x', name: 'Issue 128' } })
  const kb = await prisma.knowledgeBase.create({ data: { name: 'issue128receipt-' + suffix, createdById: user.id } })
  const document = await prisma.knowledgeDocument.create({ data: {
    knowledgeBaseId: kb.id, fileName: 'source.txt', fileType: 'text/plain', fileSizeBytes: 1,
    filePath: 'staging/' + suffix, fileHash: sourceHash, uploadedById: user.id,
  } })
  const reservation = await prisma.documentVersionSourceReservation.create({ data: {
    knowledgeBaseId: kb.id, sourceSha256: sourceHash, documentId: document.id, createdById: user.id,
  } })
  const attemptToken = 'lease-' + suffix
  const version = await prisma.knowledgeDocumentVersion.create({ data: {
    versionRef: 'document-version:' + document.id + ':1', documentId: document.id, generation: 1,
    idempotencyKey: 'issue128-receipt-' + suffix, canonicalInputFingerprint: hash('input:' + suffix),
    attemptTokenHash: hash(attemptToken), documentKind: 'generic', retrievalMode: 'lexical',
    versionPolicyFingerprint: hash('policy:' + suffix), status: 'building', sourceFileNameSnapshot: 'source.txt',
    sourceFileType: 'text/plain', sourceFileSizeBytes: 1, sourceFileHash: sourceHash, createdById: user.id,
  } })
  await prisma.documentVersionSource.create({ data: {
    sourceRef: 'document-source:' + suffix, documentVersionId: version.id, storageObjectRef: 'immutable/' + suffix,
    fileNameSnapshot: 'source.txt', mediaType: 'text/plain', sizeBytes: 1, sha256: sourceHash,
  } })
  const canonicalIdentity = 'upload:v1:' + kb.id + ':' + sourceHash
  const receipt = await prisma.documentVersionWriteReceipt.create({ data: {
    commandRef: 'document-write:' + suffix, entryKind: 'upload', canonicalIdentity,
    canonicalFingerprint: hash(JSON.stringify({ actorId: user.id, archiveCommandRef: null, archiveMemberPosition: null, canonicalIdentity, entryKind: 'upload', fileName: 'source.txt', fileType: 'text/plain', knowledgeBaseId: kb.id, normalizedName: null, previewReceipt: null, sha256: sourceHash, sizeBytes: 1 })), knowledgeBaseId: kb.id, actorId: user.id,
    sourceSha256: sourceHash, sourceSizeBytes: 1, reservationId: reservation.id, documentId: document.id,
    versionRef: version.versionRef, status: 'building', leaseTokenHash: hash(attemptToken), leaseExpiresAt,
    createdAt: new Date(leaseExpiresAt.valueOf() - 60_000),
  } })
  return { user, kb, document, reservation, version, receipt, sourceHash, attemptToken }
}

async function removeReceiptBoundAttempt(prisma: PrismaClient, kbId: number, userId: number) {
  await prisma.documentVersionWriteReceipt.deleteMany({ where: { knowledgeBaseId: kbId } })
  const versions = await prisma.knowledgeDocumentVersion.findMany({ where: { document: { knowledgeBaseId: kbId } }, select: { id: true } })
  if (versions.length) {
    const versionIds = versions.map(version => version.id)
    await prisma.documentSectionVersion.deleteMany({ where: { documentVersionId: { in: versionIds } } })
    await prisma.documentOutlineVersion.deleteMany({ where: { documentVersionId: { in: versionIds } } })
    await prisma.documentVersionChunk.deleteMany({ where: { documentVersionId: { in: versionIds } } })
    await prisma.documentVersionBlock.deleteMany({ where: { documentVersionId: { in: versionIds } } })
    await prisma.documentVersionContent.deleteMany({ where: { documentVersionId: { in: versionIds } } })
    await prisma.documentVersionSource.deleteMany({ where: { documentVersionId: { in: versionIds } } })
    await prisma.knowledgeDocumentVersion.deleteMany({ where: { id: { in: versionIds } } })
  }
  await prisma.documentVersionSourceReservation.deleteMany({ where: { knowledgeBaseId: kbId } })
  await prisma.knowledgeDocument.deleteMany({ where: { knowledgeBaseId: kbId } })
  await prisma.knowledgeBase.deleteMany({ where: { id: kbId } })
  await prisma.user.deleteMany({ where: { id: userId } })
}

function artifactInput(fixture: Awaited<ReturnType<typeof createReceiptBoundBuildingAttempt>>, versionStateVersion: number, receiptStateVersion: number) {
  const content = 'x'
  const contentHash = hash(content)
  const structureContentHash = hash(JSON.stringify({
    blocks: [{ hash: contentHash, index: 0 }], chunks: [{ hash: contentHash, index: 0 }],
    contents: [{ hash: contentHash, index: 0 }], outlines: [], sections: [],
  }))
  return {
    versionRef: fixture.version.versionRef, attemptToken: fixture.attemptToken, expectedStateVersion: versionStateVersion,
    receiptGuard: { commandRef: fixture.receipt.commandRef, expectedReceiptStateVersion: receiptStateVersion, leaseToken: fixture.attemptToken },
    contents: [{ contentRef: `document-content-version:${fixture.version.versionRef}:0`, contentType: 'PAGE', content, charCount: 1, sortOrder: 0, contentHash }],
    blocks: [{ blockRef: `document-block-version:${fixture.version.versionRef}:0`, blockIndex: 0, blockType: 'TEXT', content, normalizedContent: content, isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', contentHash }],
    chunks: [{ chunkRef: `document-chunk-version:${fixture.version.versionRef}:0`, chunkIndex: 0, content, contentHash, tokenCount: 1 }],
    outlines: [], sections: [], manifest: { contents: 1, blocks: 1, chunks: 1, outline: 'not_applicable', section: 'not_applicable' }, structureContentHash,
    rootProjection: { fileName: 'source.txt', fileType: 'text/plain', fileSizeBytes: 1, filePath: 'ignored', fileHash: fixture.sourceHash, chunkStatus: 2, totalChunks: 1, totalPages: 0, totalSheets: 0, totalRows: 0, failureReason: null, qualityStatus: 1, qualityCheckedAt: new Date('2026-08-28T00:00:00.000Z') },
  }
}

function withSingleCasFailure(prisma: PrismaClient, target: 'version' | 'receipt', id: number) {
  return {
    $transaction: (callback: (tx: any) => unknown) => prisma.$transaction(async tx => callback(new Proxy(tx as any, {
      get(transaction, property, receiver) {
        const value = Reflect.get(transaction, property, receiver)
        const model = target === 'version' ? 'knowledgeDocumentVersion' : 'documentVersionWriteReceipt'
        if (property !== model) return value
        return new Proxy(value, {
          get(delegate, method, delegateReceiver) {
            const original = Reflect.get(delegate, method, delegateReceiver)
            if (method !== 'updateMany') return original
            return async (args: unknown) => {
              const table = target === 'version' ? 'knowledge_document_versions' : 'document_version_write_receipts'
              await (transaction as any).$executeRawUnsafe(`UPDATE rag."${table}" SET "state_version" = "state_version" + 1 WHERE "id" = $1`, id)
              return original.call(delegate, args)
            }
          },
        })
      },
    }))),
  }
}

test('write cutover is disabled unless its environment value is exactly enabled', () => {
  for (const value of [undefined, '', 'off', 'ENABLED', 'true', ' enabled ']) {
    assert.equal(DocumentVersionWriteCutover.isEnabled(value), false)
  }
  assert.equal(DocumentVersionWriteCutover.isEnabled('enabled'), true)
})

test('ready verified replay classification rejects changed actor, manifest and target without writes', async () => {
  let receipt: any
  const service = new DocumentVersionWriteCutover({ documentVersionWriteReceipt: { findUnique: async () => receipt } } as any, {} as any)
  const input = { knowledgeBaseId: 70, actorId: 7, incomingPath: 'fixture.pdf', fileName: 'fixture.pdf', fileType: 'pdf', expectedSourceHash: 'a'.repeat(64), reviewFingerprint: 'b'.repeat(64), targetDocumentId: 519, sourceSizeBytes: 7 }
  const command = { ...input, entryKind: 'verified_import' }
  const canonicalIdentity = await (service as any).canonicalIdentity(command, input.expectedSourceHash)
  receipt = { status: 'ready', documentId: 519, canonicalFingerprint: (service as any).fingerprint({ ...command, canonicalIdentity }, input.expectedSourceHash, 7) }
  assert.equal(await service.hasReadyVerifiedTextbookReplay(input), true)
  for (const change of [{ actorId: 8 }, { reviewFingerprint: 'c'.repeat(64) }, { targetDocumentId: 520 }, { sourceSizeBytes: 8 }]) {
    await assert.rejects(service.hasReadyVerifiedTextbookReplay({ ...input, ...change }), /idempotency_conflict/)
  }
  receipt.status = 'building'
  assert.equal(await service.hasReadyVerifiedTextbookReplay(input), false)
})

test('cutover creates one reservation/root then distinct command receipts for a duplicate source', async () => {
  const { DocumentVersionWriteCutover } = await import('../src/knowledge-admin/document-version-write-cutover.service')
  const receipts: any[] = []
  let reservation: any
  let rootId = 40
  let cleaned = 0
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    documentVersionWriteReceipt: {
      findUnique: async ({ where }: any) => where.commandRef
        ? receipts.find(receipt => receipt.commandRef === where.commandRef)
        : receipts.find(receipt => receipt.entryKind === where.entryKind_canonicalIdentity.entryKind && receipt.canonicalIdentity === where.entryKind_canonicalIdentity.canonicalIdentity),
      create: async ({ data }: any) => { const receipt = { id: receipts.length + 1, ...data }; receipts.push(receipt); return receipt },
    },
    documentVersionSourceReservation: {
      findUnique: async () => reservation,
      create: async ({ data }: any) => { reservation = { id: 1, ...data }; return reservation },
    },
    knowledgeDocument: {
      create: async () => ({ id: rootId++, fileName: 'a.txt', fileType: 'txt', fileSizeBytes: 3, fileHash: 'a'.repeat(64), chunkStatus: 0, totalChunks: 0 }),
      findUnique: async ({ where }: any) => ({ id: where.id, fileName: 'a.txt', fileType: 'txt', fileSizeBytes: 3, fileHash: 'a'.repeat(64), chunkStatus: 0, totalChunks: 0 }),
    },
  }
  const service = new DocumentVersionWriteCutover({ $transaction: async (callback: any) => callback(tx) } as any, {
    acceptStaging: async () => ({ storageObjectRef: 'staging/receipt/source', sha256: 'a'.repeat(64), sizeBytes: 3 }),
    authorizeStagingCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }),
    cleanupStaging: async () => { cleaned++ },
  } as any)
  const first = await service.accept({ entryKind: 'upload', knowledgeBaseId: 3, actorId: 7, incomingPath: '/trusted/a.txt', fileName: 'a.txt', fileType: 'txt' })
  const archive = await service.acceptArchive({ knowledgeBaseId: 3, actorId: 7, incomingPath: '/trusted/archive.zip', fileName: 'archive.zip', fileType: 'zip' })
  const replay = await service.accept({ entryKind: 'zip_member', knowledgeBaseId: 3, actorId: 7, incomingPath: '/trusted/a.txt', fileName: 'a.txt', fileType: 'txt', archiveCommandRef: archive.commandRef, archiveMemberPosition: 0, normalizedName: 'a.txt' })
  const sameUpload = await service.accept({ entryKind: 'upload', knowledgeBaseId: 3, actorId: 7, incomingPath: '/trusted/a.txt', fileName: 'a.txt', fileType: 'txt' })
  const nextPosition = await service.accept({ entryKind: 'zip_member', knowledgeBaseId: 3, actorId: 7, incomingPath: '/trusted/a.txt', fileName: 'a.txt', fileType: 'txt', archiveCommandRef: archive.commandRef, archiveMemberPosition: 1, normalizedName: 'a.txt' })
  assert.equal(first.documentId, 40)
  assert.equal(replay.documentId, 40)
  assert.equal(replay.duplicate, true)
  assert.equal(sameUpload.commandRef, first.commandRef)
  assert.notEqual(nextPosition.commandRef, replay.commandRef)
  assert.equal(cleaned, 3)
  assert.equal(receipts.length, 4)
})

test('verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root', async () => {
  let cleaned = 0
  const service = new DocumentVersionWriteCutover({ $transaction: async () => { throw new Error('must not write') } } as any, {
    acceptStaging: async () => ({ storageObjectRef: 'staging/verified/source', sha256: 'b'.repeat(64), sizeBytes: 3 }),
    authorizeStagingCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }),
    cleanupStaging: async () => { cleaned++ },
  } as any)

  await assert.rejects(service.acceptVerifiedTextbook({
    knowledgeBaseId: 3, actorId: 7, incomingPath: '/trusted/book.pdf', fileName: 'book.pdf', fileType: 'pdf', expectedSourceHash: 'a'.repeat(64), reviewFingerprint: 'c'.repeat(64),
  }), /哈希不一致/)
  assert.equal(cleaned, 1)
})

test('verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base', async () => {
  const receipts: any[] = []
  const reservations: any[] = []
  const root = { id: 392, knowledgeBaseId: 56, fileName: '八年级上册数学.pdf', fileType: 'pdf', fileSizeBytes: 100, fileHash: 'a'.repeat(64), chunkStatus: 2, totalChunks: 106 }
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    documentVersionWriteReceipt: {
      findUnique: async () => null,
      create: async ({ data }: any) => { const receipt = { id: receipts.length + 1, ...data }; receipts.push(receipt); return receipt },
    },
    documentVersionSourceReservation: {
      findUnique: async () => reservations[0] ?? null,
      create: async ({ data }: any) => { const reservation = { id: 1, ...data }; reservations.push(reservation); return reservation },
    },
    knowledgeDocument: {
      findFirst: async ({ where }: any) => where.id === root.id && where.knowledgeBaseId === root.knowledgeBaseId ? root : null,
      findUnique: async ({ where }: any) => where.id === root.id ? root : null,
      create: async () => assert.fail('原位替换不得新增文档根'),
    },
  }
  const service = new DocumentVersionWriteCutover({ $transaction: async (callback: any) => callback(tx) } as any, {
    acceptStaging: async () => ({ storageObjectRef: 'staging/grade8/source', sha256: 'a'.repeat(64), sizeBytes: 100 }),
    authorizeStagingCleanup: async () => ({ storageObjectRef: 'staging/grade8/source', authorizationRef: 'test' }),
    cleanupStaging: async () => undefined,
  } as any)

  const accepted = await service.acceptVerifiedTextbook({
    knowledgeBaseId: 56, actorId: 7, targetDocumentId: 392, incomingPath: '/private/book.pdf',
    fileName: root.fileName, fileType: 'pdf', expectedSourceHash: 'a'.repeat(64), reviewFingerprint: 'b'.repeat(64),
  })
  assert.equal(accepted.documentId, 392)
  assert.equal(reservations[0].documentId, 392)
  assert.match(receipts[0].canonicalIdentity, /:392:/)
})

test('verified textbook replacement rejects an existing root whose PDF hash differs from the verified source', async () => {
  let writes = 0
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    documentVersionWriteReceipt: { findUnique: async () => null, create: async () => { writes++; return {} } },
    documentVersionSourceReservation: { findUnique: async () => null, create: async () => { writes++; return {} } },
    knowledgeDocument: {
      findFirst: async () => ({ id: 392, knowledgeBaseId: 56, fileType: 'pdf', fileHash: 'b'.repeat(64) }),
      create: async () => { writes++; return {} },
    },
  }
  const service = new DocumentVersionWriteCutover({ $transaction: async (callback: any) => callback(tx) } as any, {
    acceptStaging: async () => ({ storageObjectRef: 'staging/grade8/source', sha256: 'a'.repeat(64), sizeBytes: 100 }),
    authorizeStagingCleanup: async () => ({ storageObjectRef: 'staging/grade8/source', authorizationRef: 'test' }),
    cleanupStaging: async () => undefined,
  } as any)

  await assert.rejects(service.acceptVerifiedTextbook({
    knowledgeBaseId: 56, actorId: 7, targetDocumentId: 392, incomingPath: '/private/book.pdf',
    fileName: '八年级上册数学.pdf', fileType: 'pdf', expectedSourceHash: 'a'.repeat(64), reviewFingerprint: 'b'.repeat(64),
  }), /PDF SHA-256 与导入原文件不一致/)
  assert.equal(writes, 0)
})

test('PostgreSQL reservation makes two online commands with one KB/hash share exactly one root', async (t) => {
  const url = process.env.ISSUE_B2B_DATABASE_URL
  if (!url) { t.skip('ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract'); return }
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const suffix = randomUUID().replace(/-/g, '')
  let userId: number | undefined
  let kbId: number | undefined
  try {
    const user = await prisma.user.create({ data: { username: 'issue128_' + suffix, password: 'x', name: 'Issue 128' } })
    userId = user.id
    const kb = await prisma.knowledgeBase.create({ data: { name: 'issue128-' + suffix, createdById: user.id } })
    kbId = kb.id
    const storage = {
      acceptStaging: async () => ({ storageObjectRef: 'staging/issue128/' + suffix, sha256: 'a'.repeat(64), sizeBytes: 3 }),
      authorizeStagingCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }),
      cleanupStaging: async () => undefined,
    }
    const service = new DocumentVersionWriteCutover(prisma, storage as any)
    const first = await service.accept({ entryKind: 'upload', knowledgeBaseId: kb.id, actorId: user.id, incomingPath: '/trusted/a.txt', fileName: 'a.txt', fileType: 'txt' })
    const archive = await service.acceptArchive({ knowledgeBaseId: kb.id, actorId: user.id, incomingPath: '/trusted/archive.zip', fileName: 'archive.zip', fileType: 'zip' })
    const second = await service.accept({ entryKind: 'zip_member', knowledgeBaseId: kb.id, actorId: user.id, incomingPath: '/trusted/a.txt', fileName: 'a.txt', fileType: 'txt', archiveCommandRef: archive.commandRef, archiveMemberPosition: 0, normalizedName: 'a.txt' })
    assert.equal(first.documentId, second.documentId)
    assert.equal(second.duplicate, true)
    assert.equal(await prisma.documentVersionSourceReservation.count({ where: { knowledgeBaseId: kb.id, sourceSha256: 'a'.repeat(64) } }), 1)
    assert.equal(await prisma.documentVersionWriteReceipt.count({ where: { knowledgeBaseId: kb.id } }), 3)
    await prisma.documentVersionWriteReceipt.deleteMany({ where: { knowledgeBaseId: kb.id } })
    await prisma.documentVersionSourceReservation.deleteMany({ where: { knowledgeBaseId: kb.id } })
    await prisma.knowledgeDocument.deleteMany({ where: { knowledgeBaseId: kb.id } })
    await prisma.knowledgeBase.delete({ where: { id: kb.id } }); kbId = undefined
    await prisma.user.delete({ where: { id: user.id } }); userId = undefined
  } finally {
    if (kbId) {
      await prisma.documentVersionWriteReceipt.deleteMany({ where: { knowledgeBaseId: kbId } })
      await prisma.documentVersionSourceReservation.deleteMany({ where: { knowledgeBaseId: kbId } })
      await prisma.knowledgeDocument.deleteMany({ where: { knowledgeBaseId: kbId } })
      await prisma.knowledgeBase.deleteMany({ where: { id: kbId } })
    }
    if (userId) await prisma.user.deleteMany({ where: { id: userId } })
    await prisma.$disconnect()
  }
})

test('PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically', async (t) => {
  if (!issue128DatabaseUrl) { t.skip('ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract'); return }
  const prisma = new PrismaClient({ datasources: { db: { url: issue128DatabaseUrl } } })
  const suffix = randomUUID().replace(/-/g, '')
  let userId: number | undefined; let kbId: number | undefined
  try {
    const sourceHash = hash('atomic-begin:' + suffix)
    const user = await prisma.user.create({ data: { username: 'issue128begin_' + suffix, password: 'x', name: 'Issue 128' } }); userId = user.id
    const kb = await prisma.knowledgeBase.create({ data: { name: 'issue128begin-' + suffix, createdById: user.id } }); kbId = kb.id
    const document = await prisma.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'source.txt', fileType: 'text/plain', fileSizeBytes: 1, filePath: 'staging/' + suffix, fileHash: sourceHash, uploadedById: user.id } })
    const reservation = await prisma.documentVersionSourceReservation.create({ data: { knowledgeBaseId: kb.id, sourceSha256: sourceHash, documentId: document.id, createdById: user.id } })
    const receipt = await prisma.documentVersionWriteReceipt.create({ data: { commandRef: 'document-write:begin-' + suffix, entryKind: 'upload', canonicalIdentity: 'upload:v1:' + kb.id + ':' + sourceHash, canonicalFingerprint: hash('begin:' + suffix), knowledgeBaseId: kb.id, actorId: user.id, sourceSha256: sourceHash, sourceSizeBytes: 1, stagingObjectRef: 'staging/' + suffix, reservationId: reservation.id, documentId: document.id, status: 'accepted' } })
    let staged = 0; let cleaned = 0
    const versioning = new DocumentVersioningService(prisma, {
      stageImmutable: async () => ({ storageObjectRef: 'immutable/' + suffix + '/' + ++staged, sha256: sourceHash, sizeBytes: 1 }),
      authorizeCleanup: async storageObjectRef => ({ storageObjectRef, authorizationRef: 'test' }),
      cleanupUnbound: async () => { cleaned++ },
    } as any)
    const input: any = { documentId: document.id, createdById: user.id, idempotencyKey: 'begin:' + suffix, documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: hash('policy:' + suffix), source: { storageObjectRef: 'staging/' + suffix, fileName: 'source.txt', mediaType: 'text/plain', sizeBytes: 1, sha256: sourceHash }, commandRef: receipt.commandRef, expectedReceiptStateVersion: receipt.stateVersion, leaseExpiresAt: new Date(Date.now() + 60_000) }
    const attempt = await versioning.beginReceiptBound(input)
    const [afterReceipt, version, sources] = await Promise.all([prisma.documentVersionWriteReceipt.findUniqueOrThrow({ where: { id: receipt.id } }), prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: attempt.versionRef } }), prisma.documentVersionSource.count({ where: { documentVersion: { documentId: document.id } } })])
    assert.equal(afterReceipt.status, 'building'); assert.equal(afterReceipt.versionRef, attempt.versionRef); assert.equal(version.status, 'building'); assert.equal(sources, 1)
    await assert.rejects(versioning.beginReceiptBound(input))
    assert.equal(cleaned, 1)
  } finally {
    if (kbId && userId) await removeReceiptBoundAttempt(prisma, kbId, userId)
    await prisma.$disconnect()
  }
})

test('PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker', async (t) => {
  const url = process.env.ISSUE_B2B_DATABASE_URL
  if (!url) { t.skip('ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract'); return }
  const prisma = new PrismaClient({ datasources: { db: { url } } }); const suffix = randomUUID().replace(/-/g, '')
  const hash = (value: string) => createHash('sha256').update(value).digest('hex')
  let userId: number | undefined; let kbId: number | undefined
  try {
    const user = await prisma.user.create({ data: { username: 'issue128lease_' + suffix, password: 'x', name: 'Issue 128' } }); userId = user.id
    const kb = await prisma.knowledgeBase.create({ data: { name: 'issue128lease-' + suffix, createdById: user.id } }); kbId = kb.id
    const sourceHash = 'b'.repeat(64)
    const doc = await prisma.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'a.txt', fileType: 'txt', fileSizeBytes: 1, filePath: 'staging/test', fileHash: sourceHash, uploadedById: user.id } })
    const reservation = await prisma.documentVersionSourceReservation.create({ data: { knowledgeBaseId: kb.id, sourceSha256: sourceHash, documentId: doc.id, createdById: user.id } })
    const oldToken = 'old-lease'
    const version = await prisma.knowledgeDocumentVersion.create({ data: {
      versionRef: 'document-version:' + doc.id + ':1', documentId: doc.id, generation: 1, idempotencyKey: 'issue128-' + suffix,
      canonicalInputFingerprint: 'c'.repeat(64), attemptTokenHash: hash(oldToken), documentKind: 'generic', retrievalMode: 'lexical',
      versionPolicyFingerprint: 'd'.repeat(64), status: 'building', sourceFileNameSnapshot: 'a.txt', sourceFileType: 'txt',
      sourceFileSizeBytes: 1, sourceFileHash: sourceHash, createdById: user.id,
    } })
    const receipt = await prisma.documentVersionWriteReceipt.create({ data: {
      commandRef: 'document-write:' + suffix, entryKind: 'upload', canonicalIdentity: 'upload:v1:' + kb.id + ':' + sourceHash,
      canonicalFingerprint: 'e'.repeat(64), knowledgeBaseId: kb.id, actorId: user.id, sourceSha256: sourceHash, sourceSizeBytes: 1,
      reservationId: reservation.id, documentId: doc.id, versionRef: version.versionRef, status: 'building', leaseTokenHash: hash(oldToken),
      leaseExpiresAt: new Date(Date.now() - 1_000), createdAt: new Date(Date.now() - 61_000),
    } })
    const service = new DocumentVersioningService(prisma as any)
    const reclaimed = await service.reclaimReceiptBound(receipt.commandRef, receipt.stateVersion)
    assert.notEqual(reclaimed.attemptToken, oldToken)
    await assert.rejects(service.reclaimReceiptBound(receipt.commandRef, receipt.stateVersion))
    const [afterReceipt, afterVersion] = await Promise.all([
      prisma.documentVersionWriteReceipt.findUnique({ where: { commandRef: receipt.commandRef } }),
      prisma.knowledgeDocumentVersion.findUnique({ where: { id: version.id } }),
    ])
    assert.equal(afterReceipt?.stateVersion, receipt.stateVersion + 1)
    assert.equal(afterVersion?.stateVersion, version.stateVersion + 1)
    assert.equal(afterReceipt?.leaseTokenHash, afterVersion?.attemptTokenHash)
    // Use current state versions so only the old lease token can cause rejection.
    await assert.rejects(service.writeArtifacts(artifactInput({ user, kb, document: doc, reservation,
      version, receipt, sourceHash, attemptToken: oldToken }, reclaimed.stateVersion, afterReceipt!.stateVersion)),
    (error: any) => error.getStatus?.() === 409 && error.message === '版本 worker attempt 已过期或状态已变化')
    assert.deepEqual(await prisma.documentVersionWriteReceipt.findUnique({ where: { id: receipt.id } }), afterReceipt)
    assert.deepEqual(await prisma.knowledgeDocumentVersion.findUnique({ where: { id: version.id } }), afterVersion)
    for (const model of [prisma.documentVersionContent, prisma.documentVersionBlock, prisma.documentVersionChunk] as any[]) {
      assert.equal(await model.count({ where: { documentVersionId: version.id } }), 0)
    }
    assert.equal((await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: doc.id } })).currentReadyVersionId, null)
    await prisma.documentVersionWriteReceipt.deleteMany({ where: { id: receipt.id } }); await prisma.knowledgeDocumentVersion.deleteMany({ where: { id: version.id } })
    await prisma.documentVersionSourceReservation.deleteMany({ where: { id: reservation.id } }); await prisma.knowledgeDocument.delete({ where: { id: doc.id } })
    await prisma.knowledgeBase.delete({ where: { id: kb.id } }); kbId = undefined; await prisma.user.delete({ where: { id: user.id } }); userId = undefined
  } finally {
    if (kbId) { await prisma.documentVersionWriteReceipt.deleteMany({ where: { knowledgeBaseId: kbId } }); await prisma.knowledgeDocumentVersion.deleteMany({ where: { document: { knowledgeBaseId: kbId } } }); await prisma.documentVersionSourceReservation.deleteMany({ where: { knowledgeBaseId: kbId } }); await prisma.knowledgeDocument.deleteMany({ where: { knowledgeBaseId: kbId } }); await prisma.knowledgeBase.deleteMany({ where: { id: kbId } }) }
    if (userId) await prisma.user.deleteMany({ where: { id: userId } }); await prisma.$disconnect()
  }
})

test('PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses', async (t) => {
  if (!issue128DatabaseUrl) { t.skip('ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract'); return }
  const prisma = new PrismaClient({ datasources: { db: { url: issue128DatabaseUrl } } })
  try {
    for (const target of ['version', 'receipt'] as const) {
      const fixture = await createReceiptBoundBuildingAttempt(prisma, randomUUID().replace(/-/g, ''))
      try {
        const beforeRoot = await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: fixture.document.id }, select: {
          fileName: true, fileType: true, fileSizeBytes: true, filePath: true, fileHash: true, chunkStatus: true,
          totalChunks: true, totalPages: true, totalSheets: true, totalRows: true, failureReason: true, qualityStatus: true,
          qualityCheckedAt: true, currentReadyVersionId: true, currentReadyVersionDocumentId: true,
        } })
        const service = new DocumentVersioningService(withSingleCasFailure(prisma, target, target === 'version' ? fixture.version.id : fixture.receipt.id) as any)
        await assert.rejects(service.writeArtifacts(artifactInput(fixture, fixture.version.stateVersion, fixture.receipt.stateVersion)))
        const [version, receipt, root, contents, blocks, chunks] = await Promise.all([
          prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { id: fixture.version.id } }),
          prisma.documentVersionWriteReceipt.findUniqueOrThrow({ where: { id: fixture.receipt.id } }),
          prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: fixture.document.id }, select: {
            fileName: true, fileType: true, fileSizeBytes: true, filePath: true, fileHash: true, chunkStatus: true,
            totalChunks: true, totalPages: true, totalSheets: true, totalRows: true, failureReason: true, qualityStatus: true,
            qualityCheckedAt: true, currentReadyVersionId: true, currentReadyVersionDocumentId: true,
          } }),
          prisma.documentVersionContent.count({ where: { documentVersionId: fixture.version.id } }),
          prisma.documentVersionBlock.count({ where: { documentVersionId: fixture.version.id } }),
          prisma.documentVersionChunk.count({ where: { documentVersionId: fixture.version.id } }),
        ])
        assert.equal(version.status, 'building')
        assert.equal(version.stateVersion, fixture.version.stateVersion)
        assert.equal(version.artifactManifest, null)
        assert.equal(receipt.status, 'building')
        assert.equal(receipt.stateVersion, fixture.receipt.stateVersion)
        assert.equal(contents, 0); assert.equal(blocks, 0); assert.equal(chunks, 0)
        assert.deepEqual(root, beforeRoot)
      } finally {
        await removeReceiptBoundAttempt(prisma, fixture.kb.id, fixture.user.id)
      }
    }
  } finally {
    await prisma.$disconnect()
  }
})

test('PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt', async (t) => {
  if (!issue128DatabaseUrl) { t.skip('ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract'); return }
  const prisma = new PrismaClient({ datasources: { db: { url: issue128DatabaseUrl } } })
  const fixture = await createReceiptBoundBuildingAttempt(prisma, randomUUID().replace(/-/g, ''))
  try {
    const service = new DocumentVersioningService(prisma as any)
    const written = await service.writeArtifacts(artifactInput(fixture, fixture.version.stateVersion, fixture.receipt.stateVersion))
    const [beforeVersion, beforeReceipt, beforeRoot] = await Promise.all([
      prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { id: fixture.version.id } }),
      prisma.documentVersionWriteReceipt.findUniqueOrThrow({ where: { id: fixture.receipt.id } }),
      prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: fixture.document.id }, select: {
        fileName: true, fileType: true, fileSizeBytes: true, filePath: true, fileHash: true, chunkStatus: true,
        totalChunks: true, totalPages: true, totalSheets: true, totalRows: true, failureReason: true, qualityStatus: true,
        qualityCheckedAt: true, currentReadyVersionId: true, currentReadyVersionDocumentId: true,
      } }),
    ])
    const faulted = new DocumentVersioningService(withSingleCasFailure(prisma, 'receipt', fixture.receipt.id) as any)
    await assert.rejects(faulted.promoteDocument({
      versionRef: fixture.version.versionRef, attemptToken: fixture.attemptToken, expectedStateVersion: written.stateVersion,
      expectedCurrentVersionRef: null, receiptGuard: { commandRef: fixture.receipt.commandRef, expectedReceiptStateVersion: fixture.receipt.stateVersion + 1, leaseToken: fixture.attemptToken },
    } as any))
    const [version, receipt, root, contents, blocks, chunks] = await Promise.all([
      prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { id: fixture.version.id } }),
      prisma.documentVersionWriteReceipt.findUniqueOrThrow({ where: { id: fixture.receipt.id } }),
      prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: fixture.document.id }, select: {
        fileName: true, fileType: true, fileSizeBytes: true, filePath: true, fileHash: true, chunkStatus: true,
        totalChunks: true, totalPages: true, totalSheets: true, totalRows: true, failureReason: true, qualityStatus: true,
        qualityCheckedAt: true, currentReadyVersionId: true, currentReadyVersionDocumentId: true,
      } }),
      prisma.documentVersionContent.count({ where: { documentVersionId: fixture.version.id } }),
      prisma.documentVersionBlock.count({ where: { documentVersionId: fixture.version.id } }),
      prisma.documentVersionChunk.count({ where: { documentVersionId: fixture.version.id } }),
    ])
    assert.deepEqual(version, beforeVersion)
    assert.deepEqual(receipt, beforeReceipt)
    assert.deepEqual(root, beforeRoot)
    assert.equal(contents, 1); assert.equal(blocks, 1); assert.equal(chunks, 1)
  } finally {
    await removeReceiptBoundAttempt(prisma, fixture.kb.id, fixture.user.id)
    await prisma.$disconnect()
  }
})

test('PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume', async (t) => {
  if (!issue128DatabaseUrl) { t.skip('ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract'); return }
  const suffix = randomUUID().replace(/-/g, '')
  const firstPrisma = new PrismaClient({ datasources: { db: { url: issue128DatabaseUrl } } })
  let fixture: Awaited<ReturnType<typeof createReceiptBoundBuildingAttempt>> | undefined
  try {
    fixture = await createReceiptBoundBuildingAttempt(firstPrisma, suffix, new Date(Date.now() - 1_000))
  } finally {
    await firstPrisma.$disconnect()
  }
  const restartedPrisma = new PrismaClient({ datasources: { db: { url: issue128DatabaseUrl } } })
  try {
    const restartedCutover = new DocumentVersionWriteCutover(restartedPrisma, {
      acceptStaging: async () => ({ storageObjectRef: 'staging/restart/' + suffix, sha256: fixture!.sourceHash, sizeBytes: 1 }),
      authorizeStagingCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test' }),
      cleanupStaging: async () => undefined,
    } as any)
    const replay = await restartedCutover.accept({ entryKind: 'upload', knowledgeBaseId: fixture!.kb.id, actorId: fixture!.user.id, incomingPath: '/trusted/source.txt', fileName: 'source.txt', fileType: 'text/plain' })
    assert.equal(replay.commandRef, fixture!.receipt.commandRef)
    assert.equal(replay.duplicate, true)
    const restartedService = new DocumentVersioningService(restartedPrisma as any)
    await assert.rejects(restartedService.resumeBuilding(fixture!.version.versionRef, fixture!.version.stateVersion), /receipt_bound_attempt_requires_reclaim/)
    const reclaimed = await restartedService.reclaimReceiptBound(fixture!.receipt.commandRef, fixture!.receipt.stateVersion)
    await restartedService.markFailed(reclaimed.versionRef, reclaimed.attemptToken!, reclaimed.stateVersion, 'restart_test', {
      commandRef: fixture!.receipt.commandRef, expectedReceiptStateVersion: fixture!.receipt.stateVersion + 1, leaseToken: reclaimed.attemptToken!,
    })
    const [version, receipt] = await Promise.all([
      restartedPrisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { id: fixture!.version.id } }),
      restartedPrisma.documentVersionWriteReceipt.findUniqueOrThrow({ where: { id: fixture!.receipt.id } }),
    ])
    assert.equal(version.status, 'failed')
    assert.equal(receipt.status, 'failed')
    assert.equal(receipt.leaseTokenHash, null)
    assert.equal(receipt.leaseExpiresAt, null)
  } finally {
    if (fixture) await removeReceiptBoundAttempt(restartedPrisma, fixture.kb.id, fixture.user.id)
    await restartedPrisma.$disconnect()
  }
})
