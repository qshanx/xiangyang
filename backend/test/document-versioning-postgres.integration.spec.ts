import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { ConflictException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { DocumentVersioningService } from '../src/knowledge-admin/document-versioning.service'

const databaseUrl = process.env.ISSUE107_DATABASE_URL
const databaseTest = databaseUrl ? test : test.skip

databaseTest('PostgreSQL current ready import projection uses the real transaction and independent rollback readback', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const observer = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const h = (value: string) => createHash('sha256').update(value).digest('hex')
  const suffix = `${process.pid}-${Date.now()}`
  try {
    assert.ok(['xiangyang_staging', 'xiangyang_regression'].includes((await prisma.$queryRawUnsafe<any[]>('SELECT current_database() AS name'))[0].name), 'An owned isolated database is required')
    const user = await prisma.user.create({ data: { username: `pdf-tx-${suffix}`, password: 'synthetic-unused', name: 'Isolated transaction fixture' } })
    // Ready artifacts cannot be deleted. This owned, inactive synthetic fixture
    // has no roles or project/class grants and is retained for recovery evidence.
    const kb = await prisma.knowledgeBase.create({ data: { name: `inactive-pdf-tx-${suffix}`, createdById: user.id, isActive: 0, embeddingStatus: 2 } })
    const root = await prisma.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'synthetic.pdf', fileType: 'pdf', fileSizeBytes: 1, filePath: 'staging/synthetic.pdf', fileHash: h('x'), uploadedById: user.id } })
    const storage: any = { stageImmutable: async () => ({ storageObjectRef: `sha256/${h('x').slice(0, 2)}/${h('x')}`, sha256: h('x'), sizeBytes: 1 }), authorizeCleanup: async () => ({}), cleanupUnbound: async () => undefined }
    const service = new DocumentVersioningService(prisma as any, storage)
    const attempt = await service.begin({ documentId: root.id, createdById: user.id, idempotencyKey: suffix, documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: h('policy'), source: { storageObjectRef: 'staging/synthetic.pdf', fileName: 'synthetic.pdf', mediaType: 'pdf', sizeBytes: 1, sha256: h('x') } })
    const written = await service.writeArtifacts({ versionRef: attempt.versionRef, attemptToken: attempt.attemptToken!, expectedStateVersion: attempt.stateVersion,
      contents: [{ contentRef: `document-content-version:${attempt.versionRef}:0`, contentType: 'PAGE', content: 'x', charCount: 1, sortOrder: 0, contentHash: h('x') }],
      blocks: [{ blockRef: `document-block-version:${attempt.versionRef}:0`, blockIndex: 0, blockType: 'TEXT', content: 'x', normalizedContent: 'x', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', contentHash: h('x') }],
      chunks: [{ chunkRef: `document-chunk-version:${attempt.versionRef}:0`, chunkIndex: 0, content: 'x', contentHash: h('x'), tokenCount: 1 }], outlines: [], sections: [],
      manifest: { contents: 1, blocks: 1, chunks: 1, outline: 'not_applicable', section: 'not_applicable' },
      structureContentHash: h(JSON.stringify({ blocks: [{ hash: h('x'), index: 0 }], chunks: [{ hash: h('x'), index: 0 }], contents: [{ hash: h('x'), index: 0 }], outlines: [], sections: [] })),
      rootProjection: { fileName: 'synthetic.pdf', fileType: 'pdf', fileSizeBytes: 1, filePath: 'ignored', fileHash: h('x'), chunkStatus: 2, totalChunks: 1, totalPages: 0, totalSheets: 0, totalRows: 0, failureReason: null, qualityStatus: 1, qualityCheckedAt: new Date() } })
    await service.promoteDocument({ versionRef: attempt.versionRef, attemptToken: attempt.attemptToken!, expectedStateVersion: written.stateVersion })
    const version = await prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: attempt.versionRef } })
    const receipt = await prisma.documentVersionWriteReceipt.create({ data: { commandRef: `document-write:${suffix}`, entryKind: 'verified_import', canonicalIdentity: suffix, canonicalFingerprint: h(suffix), knowledgeBaseId: kb.id, actorId: user.id, sourceSha256: h('x'), sourceSizeBytes: 1, documentId: root.id, versionRef: version.versionRef, status: 'ready', terminalAt: new Date() } })
    await prisma.knowledgeBase.update({ where: { id: kb.id }, data: { parseStatus: 1 } })
    const input = { commandRef: receipt.commandRef, knowledgeBaseId: kb.id, actorId: user.id, documentId: root.id, versionRef: version.versionRef, sourceHash: h('x') }
    const snapshot = async () => ({ kb: await observer.knowledgeBase.findUnique({ where: { id: kb.id } }), root: await observer.knowledgeDocument.findUnique({ where: { id: root.id } }), version: await observer.knowledgeDocumentVersion.findUnique({ where: { id: version.id } }), receipt: await observer.documentVersionWriteReceipt.findUnique({ where: { id: receipt.id } }), contents: await observer.documentVersionContent.findMany({ where: { documentVersionId: version.id } }), blocks: await observer.documentVersionBlock.findMany({ where: { documentVersionId: version.id } }), chunks: await observer.documentVersionChunk.findMany({ where: { documentVersionId: version.id } }) })
    const before = await snapshot()
    let updatedInsideTransaction = false
    const faultyDatabase = new Proxy(prisma as any, { get(target, key) {
      if (key !== '$transaction') return target[key]
      return (work: any, options: any) => target.$transaction((tx: any) => work(new Proxy(tx, { get(transaction, property) {
        if (property !== 'knowledgeBase') return transaction[property]
        return { update: async (args: any) => { const row = await transaction.knowledgeBase.update(args); assert.equal(row.parseStatus, 2); updatedInsideTransaction = true; throw new Error('fault-after-real-projection-write') } }
      } })), options)
    } })
    await assert.rejects(new DocumentVersioningService(faultyDatabase).reconcileReadyImport(input), /fault-after-real-projection-write/)
    assert.equal(updatedInsideTransaction, true)
    assert.deepEqual(await snapshot(), before)
    await service.reconcileReadyImport(input)
    const after = await snapshot()
    assert.equal(after.kb!.parseStatus, 2)
    assert.deepEqual({ ...after, kb: before.kb }, before)
    await service.reconcileReadyImport(input)
    const repeated = await snapshot()
    assert.equal(repeated.kb!.parseStatus, 2)
    assert.deepEqual({ ...repeated, kb: before.kb }, before)
    console.log(`Retained inactive synthetic rollback fixture: knowledgeBaseId=${kb.id}; no roles/grants; no actual textbook`)
  } finally { await observer.$disconnect(); await prisma.$disconnect() }
})

