import 'reflect-metadata'
import { structureDraftHash } from '../src/knowledge-admin/grade9-math-structured-manifest'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { Prisma, PrismaClient } from '@prisma/client'
import { CourseContentBindingService } from '../src/courses-admin/course-content-binding.service'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'
import {
  DocumentVersionArtifactCompiler,
  type DocumentVersionArtifactCandidate,
  type ParsedDocumentCandidate,
} from '../src/knowledge-admin/document-version-artifact-compiler'
import {
  DocumentVersioningService,
  type VersionAttempt,
  type WriteArtifactsInput,
} from '../src/knowledge-admin/document-versioning.service'
import {
  Grade9TeacherReviewableCourseSyncService,
  grade9TeacherReviewableProfile,
  type Grade9TeacherReviewableSource,
} from '../src/knowledge-admin/grade9-teacher-reviewable-course-sync.service'

const databaseUrl = process.env.GRADE9_TEACHER_REVIEWABLE_SYNC_TEST_DATABASE_URL
if (databaseUrl) {
  const parsed = new URL(databaseUrl)
  if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1' || parsed.pathname !== '/grade9_regression') {
    throw new Error('GRADE9_TEACHER_REVIEWABLE_SYNC_TEST_DATABASE_URL must use the isolated grade9_regression database')
  }
}
// The manifest bodies are fixed private textbook ingress. Keep this database
// regression explicit instead of making ordinary code CI depend on local files.
const databaseTest = databaseUrl && process.env.TEXTBOOK_FIXED_INGRESS_ACCEPTANCE === '1' ? test : test.skip

const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const actorId = 1
const gradeId = 9
const textbookId = 2
const syntheticSizeBytes = 512
const systemFallbackLessonContent = '本课程已接入教材知识库，可直接向 AI 学习教练提问教材内容。章节目录正在整理中，暂不以此入口展示未校验的章节名称。'

type ReviewedOutline = Array<{
  chapterNo: number
  chapterLabel: string
  chapterTitle: string
  pageStart?: number
  pageEnd?: number
  sourceText?: string
  confidence: 'high' | 'medium' | 'low'
  sections: Array<{ sectionNo: string; sectionCode?: string; sectionTitle: string; pageNumber?: number }>
}>

type Fixture = {
  label: 'math' | 'english'
  knowledgeBaseId: number
  knowledgeBaseName: string
  courseId: number
  courseName: string
  subjectId: number
  documentId: number
  sourceHash: string
  source: Grade9TeacherReviewableSource
  pageCount: number
  outline: ReviewedOutline
}

type FixturePath = Omit<Fixture, 'source' | 'pageCount' | 'outline'> & { manifestPath: string }

const worktreeRoot = resolve(__dirname, '../..')
const repositoryRoot = basename(dirname(worktreeRoot)) === '.local-worktrees'
  ? dirname(dirname(worktreeRoot))
  : worktreeRoot
const batchRoot = join(repositoryRoot, '.local-staging', 'textbook-batches')

const fixturePaths: FixturePath[] = [
  {
    label: 'math', knowledgeBaseId: 70, knowledgeBaseName: '【教材】九年级上册数学鲁教版（五·四学制）',
    courseId: 78, courseName: '九年级上册数学鲁教版（五·四学制）', subjectId: 1, documentId: 701,
    sourceHash: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75',
    manifestPath: join(batchRoot, '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', 'grade9-upper-math-candidate-20261004', 'manifest-candidate.json'),
  },
  {
    label: 'english', knowledgeBaseId: 73, knowledgeBaseName: '鲁教版 英语 九年级全一册高清电子课本',
    courseId: 81, courseName: '九年级全一册英语鲁教版（五·四学制）', subjectId: 2, documentId: 731,
    sourceHash: '383051f1fbed0db9898105940cb335b46c0b3fe2261ab1b874e39725aed73c81',
    manifestPath: join(batchRoot, '383051f1fbed0db9898105940cb335b46c0b3fe2261ab1b874e39725aed73c81', 'grade9-english-all-in-one-candidate-20261004', 'manifest-production-import.json'),
  },
]

