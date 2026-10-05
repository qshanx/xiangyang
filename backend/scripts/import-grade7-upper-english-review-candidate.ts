import 'dotenv/config'

import { createHash } from 'node:crypto'
import { copyFile, readFile, stat, unlink } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'

const SOURCE_SHA256 = 'a628409a0bccc66f03f99cc0020392215f721c4f295da248674a7a8ca699472e'
const SOURCE_NAME = '【教材】七年级上册英语鲁教版（五·四学制）.pdf'
const LIVE_KNOWLEDGE_BASE_NAME = '【教材】七年级上册英语鲁教版（五·四学制）'
const CANDIDATE_KNOWLEDGE_BASE_NAME = '【候选复核】七年级上册英语鲁教版（五·四学制）'
const CANDIDATE_COURSE_NAME = '【候选复核】七年级上册英语鲁教版（五·四学制）'
const EXPECTED_UNITS = 16
const EXPECTED_LESSONS = 37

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

function candidateBody(pageStart: number, pageEnd: number, body: string) {
  return `教材识别候选｜待人工复核\n原书物理页：${pageStart}${pageEnd > pageStart ? `–${pageEnd}` : ''}\n\n${body}`
}

function pagesFromManifest(raw: string) {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_MANIFEST_INVALID')
  }
  const pages = (value as { pages?: unknown })?.pages
  if (!Array.isArray(pages)) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_MANIFEST_PAGES_MISSING')
  const result = new Map<number, string>()
  for (const page of pages) {
    if (!page || typeof page !== 'object') throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_MANIFEST_PAGE_INVALID')
    const { pageNumber, text } = page as { pageNumber?: unknown; text?: unknown }
    if (typeof pageNumber !== 'number' || !Number.isSafeInteger(pageNumber) || typeof text !== 'string' || result.has(pageNumber)) {
      throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_MANIFEST_PAGE_INVALID')
    }
    result.set(pageNumber, text.trim())
  }
  return result
}

type CandidateBodyInput = {
  courseId: number
  knowledgeBaseId: number
  documentVersionId: number
  documentVersionRef: string
  actorId: number
  manifestSha256: string
}