databaseTest('PostgreSQL current ready import projection repair preserves artifacts and receipts and rolls back a fault', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const rollback = new Error('rollback-owned-pdf-coach-fixture')
  const h = (value: string) => createHash('sha256').update(value).digest('hex')
  try {
    await assert.rejects(prisma.$transaction(async (tx: any) => {
      const db = await tx.$queryRawUnsafe('SELECT current_database() AS name')
      assert.ok(['xiangyang_staging', 'xiangyang_regression'].includes(db[0].name), 'An owned isolated database is required')
      const suffix = `${process.pid}-${Date.now()}`
      const user = await tx.user.create({ data: { username: `pdf-coach-${suffix}`, password: 'synthetic-unused', name: 'Projection fixture' } })
      const kb = await tx.knowledgeBase.create({ data: { name: `pdf-coach-${suffix}`, createdById: user.id, embeddingStatus: 2 } })
      const root = await tx.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'fixture.pdf', fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'staging/fixture.pdf', fileHash: h('x'), uploadedById: user.id } })
      const store = new Proxy(tx, { get(target, key) { return key === '$transaction' ? async (work: any) => work(target) : target[key] } })
      const storage: any = { stageImmutable: async () => ({ storageObjectRef: `sha256/${h('x').slice(0, 2)}/${h('x')}`, sha256: h('x'), sizeBytes: 1 }), authorizeCleanup: async () => ({}), cleanupUnbound: async () => undefined }
      const service = new DocumentVersioningService(store, storage)
      const attempt = await service.begin({ documentId: root.id, createdById: user.id, idempotencyKey: suffix, documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: h('policy'), source: { storageObjectRef: 'staging/fixture.pdf', fileName: 'fixture.pdf', mediaType: 'application/pdf', sizeBytes: 1, sha256: h('x') } })
      const artifacts = { versionRef: attempt.versionRef, attemptToken: attempt.attemptToken!, expectedStateVersion: attempt.stateVersion,
        contents: [{ contentRef: `document-content-version:${attempt.versionRef}:0`, contentType: 'PAGE', content: 'x', charCount: 1, sortOrder: 0, contentHash: h('x') }],
        blocks: [{ blockRef: `document-block-version:${attempt.versionRef}:0`, blockIndex: 0, blockType: 'TEXT', content: 'x', normalizedContent: 'x', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', contentHash: h('x') }],
        chunks: [{ chunkRef: `document-chunk-version:${attempt.versionRef}:0`, chunkIndex: 0, content: 'x', contentHash: h('x'), tokenCount: 1 }], outlines: [], sections: [],
        manifest: { contents: 1, blocks: 1, chunks: 1, outline: 'not_applicable', section: 'not_applicable' },
        structureContentHash: h(JSON.stringify({ blocks: [{ hash: h('x'), index: 0 }], chunks: [{ hash: h('x'), index: 0 }], contents: [{ hash: h('x'), index: 0 }], outlines: [], sections: [] })),
        rootProjection: { fileName: 'fixture.pdf', fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'ignored', fileHash: h('x'), chunkStatus: 2, totalChunks: 1, totalPages: 0, totalSheets: 0, totalRows: 0, failureReason: null, qualityStatus: 1, qualityCheckedAt: new Date() } }
      const written = await service.writeArtifacts(artifacts)
      await service.promoteDocument({ versionRef: attempt.versionRef, attemptToken: attempt.attemptToken!, expectedStateVersion: written.stateVersion })
      const version = await tx.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: attempt.versionRef } })
      const receipt = await tx.documentVersionWriteReceipt.create({ data: { commandRef: `document-write:${suffix}`, entryKind: 'verified_import', canonicalIdentity: suffix, canonicalFingerprint: h(suffix), knowledgeBaseId: kb.id, actorId: user.id, sourceSha256: h('x'), sourceSizeBytes: 1, documentId: root.id, versionRef: attempt.versionRef, status: 'ready', terminalAt: new Date() } })
      const grade = await tx.grade.create({ data: { code: `pg${h(suffix).slice(0, 12)}`, name: 'Synthetic' } })
      const subject = await tx.subject.create({ data: { code: `ps${h(suffix).slice(0, 12)}`, name: 'Synthetic' } })
      const course = await tx.course.create({ data: { name: suffix, gradeId: grade.id, subjectId: subject.id } })
      const lesson = await tx.chapter.create({ data: { courseId: course.id, title: 'Teacher edited lesson', type: 'lesson' } })
      const point = await tx.knowledgePoint.create({ data: { chapterId: lesson.id, name: 'Teacher edited point', description: 'Teacher retained content' } })
      const binding = await tx.courseContentScopeBinding.create({ data: { bindingRef: `binding:${suffix}`, lessonId: lesson.id, documentVersionId: version.id, scopeFingerprint: h(suffix), generation: 1, status: 'active', createdById: user.id } })
      await tx.knowledgePointTextbookReview.create({ data: { knowledgePointId: point.id, documentVersionId: version.id, bindingId: binding.id, contentHash: h('Teacher retained content'), status: 'problem', note: 'Teacher retained note', reviewedById: user.id, reviewedAt: new Date() } })
      const legacy = await tx.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'legacy.md', fileType: 'md', fileSizeBytes: 1, filePath: 'fixture', fileHash: h('legacy'), uploadedById: user.id, chunkStatus: 2, totalChunks: 1, qualityStatus: 2 } })
      await tx.knowledgeChunk.create({ data: { documentId: legacy.id, chunkIndex: 0, content: 'legacy fixture', contentHash: h('legacy fixture') } })
      await tx.knowledgeBase.update({ where: { id: kb.id }, data: { parseStatus: 1 } })
      const input = { commandRef: receipt.commandRef, knowledgeBaseId: kb.id, actorId: user.id, documentId: root.id, versionRef: version.versionRef, sourceHash: h('x') }
      const unchanged = async () => ({ root: await tx.knowledgeDocument.findUnique({ where: { id: root.id } }), version: await tx.knowledgeDocumentVersion.findUnique({ where: { id: version.id } }), receipt: await tx.documentVersionWriteReceipt.findUnique({ where: { id: receipt.id } }), contents: await tx.documentVersionContent.findMany({ where: { documentVersionId: version.id } }), blocks: await tx.documentVersionBlock.findMany({ where: { documentVersionId: version.id } }), chunks: await tx.documentVersionChunk.findMany({ where: { documentVersionId: version.id } }), binding: await tx.courseContentScopeBinding.findUnique({ where: { id: binding.id } }), lesson: await tx.chapter.findUnique({ where: { id: lesson.id } }), point: await tx.knowledgePoint.findUnique({ where: { id: point.id } }), review: await tx.knowledgePointTextbookReview.findUnique({ where: { knowledgePointId: point.id } }) })
      const before = await unchanged()
      await service.reconcileReadyImport(input); await service.reconcileReadyImport(input)
      assert.deepEqual(await unchanged(), before)
      const repaired = await tx.knowledgeBase.findUniqueOrThrow({ where: { id: kb.id } })
      assert.equal(repaired.parseStatus, 2); assert.equal(repaired.embeddingStatus, 2); assert.equal(repaired.totalChunks, 2)
      await assert.rejects(service.reconcileReadyImport({ ...input, actorId: user.id + 1 }), ConflictException)
      assert.deepEqual(await unchanged(), before)
      await tx.knowledgeBase.update({ where: { id: kb.id }, data: { parseStatus: 1 } })
      await tx.$executeRawUnsafe('SAVEPOINT projection_fault')
      const brokenStore = new Proxy(tx, { get(target, key) {
        if (key !== '$transaction') return target[key]
        return async (work: any) => { try { return await work(new Proxy(target, { get(t, k) { return k !== 'knowledgeBase' ? t[k] : { update: async (args: any) => { await t.knowledgeBase.update(args); throw Error('synthetic-after-projection') } } } })) } catch (error) { await target.$executeRawUnsafe('ROLLBACK TO SAVEPOINT projection_fault'); throw error } }
      } })
      await assert.rejects(new DocumentVersioningService(brokenStore).reconcileReadyImport(input), /synthetic-after-projection/)
      assert.equal((await tx.knowledgeBase.findUniqueOrThrow({ where: { id: kb.id } })).parseStatus, 1)
      assert.deepEqual(await unchanged(), before)
      await service.reconcileReadyImport(input)
      assert.equal((await tx.knowledgeBase.findUniqueOrThrow({ where: { id: kb.id } })).parseStatus, 2)
      const successor = await service.begin({ documentId: root.id, createdById: user.id, idempotencyKey: `${suffix}-next`, documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: h('policy'), source: { storageObjectRef: 'staging/fixture.pdf', fileName: 'fixture.pdf', mediaType: 'application/pdf', sizeBytes: 1, sha256: h('x') } })
      const next = await service.writeArtifacts({ ...artifacts, versionRef: successor.versionRef, attemptToken: successor.attemptToken!, expectedStateVersion: successor.stateVersion,
        contents: artifacts.contents.map(row => ({ ...row, contentRef: `document-content-version:${successor.versionRef}:0` })), blocks: artifacts.blocks.map(row => ({ ...row, blockRef: `document-block-version:${successor.versionRef}:0` })), chunks: artifacts.chunks.map(row => ({ ...row, chunkRef: `document-chunk-version:${successor.versionRef}:0` })) })
      await service.promoteDocument({ versionRef: successor.versionRef, attemptToken: successor.attemptToken!, expectedStateVersion: next.stateVersion, expectedCurrentVersionRef: attempt.versionRef })
      const afterSuperseded = await unchanged()
      const projectionAfterSuperseded = await tx.knowledgeBase.findUnique({ where: { id: kb.id } })
      await assert.rejects(service.reconcileReadyImport(input), ConflictException)
      assert.deepEqual(await unchanged(), afterSuperseded)
      assert.deepEqual(await tx.knowledgeBase.findUnique({ where: { id: kb.id } }), projectionAfterSuperseded)
      throw rollback
    }, { isolationLevel: 'Serializable', timeout: 60_000 }), error => error === rollback)
  } finally { await prisma.$disconnect() }
})