function fixture(path: FixturePath): Fixture {
  const manifest = JSON.parse(readFileSync(path.manifestPath, 'utf8')) as {
    source?: { sha256?: unknown; grade?: unknown; subject?: unknown; volume?: unknown; pageCount?: unknown }
    review?: { status?: unknown }
    outline?: unknown
  }
  const source = manifest.source
  assert.ok(source, `${path.label} manifest source is required`)
  assert.equal(source.sha256, path.sourceHash)
  assert.equal(source.grade, 9)
  assert.equal(source.subject, path.label)
  assert.equal(source.volume, path.label === 'math' ? 'upper' : 'all-in-one')
  assert.equal(typeof manifest.review?.status, 'string')
  assert.ok(Array.isArray(manifest.outline), `${path.label} manifest outline is required`)

  const outline: ReviewedOutline = manifest.outline.map((raw: any) => {
    assert.ok(Number.isInteger(raw.chapterNo) && raw.chapterNo > 0)
    assert.equal(typeof raw.chapterLabel, 'string')
    assert.equal(typeof raw.chapterTitle, 'string')
    assert.ok(['high', 'medium', 'low'].includes(raw.confidence))
    assert.ok(Array.isArray(raw.sections) && raw.sections.length > 0)
    return {
      chapterNo: raw.chapterNo,
      chapterLabel: raw.chapterLabel,
      chapterTitle: raw.chapterTitle,
      pageStart: raw.pageStart,
      pageEnd: raw.pageEnd,
      sourceText: raw.sourceText,
      confidence: raw.confidence,
      sections: raw.sections.map((section: any) => ({
        sectionNo: String(section.sectionNo),
        ...(typeof section.sectionCode === 'string' ? { sectionCode: section.sectionCode } : {}),
        sectionTitle: section.sectionTitle,
        ...(Number.isInteger(section.pageNumber) ? { pageNumber: section.pageNumber } : {}),
      })),
    }
  })
  const reviewedSource: Grade9TeacherReviewableSource = {
    sha256: String(source.sha256), grade: 9, subject: path.label,
    volume: path.label === 'math' ? 'upper' : 'all-in-one',
  }
  const profile = grade9TeacherReviewableProfile(reviewedSource)
  assert.ok(profile, `${path.label} manifest must match the fixed Grade 9 profile`)
  assert.equal(profile.knowledgeBaseId, path.knowledgeBaseId)
  assert.equal(profile.courseId, path.courseId)
  assert.equal(profile.sourceHash, path.sourceHash)
  assert.equal(profile.units, outline.length)
  assert.equal(profile.lessons, outline.reduce((sum, item) => sum + item.sections.length, 0))
  return {
    ...path,
    source: reviewedSource,
    pageCount: Number(source.pageCount),
    outline,
  }
}

function sourceStorage(sourceHash: string) {
  const storageObjectRef = `sha256/${sourceHash.slice(0, 2)}/${sourceHash}`
  return {
    acceptBackfillSource: async () => ({ storageObjectRef, sha256: sourceHash, sizeBytes: syntheticSizeBytes }),
    authorizeStagingCleanup: async (ref: string) => ({ storageObjectRef: ref, authorizationRef: 'grade9-regression' }),
    cleanupStaging: async () => undefined,
    stageImmutable: async (source: { sha256: string; sizeBytes: number }) => ({ storageObjectRef, sha256: source.sha256, sizeBytes: source.sizeBytes }),
    inspectStaging: async () => ({ trustedPath: '/synthetic/grade9-regression.pdf', expectedStorageObjectRef: storageObjectRef, sha256: sourceHash, sizeBytes: syntheticSizeBytes }),
    authorizeCleanup: async (ref: string) => ({ storageObjectRef: ref, authorizationRef: 'grade9-regression' }),
    cleanupUnbound: async () => undefined,
  }
}