/** Existing bodies are never refreshed automatically: the model has no generation owner. */
export async function reconcileCandidateBodies(prisma: any, input: CandidateBodyInput, manifestPages: Map<number, string>) {
  return prisma.$transaction(async (tx: any) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `grade7-upper-english-candidate-bodies:${input.courseId}`)
    const knowledgeBase = await tx.knowledgeBase.findUnique({ where: { id: input.knowledgeBaseId }, select: { isActive: true } })
    if (!knowledgeBase || knowledgeBase.isActive !== 0) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_KNOWLEDGE_BASE_NOT_DISABLED')
    const course = await tx.course.findFirst({
      where: { id: input.courseId, defaultKnowledgeBaseId: input.knowledgeBaseId, status: 0 },
      select: {
        id: true,
        chapters: {
          where: { type: 'lesson' },
          select: {
            id: true,
            title: true,
            contentScopeBindings: {
              where: { status: 'active' },
              select: {
                documentVersionId: true,
                sectionVersion: { select: { pageNumber: true } },
                outlineVersion: { select: { id: true, pageEnd: true } },
              },
            },
            knowledgePoints: { select: { id: true, name: true, description: true, updatedAt: true, textbookReview: { select: { knowledgePointId: true } } } },
          },
        },
      },
    })
    if (!course || course.chapters.length !== EXPECTED_LESSONS || course.chapters.some((lesson: any) => lesson.contentScopeBindings.length !== 1)) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_BINDING_INVALID')
    const sourceVersionId = course.chapters[0].contentScopeBindings[0].documentVersionId
    if (sourceVersionId !== input.documentVersionId || course.chapters.some((lesson: any) => lesson.contentScopeBindings[0].documentVersionId !== sourceVersionId)) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_MULTIPLE_SOURCES')
    let created = 0
    let filled = 0
    let reused = 0
    const preserved: { lessonId: number; reason: string }[] = []
    for (const lesson of course.chapters) {
      const binding = lesson.contentScopeBindings[0]
      const pageStart = binding.sectionVersion?.pageNumber
      const pageEnd = binding.outlineVersion?.pageEnd
      if (!Number.isSafeInteger(pageStart) || !Number.isSafeInteger(pageEnd) || pageEnd < pageStart) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_SECTION_RANGE_INVALID')
      const nextSectionStart = course.chapters
        .map((other: any) => other.contentScopeBindings[0])
        .filter((other: any) => other.outlineVersion?.id === binding.outlineVersion?.id && other.sectionVersion?.pageNumber > pageStart)
        .map((other: any) => other.sectionVersion.pageNumber as number)
        .sort((left: number, right: number) => left - right)[0]
      const bodyEnd = nextSectionStart ? nextSectionStart - 1 : pageEnd
      const body = Array.from({ length: bodyEnd - pageStart + 1 }, (_, index) => manifestPages.get(pageStart + index) || '')
        .filter(Boolean)
        .join('\n\n')
        .trim()
      if (!body) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_BODY_MISSING')
      const description = candidateBody(pageStart, bodyEnd, body)
      if (lesson.knowledgePoints.length > 1) {
        preserved.push({ lessonId: lesson.id, reason: 'multiple_knowledge_points' })
        continue
      }
      const point = lesson.knowledgePoints[0]
      if (point?.textbookReview) {
        preserved.push({ lessonId: lesson.id, reason: 'reviewed_point' })
        continue
      }
      if (point && point.name !== lesson.title && point.name !== '教材导学') {
        preserved.push({ lessonId: lesson.id, reason: 'named_point' })
        continue
      }
      if (point?.description === description) {
        reused += 1
        continue
      }
      if (point && point.description !== null && point.description !== '' && point.description !== '由教材目录生成的学习主题。') {
        preserved.push({ lessonId: lesson.id, reason: 'existing_body' })
        continue
      }
      let pointId = point?.id
      if (!point) {
        const createdPoint = await tx.knowledgePoint.create({ data: { chapterId: lesson.id, name: lesson.title, description, difficulty: 1, sortOrder: 0 }, select: { id: true } })
        pointId = createdPoint.id
        created += 1
      } else {
        const changed = await tx.knowledgePoint.updateMany({
          where: { id: point.id, chapterId: lesson.id, name: point.name, description: point.description, updatedAt: point.updatedAt, textbookReview: { is: null } },
          data: { description },
        })
        if (changed.count !== 1) {
          preserved.push({ lessonId: lesson.id, reason: 'concurrent_change' })
          continue
        }
        filled += 1
      }
      await tx.auditLog.create({ data: {
        userId: input.actorId, auditType: 'textbook_candidate_import', targetType: 'knowledge_point', targetId: pointId,
        action: 'grade7_upper_english_candidate_body', beforeValue: { description: point?.description ?? null },
        afterValue: { source: 'grade7-upper-english-review-candidate.v1', courseId: input.courseId, lessonId: lesson.id,
          documentVersionRef: input.documentVersionRef, sourceSha256: SOURCE_SHA256, manifestSha256: input.manifestSha256,
          generatedBodySha256: createHash('sha256').update(description).digest('hex'), pageStart, pageEnd: bodyEnd },
        ipAddress: 'server',
      } })
    }
    return { knowledgePoints: course.chapters.reduce((total: number, lesson: any) => total + Math.max(1, lesson.knowledgePoints.length), 0),
      created, filled, reused, preserved, bodyImportStatus: preserved.length ? 'needs_review' : 'candidate_prepared' }
  }, { isolationLevel: 'Serializable' })
}