databaseTest('PostgreSQL artifact writes exceeding five seconds remain atomic with a bounded transaction budget', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = `${process.pid}-${Date.now()}`
  const h = (value: string) => createHash('sha256').update(value).digest('hex')
  const sourceHash = h('x')
  const storage: any = {
    stageImmutable: async () => ({ storageObjectRef: `sha256/${sourceHash.slice(0, 2)}/${sourceHash}`, sha256: sourceHash, sizeBytes: 1 }),
    authorizeCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'synthetic-fixture' }),
    cleanupUnbound: async () => undefined,
  }
  let userId: number | undefined, kbId: number | undefined, rootId: number | undefined
  const delayedDatabase = (useDefaultBudget: boolean) => new Proxy(prisma as any, { get(target, property) {
    if (property !== '$transaction') return target[property]
    return (work: any, options: any) => target.$transaction((tx: any) => work(new Proxy(tx, { get(transaction, key) {
      if (key !== 'documentVersionBlock') return transaction[key]
      return { createMany: async (input: any) => {
        // Delay after content insertion to verify timeout rolls back partial rows.
        await transaction.$queryRawUnsafe('SELECT 1 AS slept FROM pg_sleep(6)')
        return transaction.documentVersionBlock.createMany(input)
      } }
    } })), useDefaultBudget ? undefined : options)
  } })
  try {
    const user = await prisma.user.create({ data: { username: `artifact-budget-${suffix}`, password: 'synthetic-unused', name: 'Artifact budget fixture' } }); userId = user.id
    const kb = await prisma.knowledgeBase.create({ data: { name: `artifact-budget-${suffix}`, createdById: user.id } }); kbId = kb.id
    const root = await prisma.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'synthetic.pdf', fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'staging/synthetic.pdf', fileHash: sourceHash, uploadedById: user.id } }); rootId = root.id
    const lifecycle = new DocumentVersioningService(prisma as any, storage)
    const attempt = await lifecycle.begin({ documentId: root.id, createdById: user.id, idempotencyKey: `artifact-budget-${suffix}`, documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: h('policy'), source: { storageObjectRef: 'staging/synthetic.pdf', fileName: 'synthetic.pdf', mediaType: 'application/pdf', sizeBytes: 1, sha256: sourceHash } })
    const input = {
      versionRef: attempt.versionRef, attemptToken: attempt.attemptToken!, expectedStateVersion: attempt.stateVersion,
      contents: [{ contentRef: `document-content-version:${attempt.versionRef}:0`, contentType: 'PAGE', content: 'x', charCount: 1, sortOrder: 0, contentHash: sourceHash }],
      blocks: [{ blockRef: `document-block-version:${attempt.versionRef}:0`, blockIndex: 0, blockType: 'TEXT', content: 'x', normalizedContent: 'x', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', contentHash: sourceHash }],
      chunks: [{ chunkRef: `document-chunk-version:${attempt.versionRef}:0`, chunkIndex: 0, content: 'x', contentHash: sourceHash, tokenCount: 1 }], outlines: [], sections: [],
      manifest: { contents: 1, blocks: 1, chunks: 1, outline: 'not_applicable', section: 'not_applicable' },
      structureContentHash: h(JSON.stringify({ blocks: [{ hash: sourceHash, index: 0 }], chunks: [{ hash: sourceHash, index: 0 }], contents: [{ hash: sourceHash, index: 0 }], outlines: [], sections: [] })),
      rootProjection: { fileName: 'synthetic.pdf', fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'staging/synthetic.pdf', fileHash: sourceHash, chunkStatus: 2, totalChunks: 1, totalPages: 0, totalSheets: 0, totalRows: 0, failureReason: null, qualityStatus: 1, qualityCheckedAt: new Date() },
    }
    await assert.rejects(new DocumentVersioningService(delayedDatabase(true), storage).writeArtifacts(input as any), (error: any) => error.code === 'P2028')
    const version = await prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: attempt.versionRef } })
    assert.equal(await prisma.documentVersionContent.count({ where: { documentVersionId: version.id } }), 0)
    assert.equal(version.stateVersion, attempt.stateVersion)
    const written = await new DocumentVersioningService(delayedDatabase(false), storage).writeArtifacts(input as any)
    assert.equal(written.stateVersion, attempt.stateVersion + 1)
    for (const model of [prisma.documentVersionContent, prisma.documentVersionBlock, prisma.documentVersionChunk] as any[]) assert.equal(await model.count({ where: { documentVersionId: version.id } }), 1)
    assert.equal((await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: root.id } })).currentReadyVersionId, null)
    await assert.rejects(lifecycle.writeArtifacts(input as any), ConflictException)
  } finally {
    if (rootId) {
      const versions = await prisma.knowledgeDocumentVersion.findMany({ where: { documentId: rootId }, select: { id: true } })
      const where = { documentVersionId: { in: versions.map(version => version.id) } }
      for (const model of [prisma.documentSectionVersion, prisma.documentOutlineVersion, prisma.documentVersionChunk, prisma.documentVersionBlock, prisma.documentVersionContent, prisma.documentVersionSource] as any[]) await model.deleteMany({ where })
      await prisma.knowledgeDocumentVersion.deleteMany({ where: { documentId: rootId } })
      await prisma.knowledgeDocument.delete({ where: { id: rootId } })
    }
    if (kbId) await prisma.knowledgeBase.delete({ where: { id: kbId } })
    if (userId) await prisma.user.delete({ where: { id: userId } })
    await prisma.$disconnect()
  }
})