function compiler(fixture: Fixture, revision: string) {
  const body = `Synthetic Grade 9 ${fixture.label} regression body (${revision}); no textbook body is persisted by this test.`
  const firstPage = fixture.outline[0]?.pageStart ?? 1
  const parsed: ParsedDocumentCandidate = {
    fullText: body,
    contents: [{
      type: 'PAGE', pageNumber: firstPage, sectionIndex: 0,
      title: `synthetic-${fixture.label}-${revision}`, content: body,
      metadata: { source: 'grade9-postgres-regression', synthetic: true },
    }],
    pageCount: fixture.pageCount,
    documentType: 'textbook',
    parserVersion: 'grade9-postgres-regression/v1',
    reviewedOutline: fixture.outline,
  }
  if (fixture.label === 'math') {
    parsed.contents = fixture.outline.flatMap(outline => outline.sections.map(section => {
      const code = section.sectionCode || `${outline.chapterNo}-${section.sectionNo}`
      const key = `${code}:block:synthetic-definition`
      const draft: any = { schemaVersion: 1, batchId: 'synthetic-postgres', sectionCode: code, title: section.sectionTitle, status: 'pending_human_review',
        blocks: [{ key, pageNumber: section.pageNumber, role: 'explanation', column: '合成测试定义', text: body, sourceText: body, figureKeys: [], state: 'needs_review' }],
        figures: [], questions: [], issues: [], knowledgePoints: [{ key: `${code}:kp:synthetic`, name: '合成知识点', state: 'pending', blockKeys: [key] }] }
      return { type: 'PAGE', pageNumber: section.pageNumber, content: body, title: section.sectionTitle,
        metadata: { textbookChapterNo: outline.chapterNo, textbookSectionNo: section.sectionNo, textbookStructureDraft: draft, structureDraftHash: structureDraftHash(draft), structureManifestHash: hash('synthetic-structured-manifest'),
          textbookBlockKey: key, knowledgePointKeys: [`${code}:kp:synthetic`], contentRole: 'explanation' } }
    }))
  }
  return new DocumentVersionArtifactCompiler({
    parser: { parse: async () => ({ kind: 'parsed' as const, candidate: parsed }) },
    blockify: {
      blockify: async () => [{
        blockIndex: 0, blockType: 'body', content: body, normalizedContent: body,
        isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS' as const,
        issueReasons: [], stats: { synthetic: true }, source: { pageNumber: firstPage, synthetic: true },
      }],
      buildChunksFromBlocks: blocks => [{
        content: blocks[0].content, metadata: { synthetic: true }, blockIdRange: { blockIndices: [0] },
      }],
    },
    outline: { extractOutlineFromPages: () => { throw new Error('reviewed manifest outline must be used') } },
    now: () => new Date('2026-10-08T00:00:00.000Z'),
  })
}

async function compileSyntheticArtifacts(fixture: Fixture, revision: string): Promise<DocumentVersionArtifactCandidate> {
  const storageObjectRef = `sha256/${fixture.sourceHash.slice(0, 2)}/${fixture.sourceHash}`
  const compiled = await compiler(fixture, revision).compile({
    documentId: fixture.documentId,
    documentKind: 'textbook',
    source: {
      filePath: '/synthetic/grade9-regression.pdf', storageObjectRef,
      fileName: `synthetic-grade9-${fixture.label}.pdf`, mediaType: 'application/pdf',
      sizeBytes: syntheticSizeBytes, sha256: fixture.sourceHash,
    },
  })
  if (!compiled.ok) throw new Error(`synthetic ${fixture.label} artifact compile failed: ${compiled.failureCode}`)
  assert.equal(compiled.ok, true)
  assert.equal(compiled.candidate.outlines.length, fixture.outline.length)
  assert.equal(compiled.candidate.sections.length, fixture.outline.reduce((sum, item) => sum + item.sections.length, 0))
  return compiled.candidate
}

function materializeCandidate(
  prisma: PrismaClient,
  candidate: DocumentVersionArtifactCandidate,
  attempt: VersionAttempt,
): WriteArtifactsInput {
  assert.ok(attempt.attemptToken)
  // Reuse the production materializer so version-private refs use the same
  // naming contract as the authenticated import path.
  const importer = new DocumentImportService(prisma, {} as any, {} as any)
  return (importer as any).bindCandidate(candidate, attempt.versionRef, attempt.attemptToken, attempt.stateVersion) as WriteArtifactsInput
}

async function buildVersion(
  prisma: PrismaClient,
  versioning: DocumentVersioningService,
  fixture: Fixture,
  revision: string,
) {
  const candidate = await compileSyntheticArtifacts(fixture, revision)
  const attempt = await versioning.begin({
    documentId: fixture.documentId,
    createdById: actorId,
    idempotencyKey: `grade9-regression:${fixture.label}:${revision}`,
    documentKind: 'textbook',
    retrievalMode: 'lexical',
    parserVersion: 'grade9-postgres-regression/v1',
    displayTitleSnapshot: `synthetic-grade9-${fixture.label}.pdf`,
    policyFingerprint: hash(`grade9-regression-policy:${fixture.label}`),
    source: {
      storageObjectRef: `staging/grade9-${fixture.label}-${revision}.pdf`,
      fileName: `synthetic-grade9-${fixture.label}.pdf`, mediaType: 'application/pdf',
      sizeBytes: syntheticSizeBytes, sha256: fixture.sourceHash,
    },
  })
  assert.equal(attempt.status, 'building')
  assert.ok(attempt.attemptToken)
  const written = await versioning.writeArtifacts(materializeCandidate(prisma, candidate, attempt))
  return { attempt, candidate, stateVersion: written.stateVersion }
}

