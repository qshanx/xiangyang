import 'dotenv/config'

import { createHash } from 'node:crypto'
import { copyFile, readFile, stat, unlink } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { DatabaseModule } from '../src/database/database.module'
import { KnowledgeAdminModule } from '../src/knowledge-admin/knowledge-admin.module'
import { VerifiedTextbookImportService } from '../src/knowledge-admin/verified-textbook-import.service'
import { CourseContentBindingService } from '../src/courses-admin/course-content-binding.service'
import { Grade8MathCourseBootstrap } from '../src/courses-admin/grade8-math-course-bootstrap'

const SOURCE_SHA256 = 'a628409a0bccc66f03f99cc0020392215f721c4f295da248674a7a8ca699472e'
const SOURCE_NAME = '【教材】七年级上册英语鲁教版（五·四学制）.pdf'
const LIVE_KNOWLEDGE_BASE_NAME = '【教材】七年级上册英语鲁教版（五·四学制）'
const CANDIDATE_KNOWLEDGE_BASE_NAME = '【候选复核】七年级上册英语鲁教版（五·四学制）'
const CANDIDATE_COURSE_NAME = '【候选复核】七年级上册英语鲁教版（五·四学制）'
const EXPECTED_UNITS = 16
const EXPECTED_LESSONS = 37

@Module({ imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }), DatabaseModule, KnowledgeAdminModule] })
class Grade7UpperEnglishCandidateModule {}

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

    const course = await prisma.course.findFirst({
      where: { id: courseReceipt.courseId },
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
            knowledgePoints: { select: { id: true, name: true } },
          },
        },
      },
    })
    if (!course || course.chapters.length !== EXPECTED_LESSONS || course.chapters.some((lesson: any) => lesson.contentScopeBindings.length !== 1)) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_BINDING_INVALID')
    const sourceVersionId = course.chapters[0].contentScopeBindings[0].documentVersionId
    if (course.chapters.some((lesson: any) => lesson.contentScopeBindings[0].documentVersionId !== sourceVersionId)) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_MULTIPLE_SOURCES')
    let points = 0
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
      if (!lesson.knowledgePoints.length) {
        await prisma.knowledgePoint.create({ data: { chapterId: lesson.id, name: lesson.title, description, difficulty: 1, sortOrder: 0 } })
        points += 1
      } else {
        for (const point of lesson.knowledgePoints) {
          await prisma.knowledgePoint.update({ where: { id: point.id }, data: { description } })
          points += 1
        }
      }
    }
    const missingBody = await prisma.knowledgePoint.count({ where: { chapterId: { in: course.chapters.map((lesson: any) => lesson.id) }, OR: [{ description: null }, { description: '' }] } })
    if (missingBody !== 0) throw new Error('GRADE7_UPPER_ENGLISH_CANDIDATE_BODY_WRITE_FAILED')
    process.stdout.write(`${JSON.stringify({ action: 'grade7_upper_english_candidate_review_import', knowledgeBaseId: candidate.id, documentId: imported.documentId, documentVersionRef: version.versionRef, courseId: course.id, units: courseReceipt.units, lessons: courseReceipt.lessons, knowledgePoints: points, courseStatus: 'draft', sourceSha256: SOURCE_SHA256 })}\n`)
  } finally {
    await unlink(copiedManifestPath).catch(() => undefined)
    await app.close()
  }
}

main().catch(error => {
  process.stderr.write(`${error instanceof Error ? error.message : 'GRADE7_UPPER_ENGLISH_CANDIDATE_IMPORT_FAILED'}\n`)
  process.exitCode = 1
})
