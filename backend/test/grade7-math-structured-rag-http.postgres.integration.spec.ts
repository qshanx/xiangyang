import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Module } from '@nestjs/common'
import { NestFactory, Reflector } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
const AdmZip = require('adm-zip')
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { KnowledgeAdminController } from '../src/knowledge-admin/knowledge-admin.controller'
import { KnowledgeAdminService } from '../src/knowledge-admin/knowledge-admin.service'
import { OutlineService } from '../src/outline/outline.service'
import { PermissionGuard } from '../src/auth/guards/permission.guard'
import { CurriculumSourceBundleService } from '../src/knowledge-admin/curriculum-source-bundle.service'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'
import { DOCUMENT_VERSION_ARTIFACT_COMPILER, DocumentVersionArtifactCompiler } from '../src/knowledge-admin/document-version-artifact-compiler'
import { DOCUMENT_VERSION_CURSOR_CODEC, DocumentVersionCursorCodec } from '../src/knowledge-admin/document-version-cursor'
import { DocumentVersionReaderService } from '../src/knowledge-admin/document-version-reader.service'
import { DocumentVersioningService } from '../src/knowledge-admin/document-versioning.service'
import { DOCUMENT_VERSION_SOURCE_STORAGE } from '../src/knowledge-admin/document-versioning.ports'
import { DocumentVersionWriteCutover } from '../src/knowledge-admin/document-version-write-cutover.service'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'
import { VerifiedTextbookImportService } from '../src/knowledge-admin/verified-textbook-import.service'
import { DocumentParserService } from '../src/document-parser/document-parser.service'
import { OcrService } from '../src/ocr/ocr.service'
import { TUTOR_QUALITY_FEEDBACK } from '../src/learning-core/public/v1'
import { BlockifyService } from '../src/blockify/blockify.service'
import { EmbeddingService } from '../src/rag/embedding.service'
import { RetrievalService } from '../src/rag/retrieval.service'
import { SourceCitationService } from '../src/rag/source-citation.service'
import { DocumentVersionQualityReviewService } from '../src/knowledge-admin/document-version-quality-review.service'
import { readStructuredTextbookPackageV3 } from '../src/knowledge-admin/structured-textbook-package-v3'
import { checkV18Readback } from '../src/knowledge-admin/grade7-math-v18-release-import.cli'

const databaseUrl = process.env.ISSUE1074_DATABASE_URL

if (databaseUrl) {
  const database = new URL(databaseUrl)
  if (database.hostname !== '127.0.0.1' || database.pathname !== '/issue1074_structured_rag') {
    throw new Error('ISSUE1074_DATABASE_URL must use the isolated local issue1074_structured_rag database')
  }
}

const sha256 = (value: Buffer | string) => createHash('sha256').update(value).digest('hex')
const wait = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds))
const fixtureVectorGate = { embeddingFailuresRemaining: 0, vectors: new Map<string, number[]>() }

async function writeIssue1074Evidence(value: unknown) {
  const path = process.env.ISSUE1074_EVIDENCE_PATH
  if (path) await writeFile(path, `${JSON.stringify(value, null, 2)}\n`)
}

function fixtureQualityReview(prisma: PrismaClient) {
  return {
    async review(versionRef: string) {
      const version = await prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef } })
      const existing = await prisma.documentVersionQualityReview.findUnique({ where: { documentVersionId: version.id } })
      if (!existing) {
        await prisma.documentVersionQualityReview.create({
          data: {
            documentVersionId: version.id,
            modelAlias: 'issue1074-fixture-vector',
            policyVersion: 'issue1074-fixture-policy',
            status: 'approved',
            sampleRefs: [],
            result: { fixture: true },
          },
        })
      }
      return { status: 'approved' as const, modelAlias: 'issue1074-fixture-vector', policyVersion: 'issue1074-fixture-policy' }
    },
  }
}

function compiler(blockify: BlockifyService) {
  return new DocumentVersionArtifactCompiler({
    parser: { parse: async () => ({ kind: 'failed', failureCode: 'unused' }) },
    blockify: {
      blockify: async (candidate, options) => (await blockify.blockify(candidate, options)) as any,
      buildChunksFromBlocks: (blocks, options) => blockify.buildChunksFromBlocks(blocks as any, options),
    },
    outline: { extractOutlineFromPages: () => [] },
    now: () => new Date('2026-10-21T00:00:00.000Z'),
  })
}

async function twoPagePdf(pageTexts: string[]) {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (const [index] of pageTexts.entries()) {
    const page = pdf.addPage([595, 842])
    page.drawText(`Structured textbook fixture page ${index + 1}`, { x: 48, y: 760, size: 14, font })
  }
  return Buffer.from(await pdf.save())
}

function sidecars(sourceHash: string, pageTexts: string[], edition = 'fixture-r1') {
  const outline = [{
    chapterNo: 1, chapterLabel: '第一章', chapterTitle: '图形初步', pageStart: 1, pageEnd: 2, confidence: 'high',
    sections: [{ sectionNo: '1', sectionCode: '1-1', sectionTitle: '图形的全等', pageNumber: 1 }],
  }]
  const sourceBlock = {
    sourceBlockRef: 'source-block:1', lessonRef: 'lesson:1', physicalPageNumbers: [1], sourcePageRefs: ['source-page:001'],
    category: 'explanation', originalText: pageTexts[0], figureRefs: ['figure:1'],
  }
  const point = {
    knowledgePointRef: 'knowledge-point:1', lessonRef: 'lesson:1', name: '图形全等', textbookDefinition: pageTexts[0],
    sourceBlockRefs: ['source-block:1'], figureRefs: ['figure:1'], sourceGroundingState: 'source_checked', reviewState: 'pending',
    aiExplanation: { label: 'AI整理', article: '比较能够完全重合的图形。', learningGoal: '识别全等图形。', reviewState: 'pending_human_review', provenance: '逐页来源校验。' },
  }
  const card = {
    questionRef: 'question:1', lessonRef: 'lesson:1',
    display: { sequenceLabel: '练习 1', sourceColumn: '思考与练习', stem: pageTexts[0], parts: [], options: [], figureRefs: ['figure:1'] },
    classification: { kind: 'exercise', questionType: 'short_answer', originalQuestion: true },
    interaction: { answerMode: 'text', requiresFigure: true, allowAiCoachFollowUp: true, allowWrongBookAttempt: true },
    bindings: { moduleRef: 'lesson:1', sourceBlockRefs: ['source-block:1'], sourcePageRefs: ['source-page:001'], knowledgePointRefs: ['knowledge-point:1'], figureRefs: ['figure:1'], knowledgePointBindingState: 'source_checked' },
    availability: 'knowledge_point_ready',
    scoring: { mode: 'unscored', originalAnswerState: 'not_recorded', answerKey: null, sourceSolutionBlockRefs: [], aiAnswerState: 'not_generated' },
  }
  const bookPackage = {
    schemaVersion: 'xiangyang.textbook-knowledge-package/v2', packageScope: 'local_structured_candidate_only',
    textbook: { textbookRef: 'grade7-math-upper-http-fixture', sourceSha256: sourceHash, physicalPageCount: 2, sourceReview: { allPhysicalPagesVisuallyReviewed: true } },
    limits: { humanApproval: false, runtimeImported: false, embeddingsGenerated: false, studentAiCoachValidated: false, productionEnabled: false },
    contracts: { aiCoach: { questionCardRule: '题卡仅供后续受控调用' }, wrongBook: { textbookQuestionImmutable: true, noGeneratedAnswerKey: true } },
    sourceCatalog: {
      sourcePages: pageTexts.map((originalText, index) => ({ physicalPageNumber: index + 1, sourcePageRef: `source-page:${String(index + 1).padStart(3, '0')}`, originalText })),
      figures: [{ figureRef: 'figure:1', physicalPageNumber: 1, printedFigureTokens: ['图1-1'] }],
      sourceBlocks: [sourceBlock],
    },
    structure: { chapters: [{ chapterRef: 'chapter:1', title: '第一章 图形初步', lessons: [{
      lessonRef: 'lesson:1', sectionCode: '1-1', title: '图形的全等', sourcePageRefs: ['source-page:001', 'source-page:002'], sourceReviewState: 'source_checked',
      originalTextbookContent: { allSourceBlockRefs: ['source-block:1'] }, knowledgePoints: [point],
      thinkingAndExercises: { questionRefs: ['question:1'], exerciseBlockRefs: [], sourceQuestionCount: 1 },
    }] }] },
  }
  return {
    manifest: { schemaVersion: 1, source: { sha256: sourceHash, pageCount: 2, grade: 7, subject: 'math', volume: 'upper', edition }, review: { status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [] }, pages: pageTexts.map((text, index) => ({ pageNumber: index + 1, text })), outline },
    bookPackage,
    questionCards: { schemaVersion: 'xiangyang.textbook-question-cards/v2', packageRef: bookPackage.textbook.textbookRef, sourceSha256: sourceHash, cards: [card] },
  }
}