async function seedShared(prisma: PrismaClient) {
  await prisma.user.create({ data: { id: actorId, username: 'grade9-regression-actor', password: 'test-only', name: 'Grade 9 regression actor' } })
  await prisma.grade.create({ data: { id: gradeId, code: 'grade_9', name: '九年级' } })
  await prisma.subject.createMany({ data: [
    { id: 1, code: 'math', name: '数学' },
    { id: 2, code: 'english', name: '英语' },
  ] })
  await prisma.textbook.create({ data: { id: textbookId, name: '鲁教版（五·四学制）' } })
}

async function seedFixture(prisma: PrismaClient, fixture: Fixture) {
  await prisma.knowledgeBase.create({ data: {
    id: fixture.knowledgeBaseId, name: fixture.knowledgeBaseName, gradeId,
    subjectId: fixture.subjectId, textbookId, isActive: 1, status: 1, createdById: actorId,
  } })
  await prisma.course.create({ data: {
    id: fixture.courseId, name: fixture.courseName, templateType: 'whole_book', gradeId,
    subjectId: fixture.subjectId, textbookId, defaultKnowledgeBaseId: fixture.knowledgeBaseId, status: 1,
  } })
  const unit = await prisma.chapter.create({ data: { courseId: fixture.courseId, title: '教材知识库', type: 'unit', sortOrder: 0 } })
  const lesson = await prisma.chapter.create({ data: { courseId: fixture.courseId, parentId: unit.id, title: '教材导学', type: 'lesson', sortOrder: 0, content: systemFallbackLessonContent } })
  await prisma.knowledgePoint.create({ data: { chapterId: lesson.id, name: '教材导学', description: '由教材目录生成的学习主题。', difficulty: 1, sortOrder: 0 } })
  return prisma.knowledgeDocument.create({ data: {
    id: fixture.documentId, knowledgeBaseId: fixture.knowledgeBaseId,
    fileName: `synthetic-grade9-${fixture.label}.pdf`, fileType: 'application/pdf',
    fileSizeBytes: syntheticSizeBytes, filePath: `staging/grade9-${fixture.label}.pdf`,
    fileHash: fixture.sourceHash, uploadedById: actorId,
  } })
}

async function visibleState(prisma: PrismaClient, fixture: Fixture) {
  const [root, knowledgeBase, course, bindingReceipts, audits] = await Promise.all([
    prisma.knowledgeDocument.findUniqueOrThrow({
      where: { id: fixture.documentId },
      select: {
        currentReadyVersionId: true, currentReadyVersionDocumentId: true, nextVersionGeneration: true,
        fileHash: true, filePath: true, chunkStatus: true, totalChunks: true, totalPages: true, qualityStatus: true,
      },
    }),
    prisma.knowledgeBase.findUniqueOrThrow({
      where: { id: fixture.knowledgeBaseId },
      select: { textbookId: true, parseStatus: true, embeddingStatus: true, totalChunks: true, totalSizeBytes: true, description: true },
    }),
    prisma.course.findUniqueOrThrow({
      where: { id: fixture.courseId },
      select: {
        name: true, textbookId: true, status: true, description: true,
        chapters: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: {
            id: true, parentId: true, title: true, type: true, sortOrder: true, content: true, lessonContent: true,
            contentScopeBindings: {
              orderBy: { id: 'asc' },
              select: {
                documentVersionId: true, outlineVersionId: true, sectionVersionId: true,
                scopeFingerprint: true, generation: true, status: true, supersedesBindingId: true,
              },
            },
            knowledgePoints: {
              orderBy: { id: 'asc' },
              select: { id: true, name: true, description: true, difficulty: true, sortOrder: true },
            },
          },
        },
      },
    }),
    prisma.courseContentScopeBindingIdempotency.count(),
    prisma.auditLog.count(),
  ])
  return {
    root,
    knowledgeBase: { ...knowledgeBase, totalSizeBytes: knowledgeBase.totalSizeBytes.toString() },
    course,
    bindingReceipts,
    audits,
  }
}