let savepointSequence = 0
async function assertPgReject(tx: any, operation: () => Promise<unknown>) {
  const savepoint = `issue106_expected_failure_${++savepointSequence}`
  await tx.$executeRawUnsafe(`SAVEPOINT ${savepoint}`)
  let failure: any
  try {
    await operation()
  } catch (error) {
    failure = error
  }
  assert.ok(failure, 'operation should have been rejected')
  assert.notEqual(failure?.code ?? failure?.meta?.code, '25P02', 'must assert the operation error, not an aborted transaction')
  await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${savepoint}`)
}

databaseTest('PostgreSQL #107 migration exposes same-root and immutable-version database guards', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  try {
    const constraints = await prisma.$queryRawUnsafe<Array<{ conname: string }>>(
      `SELECT conname FROM pg_constraint WHERE connamespace = 'rag'::regnamespace AND conname IN (
        'knowledge_documents_ready_pointer_same_root_ck',
        'knowledge_documents_ready_pointer_fkey',
        'knowledge_document_versions_document_generation_key',
        'knowledge_document_versions_document_idempotency_key'
      ) ORDER BY conname`,
    )
    assert.deepEqual(constraints.map(row => row.conname), [
      'knowledge_document_versions_document_generation_key',
      'knowledge_document_versions_document_idempotency_key',
      'knowledge_documents_ready_pointer_fkey',
      'knowledge_documents_ready_pointer_same_root_ck',
    ])
    const triggers = await prisma.$queryRawUnsafe<Array<{ tgname: string }>>(
      `SELECT tgname FROM pg_trigger WHERE tgname IN ('document_version_immutable_guard', 'document_embedding_vector_immutable_guard', 'knowledge_document_ready_pointer_guard', 'document_version_retrieval_pointer_guard') AND NOT tgisinternal ORDER BY tgname`,
    )
    assert.deepEqual(triggers.map(row => row.tgname), ['document_embedding_vector_immutable_guard', 'document_version_immutable_guard', 'document_version_retrieval_pointer_guard', 'knowledge_document_ready_pointer_guard'])
    const cleanupForeignKeys = await prisma.$queryRawUnsafe<Array<{ conname: string }>>(
      `SELECT conname FROM pg_constraint WHERE conrelid = 'rag.document_version_cleanup_audits'::regclass AND contype = 'f'`,
    )
    assert.deepEqual(cleanupForeignKeys, [])
    const projectionColumn = await prisma.$queryRawUnsafe<Array<{ column_name: string }>>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'rag' AND table_name = 'knowledge_document_versions' AND column_name = 'root_compatibility_projection'`,
    )
    assert.deepEqual(projectionColumn, [{ column_name: 'root_compatibility_projection' }])
  } finally {
    await prisma.$disconnect()
  }
})