async function json(response: Response) {
  const body = await response.text()
  return { status: response.status, body: body ? JSON.parse(body) : null }
}

async function eventually<T>(operation: () => Promise<T | undefined>, message: string): Promise<T> {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const result = await operation()
    if (result !== undefined) return result
    await wait(50)
  }
  throw new Error(message)
}

@Module({
  controllers: [KnowledgeAdminController],
  providers: [
    { provide: 'PRISMA', useFactory: () => new PrismaClient({ datasources: { db: { url: databaseUrl } } }) },
    { provide: BlockifyService, useFactory: (prisma: PrismaClient) => new BlockifyService(prisma), inject: ['PRISMA'] },
    {
      provide: KnowledgeAdminService,
      useFactory: (prisma: PrismaClient, blockify: BlockifyService, reader: DocumentVersionReaderService, cutover: DocumentVersionWriteCutover, storage: LocalDocumentVersionSourceStorage) => new KnowledgeAdminService(
        prisma,
        {} as DocumentParserService,
        blockify,
        {} as any,
        new OutlineService(prisma),
        {} as DocumentImportService,
        reader, cutover, storage,
      ),
      inject: ['PRISMA', BlockifyService, DocumentVersionReaderService, DocumentVersionWriteCutover, DOCUMENT_VERSION_SOURCE_STORAGE],
    },
    { provide: TUTOR_QUALITY_FEEDBACK, useValue: {} },
    { provide: DocumentParserService, useValue: {} },
    { provide: OcrService, useValue: {} },
    { provide: EmbeddingService, useValue: {
      isLexicalMode: () => false,
      getTarget: () => ({ model: 'issue1074-fixture-vector', dimension: 2 }),
      embedTexts: async (texts: string[]) => {
        if (fixtureVectorGate.embeddingFailuresRemaining > 0) {
          fixtureVectorGate.embeddingFailuresRemaining -= 1
          throw new Error('private fixture embedding provider detail')
        }
        return texts.map((text, index) => {
          const vector = index % 2 === 0 ? [1, 0] : [0, 1]
          fixtureVectorGate.vectors.set(text, vector)
          return vector
        })
      },
      embedText: async (text: string) => [...fixtureVectorGate.vectors.entries()].find(([content]) => content.startsWith(text))?.[1] || [1, 0],
      cosineSimilarity: (left: number[], right: number[]) => left.reduce((sum, value, index) => sum + value * right[index], 0)
        / Math.sqrt(left.reduce((sum, value) => sum + value * value, 0) * right.reduce((sum, value) => sum + value * value, 0)),
    } },
    { provide: DocumentVersionQualityReviewService, useFactory: fixtureQualityReview, inject: ['PRISMA'] },
    { provide: DOCUMENT_VERSION_CURSOR_CODEC, useFactory: () => new DocumentVersionCursorCodec('issue1074-http-reader-cursor-secret') },
    { provide: DOCUMENT_VERSION_SOURCE_STORAGE, useFactory: () => {
      const root = process.env.ISSUE1074_SOURCE_ROOT!
      return new LocalDocumentVersionSourceStorage({ incomingRoot: join(root, 'incoming'), stagingRoot: join(root, 'staging'), sourceRoot: join(root, 'source') })
    } },
    { provide: DOCUMENT_VERSION_ARTIFACT_COMPILER, useFactory: compiler, inject: [BlockifyService] },
    DocumentVersioningService,
    DocumentImportService,
    DocumentVersionWriteCutover,
    VerifiedTextbookImportService,
    CurriculumSourceBundleService,
    DocumentVersionReaderService,
  ],
})
class StructuredRagHttpModule {}