async function assertActiveBindings(prisma: PrismaClient, fixture: Fixture, versionId: number, expected: number) {
  const bindings = await prisma.courseContentScopeBinding.findMany({
    where: { lesson: { courseId: fixture.courseId }, status: 'active' },
    select: { lessonId: true, documentVersionId: true },
  })
  assert.equal(bindings.length, expected)
  assert.equal(new Set(bindings.map(binding => binding.lessonId)).size, expected)
  assert.ok(bindings.every(binding => binding.documentVersionId === versionId))
  return bindings
}

databaseTest('PostgreSQL: Grade 9 reviewed math and English promotion rolls back course synchronization atomically and switches only on retry', { timeout: 120_000 }, async () => {
  const writer = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const observer = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  try {
    const fixtures = fixturePaths.map(fixture)
    await seedShared(writer)

    for (const current of fixtures) {
      const lessonCount = current.outline.reduce((sum, item) => sum + item.sections.length, 0)
      await seedFixture(writer, current)
      const versioning = new DocumentVersioningService(writer, sourceStorage(current.sourceHash) as any)
      const sync = new Grade9TeacherReviewableCourseSyncService(writer, new CourseContentBindingService(writer))
      const old = await buildVersion(writer, versioning, current, 'old')
      const oldPromotion = await versioning.promoteDocument({
        versionRef: old.attempt.versionRef,
        attemptToken: old.attempt.attemptToken!,
        expectedStateVersion: old.stateVersion,
        expectedCurrentVersionRef: null,
      }, async (tx, versionRef) => {
        await sync.syncInTransaction(tx, {
          knowledgeBaseId: current.knowledgeBaseId, actorId, source: current.source, versionRef,
        })
      })
      assert.equal(oldPromotion.status, 'ready')
      const oldVersion = await observer.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: old.attempt.versionRef } })
      assert.equal(oldVersion.status, 'ready')
      await assertActiveBindings(observer, current, oldVersion.id, lessonCount)
      const beforeReplay = await visibleState(observer, current)
      await sync.sync({ knowledgeBaseId: current.knowledgeBaseId, actorId, source: current.source, versionRef: old.attempt.versionRef })
      assert.deepEqual(await visibleState(observer, current), beforeReplay)

      const candidate = await buildVersion(writer, versioning, current, 'candidate')
      const beforeFailure = await visibleState(observer, current)
      const candidateVersion = await observer.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: candidate.attempt.versionRef } })
      assert.equal(candidateVersion.status, 'building')

      await assert.rejects(
        versioning.promoteDocument({
          versionRef: candidate.attempt.versionRef,
          attemptToken: candidate.attempt.attemptToken!,
          expectedStateVersion: candidate.stateVersion,
          expectedCurrentVersionRef: old.attempt.versionRef,
        }, async (tx, versionRef) => {
          await sync.syncInTransaction(tx, {
            knowledgeBaseId: current.knowledgeBaseId, actorId, source: current.source, versionRef,
          })
          throw new Error(`grade9 ${current.label} injected failure after sync`)
        }),
        new RegExp(`grade9 ${current.label} injected failure after sync`),
      )

      const failedCandidate = await observer.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: candidate.attempt.versionRef } })
      const failedOldVersion = await observer.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: old.attempt.versionRef } })
      assert.equal(failedCandidate.status, 'building')
      assert.equal(failedCandidate.stateVersion, candidate.stateVersion)
      assert.equal(failedOldVersion.status, 'ready')
      const candidateBindingsAfterFailure = await observer.courseContentScopeBinding.count({ where: { documentVersionId: failedCandidate.id } })
      assert.equal(candidateBindingsAfterFailure, 0)
      assert.equal(await observer.documentOutlineVersion.count({ where: { documentVersionId: failedCandidate.id } }), current.outline.length)
      assert.equal(await observer.documentSectionVersion.count({ where: { documentVersionId: failedCandidate.id } }), lessonCount)
      assert.deepEqual(await visibleState(observer, current), beforeFailure)
      const activeOldAfterFailure = await assertActiveBindings(observer, current, oldVersion.id, lessonCount)
      console.log(JSON.stringify({
        suite: 'grade9-teacher-reviewable-sync', phase: 'rollback', subject: current.label,
        oldVersionRef: old.attempt.versionRef, candidateVersionRef: candidate.attempt.versionRef,
        oldStatus: failedOldVersion.status, candidateStatus: failedCandidate.status,
        activeOldBindings: activeOldAfterFailure.length, candidateBindings: candidateBindingsAfterFailure,
      }))

      const retry = await versioning.promoteDocument({
        versionRef: candidate.attempt.versionRef,
        attemptToken: candidate.attempt.attemptToken!,
        expectedStateVersion: candidate.stateVersion,
        expectedCurrentVersionRef: old.attempt.versionRef,
      }, async (tx, versionRef) => {
        await sync.syncInTransaction(tx, {
          knowledgeBaseId: current.knowledgeBaseId, actorId, source: current.source, versionRef,
        })
      })
      assert.equal(retry.status, 'ready')
      const readyCandidate = await observer.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: candidate.attempt.versionRef } })
      const root = await observer.knowledgeDocument.findUniqueOrThrow({ where: { id: current.documentId } })
      assert.equal(readyCandidate.status, 'ready')
      assert.equal(root.currentReadyVersionId, readyCandidate.id)
      const activeCandidate = await assertActiveBindings(observer, current, readyCandidate.id, lessonCount)
      const retiredOldBindings = await observer.courseContentScopeBinding.count({ where: { documentVersionId: oldVersion.id, status: 'retired' } })
      assert.equal(retiredOldBindings, lessonCount)
      const anchors = await observer.knowledgePoint.findMany({
        where: { chapter: { courseId: current.courseId } }, select: { description: true }, orderBy: { id: 'asc' },
      })
      assert.equal(anchors.length, lessonCount)
      if (current.label === 'math') {
        assert.ok(anchors.every(anchor => anchor.description === `### 合成测试定义\n\nSynthetic Grade 9 math regression body (candidate); no textbook body is persisted by this test.`))
        const boundContents = await observer.documentVersionContent.count({ where: { documentVersionId: readyCandidate.id, metadata: { path: ['structureDraftHash'], not: Prisma.JsonNull } } })
        assert.equal(boundContents, lessonCount)
        const bodyBeforeReplay = await visibleState(observer, current)
        await sync.sync({ knowledgeBaseId: current.knowledgeBaseId, actorId, source: current.source, versionRef: candidate.attempt.versionRef })
        assert.deepEqual(await visibleState(observer, current), bodyBeforeReplay)
      } else {
        assert.ok(anchors.every(anchor => anchor.description?.includes(`来源版本：${candidate.attempt.versionRef}`)))
      }
      console.log(JSON.stringify({
        suite: 'grade9-teacher-reviewable-sync', phase: 'retry', subject: current.label,
        oldVersionRef: old.attempt.versionRef, candidateVersionRef: candidate.attempt.versionRef,
        rootCurrentReadyVersionId: root.currentReadyVersionId,
        activeCandidateBindings: activeCandidate.length, retiredOldBindings,
      }))

      // Another versioned writer can promote without replacing the course.
      // The old generation remains ready, but replaying its receipt must not
      // report successful synchronization against this newer root pointer.
      const newer = await buildVersion(writer, versioning, current, 'independent-promotion')
      await versioning.promoteDocument({
        versionRef: newer.attempt.versionRef, attemptToken: newer.attempt.attemptToken!,
        expectedStateVersion: newer.stateVersion, expectedCurrentVersionRef: candidate.attempt.versionRef,
      })
      const stillReady = await observer.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: candidate.attempt.versionRef } })
      assert.equal(stillReady.status, 'ready')
      const beforeStaleReplay = await visibleState(observer, current)
      assert.notEqual(beforeStaleReplay.root.currentReadyVersionId, stillReady.id)
      await assert.rejects(sync.sync({
        knowledgeBaseId: current.knowledgeBaseId, actorId, source: current.source,
        versionRef: candidate.attempt.versionRef,
      }), /回执版本不是当前 ready 版本/)
      assert.deepEqual(await visibleState(observer, current), beforeStaleReplay)
      const unchangedBindings = await assertActiveBindings(observer, current, stillReady.id, lessonCount)
      console.log(JSON.stringify({
        suite: 'grade9-teacher-reviewable-sync', phase: 'stale-ready-replay-rejected', subject: current.label,
        replayVersionRef: candidate.attempt.versionRef, currentVersionRef: newer.attempt.versionRef,
        replayStatus: stillReady.status, activeBindingsUnchanged: unchangedBindings.length,
        visibleStateUnchanged: true,
      }))
    }
  } finally {
    await Promise.all([writer.$disconnect(), observer.$disconnect()])
  }
})
