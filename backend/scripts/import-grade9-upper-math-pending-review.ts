import 'dotenv/config'

import { createHash } from 'node:crypto'
import { copyFile, readFile, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { prepareGrade9UpperMathPrivateReviewCandidate } from './prepare-grade9-upper-math-private-review-candidate'

const COURSE_ID = 78
const KNOWLEDGE_BASE_ID = 70
const TEXTBOOK_ID = 2
const SOURCE_HASH = '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75'
const SOURCE_NAME = '【教材】九年级上册数学鲁教版（五·四学制）.pdf'
const EXPECTED_COURSE_NAME = '九年级上册数学鲁教版（五·四学制）'
const EXPECTED_SECTIONS = 30
const EXPECTED_UNITS = 5

function argument(name: string) {
  const prefix = `--${name}=`
  const inline = process.argv.slice(2).find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = process.argv.indexOf(`--${name}`)
  const value = index < 0 ? undefined : process.argv[index + 1]
  return value && !value.startsWith('--') ? value : undefined
}

async function sha256(path: string) {
  return createHash('sha256').update(await readFile(path)).digest('hex')
}

function requireStagingDatabase() {
  const url = new URL(process.env.DATABASE_URL || '')
  if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.pathname !== '/xiangyang_staging') {
    throw new Error('GRADE9_UPPER_MATH_LOCAL_STAGING_DATABASE_REQUIRED')
  }
}

function candidateDescription(versionRef: string, pageNumbers: number[], content: string) {
  const first = Math.min(...pageNumbers)
  const last = Math.max(...pageNumbers)
  return `教材识别候选（待人工复核，仍可由 AI 教练引用）\n原书物理页：${first}${last > first ? `–${last}` : ''}\n来源版本：${versionRef}\n\n${content.trim()}`
}