test('isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version', { skip: !databaseUrl, timeout: 120_000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'issue1074-structured-rag-'))
  fixtureVectorGate.vectors.clear()
  fixtureVectorGate.embeddingFailuresRemaining = 0
  const previousRoot = process.env.ISSUE1074_SOURCE_ROOT
  const previousIncoming = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
  const previousCutover = process.env.DOCUMENT_VERSIONING_WRITE_CUTOVER
  const previousCwd = process.cwd()
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  let app: Awaited<ReturnType<typeof NestFactory.create>> | undefined
  let userId: number | undefined
  let outsiderId: number | undefined
  let sourceKbId: number | undefined
  let targetKbId: number | undefined
  let genericTargetKbId: number | undefined
  try {
    for (const directory of ['incoming', 'staging', 'source']) await mkdir(join(root, directory), { recursive: true })
    process.env.DOCUMENT_VERSIONING_WRITE_CUTOVER = 'enabled'
    process.env.ISSUE1074_SOURCE_ROOT = root
    process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = join(root, 'incoming')
    process.chdir(root)

    const suffix = createHash('sha256').update(`${process.pid}-${Date.now()}`).digest('hex').slice(0, 12)
    const user = await prisma.user.create({ data: { username: `i1074-${suffix}`, password: 'synthetic', name: 'Issue 1074 fixture' } })
    userId = user.id
    const outsider = await prisma.user.create({ data: { username: `i1074-outsider-${suffix}`, password: 'synthetic', name: 'Issue 1074 outsider fixture' } })
    outsiderId = outsider.id
    const role = (name: string) => prisma.role.upsert({ where: { name }, update: {}, create: { name, displayName: 'Synthetic ' + name } })
    const [teacherRole, superRole, reviewRole] = await Promise.all([role('teacher'), role('admin_super'), role('admin_authorized')])
    await prisma.userRole.createMany({ data: [{ userId: user.id, roleId: teacherRole.id }, { userId: user.id, roleId: superRole.id }, { userId: outsider.id, roleId: teacherRole.id }] })

    const grade = await prisma.grade.create({ data: { code: `i1074g${suffix}`, name: '七年级' } })
    const subject = await prisma.subject.create({ data: { code: `i1074m${suffix}`, name: '数学' } })
    const textbook = await prisma.textbook.create({ data: { name: `issue1074-textbook-${suffix}` } })
    const [sourceKb, targetKb] = await Promise.all([
      prisma.knowledgeBase.create({ data: { name: `issue1074-source-${suffix}`, createdById: user.id, gradeId: grade.id, subjectId: subject.id, textbookId: textbook.id } }),
      prisma.knowledgeBase.create({ data: { name: `issue1074-target-${suffix}`, createdById: user.id, gradeId: grade.id, subjectId: subject.id, textbookId: textbook.id } }),
    ])
    sourceKbId = sourceKb.id; targetKbId = targetKb.id
    await prisma.knowledgeBasePermission.create({ data: { knowledgeBaseId: targetKb.id, grantType: 'user', grantId: user.id, permissionLevel: 'manage', createdById: user.id } })

    app = await NestFactory.create(StructuredRagHttpModule, { logger: false, abortOnError: false })
    // Match main.ts JSON serialization without mutating the test process's
    // global BigInt prototype; the detail DTO includes totalSizeBytes.
    app.getHttpAdapter().getInstance().set('json replacer', (_key: string, value: unknown) => typeof value === 'bigint' ? Number(value) : value)
    app.use((req: any, _res: any, next: () => void) => {
      const activeRole = req.headers['x-test-active-role'] || (req.headers['x-test-role'] === 'admin_super' ? 'admin_super' : 'teacher')
      req.user = {
        activeRole,
        id: req.headers['x-test-user'] === 'outsider' ? outsider.id : user.id,
        roles: [activeRole],
        permissions: req.headers['x-test-permission'] ? ['knowledge_base:view'] : [],
      }
      next()
    })
    app.useGlobalGuards(new PermissionGuard(new Reflector()))
    await app.listen(0, '127.0.0.1')
    const api = await app.getUrl()
    const headers = { 'x-test-role': 'admin_super' }

    const pages = ['如图1-1，教材正文：能够完全重合的两个图形称为全等图形。填写（    ）。', '第二页目录边界保留为原书来源。原解填写（    ）。']
    const sourcePdf = await twoPagePdf(pages)
    const sourceHash = sha256(sourcePdf)
    const archive = new AdmZip()
    archive.addFile('grade7-math-upper.pdf', sourcePdf)
    const archiveResponse = await fetch(`${api}/knowledge-admin/${sourceKb.id}/source-bundles`, {
      method: 'POST', headers,
      body: (() => { const form = new FormData(); form.set('archive', new Blob([archive.toBuffer()], { type: 'application/zip' }), 'source.zip'); return form })(),
    })
    const archived = await json(archiveResponse)
    if (archived.status !== 201) throw new Error(`archive request failed: ${JSON.stringify(archived.body)}`)
    assert.match(archived.body.bundleRef, /^curriculum-source-bundle:/)

    const payload = sidecars(sourceHash, pages)
    const importForm = new FormData()
    importForm.set('sourceKnowledgeBaseId', String(sourceKb.id))
    importForm.set('manifest', new Blob([JSON.stringify(payload.manifest)], { type: 'application/json' }), 'manifest.json')
    importForm.set('bookPackage', new Blob([JSON.stringify(payload.bookPackage)], { type: 'application/json' }), 'book-package.v2.json')
    importForm.set('questionCards', new Blob([JSON.stringify(payload.questionCards)], { type: 'application/json' }), 'question-cards.v2.json')
    const accepted = await json(await fetch(`${api}/knowledge-admin/${targetKb.id}/source-bundles/${encodeURIComponent(archived.body.bundleRef)}/verified-textbook-import`, { method: 'POST', headers, body: importForm }))
    assert.equal(accepted.status, 201)
    assert.equal(accepted.body.status, 'building')
    const documentId = accepted.body.documentId
    assert.ok(Number.isInteger(documentId))

    const version = await eventually(async () => {
      const row = await prisma.knowledgeDocumentVersion.findFirst({ where: { documentId }, include: { source: true } })
      if (row?.status === 'failed') throw new Error(`verified textbook import failed: ${row.failureCode || 'unknown'}`)
      return row?.status === 'ready' ? row : undefined
    }, 'verified textbook import did not become ready')
    assert.equal(version.documentKind, 'textbook')
    assert.equal(version.source?.sha256, sourceHash)

    const versions = await json(await fetch(`${api}/knowledge-admin/documents/${documentId}/versions?limit=10`, { headers }))
    assert.equal(versions.status, 200)
    assert.equal(versions.body.items.length, 1)
    assert.equal(versions.body.items[0].versionRef, version.versionRef)
    const outline = await json(await fetch(`${api}/knowledge-admin/documents/${documentId}/versions/${encodeURIComponent(version.versionRef)}/outline?limit=10`, { headers }))
    assert.equal(outline.status, 200)
    assert.equal(outline.body.items[0].title, '图形初步')
    assert.equal(outline.body.items[0].sections[0].title, '图形的全等')

    const contentPreview = await json(await fetch(`${api}/knowledge-admin/documents/${documentId}/content`, { headers }))
    assert.equal(contentPreview.status, 200)
    assert.equal(contentPreview.body.source, 'version_blocks')
    assert.equal(contentPreview.body.totalRows, 9)
    assert.equal(contentPreview.body.totalChunks, 1)
    assert.ok(contentPreview.body.blocks.some((block: any) => block.source?.figureRefs?.includes('figure:1')))
    assert.deepEqual(
      [...new Set(contentPreview.body.contents.map((content: any) => content.contentType))].sort(),
      ['PAGE', 'TEXTBOOK_KNOWLEDGE_POINT', 'TEXTBOOK_LESSON_MODULE', 'TEXTBOOK_QUESTION_CARD', 'TEXTBOOK_SOURCE_BLOCK'],
    )
    assert.equal(contentPreview.body.contents.find((content: any) => content.metadata?.structuredKind === 'question_card')?.metadata?.questionCard?.scoring?.answerKey, null)

    const legacyRowsBefore = await Promise.all([
      prisma.documentContent.count({ where: { documentId } }),
      prisma.documentBlock.count({ where: { documentId } }),
      prisma.knowledgeChunk.count({ where: { documentId } }),
    ])
    const immutableSave = await fetch(`${api}/knowledge-admin/documents/${documentId}/content`, {
      method: 'PUT', headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ text: '不应写入旧内容表' }),
    })
    assert.equal(immutableSave.status, 409)
    assert.deepEqual(await Promise.all([
      prisma.documentContent.count({ where: { documentId } }),
      prisma.documentBlock.count({ where: { documentId } }),
      prisma.knowledgeChunk.count({ where: { documentId } }),
    ]), legacyRowsBefore)
    assert.equal((await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: documentId } })).currentReadyVersionId, version.id)

    const globallyPermittedOutsider = await fetch(`${api}/knowledge-admin/documents/${documentId}/content`, {
      headers: { 'x-test-user': 'outsider', 'x-test-permission': 'knowledge_base:view' },
    })
    assert.equal(globallyPermittedOutsider.status, 403)

    const [contents, blocks, chunks] = await Promise.all([
      prisma.documentVersionContent.findMany({ where: { documentVersionId: version.id }, orderBy: { sortOrder: 'asc' } }),
      prisma.documentVersionBlock.findMany({ where: { documentVersionId: version.id }, orderBy: { blockIndex: 'asc' } }),
      prisma.documentVersionChunk.findMany({ where: { documentVersionId: version.id }, orderBy: { chunkIndex: 'asc' } }),
    ])
    assert.equal(contents.length, 9)
    assert.equal(blocks.length, 2)
    assert.equal(chunks.length, 1)
    assert.deepEqual(
      [...new Set(contents.map(content => content.contentType))].sort(),
      ['PAGE', 'TEXTBOOK_KNOWLEDGE_POINT', 'TEXTBOOK_LESSON_MODULE', 'TEXTBOOK_QUESTION_CARD', 'TEXTBOOK_SOURCE_BLOCK'],
    )
    assert.equal(blocks.filter(block => block.isRagEligible).length, 2)
    assert.ok(contents.some(content => (content.metadata as any)?.structuredKind === 'question_card' && (content.metadata as any)?.questionCard?.scoring?.answerKey === null))
    assert.ok(blocks.some(block => (block.source as any)?.structuredKind === 'source_block' && (block.source as any)?.figureRefs?.includes('figure:1')))
    assert.ok(chunks.some(chunk => (chunk.metadata as any)?.knowledgePointKeys?.includes('knowledge-point:1')))
    assert.ok(!chunks.some(chunk => String(chunk.content).includes('【教材原题】')))

    const stableEntities = {
      contents: contents.map(content => {
        const metadata = content.metadata as any
        return {
          contentRef: content.contentRef, contentType: content.contentType, pageNumber: content.pageNumber,
          structuredKind: metadata?.structuredKind ?? null, textbookBlockKey: metadata?.textbookBlockKey ?? null,
          textbookRef: metadata?.textbookRef ?? null, chapterRef: metadata?.chapterRef ?? null, lessonRef: metadata?.lessonRef ?? null,
          knowledgePointKeys: metadata?.knowledgePointKeys ?? [], sourceBlockRefs: metadata?.sourceBlockRefs ?? [],
          figureRefs: metadata?.figureRefs ?? [], questionRef: metadata?.questionRef ?? null,
          answerKey: metadata?.questionCard?.scoring?.answerKey ?? null,
        }
      }),
      blocks: blocks.map(block => {
        const source = block.source as any
        return {
          blockRef: block.blockRef, blockIndex: block.blockIndex, ragEligible: block.isRagEligible,
          structuredKind: source?.structuredKind ?? null, textbookBlockKey: source?.textbookBlockKey ?? null,
          knowledgePointKeys: source?.knowledgePointKeys ?? [], sourceBlockRefs: source?.sourceBlockRefs ?? [],
          figureRefs: source?.figureRefs ?? [], questionRef: source?.questionRef ?? null,
        }
      }),
      chunks: chunks.map(chunk => {
        const metadata = chunk.metadata as any
        return {
          chunkRef: chunk.chunkRef, chunkIndex: chunk.chunkIndex,
          textbookBlockKeys: metadata?.textbookBlockKeys ?? [], knowledgePointKeys: metadata?.knowledgePointKeys ?? [],
          sourceBlockRefs: metadata?.sourceBlockRefs ?? [], figureRefs: metadata?.figureRefs ?? [],
          structuredKinds: metadata?.structuredKinds ?? [], questionRefs: metadata?.questionRefs ?? [],
        }
      }),
    }
    assert.deepEqual(
      stableEntities.contents.map(content => content.contentRef),
      Array.from({ length: 9 }, (_, index) => `document-content-version:${version.versionRef}:${index}`),
    )
    assert.deepEqual(stableEntities.blocks.map(block => block.blockIndex), [2, 3])
    assert.deepEqual(stableEntities.blocks.map(block => block.blockRef), stableEntities.blocks.map(block => `document-block-version:${version.versionRef}:${block.blockIndex}`))
    assert.deepEqual(stableEntities.chunks.map(chunk => chunk.chunkRef), [`document-chunk-version:${version.versionRef}:0`])
    const sourceBlockEntity = stableEntities.contents.find(content => content.structuredKind === 'source_block')!
    const knowledgePointEntity = stableEntities.contents.find(content => content.structuredKind === 'knowledge_point')!
    const questionCardEntity = stableEntities.contents.find(content => content.structuredKind === 'question_card')!
    assert.deepEqual(sourceBlockEntity.figureRefs, ['figure:1'])
    assert.deepEqual(knowledgePointEntity.sourceBlockRefs, ['source-block:1'])
    assert.deepEqual(questionCardEntity.sourceBlockRefs, ['source-block:1'])
    assert.deepEqual(questionCardEntity.figureRefs, ['figure:1'])
    assert.equal(questionCardEntity.answerKey, null)
    const lessonModules = contents.filter(content => (content.metadata as any)?.structuredKind === 'lesson_module')
    assert.deepEqual(lessonModules.map(content => (content.metadata as any)?.lessonModuleRole), ['knowledge', 'thinking_exchange', 'worked_example', 'practice'])
    assert.ok(lessonModules.every(content => (content.metadata as any)?.ragEligible === false))
    const lessonModuleEntities = lessonModules.map(content => {
      const metadata = content.metadata as any
      return {
        contentRef: content.contentRef,
        lessonModuleRole: metadata.lessonModuleRole,
        ragEligible: metadata.ragEligible,
        nodes: (metadata.lessonModule?.nodes || []).map((node: any) => ({
          nodeRef: node.nodeRef,
          order: node.order,
          kind: node.kind,
          entityRef: node.entityRef,
          sourceBlockRefs: node.sourceBlockRefs,
          figureRefs: node.figureRefs,
          contentRole: node.contentRole ?? null,
        })),
      }
    })
    assert.deepEqual(lessonModuleEntities.map(module => module.nodes.map(node => node.entityRef)), [
      ['knowledge-point:1'], [], [], ['question:1'],
    ])

    const blockedReader = await fetch(`${api}/knowledge-admin/documents/${documentId}/versions?limit=10`)
    assert.equal(blockedReader.status, 403)

    const replayForm = new FormData()
    replayForm.set('sourceKnowledgeBaseId', String(sourceKb.id))
    replayForm.set('manifest', new Blob([JSON.stringify(payload.manifest)], { type: 'application/json' }), 'manifest.json')
    replayForm.set('bookPackage', new Blob([JSON.stringify(payload.bookPackage)], { type: 'application/json' }), 'book-package.v2.json')
    replayForm.set('questionCards', new Blob([JSON.stringify(payload.questionCards)], { type: 'application/json' }), 'question-cards.v2.json')
    const successfulReplay = await json(await fetch(`${api}/knowledge-admin/${targetKb.id}/source-bundles/${encodeURIComponent(archived.body.bundleRef)}/verified-textbook-import`, { method: 'POST', headers, body: replayForm }))
    assert.equal(successfulReplay.status, 201)
    assert.equal(successfulReplay.body.status, 'ready')
    assert.equal(successfulReplay.body.versionRef, version.versionRef)
    assert.equal(successfulReplay.body.reused, true)
    assert.equal(await prisma.knowledgeDocumentVersion.count({ where: { documentId } }), 1)

    // A revision that changes only retained figure metadata must get a new
    // receipt and a new immutable generation instead of colliding with the
    // first generation's artifact idempotency key.
    const figureRevision = sidecars(sourceHash, pages)
    ;(figureRevision.bookPackage.sourceCatalog.figures[0] as any).crop = { normalizedLTRB: [0.1, 0.2, 0.8, 0.9] }
    const figureRevisionForm = new FormData()
    figureRevisionForm.set('sourceKnowledgeBaseId', String(sourceKb.id))
    figureRevisionForm.set('manifest', new Blob([JSON.stringify(figureRevision.manifest)], { type: 'application/json' }), 'manifest.json')
    figureRevisionForm.set('bookPackage', new Blob([JSON.stringify(figureRevision.bookPackage)], { type: 'application/json' }), 'book-package.v2.json')
    figureRevisionForm.set('questionCards', new Blob([JSON.stringify(figureRevision.questionCards)], { type: 'application/json' }), 'question-cards.v2.json')
    assert.equal((await fetch(`${api}/knowledge-admin/${targetKb.id}/source-bundles/${encodeURIComponent(archived.body.bundleRef)}/verified-textbook-import`, { method: 'POST', headers, body: figureRevisionForm })).status, 201)
    const figureVersion = await eventually(async () => {
      const row = await prisma.knowledgeDocumentVersion.findFirst({ where: { documentId, generation: version.generation + 1, status: 'ready' } })
      return row || undefined
    }, 'figure-only revision did not publish a new generation')
    assert.deepEqual((figureVersion.artifactManifest as any)?.structuredTextbook?.figures?.[0]?.crop?.normalizedLTRB, [0.1, 0.2, 0.8, 0.9])

    // A successful historical receipt is still an immutable replay target
    // after a newer revision has become current. It must return its own ready
    // version without attempting to repair the newer root projection.
    const historicalReplayForm = new FormData()
    historicalReplayForm.set('sourceKnowledgeBaseId', String(sourceKb.id))
    historicalReplayForm.set('manifest', new Blob([JSON.stringify(payload.manifest)], { type: 'application/json' }), 'manifest.json')
    historicalReplayForm.set('bookPackage', new Blob([JSON.stringify(payload.bookPackage)], { type: 'application/json' }), 'book-package.v2.json')
    historicalReplayForm.set('questionCards', new Blob([JSON.stringify(payload.questionCards)], { type: 'application/json' }), 'question-cards.v2.json')
    const historicalReplay = await json(await fetch(`${api}/knowledge-admin/${targetKb.id}/source-bundles/${encodeURIComponent(archived.body.bundleRef)}/verified-textbook-import`, { method: 'POST', headers, body: historicalReplayForm }))
    assert.equal(historicalReplay.status, 201)
    assert.equal(historicalReplay.body.status, 'ready')
    assert.equal(historicalReplay.body.versionRef, version.versionRef)
    assert.equal(historicalReplay.body.reused, true)
    assert.equal(await prisma.knowledgeDocumentVersion.count({ where: { documentId } }), 2)
    assert.equal((await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: documentId } })).currentReadyVersionId, figureVersion.id)

    // The second reviewed manifest is allowed to reuse the immutable source
    // root. Fail its vector gate after artifacts are written, then submit the
    // same receipt again: the old ready generation must remain current and a
    // later retry generation must become ready without rewriting the failure.
    const readyPointerBeforeFailure = await prisma.documentVersionRetrievalPointer.findUniqueOrThrow({
      where: { documentVersionId: figureVersion.id },
    })
    fixtureVectorGate.embeddingFailuresRemaining = 1
    const revised = sidecars(sourceHash, pages, 'fixture-r2')
    const failedForm = new FormData()
    failedForm.set('sourceKnowledgeBaseId', String(sourceKb.id))
    failedForm.set('manifest', new Blob([JSON.stringify(revised.manifest)], { type: 'application/json' }), 'manifest.json')
    failedForm.set('bookPackage', new Blob([JSON.stringify(revised.bookPackage)], { type: 'application/json' }), 'book-package.v2.json')
    failedForm.set('questionCards', new Blob([JSON.stringify(revised.questionCards)], { type: 'application/json' }), 'question-cards.v2.json')
    assert.equal((await fetch(`${api}/knowledge-admin/${targetKb.id}/source-bundles/${encodeURIComponent(archived.body.bundleRef)}/verified-textbook-import`, { method: 'POST', headers, body: failedForm })).status, 201)
    const failed = await eventually(async () => {
      const row = await prisma.knowledgeDocumentVersion.findFirst({ where: { documentId, status: 'failed' }, orderBy: { generation: 'desc' } })
      return row || undefined
    }, 'failed revision was not recorded')
    assert.equal(failed.generation, figureVersion.generation + 1)
    assert.equal(failed.failureCode, 'VECTOR_EMBEDDING_FAILED')
    assert.doesNotMatch(failed.failureCode!, /private fixture|provider detail/)
    assert.equal((await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: documentId } })).currentReadyVersionId, figureVersion.id)
    assert.equal(await prisma.documentVersionRetrievalPointer.count({ where: { documentVersionId: failed.id } }), 0)
    const readyPointerAfterFailure = await prisma.documentVersionRetrievalPointer.findUniqueOrThrow({
      where: { documentVersionId: figureVersion.id },
    })
    assert.deepEqual(
      {
        embeddingGenerationId: readyPointerAfterFailure.embeddingGenerationId,
        stateVersion: readyPointerAfterFailure.stateVersion,
      },
      {
        embeddingGenerationId: readyPointerBeforeFailure.embeddingGenerationId,
        stateVersion: readyPointerBeforeFailure.stateVersion,
      },
    )
    const failedReceipt = await prisma.documentVersionWriteReceipt.findFirstOrThrow({ where: { documentId, versionRef: failed.versionRef, status: 'failed' } })

    const recoveredForm = new FormData()
    recoveredForm.set('sourceKnowledgeBaseId', String(sourceKb.id))
    recoveredForm.set('manifest', new Blob([JSON.stringify(revised.manifest)], { type: 'application/json' }), 'manifest.json')
    recoveredForm.set('bookPackage', new Blob([JSON.stringify(revised.bookPackage)], { type: 'application/json' }), 'book-package.v2.json')
    recoveredForm.set('questionCards', new Blob([JSON.stringify(revised.questionCards)], { type: 'application/json' }), 'question-cards.v2.json')
    assert.equal((await fetch(`${api}/knowledge-admin/${targetKb.id}/source-bundles/${encodeURIComponent(archived.body.bundleRef)}/verified-textbook-import`, { method: 'POST', headers, body: recoveredForm })).status, 201)
    const recovered = await eventually(async () => {
      const row = await prisma.knowledgeDocumentVersion.findFirst({ where: { documentId, status: 'ready', generation: failed.generation + 1 } })
      return row || undefined
    }, 'failed receipt recovery did not create a ready retry generation')
    assert.equal((await prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { id: failed.id } })).status, 'failed')
    assert.equal((await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: documentId } })).currentReadyVersionId, recovered.id)
    const recoveredReceipt = await prisma.documentVersionWriteReceipt.findUniqueOrThrow({ where: { id: failedReceipt.id } })
    assert.equal(recoveredReceipt.status, 'ready')
    assert.equal(recoveredReceipt.versionRef, recovered.versionRef)

    // Simulate a worker death after immutable contents/blocks/chunks have
    // committed but before the document pointer is promoted.  Its retry must
    // preserve that stranded generation as failed and compile a fresh one,
    // never re-inserting the same stable artifact refs.
    const interrupted = sidecars(sourceHash, pages, 'fixture-r3')
    const versioning = app.get(DocumentVersioningService)
    const promoteDocument = versioning.promoteDocument.bind(versioning)
    let interruptPromotion = true
    ;(versioning as any).promoteDocument = async (...args: any[]) => {
      if (interruptPromotion) {
        interruptPromotion = false
        throw new Error('issue1074_fixture_interrupted_after_artifacts')
      }
      return promoteDocument(...args)
    }
    try {
      const interruptedForm = new FormData()
      interruptedForm.set('sourceKnowledgeBaseId', String(sourceKb.id))
      interruptedForm.set('manifest', new Blob([JSON.stringify(interrupted.manifest)], { type: 'application/json' }), 'manifest.json')
      interruptedForm.set('bookPackage', new Blob([JSON.stringify(interrupted.bookPackage)], { type: 'application/json' }), 'book-package.v2.json')
      interruptedForm.set('questionCards', new Blob([JSON.stringify(interrupted.questionCards)], { type: 'application/json' }), 'question-cards.v2.json')
      assert.equal((await fetch(`${api}/knowledge-admin/${targetKb.id}/source-bundles/${encodeURIComponent(archived.body.bundleRef)}/verified-textbook-import`, { method: 'POST', headers, body: interruptedForm })).status, 201)
      await eventually(async () => interruptPromotion === false ? true : undefined, 'post-artifact promotion was not interrupted')
    } finally {
      ;(versioning as any).promoteDocument = promoteDocument
    }
    const stranded = await eventually(async () => {
      const row = await prisma.knowledgeDocumentVersion.findFirst({ where: { documentId, status: 'building', generation: recovered.generation + 1 } })
      if (!row) return undefined
      return (await prisma.documentVersionContent.count({ where: { documentVersionId: row.id } })) > 0 ? row : undefined
    }, 'post-artifact interruption was not persisted')
    const strandedReceipt = await prisma.documentVersionWriteReceipt.findFirstOrThrow({ where: { documentId, versionRef: stranded.versionRef, status: 'building' } })
    await prisma.documentVersionWriteReceipt.update({ where: { id: strandedReceipt.id }, data: { leaseExpiresAt: new Date(0) } })

    const resumedForm = new FormData()
    resumedForm.set('sourceKnowledgeBaseId', String(sourceKb.id))
    resumedForm.set('manifest', new Blob([JSON.stringify(interrupted.manifest)], { type: 'application/json' }), 'manifest.json')
    resumedForm.set('bookPackage', new Blob([JSON.stringify(interrupted.bookPackage)], { type: 'application/json' }), 'book-package.v2.json')
    resumedForm.set('questionCards', new Blob([JSON.stringify(interrupted.questionCards)], { type: 'application/json' }), 'question-cards.v2.json')
    assert.equal((await fetch(`${api}/knowledge-admin/${targetKb.id}/source-bundles/${encodeURIComponent(archived.body.bundleRef)}/verified-textbook-import`, { method: 'POST', headers, body: resumedForm })).status, 201)
    const resumed = await eventually(async () => {
      const row = await prisma.knowledgeDocumentVersion.findFirst({ where: { documentId, status: 'ready', generation: stranded.generation + 1 } })
      return row || undefined
    }, 'expired receipt did not publish a fresh generation')
    const [failedAfterInterruption, resumedReceipt] = await Promise.all([
      prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { id: stranded.id } }),
      prisma.documentVersionWriteReceipt.findUniqueOrThrow({ where: { id: strandedReceipt.id } }),
    ])
    assert.equal(failedAfterInterruption.status, 'failed')
    assert.equal(failedAfterInterruption.failureCode, 'receipt_lease_expired')
    assert.equal(await prisma.documentVersionContent.count({ where: { documentVersionId: stranded.id } }), 9)
    assert.equal(resumedReceipt.status, 'ready')
    assert.equal(resumedReceipt.versionRef, resumed.versionRef)
    assert.equal((await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: documentId } })).currentReadyVersionId, resumed.id)

    // Exercise the native V18 path through the same HTTP, compiler and real
    // isolated PostgreSQL boundary; parser-only checks cannot prove readback.
    const image = await require('sharp')({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).webp({ lossless: true }).toBuffer()
    const fullSpan = (page: number) => ({ physicalPageNumber: page, start: 0, end: Array.from(pages[page - 1]).length })
    const nativePoint = { knowledgePointRef: 'native:k1', lessonRef: 'native:l1', name: '全等图形', textbookDefinition: pages[0].replace(/ {4}/g, ''), definitionSourceSpans: [fullSpan(1)], figureRefs: ['native:f1'], reviewState: 'pending_human_review', aiExplanation: { label: 'AI整理', reviewState: 'pending_human_review', learningGoal: '理解完全重合。', article: '完全重合要求形状与大小一致。' } }
    const nativeCard = { questionRef: 'native:q1', lessonRef: 'native:l1', role: 'exercise', sourceColumn: '思考与练习', stem: pages[0], parts: [], options: [], sourceSpans: [fullSpan(1)], figureRefs: ['native:f1'], knowledgePointRefs: ['native:k1'], mappingRationale: '比较全等图形。', reviewState: 'pending_human_review', answerKey: null, scoring: { mode: 'unscored', answerKey: null }, sourceSolution: { text: pages[1].replace(/ {4}/g, ''), sourceSpans: [fullSpan(2)], figureRefs: [] } }
    const nativeCards = { schemaVersion: 'xiangyang.textbook-question-cards/local-v3', sourceSha256: sourceHash, cards: [nativeCard, { ...nativeCard, questionRef: 'native:q2', lessonRef: 'native:l2', role: 'activity', stem: '', parts: [{ partRef: 'native:p1', text: pages[1], subparts: [{ partRef: 'native:p2', text: pages[1] }] }], sourceSpans: [fullSpan(2)], figureRefs: [], sourceSolution: null, contextQuestionRefs: ['native:q1'] }] }
    const nativeBook = { schemaVersion: 'xiangyang.textbook-local-review/v3', sourceSha256: sourceHash, revision: 'native-v18-fixture', textbook: { textbookRef: 'native:book', sourceSha256: sourceHash, physicalPageCount: 2 }, limits: payload.bookPackage.limits,
      sourceCatalog: { sourcePages: payload.bookPackage.sourceCatalog.sourcePages, figures: [{ figureRef: 'native:f1', caption: '图1-1', physicalPageNumber: 1, normalizedLTRB: [.1, .1, .5, .34500000000000003], ownerQuestionRefs: ['native:q1'], knowledgePointRefs: ['native:k1'] }] },
      structure: { chapters: [{ chapterRef: 'native:c1', title: '第一章 图形初步', lessons: [{ lessonRef: 'native:l1', sectionCode: '1-1', title: '图形的全等', sourcePageRefs: ['source-page:001'], knowledgePoints: [nativePoint], questionRefs: ['native:q1'] }, { lessonRef: 'native:l2', sectionCode: '1-2', title: '跨节回顾', sourcePageRefs: ['source-page:002'], knowledgePoints: [], questionRefs: ['native:q2'] }] }] },
      deliveryAssets: [{ figureRef: 'native:f1', dataUrl: 'data:image/webp;base64,' + image.toString('base64'), sha256: sha256(image), originalPngSha256: 'b'.repeat(64), encoding: 'lossless_webp' }] }
    const nativeManifest = { ...payload.manifest, outline: payload.manifest.outline.map(chapter => ({ ...chapter, sections: [...chapter.sections, { sectionNo: '2', sectionCode: '1-2', sectionTitle: '跨节回顾', pageNumber: 2 }] })), source: { ...payload.manifest.source, edition: 'native-v18-fixture' } }
    const nativeForm = () => {
      const form = new FormData(); form.set('sourceKnowledgeBaseId', String(sourceKb.id))
      for (const [key, value] of Object.entries({ manifest: nativeManifest, bookPackage: nativeBook, questionCards: nativeCards })) form.set(key, new Blob([JSON.stringify(value)], { type: 'application/json' }), key + '.json')
      return form
    }
    const nativeUrl = `${api}/knowledge-admin/${targetKb.id}/source-bundles/${encodeURIComponent(archived.body.bundleRef)}/verified-textbook-import`
    const nativeAccepted = await json(await fetch(nativeUrl, { method: 'POST', headers, body: nativeForm() }))
    assert.equal(nativeAccepted.status, 201, JSON.stringify(nativeAccepted.body))
    const nativeVersion = await eventually(async () => {
      const row = await prisma.knowledgeDocumentVersion.findFirst({ where: { documentId, generation: resumed.generation + 1 } })
      if (row?.status === 'failed') throw new Error(`native V18 import failed: ${row.failureCode}`)
      return row?.status === 'ready' ? row : undefined
    }, 'native V18 did not become ready')
    await writeFile(join(root, 'native-book.json'), JSON.stringify(nativeBook)); await writeFile(join(root, 'native-cards.json'), JSON.stringify(nativeCards))
    const nativeExpected = await readStructuredTextbookPackageV3({ bookPackagePath: join(root, 'native-book.json'), questionCardsPath: join(root, 'native-cards.json'), source: nativeManifest.source, pageTexts: pages, reviewedOutline: nativeManifest.outline })
    const nativeRows = await prisma.documentVersionContent.findMany({ where: { documentVersionId: nativeVersion.id }, orderBy: { sortOrder: 'asc' } })
    assert.equal((nativeExpected.artifactMetadata.structuredTextbook.figures[0] as any).normalizedLTRB[3], .34500000000000003)
    assert.equal((nativeVersion.artifactManifest as any).structuredTextbook.figures[0].normalizedLTRB[3], .345, 'Prisma JSON persistence normalizes the machine tail')
    checkV18Readback(nativeExpected, nativeRows, nativeVersion.artifactManifest)
    const pinnedReplay = await prisma.knowledgeDocumentVersion.findFirst({ where: {
      document: { knowledgeBaseId: targetKb.id }, sourceFileHash: sourceHash, status: 'ready',
      AND: [
        { artifactManifest: { path: ['structuredTextbook', 'packageSha256'], equals: sha256(JSON.stringify(nativeBook)) } },
        { artifactManifest: { path: ['structuredTextbook', 'questionCardsSha256'], equals: sha256(JSON.stringify(nativeCards)) } },
      ],
    }, orderBy: { id: 'desc' } })
    assert.equal(pinnedReplay?.id, nativeVersion.id)
    const nativePreview = await json(await fetch(`${api}/knowledge-admin/documents/${documentId}/content`, { headers }))
    assert.equal(nativePreview.status, 200)
    assert.equal(nativePreview.body.fileInfo.versionRef, nativeVersion.versionRef)
    assert.deepEqual(nativePreview.body.structuredTextbook, (nativeVersion.artifactManifest as any).structuredTextbook)
    assert.equal(nativePreview.body.structuredTextbook.counts.questionCards, 2)
    assert.equal(nativePreview.body.plainText, pages.map((text, i) => `[第${i + 1}页]\n${text}`).join('\n\n'))
    assert.deepEqual(nativePreview.body.contents.find((row: any) => row.metadata?.questionCard?.questionRef === 'native:q2').metadata.questionCard.contextQuestionRefs, ['native:q1'])
    assert.equal(await prisma.documentOutlineVersion.count({ where: { documentVersionId: nativeVersion.id } }), 1)
    const directoryUrl = `${api}/knowledge-admin/${targetKb.id}`
    const nativeDirectory = await json(await fetch(directoryUrl, { headers }))
    assert.equal(nativeDirectory.status, 200)
    const projectedDocument = nativeDirectory.body.documents.find((row: any) => row.id === documentId)
    assert.equal(projectedDocument.versionRef, nativeVersion.versionRef)
    assert.equal(projectedDocument.structuredTextbookAvailable, true)
    assert.equal(projectedDocument.outlines.length, 1)
    assert.equal(projectedDocument.outlines[0].chapterLabel, '第一章')
    assert.equal(projectedDocument.outlines[0].chapterTitle, '图形初步')
    assert.deepEqual(projectedDocument.outlines[0].sections.map((row: any) => [row.sectionCode, row.pageNumber]), [['1-1', 1], ['1-2', 2]])
    // Production KB63 has no textbook catalog binding: its normal compiler
    // publishes a generic version with no outline rows. Reproduce that via
    // the business HTTP import, never by deleting immutable ready artifacts.
    const genericKb = await prisma.knowledgeBase.create({ data: { name: `issue1074-generic-${suffix}`, createdById: user.id, gradeId: grade.id, subjectId: subject.id } })
    genericTargetKbId = genericKb.id
    await prisma.knowledgeBasePermission.create({ data: { knowledgeBaseId: genericKb.id, grantType: 'user', grantId: user.id, permissionLevel: 'manage', createdById: user.id } })
    const genericForm = nativeForm()
    const genericBook = structuredClone(nativeBook)
    genericBook.structure.chapters[0].lessons[1].knowledgePoints.push({
      ...nativePoint, knowledgePointRef: 'generic:prerequisite', lessonRef: 'native:l2', name: '前置定义的应用', figureRefs: [],
    })
    genericForm.set('bookPackage', new Blob([JSON.stringify(genericBook)], { type: 'application/json' }), 'bookPackage.json')
    genericForm.set('source', new Blob([sourcePdf], { type: 'application/pdf' }), 'native-generic.pdf')
    const genericAccepted = await json(await fetch(`${api}/knowledge-admin/${genericKb.id}/documents/verified-import`, { method: 'POST', headers, body: genericForm }))
    assert.equal(genericAccepted.status, 201, JSON.stringify(genericAccepted.body))
    const genericVersion = await prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: genericAccepted.body.versionRef } })
    assert.equal(genericVersion.documentKind, 'generic')
    assert.equal(genericVersion.status, 'ready')
    assert.equal(await prisma.documentOutlineVersion.count({ where: { documentVersionId: genericVersion.id } }), 0)
    const genericSources = await prisma.documentVersionContent.findMany({ where: { documentVersionId: genericVersion.id }, orderBy: { sortOrder: 'asc' } })
    assert.ok(genericSources.some(row => row.pageNumber === 1 && (row.metadata as any)?.lessonRef === 'native:l2' && (row.metadata as any)?.ragEligible === true))
    assert.ok(genericSources.some(row => row.pageNumber === 2 && (row.metadata as any)?.lessonRef === 'native:l2' && (row.metadata as any)?.sourceOnly === true))
    const genericDirectoryUrl = `${api}/knowledge-admin/${genericKb.id}`
    const genericDirectory = await json(await fetch(genericDirectoryUrl, { headers }))
    assert.equal(genericDirectory.status, 200)
    const genericDocument = genericDirectory.body.documents.find((row: any) => row.id === genericVersion.documentId)
    assert.equal(genericDocument.versionRef, genericVersion.versionRef)
    assert.equal(genericDocument.structuredTextbookAvailable, true)
    const directoryMeaning = (rows: any[]) => rows.map(row => ({ chapterLabel: row.chapterLabel, chapterTitle: row.chapterTitle,
      pageStart: row.pageStart, pageEnd: row.pageEnd, sections: row.sections.map((section: any) => [section.sectionCode, section.sectionTitle, section.pageNumber]) }))
    assert.deepEqual(directoryMeaning(genericDocument.outlines), directoryMeaning(projectedDocument.outlines))
    assert.equal(genericDocument.outlines[0].sections[0].pageEnd, 2, '本节原解与下节共用第2页，不截成第1页')
    const retrieval = new RetrievalService(prisma, { isLexicalMode: () => true } as any, new OutlineService(prisma))
    const figureResults = await retrieval.retrieve('图1-1所在本册PDF物理页？是否实际看到了原图？', [genericKb.id], 5, [genericVersion.documentId], undefined, new Map([[genericVersion.documentId, {
      versionId: genericVersion.id, embeddingGenerationId: null, fileName: genericVersion.sourceFileNameSnapshot,
      fileType: 'pdf', fileHash: sourceHash, knowledgeBaseId: genericKb.id, chunkCount: 1, parserVersion: genericVersion.parserVersion || undefined,
    }]]))
    assert.equal(figureResults[0].retrievalKind, 'figure_location')
    assert.equal(figureResults[0].pageStart, 1)
    assert.equal(figureResults[0].pageEnd, 1)
    assert.match(figureResults[0].content, /未传递图像像素/)
    assert.doesNotMatch(figureResults[0].content, /data:image/)
    const [figureCitation] = await new SourceCitationService(prisma).resolve(figureResults)
    assert.equal(figureCitation.documentVersionRef, genericVersion.versionRef)
    assert.equal(figureCitation.fileHash, sourceHash)
    assert.equal(figureCitation.pageStart, 1)
    assert.equal(figureCitation.pageEnd, 1, '图号来源不能扩成其合并chunk的两页范围')

    assert.deepEqual(await prisma.documentVersionContent.findMany({ where: { documentVersionId: genericVersion.id }, orderBy: { sortOrder: 'asc' } }), genericSources, '目录读取保持前置定义及所有ready内容不变')
    const nativeChunks = await prisma.documentVersionChunk.findMany({ where: { documentVersionId: nativeVersion.id } })
    assert(nativeChunks.length > 0)
    assert(nativeChunks.every(row => !((row.metadata as any)?.structuredKinds || []).some((kind: string) => ['question_card', 'lesson_module'].includes(kind))))
    assert.equal((await fetch(`${api}/knowledge-admin/documents/${documentId}/content`, { headers: { 'x-test-user': 'outsider', 'x-test-permission': 'knowledge_base:view' } })).status, 403)
    const crossLessonCard: any = nativePreview.body.contents.find((row: any) => row.metadata?.questionRef === 'native:q2')?.metadata.questionCard
    const crossLessonPoint: any = nativePreview.body.contents.find((row: any) => row.metadata?.knowledgePoint?.knowledgePointRef === 'native:k1')?.metadata.knowledgePoint
    assert.equal(crossLessonPoint.lessonRef, 'native:l1')
    assert.equal(crossLessonCard.lessonRef, 'native:l2')
    assert.deepEqual(crossLessonCard.knowledgePointRefs, ['native:k1'])
    assert.equal(nativePreview.body.structuredTextbook.counts.lessons, 2)
    const nativeFileUrl = `${api}/knowledge-admin/documents/${documentId}/file`
    assert.equal((await fetch(nativeFileUrl, { headers: { 'x-test-user': 'outsider', 'x-test-permission': 'knowledge_base:view' } })).status, 403, 'global permission cannot bypass the PDF knowledge-base grant')
    const nativeFile = await fetch(nativeFileUrl, { headers: { 'x-test-permission': 'knowledge_base:view' } })
    assert.equal(nativeFile.status, 200); assert.match(nativeFile.headers.get('content-type') || '', /application\/pdf/)
    assert.equal(sha256(Buffer.from(await nativeFile.arrayBuffer())), sourceHash)
    const pageUrl = (page: number, versionRef = nativeVersion.versionRef) =>
      `${api}/knowledge-admin/documents/${documentId}/pages/${page}?versionRef=${encodeURIComponent(versionRef)}`
    const pageHeaders = { 'x-test-permission': 'knowledge_base:view' }
    for (const page of [1, 2]) {
      const preview = await fetch(pageUrl(page), { headers: pageHeaders })
      assert.equal(preview.status, 200)
      assert.match(preview.headers.get('content-type') || '', /^image\/png/)
      assert.equal(preview.headers.get('cache-control'), 'private, no-store')
      assert.equal(preview.headers.get('x-textbook-pdf-page'), String(page))
      assert.equal(preview.headers.get('x-textbook-document-version'), nativeVersion.versionRef)
      const originalPage = execFileSync('pdftoppm', ['-f', String(page), '-l', String(page), '-scale-to', '1800', '-singlefile', '-png', '-'], { input: sourcePdf })
      assert.deepEqual(Buffer.from(await preview.arrayBuffer()), originalPage, 'each preview renders only the requested physical page of the original PDF')
    }
    assert.equal((await fetch(pageUrl(0), { headers: pageHeaders })).status, 400)
    assert.equal((await fetch(pageUrl(3), { headers: pageHeaders })).status, 404)
    assert.equal((await fetch(pageUrl(1, resumed.versionRef), { headers: pageHeaders })).status, 409)
    assert.equal((await fetch(pageUrl(1, genericVersion.versionRef), { headers: pageHeaders })).status, 409)
    process.env.DOCUMENT_VERSIONING_WRITE_CUTOVER = 'disabled'
    try {
      const publishedFile = await fetch(nativeFileUrl, { headers: { 'x-test-permission': 'knowledge_base:view' } })
      assert.equal(publishedFile.status, 200, 'published PDF reads must not depend on the write cutover switch')
      assert.equal(sha256(Buffer.from(await publishedFile.arrayBuffer())), sourceHash)
    } finally { process.env.DOCUMENT_VERSIONING_WRITE_CUTOVER = 'enabled' }
    const legacyPdf = await twoPagePdf(['legacy']), legacyPath = join(root, 'legacy-source.pdf')
    await writeFile(legacyPath, legacyPdf)
    const legacyDoc = await prisma.knowledgeDocument.create({ data: { knowledgeBaseId: targetKb.id, uploadedById: user.id, fileName: 'synthetic-legacy.pdf', fileType: 'pdf', fileSizeBytes: legacyPdf.length, filePath: legacyPath, fileHash: sha256(legacyPdf) } })
    const legacyFileUrl = `${api}/knowledge-admin/documents/${legacyDoc.id}/file`
    assert.equal((await fetch(legacyFileUrl, { headers: { 'x-test-user': 'outsider', 'x-test-permission': 'knowledge_base:view' } })).status, 403)
    const legacyFile = await fetch(legacyFileUrl, { headers: { 'x-test-permission': 'knowledge_base:view' } })
    assert.equal(legacyFile.status, 200); assert.equal(sha256(Buffer.from(await legacyFile.arrayBuffer())), sha256(legacyPdf))
    await prisma.userRole.create({ data: { userId: outsider.id, roleId: reviewRole.id } })
    await prisma.knowledgeBasePermission.create({ data: { knowledgeBaseId: targetKb.id, grantType: 'role', grantId: reviewRole.id, permissionLevel: 'view', createdById: user.id } })
    await prisma.knowledgeBasePermission.create({ data: { knowledgeBaseId: genericKb.id, grantType: 'role', grantId: reviewRole.id, permissionLevel: 'view', createdById: user.id } })
    const currentTeacher = { 'x-test-user': 'outsider', 'x-test-permission': 'knowledge_base:view', 'x-test-active-role': 'teacher' }
    const protectedReads = [genericDirectoryUrl, directoryUrl, nativeFileUrl, pageUrl(1), `${api}/knowledge-admin/documents/${documentId}/content`, `${api}/knowledge-admin/documents/${documentId}/versions?limit=10`, `${api}/knowledge-admin/documents/${documentId}/versions/${encodeURIComponent(nativeVersion.versionRef)}/outline?limit=10`, `${api}/knowledge-admin/documents/${documentId}/versions/compare?leftVersionRef=${encodeURIComponent(nativeVersion.versionRef)}&rightVersionRef=${encodeURIComponent(resumed.versionRef)}`]
    for (const url of protectedReads) assert.equal((await fetch(url, { headers: currentTeacher })).status, 403, 'inactive role grant cannot authorize the current teacher session')
    assert.equal((await fetch(directoryUrl, { headers: { ...currentTeacher, 'x-test-active-role': 'admin_authorized' } })).status, 200)
    assert.equal((await fetch(genericDirectoryUrl, { headers: { ...currentTeacher, 'x-test-active-role': 'admin_authorized' } })).status, 200)
    const activeReviewFile = await fetch(nativeFileUrl, { headers: { ...currentTeacher, 'x-test-active-role': 'admin_authorized' } })
    assert.equal(activeReviewFile.status, 200); assert.equal(sha256(Buffer.from(await activeReviewFile.arrayBuffer())), sourceHash)
    const activeReviewPage = await fetch(pageUrl(1), { headers: { ...currentTeacher, 'x-test-active-role': 'admin_authorized' } })
    assert.equal(activeReviewPage.status, 200)
    await activeReviewPage.arrayBuffer()
    await prisma.userRole.create({ data: { userId: outsider.id, roleId: superRole.id } })
    for (const url of protectedReads) assert.equal((await fetch(url, { headers: currentTeacher })).status, 403, 'inactive admin_super cannot authorize the current teacher session')
    for (const url of protectedReads) assert.equal((await fetch(url, { headers: { 'x-test-permission': 'knowledge_base:view', 'x-test-active-role': 'unowned-role' } })).status, 403, 'a claimed unowned role cannot use a direct user grant')
    const activeSuperFile = await fetch(nativeFileUrl, { headers: { ...currentTeacher, 'x-test-active-role': 'admin_super' } })
    assert.equal(activeSuperFile.status, 200); assert.equal(sha256(Buffer.from(await activeSuperFile.arrayBuffer())), sourceHash)
    assert.equal(crossLessonPoint.textbookDefinition, pages[0])
    const canonicalQuestion: any = nativePreview.body.contents.find((row: any) => row.metadata?.questionRef === 'native:q1')?.metadata.questionCard
    assert.equal(canonicalQuestion.sourceSolution.text, pages[1])
    const nativeReplay = await json(await fetch(nativeUrl, { method: 'POST', headers, body: nativeForm() }))
    assert.equal(nativeReplay.body.versionRef, nativeVersion.versionRef)
    assert.equal(nativeReplay.body.reused, true)
    assert.equal((await prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: documentId } })).currentReadyVersionId, nativeVersion.id)
    assert.equal((await prisma.knowledgeDocumentVersion.findUniqueOrThrow({ where: { id: resumed.id } })).status, 'ready')

    await writeIssue1074Evidence({
      evidenceSchema: 'xiangyang.issue1074.isolated-http-readback/v1',
      nativeV18: { directoryProjection: { documentId: genericVersion.documentId, documentKind: genericVersion.documentKind, status: genericDirectory.status, versionRef: genericDocument.versionRef, chapters: genericDocument.outlines.length, chapterLabel: genericDocument.outlines[0].chapterLabel, chapterTitle: genericDocument.outlines[0].chapterTitle, sections: genericDocument.outlines[0].sections.length, sourcePages: genericDocument.outlines[0].sections.map((row: any) => row.pageNumber), sourcePageEnds: genericDocument.outlines[0].sections.map((row: any) => row.pageEnd), versionOutlineRows: 0, activeGrantStatus: 200, inactiveGrantStatus: 403 }, figureLocation: { chunkId: figureCitation.chunkId, documentId: figureCitation.documentId, documentVersionId: figureCitation.documentVersionId, documentVersionRef: figureCitation.documentVersionRef, fileHash: figureCitation.fileHash, pageStart: figureCitation.pageStart, pageEnd: figureCitation.pageEnd, readyContentsUnchanged: true }, versionRef: nativeVersion.versionRef, counts: nativePreview.body.structuredTextbook.counts, contents: nativeRows.length, chunks: nativeChunks.length, exactReadback: true, canonicalDefinitionAndSolutionSpaces: true, crossLesson: { questionLesson: crossLessonCard.lessonRef, pointRef: crossLessonCard.knowledgePointRefs[0], pointLesson: crossLessonPoint.lessonRef }, unauthorizedStatus: 403, unauthorizedFileStatus: 403, writeDisabledPublishedFileExact: true, activeRole: { inactiveRoleGrantDenied: true, currentRoleGrantReadsSamePdf: true, inactiveSuperDenied: true, unownedRoleDenied: true, currentSuperReadsSamePdf: true }, legacyFile: { authorizedStatus: 200, unauthorizedStatus: 403, bytesEqual: true }, authorizedFileSha256: sourceHash, replayedSameVersion: true },
      commit: process.env.ISSUE1074_EVIDENCE_COMMIT || 'unspecified',
      environment: {
        database: 'isolated local PostgreSQL only',
        service: 'Nest HTTP fixture with deterministic vector and quality gates',
        sourcePdf: 'synthetic two-page fixture',
      },
      sourceBundle: { status: archived.status, bundleRef: archived.body.bundleRef },
      verifiedImport: {
        accepted: { httpStatus: accepted.status, documentId, importStatus: accepted.body.status },
        readyVersion: { versionRef: version.versionRef, generation: version.generation, status: version.status },
        successfulReplay: { httpStatus: successfulReplay.status, status: successfulReplay.body.status, versionRef: successfulReplay.body.versionRef, reused: successfulReplay.body.reused },
        historicalReplay: { httpStatus: historicalReplay.status, status: historicalReplay.body.status, versionRef: historicalReplay.body.versionRef, reused: historicalReplay.body.reused, currentVersionRef: figureVersion.versionRef },
        reads: {
          versions: { status: versions.status, count: versions.body.items.length, versionRef: versions.body.items[0].versionRef },
          outline: { status: outline.status, chapter: outline.body.items[0].title, section: outline.body.items[0].sections[0].title },
          content: {
            status: contentPreview.status,
            source: contentPreview.body.source,
            totalRows: contentPreview.body.totalRows,
            totalChunks: contentPreview.body.totalChunks,
            contentTypes: [...new Set(contentPreview.body.contents.map((content: any) => content.contentType))].sort(),
            questionAnswerKey: contentPreview.body.contents.find((content: any) => content.metadata?.structuredKind === 'question_card')?.metadata?.questionCard?.scoring?.answerKey,
            immutableLegacySaveStatus: immutableSave.status,
            legacyRowsBeforeAndAfter: legacyRowsBefore,
          },
          globallyPermittedOutsiderStatus: globallyPermittedOutsider.status,
          unauthenticatedVersionReadStatus: blockedReader.status,
        },
        database: {
          contents: contents.length,
          ragEligibleBlocks: blocks.filter(block => block.isRagEligible).length,
          chunks: chunks.length,
          chunkHasQuestionCard: chunks.some(chunk => String(chunk.content).includes('【教材原题】')),
          stableEntities,
          lessonModules: lessonModuleEntities,
        },
      },
      recovery: {
        figureRevision: { versionRef: figureVersion.versionRef, generation: figureVersion.generation, status: figureVersion.status },
        failedRevision: { versionRef: failed.versionRef, generation: failed.generation, status: failed.status, receiptId: failedReceipt.id },
        retriedRevision: { versionRef: recovered.versionRef, generation: recovered.generation, status: recovered.status, receiptId: recoveredReceipt.id },
        interruptedRevision: { versionRef: stranded.versionRef, generation: stranded.generation, status: failedAfterInterruption.status, failureCode: failedAfterInterruption.failureCode, receiptId: strandedReceipt.id },
        resumedRevision: { versionRef: resumed.versionRef, generation: resumed.generation, status: resumed.status, receiptId: resumedReceipt.id },
      },
    })
  } finally {
    await app?.close()
    if (genericTargetKbId) await prisma.knowledgeBase.deleteMany({ where: { id: genericTargetKbId } }).catch(() => undefined)
    if (targetKbId) await prisma.knowledgeBase.deleteMany({ where: { id: targetKbId } }).catch(() => undefined)
    if (sourceKbId) await prisma.knowledgeBase.deleteMany({ where: { id: sourceKbId } }).catch(() => undefined)
    await prisma.user.deleteMany({ where: { id: { in: [userId, outsiderId].filter((id): id is number => id !== undefined) } } }).catch(() => undefined)
    await prisma.$disconnect()
    fixtureVectorGate.embeddingFailuresRemaining = 0
    fixtureVectorGate.vectors.clear()
    process.chdir(previousCwd)
    if (previousCutover === undefined) delete process.env.DOCUMENT_VERSIONING_WRITE_CUTOVER
    else process.env.DOCUMENT_VERSIONING_WRITE_CUTOVER = previousCutover
    if (previousRoot === undefined) delete process.env.ISSUE1074_SOURCE_ROOT
    else process.env.ISSUE1074_SOURCE_ROOT = previousRoot
    if (previousIncoming === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = previousIncoming
    await rm(root, { recursive: true, force: true })
  }
})
