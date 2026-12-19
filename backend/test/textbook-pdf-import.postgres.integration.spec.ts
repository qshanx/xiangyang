import 'reflect-metadata'
import { strict as assert } from 'node:assert'
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify } from 'node:util'
import { Module } from '@nestjs/common'
import { NestFactory, Reflector } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { PDFDocument } from 'pdf-lib'
import { PermissionGuard } from '../src/auth/guards/permission.guard'
import { DocumentParserService } from '../src/document-parser/document-parser.service'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'
import { DocumentVersionArtifactCompiler } from '../src/knowledge-admin/document-version-artifact-compiler'
import { DocumentVersionQualityReviewService } from '../src/knowledge-admin/document-version-quality-review.service'
import { DocumentVersionReaderService } from '../src/knowledge-admin/document-version-reader.service'
import { DocumentVersionWriteCutover } from '../src/knowledge-admin/document-version-write-cutover.service'
import { DocumentVersioningService } from '../src/knowledge-admin/document-versioning.service'
import { KnowledgeAdminController } from '../src/knowledge-admin/knowledge-admin.controller'
import { KnowledgeAdminService } from '../src/knowledge-admin/knowledge-admin.service'
import { KnowledgeDocumentProcessingService } from '../src/knowledge-admin/knowledge-document-processing.service'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'
import { TEXTBOOK_PDF_PARSER } from '../src/knowledge-admin/textbook-pdf-pages'
import { TUTOR_QUALITY_FEEDBACK } from '../src/learning-core/public/v1'
import { EmbeddingService } from '../src/rag/embedding.service'

const databaseUrl = process.env.TEXTBOOK_PDF_IMPORT_TEST_URL
if (databaseUrl && (new URL(databaseUrl).hostname !== '127.0.0.1' || new URL(databaseUrl).pathname !== '/textbook_pdf_import')) {
  throw new Error('This test requires the isolated textbook_pdf_import database')
}