databaseTest('PostgreSQL #107 service promotion atomically projects root/KB from private rows and rejects a forged artifact hash without partial rows', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const rollback = new Error('issue107 service fixture rollback')
  const suffix = `${process.pid}-${Date.now()}`
  const h = (value: string) => createHash('sha256').update(value).digest('hex')
  const sourceHash = h('x'); const contentHash = h('x')
  const storage: any = {
    inspectStaging: async () => ({ trustedPath: '/trusted/staging/x', expectedStorageObjectRef: `sha256/${sourceHash.slice(0, 2)}/${sourceHash}`, sha256: sourceHash, sizeBytes: 1 }),
    stageImmutable: async () => ({ storageObjectRef: `sha256/${sourceHash.slice(0, 2)}/${sourceHash}`, sha256: sourceHash, sizeBytes: 1 }),
    authorizeCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'test-capability' }),
    cleanupUnbound: async () => undefined,
  }
  try {
    await assert.rejects(prisma.$transaction(async tx => {
      const scoped = new Proxy(tx as any, { get(target, property) { return property === '$transaction' ? async (work: any) => work(target) : target[property] } })
      const service = new DocumentVersioningService(scoped as any, storage)
      const user = await tx.user.create({ data: { username: `issue107-${suffix}`, password: 'x', name: 'Issue107' } })
      const kb = await tx.knowledgeBase.create({ data: { name: `issue107-${suffix}`, createdById: user.id } })
      const root = await tx.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'versioned.pdf', fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'staging/versioned.pdf', fileHash: sourceHash, uploadedById: user.id } })
      const legacy = await tx.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'legacy.pdf', fileType: 'application/pdf', fileSizeBytes: 99, filePath: 'legacy.pdf', fileHash: h('legacy'), totalChunks: 7, uploadedById: user.id } })
      await tx.knowledgeChunk.create({ data: { documentId: legacy.id, chunkIndex: 0, content: 'legacy row must not count', contentHash: h('legacy row must not count') } })
      const begin = await service.begin({ documentId: root.id, createdById: user.id, idempotencyKey: `ok-${suffix}`, documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: h('policy'), source: { storageObjectRef: 'staging/versioned.pdf', fileName: 'versioned.pdf', mediaType: 'application/pdf', sizeBytes: 1, sha256: sourceHash } })
      assert.ok(begin.attemptToken)
      const structureContentHash = h(JSON.stringify({ blocks: [{ hash: contentHash, index: 0 }], chunks: [{ hash: contentHash, index: 0 }], contents: [{ hash: contentHash, index: 0 }], outlines: [], sections: [] }))
      const write = await service.writeArtifacts({ versionRef: begin.versionRef, attemptToken: begin.attemptToken!, expectedStateVersion: begin.stateVersion, contents: [{ contentRef: `document-content-version:${begin.versionRef}:0`, contentType: 'PAGE', content: 'x', charCount: 1, sortOrder: 0, contentHash }], blocks: [{ blockRef: `document-block-version:${begin.versionRef}:0`, blockIndex: 0, blockType: 'TEXT', content: 'x', normalizedContent: 'x', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', contentHash }], chunks: [{ chunkRef: `document-chunk-version:${begin.versionRef}:0`, chunkIndex: 0, content: 'x', contentHash, tokenCount: 1 }], outlines: [], sections: [], manifest: { contents: 1, blocks: 1, chunks: 1, outline: 'not_applicable', section: 'not_applicable' }, structureContentHash, rootProjection: { fileName: 'versioned.pdf', fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'staging/versioned.pdf', fileHash: sourceHash, chunkStatus: 2, totalChunks: 1, totalPages: 0, totalSheets: 0, totalRows: 0, failureReason: null, qualityStatus: 1, qualityCheckedAt: new Date() } })
      await assertPgReject(tx, () => service.promoteDocument({ versionRef: begin.versionRef, attemptToken: begin.attemptToken!, expectedStateVersion: write.stateVersion }, async (promotionTx, versionRef) => {
        assert.equal(promotionTx, tx)
        assert.equal(versionRef, begin.versionRef)
        await promotionTx.knowledgeBase.update({ where: { id: kb.id }, data: { name: 'failed course synchronization' } })
        throw new Error('course synchronization failed')
      }))
      assert.equal((await tx.knowledgeDocument.findUniqueOrThrow({ where: { id: root.id } })).currentReadyVersionId, null)
      assert.equal((await tx.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: begin.versionRef } })).status, 'building')
      assert.equal((await tx.knowledgeBase.findUniqueOrThrow({ where: { id: kb.id } })).name, kb.name)
      await service.promoteDocument({ versionRef: begin.versionRef, attemptToken: begin.attemptToken!, expectedStateVersion: write.stateVersion })
      const [ready, projectedRoot, projectedKb] = await Promise.all([tx.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: begin.versionRef } }), tx.knowledgeDocument.findUniqueOrThrow({ where: { id: root.id } }), tx.knowledgeBase.findUniqueOrThrow({ where: { id: kb.id } })])
      assert.equal(ready.status, 'ready'); assert.equal(projectedRoot.currentReadyVersionId, ready.id); assert.equal(projectedRoot.filePath, `sha256/${sourceHash.slice(0, 2)}/${sourceHash}`)
      assert.equal(projectedKb.totalChunks, 8); assert.equal(projectedKb.totalSizeBytes, 100n)
      const bad = await service.begin({ documentId: root.id, createdById: user.id, idempotencyKey: `bad-${suffix}`, documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: h('policy-2'), source: { storageObjectRef: 'staging/versioned.pdf', fileName: 'versioned.pdf', mediaType: 'application/pdf', sizeBytes: 1, sha256: sourceHash } })
      await assert.rejects(service.writeArtifacts({ versionRef: bad.versionRef, attemptToken: bad.attemptToken!, expectedStateVersion: bad.stateVersion, contents: [{ contentRef: `document-content-version:${bad.versionRef}:0`, contentType: 'PAGE', content: 'x', charCount: 1, sortOrder: 0, contentHash: h('forged') }], blocks: [], chunks: [], outlines: [], sections: [], manifest: {}, structureContentHash: h('forged'), rootProjection: { fileName: 'versioned.pdf', fileType: 'application/pdf', fileSizeBytes: 1, filePath: 'staging/versioned.pdf', fileHash: sourceHash, chunkStatus: 2, totalChunks: 0, totalPages: 0, totalSheets: 0, totalRows: 0, failureReason: null, qualityStatus: 1, qualityCheckedAt: new Date() } }))
      assert.equal(await tx.documentVersionContent.count({ where: { documentVersion: { versionRef: bad.versionRef } } }), 0)
      throw rollback
    }), rollback)
  } finally { await prisma.$disconnect() }
})

