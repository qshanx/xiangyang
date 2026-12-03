import { strict as assert } from 'node:assert'
import { createHash, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { Prisma, PrismaClient } from '@prisma/client'
import { listCoachTextbookReadiness } from '../src/rag/coach-textbook-readiness'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { CONTENT_CATALOG } from '../src/learning-core/content/public/v1'
import { PrismaContentCatalog } from '../src/learning-core/content/adapters/prisma-content-catalog'
import { PrismaContentAccessAdapter } from '../src/learning-core/content/adapters/prisma-content-access'
import { PrismaLearnerMaterialReadiness } from '../src/rag/learner-material-readiness'
import { StudentLearningMaterialCatalogController } from '../src/student/student-learning-material-catalog.controller'
import { RetrievalService } from '../src/rag/retrieval.service'
import { EmbeddingService } from '../src/rag/embedding.service'
import { OutlineService } from '../src/outline/outline.service'

const databaseUrl = process.env.ISSUE107_DATABASE_URL
const target = { model: 'synthetic-inventory', dimension: 2 }
const privateText = 'synthetic sentinel for the text which must never appear in the inventory'
const hash = (value: string) => createHash('sha256').update(value).digest('hex')

type ChunkInput = {
  source: Prisma.InputJsonObject
  vector?: Prisma.InputJsonValue
  pageRange?: number[]
  staleHash?: boolean
}

async function seedPdfVersion(
  tx: Prisma.TransactionClient, userId: number, kbId: number, name: string, inputs: ChunkInput[],
  options: { wrongSource?: boolean; wrongRoot?: boolean; previousGeneration?: boolean; noPointer?: boolean; wrongModel?: boolean; lexical?: boolean; parserVersion?: string } = {},
) {
  const fileHash = hash(name)
  const model = options.wrongModel ? 'different-model' : target.model
  const document = await tx.knowledgeDocument.create({ data: {
    knowledgeBaseId: kbId, uploadedById: userId, fileName: name, fileType: 'pdf', fileSizeBytes: 20,
    fileHash: options.wrongRoot ? hash('another root') : fileHash, filePath: 'synthetic-fixture', qualityStatus: 1,
  } })
  const version = await tx.knowledgeDocumentVersion.create({ data: {
    documentId: document.id, versionRef: randomUUID(), generation: 1, idempotencyKey: randomUUID(),
    canonicalInputFingerprint: fileHash, attemptTokenHash: fileHash, versionPolicyFingerprint: fileHash,
    documentKind: 'textbook', parserVersion: options.parserVersion, retrievalMode: options.lexical ? 'lexical' : 'vector',
    retrievalModelAlias: options.lexical ? null : model, retrievalDimension: options.lexical ? null : 2,
    status: 'building', createdById: userId, sourceFileNameSnapshot: name, sourceFileType: 'application/pdf',
    sourceFileSizeBytes: 20, sourceFileHash: fileHash,
  } })
  await tx.documentVersionSource.create({ data: {
    sourceRef: randomUUID(), documentVersionId: version.id, storageObjectRef: 'synthetic-private-location',
    fileNameSnapshot: name, mediaType: 'application/pdf', sizeBytes: 20, sha256: options.wrongSource ? hash('other PDF') : fileHash,
  } })
  const chunks: { id: number; contentHash: string }[] = []
  for (const [index, input] of inputs.entries()) {
    const contentHash = hash(privateText + index)
    await tx.documentVersionBlock.create({ data: {
      documentVersionId: version.id, blockRef: randomUUID(), blockIndex: index, blockType: 'paragraph',
      content: privateText, normalizedContent: privateText, contentHash, qualityLevel: 'normal', source: input.source,
    } })
    chunks.push(await tx.documentVersionChunk.create({ data: {
      documentVersionId: version.id, chunkRef: randomUUID(), chunkIndex: index,
      content: privateText, contentHash, tokenCount: 1, blockIdRange: { blockIndices: [index] },
      ...(input.pageRange ? { metadata: { pageStart: input.pageRange[0], pageEnd: input.pageRange[1] } } : {}),
    } }))
  }
  const generations = options.lexical ? [] : options.previousGeneration ? [1, 2] : [1]
  for (const generation of generations) {
    const current = generation === generations[generations.length - 1]
    const batch = await tx.documentEmbeddingGeneration.create({ data: {
      documentVersionId: version.id, embeddingGenerationRef: randomUUID(), generation, modelAlias: model,
      dimension: 2, inputContentHash: fileHash, canonicalInputFingerprint: fileHash, attemptTokenHash: fileHash,
      idempotencyKey: randomUUID(), status: 'building',
    } })
    for (const [index, chunk] of chunks.entries()) {
      const input = inputs[index]
      const vector = current ? input.vector : [1, 0]
      if (vector === undefined) continue
      await tx.documentEmbeddingVector.create({ data: {
        embeddingGenerationId: batch.id, documentVersionId: version.id, chunkId: chunk.id, dimension: 2,
        vector, vectorHash: hash(JSON.stringify(vector)), inputContentHash: current && input.staleHash ? hash('old') : chunk.contentHash,
      } })
    }
    await tx.documentEmbeddingGeneration.update({ where: { id: batch.id }, data: { status: 'ready', readyAt: new Date() } })
    if (current && !options.noPointer) await tx.documentVersionRetrievalPointer.create({
      data: { documentVersionId: version.id, embeddingGenerationId: batch.id },
    })
  }
  await tx.knowledgeDocumentVersion.update({ where: { id: version.id }, data: { status: 'ready', readyAt: new Date() } })
  await tx.knowledgeDocument.update({ where: { id: document.id }, data: {
    currentReadyVersionId: version.id, currentReadyVersionDocumentId: document.id,
  } })
  return document.id
}

test('a student book and its live retrieval use one immutable PDF, ignore attachments and identical copies, and reject two distinct current PDFs',
  { skip: !databaseUrl }, async () => {
    const endpoint = new URL(databaseUrl!)
    assert.ok(['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname) && endpoint.pathname === '/xiangyang_regression')
    const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
    const options = { parserVersion: 'textbook-pdf-pages/v1' }
    const inputs = [{ source: { pageNumber: 2 }, pageRange: [2, 2], vector: [1, 0] }]
    const embedding = { getTarget: () => target, isLexicalMode: () => false, embedText: async () => [1, 0],
      cosineSimilarity: EmbeddingService.prototype.cosineSimilarity }
    try {
      const f = await prisma.$transaction(async tx => {
        const user = await tx.user.create({ data: { username: randomUUID(), name: '合成账号', password: 'synthetic-unused' } })
        const book = await tx.knowledgeBase.create({ data: { name: '【教材】多文档合成册', createdById: user.id, status: 1 } })
        const expected = await seedPdfVersion(tx, user.id, book.id, 'current.pdf', inputs, options)
        const copy = await seedPdfVersion(tx, user.id, book.id, 'current.pdf', inputs, options)
        const previous = await seedPdfVersion(tx, user.id, book.id, 'old-edition.pdf', inputs)
        const attachment = await tx.knowledgeDocument.create({ data: { uploadedById: user.id, knowledgeBaseId: book.id, qualityStatus: 1,
          fileName: 'attachment.md', fileType: 'md', fileSizeBytes: 10, filePath: 'synthetic-location', fileHash: hash('attachment') } })
        return { user, book, expected, copy, previous, attachment: attachment.id }
      })
      const ids = [f.attachment, f.copy, f.previous, f.expected]
      const directory = new PrismaLearnerMaterialReadiness(prisma, embedding)
      const retrieval = new RetrievalService(prisma, embedding as any, new OutlineService(prisma))
      const state = async () => (await directory.read([f.book.id])).get(f.book.id)
      const first = await state()
      const snapshot = await retrieval.captureReadSnapshot([f.book.id], ids)
      assert.deepEqual({ selectable: first?.studentUsable, documents: first?.availableDocumentCount, chunks: first?.chunkStats.total,
        selectedForRetrieval: [...snapshot!.keys()] }, { selectable: true, documents: 1, chunks: 1, selectedForRetrieval: [f.expected] })
      const results = await retrieval.retrieve('解释主要条件', [f.book.id], 4, ids, undefined, snapshot)
      assert.ok(results.length > 0 && results.every(row => row.documentId === f.expected && row.documentVersionId === snapshot!.get(f.expected)?.versionId))
      const background = await retrieval.readConversationBackground([f.book.id])
      assert.match(background, /current\.pdf/)
      assert.doesNotMatch(background, /old-edition\.pdf|attachment\.md/)

      const second = await prisma.$transaction(tx => seedPdfVersion(tx, f.user.id, f.book.id, 'different-current-edition.pdf', inputs, options))
      assert.equal((await state())?.studentUsable, false)
      await assert.rejects(retrieval.retrieve('解释主要条件', [f.book.id]), /多个.*PDF|PDF.*不唯一/)
      // A course source that has already been authorized to one exact document stays bound to it.
      assert.deepEqual([...(await retrieval.captureReadSnapshot([f.book.id], [second]))!.keys()], [second])
    } finally { await prisma.$disconnect() }
  })

test('an empty authorization scope issues no database queries', async () => {
  const reader = { $queryRaw: () => { throw new Error('unexpected unscoped read') } }
  assert.deepEqual(await listCoachTextbookReadiness(reader, target, []), [])
})

test('real PostgreSQL inventories only the selected versions, active generations and usable same-version source blocks',
  { skip: !databaseUrl }, async () => {
    const address = new URL(databaseUrl!)
    assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname) && address.pathname === '/xiangyang_regression')
    const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
    try {
      const fixture = await prisma.$transaction(async tx => {
        const user = await tx.user.create({ data: { username: randomUUID(), password: 'synthetic-unused', name: '合成用户' } })
        const createBook = (name: string, status = 1) => tx.knowledgeBase.create({ data: { name, status, createdById: user.id } })
        const complete = await createBook('同版多页')
        const empty = await createBook('没有文档')
        const mixed = await createBook('部分就绪')
        const archived = await createBook('已归档', 2)
        const mapped: ChunkInput[] = [
          { source: { pageNumber: 9 }, vector: [0, 1], pageRange: [9, 9] },
          { source: { sourcePages: [10] }, vector: [1, 0] },
        ]
        const completeDoc = await seedPdfVersion(tx, user.id, complete.id, 'complete.pdf', mapped)
        const mixedGood = await seedPdfVersion(tx, user.id, mixed.id, 'also-good.pdf', mapped)
        const broken = await seedPdfVersion(tx, user.id, mixed.id, 'broken.pdf', [
          { source: { pageNumber: 11 }, vector: [0, 1] },
          { source: { sourcePages: [11, 12] }, vector: [0, 0] },
          { source: { pageNumber: 14, contentRole: 'knowledge_point_ai_summary' }, vector: [2] },
          { source: { pageNumber: 15, sourceOnly: true }, vector: ['1', 1] },
          { source: { pageNumber: 16, ragEligible: false }, vector: [1, 0], staleHash: true },
          { source: { pageNumber: 17 }, pageRange: [4, 4] },
        ], { previousGeneration: true })
        const mismatch = await seedPdfVersion(tx, user.id, mixed.id, 'wrong-model.pdf', mapped, { wrongModel: true, wrongSource: true, wrongRoot: true })
        const unpointed = await seedPdfVersion(tx, user.id, mixed.id, 'no-generation.pdf', mapped, { noPointer: true })
        const legacy = await tx.knowledgeDocument.create({ data: {
          knowledgeBaseId: mixed.id, uploadedById: user.id, fileName: 'legacy.pdf', fileType: 'pdf', fileSizeBytes: 20,
          fileHash: hash('legacy'), filePath: 'synthetic-fixture', qualityStatus: 1,
        } })
        for (const [index, vector] of [[0, 1], [0]].entries()) {
          const chunk = await tx.knowledgeChunk.create({ data: { documentId: legacy.id, chunkIndex: index, content: privateText, contentHash: hash(privateText) } })
          await tx.knowledgeEmbedding.create({ data: { chunkId: chunk.id, vectorId: randomUUID(), embeddingModel: target.model,
            dimension: 2, metadata: { vector } } })
        }
        return { complete, empty, mixed, archived, completeDoc, mixedGood, broken, mismatch, unpointed, legacy }
      }, { timeout: 30000 })
      const ids = [fixture.complete.id, fixture.empty.id, fixture.mixed.id, fixture.archived.id]
      await prisma.$transaction(async tx => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`
        const books = await listCoachTextbookReadiness(tx, target, ids)
        const [complete, empty, mixed, archived] = books
        assert.deepEqual(books.map(book => book.kbId), ids)
        assert.deepEqual([complete.ready, complete.documentCount, complete.readyPdfCount, complete.reason], [true, 1, 1, 'ready'])
        const doc = complete.documents[0]
        assert.deepEqual([doc.documentId, doc.versionChunkCount, doc.activeVectorCount, doc.validVectorCount, doc.matchingVectorCount,
          doc.configuredTargetMatches, doc.originalPageCoverage, doc.linkedPhysicalPageCount, doc.sourceRegistered],
          [fixture.completeDoc, 2, 2, 2, 2, true, 'complete', 2, true])
        assert.deepEqual([doc.versionGeneration, doc.rootSourceMatches, doc.storedVectorDimensions], [1, true, [2]])
        assert.deepEqual([empty.ready, empty.documentCount, empty.reason], [false, 0, 'no_documents'])
        assert.deepEqual([mixed.ready, mixed.eligiblePdfCount, mixed.readyPdfCount, mixed.reason], [false, 5, 1, 'pdf_not_ready'])
        const byId = new Map(mixed.documents.map(item => [item.documentId, item]))
        assert.equal(byId.get(fixture.mixedGood)?.reason, 'ready')
        const wrong = byId.get(fixture.broken)!
        assert.deepEqual([wrong.versionChunkCount, wrong.activeVectorCount, wrong.validVectorCount, wrong.matchingVectorCount,
          wrong.reason, wrong.chunksWithOriginalPage, wrong.originalPageCoverage], [6, 5, 1, 1, 'vector_coverage_incomplete', 1, 'partial'])
        assert.deepEqual(wrong.vectorDimensions, [2])
        assert.deepEqual(wrong.storedVectorDimensions, [1, 2])
        const different = byId.get(fixture.mismatch)!
        assert.deepEqual([different.validVectorCount, different.matchingVectorCount, different.configuredTargetMatches,
          different.originalPageCoverage, different.rootSourceMatches, different.reason], [2, 0, false, 'source_unregistered', false, 'embedding_target_mismatch'])
        assert.equal(byId.get(fixture.unpointed)?.reason, 'no_ready_vector_generation')
        const old = byId.get(fixture.legacy.id)!
        assert.deepEqual([old.currentReadyVersionId, old.reason, old.versionChunkCount, old.legacyChunkCount, old.legacyVectorCount,
          old.legacyMatchingVectorCount], [null, 'no_ready_version', 0, 2, 2, 1])
        assert.equal(archived.reason, 'not_published')
        assert.deepEqual((await listCoachTextbookReadiness(tx, target, [empty.kbId])).map(book => book.kbId), [empty.kbId])
        assert.doesNotMatch(JSON.stringify(books), /synthetic sentinel|synthetic-private-location/)
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
    } finally {
      await prisma.$disconnect()
    }
  })

test('learner HTTP catalog keeps usable legacy and versioned PDFs, disables preparing books, and invalidates an indexed-version cache',
  { skip: !databaseUrl }, async () => {
    const address = new URL(databaseUrl!)
    assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname) && address.pathname === '/xiangyang_regression')
    const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } }, log: [{ level: 'query', emit: 'event' }] })
    let scans = 0
    prisma.$on('query', query => { if (query.query.includes('AS "validVectorCount"')) scans++ })
    const before = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'enabled'
    let app: Awaited<ReturnType<typeof NestFactory.create>> | undefined
    try {
      const fixture = await prisma.$transaction(async tx => {
        const user = await tx.user.create({ data: { username: randomUUID(), password: 'synthetic-unused', name: '合成用户' } })
        const subject = await tx.subject.create({ data: { name: '目录合成科目', code: randomUUID().slice(0, 12) } })
        const book = (name: string) => tx.knowledgeBase.create({ data: {
          name: '【教材】' + name, status: 1, subjectId: subject.id, createdById: user.id, parseStatus: 2,
          embeddingStatus: 2, totalChunks: 99,
        } })
        const full = await book('有原页有向量')
        const old = await book('旧索引有原页')
        const word = await book('同版词法')
        const inProgress = await book('无索引')
        const wrong = await book('错原件')
        const chunks = [{ source: { pageNumber: 9 }, vector: [0, 1] }]
        const docId = await seedPdfVersion(tx, user.id, full.id, 'full.pdf', chunks, { parserVersion: 'textbook-pdf-pages/v1' })
        await seedPdfVersion(tx, user.id, word.id, 'word.pdf', chunks, { lexical: true })
        await seedPdfVersion(tx, user.id, wrong.id, 'wrong.pdf', chunks, { wrongSource: true })
        const legacy = await tx.knowledgeDocument.create({ data: {
          uploadedById: user.id, knowledgeBaseId: old.id, fileName: 'legacy.pdf', fileType: 'pdf', fileHash: hash('old'),
          fileSizeBytes: 20, filePath: 'private-synthetic-location', qualityStatus: 2, chunkStatus: 2,
        } })
        const chunk = await tx.knowledgeChunk.create({ data: { documentId: legacy.id, content: privateText, contentHash: hash('old chunk'),
          chunkIndex: 0, metadata: { pageStart: 9, pageEnd: 9 } } })
        await tx.knowledgeEmbedding.create({ data: { chunkId: chunk.id, vectorId: randomUUID(), embeddingModel: target.model,
          dimension: target.dimension, metadata: { vector: [1, 0] } } })
        return { user, full, old, word, inProgress, wrong, docId, legacyChunkId: chunk.id }
      })
      let lexical = false
      const projection = new PrismaLearnerMaterialReadiness(prisma, { getTarget: () => target, isLexicalMode: () => lexical })
      const catalog = new PrismaContentCatalog(prisma as any, new PrismaContentAccessAdapter(prisma as any),
        undefined, undefined, undefined, undefined, undefined, undefined, projection)
      @Module({ controllers: [StudentLearningMaterialCatalogController], providers: [{ provide: CONTENT_CATALOG, useValue: catalog }] })
      class CatalogModule {}
      app = await NestFactory.create(CatalogModule, { logger: false })
      app.use((req: any, _res: any, next: () => void) => { req.user = { id: fixture.user.id, roles: ['student'] }; next() })
      await app.listen(0, '127.0.0.1')
      const url = (await app.getUrl()) + '/student/learning-materials'
      async function request() {
        const response = await fetch(url)
        assert.equal(response.status, 200)
        assert.equal(response.headers.get('cache-control'), 'private, no-store')
        const report = await response.json() as Awaited<ReturnType<typeof catalog.listAvailableForLearner>>
        assert.doesNotMatch(JSON.stringify(report), /fileHash|sourceFileHash|embeddingGenerationId|private-synthetic-location|synthetic sentinel/)
        return new Map(report.materials.map(row => [row.contentRef, row]))
      }
      const ref = (kb: { id: number }) => 'knowledge-base:' + kb.id
      let materials = await request()
      assert.equal(materials.get(ref(fixture.full))?.indexMode, 'versioned_vector')
      assert.deepEqual([materials.get(ref(fixture.full))?.isPublished, materials.get(ref(fixture.full))?.isTextbook], [true, true])
      assert.equal(materials.get(ref(fixture.old))?.indexMode, 'legacy')
      assert.deepEqual(materials.get(ref(fixture.old))?.documentStats, { total: 1, pass: 0, warn: 1, fail: 0, unassessed: 0 })
      assert.equal(materials.get(ref(fixture.full))?.chunkStats.total, 1)
      for (const kb of [fixture.word, fixture.inProgress, fixture.wrong]) assert.equal(materials.get(ref(kb))?.studentUsable, false)
      const firstScans = scans
      assert.ok(firstScans > 0)
      assert.equal((await request()).get(ref(fixture.old))?.studentUsable, true)
      assert.equal(scans, firstScans)
      const selectable = await catalog.listAvailableForLearner({ requesterRef: 'student:' + fixture.user.id })
      assert.ok(!selectable.materials.some(item => item.contentRef === ref(fixture.inProgress)))
      const supplement = await prisma.knowledgeDocument.create({ data: {
        knowledgeBaseId: fixture.old.id, uploadedById: fixture.user.id,
        fileName: 'synthetic-supplement.json', fileType: 'json', fileHash: hash('supplement'),
        filePath: 'private-synthetic-supplement', fileSizeBytes: 20, qualityStatus: 2, chunkStatus: 2,
      } })
      assert.equal((await request()).get(ref(fixture.old))?.studentUsable, true, 'a companion JSON must not hide a previously usable legacy PDF')
      await prisma.knowledgeDocument.delete({ where: { id: supplement.id } })
      await prisma.knowledgeEmbedding.update({ where: { chunkId: fixture.legacyChunkId }, data: { metadata: { vector: [] } } })
      assert.equal((await request()).get(ref(fixture.old))?.studentUsable, false)
      lexical = true
      materials = await request()
      assert.equal(materials.get(ref(fixture.full))?.studentUsable, false)
      assert.equal(materials.get(ref(fixture.old))?.studentUsable, true)
      assert.equal(materials.get(ref(fixture.word))?.indexMode, 'versioned_lexical')
      await prisma.knowledgeChunk.update({ where: { id: fixture.legacyChunkId },
        data: { metadata: { pageStart: 9, pageEnd: 9, contentRole: 'knowledge_point_ai_summary' } } })
      assert.equal((await request()).get(ref(fixture.old))?.studentUsable, false)
      lexical = false
      const doc = await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: fixture.docId } })
      await prisma.documentVersionRetrievalPointer.delete({ where: { documentVersionId: doc.currentReadyVersionId! } })
      materials = await request()
      assert.equal(materials.get(ref(fixture.full))?.studentUsable, false)
      assert.ok(scans > firstScans)
    } finally {
      if (before === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
      else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = before
      await app?.close()
      await prisma.$disconnect()
    }
  })