test('admin CLI publishes physical PDF pages with a verified immutable version, and a failed probe preserves the previous book', { skip: !databaseUrl, timeout: 90_000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'textbook-pdf-http-'))
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const previousIncoming = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT, previousQuality = process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS
  const [incomingRoot, stagingRoot, sourceRoot] = ['incoming', 'staging', 'source'].map(name => join(root, name))
  await Promise.all([incomingRoot, stagingRoot, sourceRoot].map(path => mkdir(path)))
  process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = incomingRoot
  process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = 'synthetic-quality'
  t.after(async () => {
    if (previousIncoming === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = previousIncoming
    if (previousQuality === undefined) delete process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS
    else process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = previousQuality
    await prisma.$disconnect()
    await rm(root, { recursive: true, force: true })
  })
  const suffix = randomUUID().slice(0, 8)
  const owner = await prisma.user.create({ data: { username: 'pdf-owner-' + suffix, name: 'Synthetic PDF admin', password: 'unused' } })
  const outsider = await prisma.user.create({ data: { username: 'pdf-outsider-' + suffix, name: 'Synthetic second admin', password: 'unused' } })
  const roleName = 'admin_authorized'
  const role = await prisma.role.upsert({ where: { name: roleName }, update: {}, create: { name: roleName, displayName: 'KB admin' } })
  await prisma.userRole.createMany({ data: [owner, outsider].map(user => ({ userId: user.id, roleId: role.id })) })
  const kb = await prisma.knowledgeBase.create({ data: { name: 'Synthetic PDF collection', status: 1, createdById: owner.id } })
  await prisma.knowledgeBasePermission.create({ data: { knowledgeBaseId: kb.id, grantType: 'user', grantId: owner.id, permissionLevel: 'edit', createdById: owner.id } })

  const pdf = await PDFDocument.create()
  const pageTexts = Array.from({ length: 13 }, (_, i) => i === 3 ? '' : 'Lesson ' + (i + 1) + ' discusses the unique physical page anchor in this synthetic book.')
  pageTexts[6] += '\n(1) Measure a strip.\n(2) Compare lengths.'
  for (const text of pageTexts) {
    const page = pdf.addPage()
    text.split('\n').forEach((line, i) => { if (line) page.drawText(line, { x: 20, y: 500 - 26 * i, size: 10 }) })
  }
  const bytes = Buffer.from(await pdf.save()), sourcePath = join(root, '合成教材.pdf')
  await writeFile(sourcePath, bytes)
  const sourceHash = createHash('sha256').update(bytes).digest('hex')
  const storage = new LocalDocumentVersionSourceStorage({ incomingRoot, stagingRoot, sourceRoot })
  const versioning = new DocumentVersioningService(prisma, storage)
  const parser = new DocumentParserService(prisma, {} as any, {} as any, {} as any)
  const parseCalls = t.mock.method(parser, 'parsePdf')
  const compiler = new DocumentVersionArtifactCompiler({} as any)
  const queryPages: number[] = []
  let wrongProbe = false
  const embedder = new EmbeddingService(prisma, undefined, { provider: 'gateway', model: 'synthetic-pdf', dimension: 16 }, {
    async embed(req) {
      return req.texts.map(text => {
        const page = Number(text.match(/Lesson (\d+)/)?.[1])
        assert.ok(page >= 1 && page <= 13, 'physical-page text must be present in the embedding input')
        if (req.textType === 'query') queryPages.push(page)
        return Array.from({ length: 16 }, (_, i) => i === ((wrongProbe && req.textType === 'query') ? 1 : page) ? 1 : 0)
      })
    },
  })
  let rejectSample = false
  const quality = new DocumentVersionQualityReviewService(prisma, { complete: async () => ({
    content: JSON.stringify(rejectSample ? { approved: false, lowConfidence: true, failureCode: 'unreliable_source' }
      : { approved: true, lowConfidence: false, reasons: [] }),
  }) } as any)
  const importer = new DocumentImportService(prisma, parser, {} as any, versioning, compiler, embedder, quality)
  const cutover = new DocumentVersionWriteCutover(prisma, storage, importer, versioning)
  const worker = new KnowledgeDocumentProcessingService(prisma, importer, embedder, cutover)
  const reader = new DocumentVersionReaderService(prisma, {} as any)
  const knowledge = new KnowledgeAdminService(prisma, parser, {} as any, embedder, {} as any, importer, reader, cutover, storage, worker)
  @Module({ controllers: [KnowledgeAdminController], providers: [
    { provide: KnowledgeDocumentProcessingService, useValue: worker }, { provide: KnowledgeAdminService, useValue: knowledge },
    { provide: DocumentVersionReaderService, useValue: reader },
    { provide: TUTOR_QUALITY_FEEDBACK, useValue: {} },
  ] })
  class PdfImportHttpModule {}
  const app = await NestFactory.create(PdfImportHttpModule, { abortOnError: false, logger: false })
  const token = randomUUID(), outsideToken = randomUUID()
  app.use((req: any, _res: unknown, next: () => void) => {
    const auth = req.headers.authorization
    if (auth === 'Bearer ' + token || auth === 'Bearer ' + outsideToken) req.user = {
      id: auth === 'Bearer ' + token ? owner.id : outsider.id, activeRole: roleName, roles: [roleName], permissions: ['knowledge_base:view', 'knowledge_base:edit'],
    }
    next()
  })
  app.useGlobalGuards(new PermissionGuard(new Reflector()))
  app.setGlobalPrefix('api')
  await app.listen(0, '127.0.0.1')
  try {
    const base = await app.getUrl(), uploadUrl = base + '/api/knowledge-admin/' + kb.id + '/documents/textbook-pdf'
    const upload = (bearer: string, toc?: object, url = uploadUrl) => {
      const form = new FormData()
      form.append('source', new Blob([bytes], { type: 'application/pdf' }), 'synthetic.pdf')
      if (toc) form.append('toc', JSON.stringify(toc))
      return fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + bearer }, body: form })
    }
    assert.equal((await upload(outsideToken)).status, 403)
    const cli = await promisify(execFile)(process.execPath, [join(__dirname, '../../scripts/import-textbook-pdf.mjs'), '--base-url', base, '--kb', String(kb.id), '--pdf', sourcePath], {
      env: { ...process.env, XIANGYANG_TEXTBOOK_IMPORT_TOKEN: token }, timeout: 35_000,
    })
    const first = JSON.parse(cli.stdout)
    const expectedSamples = [1, 2, 3, 6, 7, 8, 11, 12, 13]
    assert.equal(first.stage, 'published')
    assert.deepEqual(first.result, { versionRef: first.result.versionRef, sourceHash, pageCount: 13, checkPages: expectedSamples,
      knowledgeBasePublished: true, totalChunks: 12, totalEmbeddings: 12, retrievalValidation: 'passed' })
    assert.deepEqual(queryPages, expectedSamples)
    const version = await prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: first.result.versionRef },
      include: { source: true, contents: { orderBy: { pageNumber: 'asc' } }, chunks: true, outlines: true } })
    assert.equal(version.parserVersion, TEXTBOOK_PDF_PARSER)
    assert.equal(version.sourceFileNameSnapshot, '合成教材.pdf')
    assert.deepEqual(version.contents.map(row => row.content), pageTexts)
    assert.equal(version.outlines.length, 0)
    const file = await storage.resolveImmutablePath(version.source!.storageObjectRef)
    assert.deepEqual(await readFile(file.trustedPath), bytes)
    const pageUrl = base + '/api/knowledge-admin/documents/' + first.documentId + '/pages/7?versionRef=' + encodeURIComponent(first.result.versionRef)
    const opened = await fetch(pageUrl, { headers: { authorization: 'Bearer ' + token } })
    assert.equal(opened.status, 200)
    assert.equal(opened.headers.get('x-textbook-document-version'), version.versionRef)
    assert.equal(opened.headers.get('x-textbook-pdf-page'), '7')
    const expectedPng = await promisify(execFile)('pdftoppm', ['-f', '7', '-l', '7', '-scale-to', '1800', '-singlefile', '-png', sourcePath], { encoding: 'buffer' })
    assert.deepEqual(Buffer.from(await opened.arrayBuffer()), expectedPng.stdout)
    for (const chunk of version.chunks) {
      const metadata = chunk.metadata as any
      assert.equal(metadata.sourceHash, sourceHash)
      assert.equal(metadata.pageStart, metadata.pageEnd)
      assert.equal(chunk.content, pageTexts[metadata.pageStart - 1])
    }
    const statusUrl = base + '/api/knowledge-admin/documents/' + first.documentId + '/processing?jobRef='
    const get = (ref: string, bearer = token) => fetch(statusUrl + encodeURIComponent(ref), { headers: { authorization: 'Bearer ' + bearer } })
    assert.equal((await get(first.jobRef, outsideToken)).status, 403)
    assert.equal((await get('missing-job')).status, 404)
    assert.equal((await (await upload(token)).json()).jobRef, first.jobRef)

    wrongProbe = true
    const toc = [{ title: 'Chapter One', page: 1, children: [{ title: 'Second Part', page: 7 }] }]
    const failedRequest = await upload(token, toc)
    assert.equal(failedRequest.status, 202)
    const next = await failedRequest.json()
    assert.equal(next.documentId, first.documentId)
    assert.notEqual(next.jobRef, first.jobRef)
    async function terminal(ref: string) {
      for (let i = 0; i < 100; i++) {
        const job = await (await get(ref)).json()
        if (['completed', 'failed'].includes(job.status)) return job
        await sleep(100)
      }
      throw new Error('PDF job did not finish')
    }
    const failed = await terminal(next.jobRef)
    assert.deepEqual([failed.stage, failed.failureCode], ['embedded', 'RETRIEVAL_VALIDATION_FAILED'])
    const oldRoot = await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: first.documentId } })
    assert.equal(oldRoot.currentReadyVersionId, version.id)
    assert.equal((await (await get(first.jobRef)).json()).result.versionRef, first.result.versionRef)
    wrongProbe = false
    assert.equal((await (await upload(token, toc)).json()).jobRef, next.jobRef)
    const retried = await terminal(next.jobRef)
    assert.equal(retried.stage, 'published', JSON.stringify(retried))
    assert.equal(parseCalls.mock.callCount(), 2, 'retry after failed retrieval must reuse the verified physical pages')
    assert.notEqual(retried.result.versionRef, first.result.versionRef)
    const repaired = await prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: retried.result.versionRef }, include: { sections: true, chunks: true } })
    assert.equal(repaired.sections[0].pageNumber, 7)
    assert.equal((repaired.chunks.find(chunk => (chunk.metadata as any).pageStart === 8)!.metadata as any).sectionPath, 'Second Part')
    assert.equal((await upload(token)).status, 409, 'historical job must not present itself as the current publication')
    rejectSample = true
    const rejected = await upload(token, [{ title: 'Third edition', page: 1 }])
    assert.equal(rejected.status, 202)
    const rejectedJob = await terminal((await rejected.json()).jobRef)
    assert.equal(rejectedJob.failureCode, 'QUALITY_REVIEW_REJECTED')
    assert.equal((await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: first.documentId } })).currentReadyVersionId, repaired.id)
    const legacyKb = await prisma.knowledgeBase.create({ data: { name: 'Unmigrated synthetic book', createdById: owner.id } })
    await prisma.knowledgeBasePermission.create({ data: { knowledgeBaseId: legacyKb.id, grantType: 'user', grantId: owner.id, permissionLevel: 'manage', createdById: owner.id } })
    const legacy = await prisma.knowledgeDocument.create({ data: { knowledgeBaseId: legacyKb.id, fileHash: sourceHash, fileName: 'synthetic.pdf',
      filePath: 'legacy.pdf', fileType: 'pdf', fileSizeBytes: bytes.length, uploadedById: owner.id, totalChunks: 0 } })
    await prisma.knowledgeChunk.create({ data: { documentId: legacy.id, chunkIndex: 0, content: 'Existing evidence', contentHash: sourceHash } })
    const guarded = await upload(token, undefined, base + '/api/knowledge-admin/' + legacyKb.id + '/documents/textbook-pdf')
    assert.equal(guarded.status, 409)
    assert.equal((await guarded.json()).message, 'PDF_LEGACY_IMPORT_REQUIRES_AUDIT')
    assert.equal(await prisma.documentVersionWriteReceipt.count({ where: { documentId: legacy.id } }), 0)
    t.diagnostic('真实 CLI / Nest / PostgreSQL 校验物理页 ' + expectedSamples.join(',') + '，13 页、12 块、12 向量；回检失败保留旧版本，重试同一任务成功')
  } finally { await app.close() }
})