databaseTest('PostgreSQL rejects ready artifact mutation, child reparenting and cross-root current pointers', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = `${process.pid}${Date.now()}`
  const hash = (value: string) => 'a'.repeat(63) + value
  const rollback = new Error('intentional test rollback')
  try {
    await assert.rejects(prisma.$transaction(async tx => {
      const user = await tx.user.create({ data: { username: `issue106-${suffix}`, password: 'x', name: 'Issue106' } })
      const kb = await tx.knowledgeBase.create({ data: { name: `issue106-${suffix}`, createdById: user.id } })
      const createDocument = (name: string) => tx.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: name, fileType: 'application/pdf', fileSizeBytes: 1, filePath: `legacy/${name}`, fileHash: hash('1'), uploadedById: user.id } })
      const root = await createDocument('one.pdf'); const otherRoot = await createDocument('two.pdf')
      const base = { idempotencyKey: `key-${suffix}`, canonicalInputFingerprint: hash('2'), attemptTokenHash: hash('3'), stateVersion: 1, documentKind: 'generic', retrievalMode: 'vector', retrievalModelAlias: 'embed-a', retrievalDimension: 1, versionPolicyFingerprint: hash('4'), sourceFileNameSnapshot: 'one.pdf', sourceFileType: 'application/pdf', sourceFileSizeBytes: 1, sourceFileHash: hash('1'), createdById: user.id }
      const ready = await tx.knowledgeDocumentVersion.create({ data: { ...base, versionRef: `document-version:${root.id}:1`, documentId: root.id, generation: 1, status: 'building', source: { create: { sourceRef: `source-${suffix}`, storageObjectRef: `immutable/${suffix}`, fileNameSnapshot: 'one.pdf', mediaType: 'application/pdf', sizeBytes: 1, sha256: hash('1') } } } })
      const other = await tx.knowledgeDocumentVersion.create({ data: { ...base, idempotencyKey: `key-other-${suffix}`, versionRef: `document-version:${otherRoot.id}:1`, documentId: otherRoot.id, generation: 1, status: 'building' } })
      const content = await tx.documentVersionContent.create({ data: { contentRef: `content-${suffix}`, documentVersionId: ready.id, contentType: 'PAGE', content: 'x', contentHash: hash('5'), charCount: 1, sortOrder: 0 } })
      const chunk = await tx.documentVersionChunk.create({ data: { chunkRef: `chunk-${suffix}`, documentVersionId: ready.id, chunkIndex: 0, content: 'x', contentHash: hash('5'), tokenCount: 1 } })
      const generation = await tx.documentEmbeddingGeneration.create({ data: { embeddingGenerationRef: `embedding-${suffix}`, documentVersionId: ready.id, generation: 1, idempotencyKey: `embed-${suffix}`, canonicalInputFingerprint: hash('6'), modelAlias: 'embed-a', dimension: 1, inputContentHash: hash('6'), attemptTokenHash: hash('7'), status: 'building' } })
      const vector = await tx.documentEmbeddingVector.create({ data: { documentVersionId: ready.id, embeddingGenerationId: generation.id, chunkId: chunk.id, vector: [0.1], vectorHash: hash('8'), inputContentHash: hash('5'), dimension: 1 } })
      const buildingContent = await tx.documentVersionContent.create({ data: { contentRef: `content-building-${suffix}`, documentVersionId: other.id, contentType: 'PAGE', content: 'y', contentHash: hash('9'), charCount: 1, sortOrder: 0 } })
      const buildingChunk = await tx.documentVersionChunk.create({ data: { chunkRef: `chunk-building-${suffix}`, documentVersionId: other.id, chunkIndex: 0, content: 'y', contentHash: hash('9'), tokenCount: 1 } })
      const buildingGeneration = await tx.documentEmbeddingGeneration.create({ data: { embeddingGenerationRef: `embedding-building-${suffix}`, documentVersionId: other.id, generation: 1, idempotencyKey: `embed-building-${suffix}`, canonicalInputFingerprint: hash('6'), modelAlias: 'embed-a', dimension: 1, inputContentHash: hash('6'), attemptTokenHash: hash('7'), status: 'building' } })
      const buildingVector = await tx.documentEmbeddingVector.create({ data: { documentVersionId: other.id, embeddingGenerationId: buildingGeneration.id, chunkId: buildingChunk.id, vector: [0.1], vectorHash: hash('8'), inputContentHash: hash('9'), dimension: 1 } })
      await assertPgReject(tx, () => tx.knowledgeDocument.update({ where: { id: root.id }, data: { currentReadyVersionId: ready.id, currentReadyVersionDocumentId: root.id } }))
      await assertPgReject(tx, () => tx.documentVersionRetrievalPointer.create({ data: { documentVersionId: other.id, embeddingGenerationId: buildingGeneration.id } }))
      await tx.knowledgeDocumentVersion.update({ where: { id: ready.id }, data: { status: 'ready', readyAt: new Date() } })
      await tx.documentEmbeddingGeneration.update({ where: { id: generation.id }, data: { status: 'ready', readyAt: new Date() } })
      await assertPgReject(tx, () => tx.knowledgeDocumentVersion.update({ where: { id: ready.id }, data: { parserVersion: 'mutate' } }))
      await assertPgReject(tx, () => tx.documentVersionSource.update({ where: { documentVersionId: ready.id }, data: { storageObjectRef: 'mutate' } }))
      await assertPgReject(tx, () => tx.documentVersionContent.update({ where: { id: content.id }, data: { content: 'mutate' } }))
      await assertPgReject(tx, () => tx.documentEmbeddingVector.update({ where: { id: vector.id }, data: { vector: [0.2] } }))
      await assertPgReject(tx, () => tx.knowledgeDocumentVersion.delete({ where: { id: ready.id } }))
      await assertPgReject(tx, () => tx.documentVersionSource.delete({ where: { documentVersionId: ready.id } }))
      await assertPgReject(tx, () => tx.documentVersionContent.delete({ where: { id: content.id } }))
      await assertPgReject(tx, () => tx.documentEmbeddingVector.delete({ where: { id: vector.id } }))
      await assertPgReject(tx, () => tx.documentVersionContent.update({ where: { id: content.id }, data: { documentVersionId: other.id } }))
      await assertPgReject(tx, () => tx.documentVersionContent.update({ where: { id: buildingContent.id }, data: { documentVersionId: ready.id } }))
      await assertPgReject(tx, () => tx.documentEmbeddingVector.update({ where: { id: buildingVector.id }, data: { documentVersionId: ready.id, embeddingGenerationId: generation.id, chunkId: chunk.id } }))
      await assertPgReject(tx, () => tx.knowledgeDocument.update({ where: { id: root.id }, data: { currentReadyVersionId: other.id, currentReadyVersionDocumentId: root.id } }))
      throw rollback
    }), rollback)
  } finally {
    await prisma.$disconnect()
  }
})

