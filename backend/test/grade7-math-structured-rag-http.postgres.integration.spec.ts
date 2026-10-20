import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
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

const databaseUrl = process.env.ISSUE1074_DATABASE_URL

if (databaseUrl) {
  const database = new URL(databaseUrl)
  if (database.hostname !== '127.0.0.1' || database.pathname !== '/issue1074_structured_rag') {
    throw new Error('ISSUE1074_DATABASE_URL must use the isolated local issue1074_structured_rag database')
  }
}

const sha256 = (value: Buffer | string) => createHash('sha256').update(value).digest('hex')
const wait = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds))

function compiler() {
  return new DocumentVersionArtifactCompiler({
    parser: { parse: async () => ({ kind: 'failed', failureCode: 'unused' }) },
    blockify: {
      blockify: async (candidate, options) => candidate.contents.map((content, blockIndex) => ({
        blockIndex,
        blockType: content.type,
        content: content.content,
        normalizedContent: content.content,
        isPreviewVisible: true,
        isRagEligible: content.metadata?.sourceOnly !== true && content.metadata?.ragEligible !== false,
        qualityLevel: 'PASS' as const,
        issueReasons: [],
        stats: { fixture: true },
        source: {
          parser: options.parser,
          parseVersion: options.parseVersion,
          pageNumber: content.pageNumber,
          rawStartOffset: 0,
          rawEndOffset: content.content.length,
          ...(content.metadata || {}),
        },
      })),
      buildChunksFromBlocks: blocks => blocks.map(block => ({
        content: block.content,
        metadata: { fixture: 'issue1074' },
        blockIdRange: { blockIndices: [block.blockIndex] },
      })),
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

function sidecars(sourceHash: string, pageTexts: string[]) {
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
    manifest: { schemaVersion: 1, source: { sha256: sourceHash, pageCount: 2, grade: 7, subject: 'math', volume: 'upper' }, review: { status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [] }, pages: pageTexts.map((text, index) => ({ pageNumber: index + 1, text })), outline },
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
    { provide: KnowledgeAdminService, useValue: {} },
    { provide: TUTOR_QUALITY_FEEDBACK, useValue: {} },
    { provide: DocumentParserService, useValue: {} },
    { provide: OcrService, useValue: {} },
    { provide: DOCUMENT_VERSION_CURSOR_CODEC, useFactory: () => new DocumentVersionCursorCodec('issue1074-http-reader-cursor-secret') },
    { provide: DOCUMENT_VERSION_SOURCE_STORAGE, useFactory: () => {
      const root = process.env.ISSUE1074_SOURCE_ROOT!
      return new LocalDocumentVersionSourceStorage({ incomingRoot: join(root, 'incoming'), stagingRoot: join(root, 'staging'), sourceRoot: join(root, 'source') })
    } },
    { provide: DOCUMENT_VERSION_ARTIFACT_COMPILER, useFactory: compiler },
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
  const previousRoot = process.env.ISSUE1074_SOURCE_ROOT
  const previousIncoming = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
  const previousCwd = process.cwd()
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  let app: Awaited<ReturnType<typeof NestFactory.create>> | undefined
  let userId: number | undefined
  let sourceKbId: number | undefined
  let targetKbId: number | undefined
  try {
    for (const directory of ['incoming', 'staging', 'source']) await mkdir(join(root, directory), { recursive: true })
    process.env.ISSUE1074_SOURCE_ROOT = root
    process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = join(root, 'incoming')
    process.chdir(root)

    const suffix = createHash('sha256').update(`${process.pid}-${Date.now()}`).digest('hex').slice(0, 12)
    const user = await prisma.user.create({ data: { username: `i1074-${suffix}`, password: 'synthetic', name: 'Issue 1074 fixture' } })
    userId = user.id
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
    app.use((req: any, _res: any, next: () => void) => {
      req.user = { id: user.id, roles: req.headers['x-test-role'] === 'admin_super' ? ['admin_super'] : [], permissions: req.headers['x-test-permission'] ? ['knowledge_base:edit', 'knowledge_base:view'] : [] }
      next()
    })
    app.useGlobalGuards(new PermissionGuard(new Reflector()))
    await app.listen(0, '127.0.0.1')
    const api = await app.getUrl()
    const headers = { 'x-test-role': 'admin_super' }

    const pages = ['如图1-1，教材正文：能够完全重合的两个图形称为全等图形。', '第二页目录边界保留为原书来源。']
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

    const [contents, blocks, chunks] = await Promise.all([
      prisma.documentVersionContent.findMany({ where: { documentVersionId: version.id }, orderBy: { sortOrder: 'asc' } }),
      prisma.documentVersionBlock.findMany({ where: { documentVersionId: version.id }, orderBy: { blockIndex: 'asc' } }),
      prisma.documentVersionChunk.findMany({ where: { documentVersionId: version.id }, orderBy: { chunkIndex: 'asc' } }),
    ])
    assert.equal(contents.length, 5)
    assert.equal(blocks.length, 2)
    assert.equal(chunks.length, 2)
    assert.deepEqual(
      [...new Set(contents.map(content => content.contentType))].sort(),
      ['PAGE', 'TEXTBOOK_KNOWLEDGE_POINT', 'TEXTBOOK_QUESTION_CARD', 'TEXTBOOK_SOURCE_BLOCK'],
    )
    assert.equal(blocks.filter(block => block.isRagEligible).length, 2)
    assert.ok(contents.some(content => (content.metadata as any)?.structuredKind === 'question_card' && (content.metadata as any)?.questionCard?.scoring?.answerKey === null))
    assert.ok(blocks.some(block => (block.source as any)?.structuredKind === 'source_block' && (block.source as any)?.figureRefs?.includes('figure:1')))
    assert.ok(chunks.some(chunk => (chunk.metadata as any)?.knowledgePointKeys?.includes('knowledge-point:1')))
    assert.ok(!chunks.some(chunk => String(chunk.content).includes('【教材原题】')))

    const blockedReader = await fetch(`${api}/knowledge-admin/documents/${documentId}/versions?limit=10`)
    assert.equal(blockedReader.status, 403)

    const replayForm = new FormData()
    replayForm.set('sourceKnowledgeBaseId', String(sourceKb.id))
    replayForm.set('manifest', new Blob([JSON.stringify(payload.manifest)], { type: 'application/json' }), 'manifest.json')
    replayForm.set('bookPackage', new Blob([JSON.stringify(payload.bookPackage)], { type: 'application/json' }), 'book-package.v2.json')
    replayForm.set('questionCards', new Blob([JSON.stringify(payload.questionCards)], { type: 'application/json' }), 'question-cards.v2.json')
    assert.equal((await fetch(`${api}/knowledge-admin/${targetKb.id}/source-bundles/${encodeURIComponent(archived.body.bundleRef)}/verified-textbook-import`, { method: 'POST', headers, body: replayForm })).status, 201)
    await wait(120)
    assert.equal(await prisma.knowledgeDocumentVersion.count({ where: { documentId } }), 1)
  } finally {
    await app?.close()
    if (targetKbId) await prisma.knowledgeBase.deleteMany({ where: { id: targetKbId } }).catch(() => undefined)
    if (sourceKbId) await prisma.knowledgeBase.deleteMany({ where: { id: sourceKbId } }).catch(() => undefined)
    if (userId) await prisma.user.deleteMany({ where: { id: userId } }).catch(() => undefined)
    await prisma.$disconnect()
    process.chdir(previousCwd)
    if (previousRoot === undefined) delete process.env.ISSUE1074_SOURCE_ROOT
    else process.env.ISSUE1074_SOURCE_ROOT = previousRoot
    if (previousIncoming === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = previousIncoming
    await rm(root, { recursive: true, force: true })
  }
})