async function main() {
  if (!process.argv.includes('--apply')) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_APPLY_REQUIRED')
  const sourcePath = resolve(argument('source') || '')
  const manifestPath = resolve(argument('manifest') || '')
  const [sourceStats, manifestStats] = await Promise.all([stat(sourcePath), stat(manifestPath)])
  if (!sourceStats.isFile() || !manifestStats.isFile()) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_INPUT_MISSING')
  if (await sha256(sourcePath) !== SOURCE_SHA256) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_SOURCE_HASH_MISMATCH')
  const manifestPages = pagesFromManifest(await readFile(manifestPath, 'utf8'))

  const incomingRoot = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
  if (!incomingRoot) throw new Error('DOCUMENT_VERSION_SOURCE_INCOMING_ROOT_REQUIRED')
  const importId = `grade7-upper-english-candidate-${Date.now()}`
  const copiedSourcePath = join(incomingRoot, `${importId}.pdf`)
  const copiedManifestPath = join(incomingRoot, `${importId}.json`)
  await Promise.all([copyFile(sourcePath, copiedSourcePath), copyFile(manifestPath, copiedManifestPath)])

  const [{ DatabaseModule }, { KnowledgeAdminModule }, { VerifiedTextbookImportService }, { CourseContentBindingService }, { Grade8MathCourseBootstrap }] = await Promise.all([
    import('../src/database/database.module'),
    import('../src/knowledge-admin/knowledge-admin.module'),
    import('../src/knowledge-admin/verified-textbook-import.service'),
    import('../src/courses-admin/course-content-binding.service'),
    import('../src/courses-admin/grade8-math-course-bootstrap'),
  ])
  @Module({ imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }), DatabaseModule, KnowledgeAdminModule] })
  class Grade7UpperEnglishCandidateModule {}
  const app = await NestFactory.createApplicationContext(Grade7UpperEnglishCandidateModule, { logger: ['error', 'warn'] })
  try {
    const prisma: any = app.get('PRISMA')
    const live = await prisma.knowledgeBase.findFirst({
      where: { name: LIVE_KNOWLEDGE_BASE_NAME, isActive: 1 },
      select: { id: true, gradeId: true, subjectId: true, textbookId: true, createdById: true },
    })
    if (!live?.gradeId || !live.subjectId || !live.textbookId || !live.createdById) throw new Error('GRADE7_UPPER_ENGLISH_LIVE_KNOWLEDGE_BASE_MISSING')
    let candidate = await prisma.knowledgeBase.findFirst({
      where: { name: CANDIDATE_KNOWLEDGE_BASE_NAME, isActive: 0 },
      select: { id: true, createdById: true },
    })
    if (!candidate) {
      candidate = await prisma.knowledgeBase.create({
        data: {
          name: CANDIDATE_KNOWLEDGE_BASE_NAME,
          description: '七年级上册英语原书识别候选，仅供管理员逐项对照教材复核，禁止学生端使用。',
          gradeId: live.gradeId,
          subjectId: live.subjectId,
          textbookId: live.textbookId,
          isActive: 0,
          createdById: live.createdById,
        },
        select: { id: true, createdById: true },
      })
    }

    const importer = app.get(VerifiedTextbookImportService)
    const imported = await importer.importCandidate({
      knowledgeBaseId: candidate.id,
      actorId: candidate.createdById,
      source: { path: copiedSourcePath, originalname: SOURCE_NAME, size: sourceStats.size } as Express.Multer.File,
      manifest: { path: copiedManifestPath, originalname: basename(manifestPath), size: manifestStats.size } as Express.Multer.File,
    })
    const document = await prisma.knowledgeDocument.findUnique({
      where: { id: imported.documentId },
      select: { currentReadyVersion: { select: { id: true, versionRef: true, status: true } } },
    })
    const version = document?.currentReadyVersion
    if (!version || version.status !== 'ready') throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_VERSION_NOT_READY')

    const bootstrap = new Grade8MathCourseBootstrap(prisma, new CourseContentBindingService(prisma))
    const courseReceipt = await bootstrap.run({
      knowledgeBaseId: candidate.id,
      actorId: candidate.createdById,
      documentVersionRefs: [version.versionRef],
      courseName: CANDIDATE_COURSE_NAME,
      courseStatus: 0,
    })
    if (courseReceipt.units !== EXPECTED_UNITS || courseReceipt.lessons !== EXPECTED_LESSONS || courseReceipt.status !== 'draft') throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_COURSE_SHAPE_INVALID')

    const bodies = await reconcileCandidateBodies(prisma, {
      courseId: courseReceipt.courseId,
      knowledgeBaseId: candidate.id,
      documentVersionId: version.id,
      documentVersionRef: version.versionRef,
      actorId: candidate.createdById,
      manifestSha256: await sha256(manifestPath),
    }, manifestPages)
    process.stdout.write(`${JSON.stringify({ action: 'grade7_upper_english_candidate_review_import', knowledgeBaseId: candidate.id, documentId: imported.documentId, documentVersionRef: version.versionRef, courseId: courseReceipt.courseId, units: courseReceipt.units, lessons: courseReceipt.lessons, ...bodies, courseStatus: 'draft', sourceSha256: SOURCE_SHA256 })}\n`)
  } finally {
    await unlink(copiedManifestPath).catch(() => undefined)
    await app.close()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE7_UPPER_ENGLISH_CANDIDATE_IMPORT_FAILED'}\n`)
    process.exitCode = 1
  })
}