databaseTest('PostgreSQL promotion exceeding five seconds preserves the previous ready version and atomically retries', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const observer = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = `${process.pid}-${Date.now()}`
  const h = (value: string) => createHash('sha256').update(value).digest('hex')
  const hash = h('synthetic promotion budget')
  const storage: any = { stageImmutable: async () => ({ storageObjectRef: `sha256/${hash.slice(0, 2)}/${hash}`, sha256: hash, sizeBytes: 1 }), authorizeCleanup: async () => ({}), cleanupUnbound: async () => undefined }
  try {
    assert.ok(['xiangyang_staging', 'xiangyang_regression'].includes((await prisma.$queryRawUnsafe<any[]>('SELECT current_database() AS name'))[0].name))
    const user = await prisma.user.create({ data: { username: `promotion-budget-${suffix}`, password: 'synthetic-unused', name: 'Isolated promotion budget fixture' } })
    const kb = await prisma.knowledgeBase.create({ data: { name: `inactive-promotion-budget-${suffix}`, createdById: user.id, isActive: 0 } })
    const root = await prisma.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, fileName: 'synthetic.pdf', fileType: 'pdf', fileSizeBytes: 1, filePath: 'staging/synthetic.pdf', fileHash: hash, uploadedById: user.id } })
    const service = new DocumentVersioningService(prisma as any, storage)
    const build = async (key: string) => {
      const attempt = await service.begin({ documentId: root.id, createdById: user.id, idempotencyKey: key, documentKind: 'generic', retrievalMode: 'lexical', policyFingerprint: h('policy'), source: { storageObjectRef: 'staging/synthetic.pdf', fileName: 'synthetic.pdf', mediaType: 'pdf', sizeBytes: 1, sha256: hash } })
      const written = await service.writeArtifacts({ versionRef: attempt.versionRef, attemptToken: attempt.attemptToken!, expectedStateVersion: attempt.stateVersion,
        contents: [{ contentRef: `document-content-version:${attempt.versionRef}:0`, contentType: 'PAGE', content: 'x', charCount: 1, sortOrder: 0, contentHash: h('x') }],
        blocks: [{ blockRef: `document-block-version:${attempt.versionRef}:0`, blockIndex: 0, blockType: 'TEXT', content: 'x', normalizedContent: 'x', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', contentHash: h('x') }],
        chunks: [{ chunkRef: `document-chunk-version:${attempt.versionRef}:0`, chunkIndex: 0, content: 'x', contentHash: h('x'), tokenCount: 1 }], outlines: [], sections: [],
        manifest: { contents: 1, blocks: 1, chunks: 1, outline: 'not_applicable', section: 'not_applicable' },
        structureContentHash: h(JSON.stringify({ blocks: [{ hash: h('x'), index: 0 }], chunks: [{ hash: h('x'), index: 0 }], contents: [{ hash: h('x'), index: 0 }], outlines: [], sections: [] })),
        rootProjection: { fileName: 'synthetic.pdf', fileType: 'pdf', fileSizeBytes: 1, filePath: 'ignored', fileHash: hash, chunkStatus: 2, totalChunks: 1, totalPages: 0, totalSheets: 0, totalRows: 0, failureReason: null, qualityStatus: 1, qualityCheckedAt: new Date() } })
      return { versionRef: attempt.versionRef, attemptToken: attempt.attemptToken!, expectedStateVersion: written.stateVersion }
    }
    const previous = await build(`promotion-old-${suffix}`)
    await service.promoteDocument(previous)
    const candidate = { ...await build(`promotion-next-${suffix}`), expectedCurrentVersionRef: previous.versionRef }
    const snapshot = async () => ({ root: await observer.knowledgeDocument.findUnique({ where: { id: root.id } }), kb: await observer.knowledgeBase.findUnique({ where: { id: kb.id } }), versions: await observer.knowledgeDocumentVersion.findMany({ where: { documentId: root.id }, orderBy: { generation: 'asc' } }), rows: await observer.documentVersionContent.findMany({ where: { documentVersion: { documentId: root.id } }, orderBy: { id: 'asc' } }) })
    const before = await snapshot()
    let delayedAfterProjection = 0
    const delayedDatabase = (forceDefaultBudget: boolean) => new Proxy(prisma as any, { get(target, property) {
      if (property !== '$transaction') return target[property]
      return (work: any, options: any) => target.$transaction((tx: any) => work(new Proxy(tx, { get(transaction, key) {
        if (key !== 'knowledgeDocument') return transaction[key]
        return new Proxy(transaction.knowledgeDocument, { get(model, operation) {
          if (operation !== 'updateMany') return model[operation]
          return async (input: any) => {
            if (input.data.currentReadyVersionId !== undefined) {
              // Version/root/KB writes have happened, but the pointer is still last.
              assert.equal((await transaction.knowledgeDocumentVersion.findUnique({ where: { versionRef: candidate.versionRef } })).status, 'ready')
              delayedAfterProjection++
              await transaction.$queryRawUnsafe('SELECT 1 AS slept FROM pg_sleep(6)')
            }
            return transaction.knowledgeDocument.updateMany(input)
          }
        } })
      } })), forceDefaultBudget ? undefined : options)
    } })
    await assert.rejects(new DocumentVersioningService(delayedDatabase(true), storage).promoteDocument(candidate), (error: any) => error.code === 'P2028')
    assert.equal(delayedAfterProjection, 1)
    assert.deepEqual(await snapshot(), before, 'independent readback: timeout rolls back the version, root, KB and preserves all prior artifacts')
    await new DocumentVersioningService(delayedDatabase(false), storage).promoteDocument(candidate)
    assert.equal(delayedAfterProjection, 2)
    const after = await snapshot()
    assert.equal(after.versions[0].status, 'ready')
    assert.equal(after.versions[1].status, 'ready')
    assert.equal(after.root!.currentReadyVersionId, after.versions[1].id)
    assert.deepEqual(after.rows, before.rows, 'promotion never rewrites original artifacts')
    await assert.rejects(service.promoteDocument(candidate), ConflictException)
    console.log(`Retained inactive promotion budget fixture: knowledgeBaseId=${kb.id}; no roles/grants; no actual textbook`)
  } finally { await observer.$disconnect(); await prisma.$disconnect() }
})