async function ensurePendingLessonPoints(prisma: any, versionRef: string, policy: any, actorId: number) {
  const version = await prisma.knowledgeDocumentVersion.findUnique({
    where: { versionRef },
    select: { id: true, contents: { orderBy: { sortOrder: 'asc' }, select: { pageNumber: true, content: true, metadata: true } } },
  })
  if (!version) throw new Error('GRADE9_UPPER_MATH_VERSION_MISSING')
  const sourceBySection = new Map<string, Array<{ pageNumber: number; content: string }>>()
  for (const row of version.contents) {
    const metadata = row.metadata as Record<string, unknown> | null
    const sectionCode = typeof metadata?.sectionCode === 'string' ? metadata.sectionCode : null
    if (!sectionCode || !Number.isSafeInteger(row.pageNumber) || !row.content.trim()) continue
    sourceBySection.set(sectionCode, [...(sourceBySection.get(sectionCode) ?? []), { pageNumber: row.pageNumber, content: row.content }])
  }
  const expected = policy.chapters.flatMap((chapter: any) => chapter.sections.map((section: any, sortOrder: number) => ({
    chapterNo: chapter.chapterNo, sectionCode: section.code, title: section.title, sortOrder,
  })))
  if (expected.length !== EXPECTED_SECTIONS) throw new Error('GRADE9_UPPER_MATH_POLICY_SECTION_COUNT_INVALID')

  return prisma.$transaction(async (tx: any) => {
    const course = await tx.course.findUnique({
      where: { id: COURSE_ID },
      select: {
        id: true,
        chapters: {
          where: { type: 'lesson' },
          select: {
            id: true, title: true, sortOrder: true,
            knowledgePoints: { select: { id: true, name: true, description: true, sortOrder: true, textbookReview: { select: { knowledgePointId: true } } } },
            contentScopeBindings: {
              where: { status: 'active' },
              select: { documentVersion: { select: { versionRef: true } }, sectionVersion: { select: { sectionTitle: true, outlineVersion: { select: { chapterNo: true } } } } },
            },
          },
        },
      },
    })
    if (!course) throw new Error('GRADE9_UPPER_MATH_COURSE_MISSING')
    const byScope = new Map<string, any>()
    for (const lesson of course.chapters) {
      if (lesson.contentScopeBindings.length !== 1) continue
      const binding = lesson.contentScopeBindings[0]
      if (binding.documentVersion.versionRef !== versionRef || !binding.sectionVersion?.outlineVersion) continue
      const key = `${binding.sectionVersion.outlineVersion.chapterNo}:${binding.sectionVersion.sectionTitle}`
      if (byScope.has(key)) throw new Error('GRADE9_UPPER_MATH_LESSON_SCOPE_AMBIGUOUS')
      byScope.set(key, lesson)
    }
    if (byScope.size !== EXPECTED_SECTIONS) throw new Error('GRADE9_UPPER_MATH_LESSON_BINDINGS_INCOMPLETE')

    let created = 0
    let reused = 0
    for (const item of expected) {
      const lesson = byScope.get(`${item.chapterNo}:${item.title}`)
      const evidence = sourceBySection.get(item.sectionCode) ?? []
      if (!lesson || evidence.length === 0) throw new Error(`GRADE9_UPPER_MATH_SECTION_BODY_MISSING:${item.sectionCode}`)
      const description = candidateDescription(versionRef, evidence.map(row => row.pageNumber), evidence.map(row => row.content).join('\n\n'))
      if (lesson.knowledgePoints.length > 1) throw new Error(`GRADE9_UPPER_MATH_EXISTING_POINT_CONFLICT:${item.sectionCode}`)
      const existing = lesson.knowledgePoints[0]
      if (existing) {
        if (existing.name !== item.title || existing.description !== description || existing.textbookReview) {
          throw new Error(`GRADE9_UPPER_MATH_EXISTING_POINT_CONFLICT:${item.sectionCode}`)
        }
        reused += 1
        continue
      }
      const point = await tx.knowledgePoint.create({ data: { chapterId: lesson.id, name: item.title, description, difficulty: 1, sortOrder: item.sortOrder }, select: { id: true } })
      await tx.auditLog.create({ data: {
        userId: actorId, auditType: 'textbook_pending_review_import', targetType: 'knowledge_point', targetId: point.id,
        action: 'grade9_upper_math_pending_review_body_created', beforeValue: null,
        afterValue: {
          courseId: COURSE_ID, lessonId: lesson.id, sectionCode: item.sectionCode, documentVersionRef: versionRef,
          sourceSha256: SOURCE_HASH, reviewState: 'pending_human_review', questionBankWrite: false, scoreable: false,
        }, ipAddress: 'server',
      } })
      created += 1
    }
    return { created, reused, total: expected.length }
  }, { isolationLevel: 'Serializable' })
}

async function main() {
  if (!process.argv.includes('--apply')) throw new Error('GRADE9_UPPER_MATH_APPLY_REQUIRED')
  requireStagingDatabase()
  const sourcePath = resolve(argument('source') || '')
  const manifestPath = resolve(argument('manifest') || '')
  const backupPath = resolve(argument('backup') || '')
  if (!sourcePath || !manifestPath || !backupPath) throw new Error('GRADE9_UPPER_MATH_ARGUMENT_REQUIRED')
  const [sourceStats, manifestBytes, policyBytes] = await Promise.all([
    stat(sourcePath), readFile(manifestPath), readFile(resolve(__dirname, 'policies/grade9-upper-math-private-review.json')),
  ])
  if (!sourceStats.isFile() || !sourceStats.size || await sha256(sourcePath) !== SOURCE_HASH) throw new Error('GRADE9_UPPER_MATH_SOURCE_HASH_MISMATCH')
  const manifest = JSON.parse(manifestBytes.toString('utf8'))
  const policy = JSON.parse(policyBytes.toString('utf8'))
  prepareGrade9UpperMathPrivateReviewCandidate(policy, manifest, manifest.review)

  const incomingRoot = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
  if (!incomingRoot) throw new Error('DOCUMENT_VERSION_SOURCE_INCOMING_ROOT_REQUIRED')
  const runRef = `grade9-upper-math-pending-review-${Date.now()}`
  const incomingSource = join(incomingRoot, `${runRef}.pdf`)
  const incomingManifest = join(incomingRoot, `${runRef}.json`)
  await Promise.all([copyFile(sourcePath, incomingSource), writeFile(incomingManifest, manifestBytes, { flag: 'wx', mode: 0o600 })])

  const [{ DatabaseModule }, { KnowledgeAdminModule }, { VerifiedTextbookImportService }, { CourseContentBindingService }, { Grade8MathCourseBootstrap }] = await Promise.all([
    import('../src/database/database.module'), import('../src/knowledge-admin/knowledge-admin.module'),
    import('../src/knowledge-admin/verified-textbook-import.service'), import('../src/courses-admin/course-content-binding.service'),
    import('../src/courses-admin/grade8-math-course-bootstrap'),
  ])
  @Module({ imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: [] }), DatabaseModule, KnowledgeAdminModule] })
  class Grade9UpperMathPendingReviewModule {}
  const app = await NestFactory.createApplicationContext(Grade9UpperMathPendingReviewModule, { logger: ['error', 'warn'] })
  try {
    const prisma: any = app.get('PRISMA')
    const [before, course] = await Promise.all([
      prisma.knowledgeBase.findUnique({
        where: { id: KNOWLEDGE_BASE_ID },
        select: {
          id: true, name: true, isActive: true, grade: { select: { name: true } }, subject: { select: { name: true } }, textbookId: true, createdById: true,
          documents: { select: { id: true, fileName: true, fileHash: true, currentReadyVersion: { select: { versionRef: true, status: true } } } },
        },
      }),
      prisma.course.findUnique({ where: { id: COURSE_ID }, select: {
        id: true, name: true, defaultKnowledgeBaseId: true, textbookId: true, status: true,
        chapters: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: {
          id: true, title: true, type: true, parentId: true, sortOrder: true,
          knowledgePoints: { select: { id: true, name: true, description: true, textbookReview: { select: { knowledgePointId: true } }, questions: { select: { questionId: true } } }, },
          contentScopeBindings: { select: { id: true } },
        } },
      } }),
    ])
    if (!before || before.name !== '【教材】九年级上册数学鲁教版（五·四学制）' || before.isActive !== 1 || before.grade?.name !== '九年级' || before.subject?.name !== '数学' || !before.createdById || ![null, TEXTBOOK_ID].includes(before.textbookId)) throw new Error('GRADE9_UPPER_MATH_KNOWLEDGE_BASE_INVALID')
    if (!course || course.name !== EXPECTED_COURSE_NAME || course.defaultKnowledgeBaseId !== KNOWLEDGE_BASE_ID || ![null, TEXTBOOK_ID].includes(course.textbookId)) throw new Error('GRADE9_UPPER_MATH_COURSE_INVALID')
    await writeFile(backupPath, `${JSON.stringify({ schemaVersion: 1, action: 'grade9_upper_math_pending_review_import', createdAt: new Date().toISOString(), sourceHash: SOURCE_HASH, course: { id: course.id, lessonCount: course.chapters.length, status: course.status }, knowledgeBase: { id: before.id, documentCount: before.documents.length, documents: before.documents.map((document: any) => ({ id: document.id, fileName: document.fileName, fileHash: document.fileHash, versionRef: document.currentReadyVersion?.versionRef ?? null })) } }, null, 2)}\n`, { flag: 'wx', mode: 0o600 })

    await prisma.$transaction(async (tx: any) => {
      const current = await tx.course.findUnique({ where: { id: COURSE_ID }, include: { chapters: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], include: { knowledgePoints: { include: { textbookReview: true, questions: true } }, contentScopeBindings: true } } } })
      if (!current) throw new Error('GRADE9_UPPER_MATH_COURSE_MISSING')
      const unit = current.chapters[0]
      const lesson = current.chapters[1]
      const point = lesson?.knowledgePoints[0]
      const placeholder = current.chapters.length === 2 && unit?.type === 'unit' && unit.title === '教材知识库' && unit.parentId === null
        && lesson?.type === 'lesson' && lesson.title === '教材导学' && lesson.parentId === unit.id && lesson.sortOrder === 0
        && current.chapters.every((chapter: any) => chapter.contentScopeBindings.length === 0)
        && unit.knowledgePoints.length === 0 && lesson.knowledgePoints.length === 1
        && point?.name === '教材导学' && point.description === '由教材目录生成的学习主题。'
        && !point.textbookReview && point.questions.length === 0
      const emptyPrepared = current.textbookId === TEXTBOOK_ID && current.chapters.length === 0
      const alreadyPrepared = current.textbookId === TEXTBOOK_ID && current.chapters.length === EXPECTED_SECTIONS + EXPECTED_UNITS
      if (placeholder) {
        await tx.knowledgePoint.delete({ where: { id: point.id } })
        await tx.chapter.delete({ where: { id: lesson.id } })
        await tx.chapter.delete({ where: { id: unit.id } })
      } else if (!emptyPrepared && !alreadyPrepared) {
        throw new Error('GRADE9_UPPER_MATH_COURSE_NOT_SAFE_TO_REPLACE')
      }
      await tx.knowledgeBase.update({ where: { id: KNOWLEDGE_BASE_ID }, data: { textbookId: TEXTBOOK_ID, parseStatus: 2, embeddingStatus: 2, description: '九年级上册数学原书已接入教材与 AI 教练；内容和知识点仍可在教师复核页持续纠错。' } })
      await tx.course.update({ where: { id: COURSE_ID }, data: { textbookId: TEXTBOOK_ID, status: 1, description: '九年级上册数学教材与 AI 教练课程；每节原书来源可打开，知识点细化待教师复核。' } })
    }, { isolationLevel: 'Serializable' })
    const existingPdf = await prisma.knowledgeDocument.findFirst({ where: { knowledgeBaseId: KNOWLEDGE_BASE_ID, fileType: 'pdf', fileHash: SOURCE_HASH }, select: { id: true } })
    const importer = app.get(VerifiedTextbookImportService)
    const imported = await importer.importTeacherReviewable({
      knowledgeBaseId: KNOWLEDGE_BASE_ID, actorId: before.createdById,
      source: { path: incomingSource, originalname: SOURCE_NAME, size: sourceStats.size } as Express.Multer.File,
      manifest: { path: incomingManifest, originalname: basename(manifestPath), size: manifestBytes.length } as Express.Multer.File,
      ...(existingPdf ? { targetDocumentId: existingPdf.id } : {}),
    })
    if (imported.status !== 'ready' || !imported.versionRef || imported.sourceHash !== SOURCE_HASH) throw new Error('GRADE9_UPPER_MATH_VERSION_NOT_READY')
    const bootstrap = new Grade8MathCourseBootstrap(prisma, new CourseContentBindingService(prisma))
    const courseReceipt = await bootstrap.run({ knowledgeBaseId: KNOWLEDGE_BASE_ID, documentVersionRefs: [imported.versionRef], courseName: EXPECTED_COURSE_NAME, actorId: before.createdById, courseStatus: 1 })
    if (courseReceipt.courseId !== COURSE_ID || courseReceipt.units !== EXPECTED_UNITS || courseReceipt.lessons !== EXPECTED_SECTIONS || courseReceipt.bindings !== EXPECTED_SECTIONS || courseReceipt.status !== 'published') throw new Error('GRADE9_UPPER_MATH_COURSE_BOOTSTRAP_INVALID')
    const points = await ensurePendingLessonPoints(prisma, imported.versionRef, policy, before.createdById)
    if (points.total !== EXPECTED_SECTIONS) throw new Error('GRADE9_UPPER_MATH_POINT_COUNT_INVALID')
    process.stdout.write(`${JSON.stringify({ action: 'grade9_upper_math_pending_review_import', courseId: COURSE_ID, knowledgeBaseId: KNOWLEDGE_BASE_ID, documentId: imported.documentId, documentVersionRef: imported.versionRef, sourceHash: SOURCE_HASH, courseStatus: courseReceipt.status, units: courseReceipt.units, lessons: courseReceipt.lessons, bindings: courseReceipt.bindings, knowledgePoints: points.total, createdKnowledgePoints: points.created, reusedKnowledgePoints: points.reused, reviewState: 'pending_human_review', questionBankWrites: 0, scoreableQuestions: 0, backup: backupPath })}\n`)
  } finally {
    await unlink(incomingSource).catch(() => undefined)
    await unlink(incomingManifest).catch(() => undefined)
    await app.close()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE9_UPPER_MATH_IMPORT_FAILED'}\n`)
    process.exitCode = 1
  })
}
