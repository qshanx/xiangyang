import 'dotenv/config'

import { Prisma, PrismaClient } from '@prisma/client'

const COURSE_NAME = '七年级上册英语鲁教版（五·四学制）'
const EXPECTED_LESSON_COUNT = 37

type PageContent = { pageNumber: number | null; sortOrder: number; content: string }
type BoundLesson = { id: number; title: string; section: { id: number; sectionRef: string; sectionTitle: string; pageNumber: number | null } }

export type ReconciledLesson = {
  lessonId: number
  title: string
  sectionVersionRef: string
  description: string
}

type ExistingKnowledgePoint = { id: number; name: string | null }

/**
 * The staged course creator may have supplied one provisional point for a
 * lesson before its bound textbook section was available. Preserve that row
 * (and any learner references to it) and replace only its catalogue fields.
 */
export function reconciledKnowledgePointName(point: ExistingKnowledgePoint, lessonTitle: string) {
  // Historical course imports used a lesson-level placeholder. Existing named
  // points are finer-grained teaching concepts and must keep that identity.
  return normalized(point.name || '') === normalized('教材导学') ? lessonTitle : point.name || lessonTitle
}

function normalized(value: string) {
  return value.replace(/\s+/g, '').replace(/[：:]/g, '').trim()
}

/**
 * Preserves the already-bound textbook source verbatim: each knowledge-point
 * body is the page range from its section start to the following section.
 */
export function buildReconciledLessons(lessons: BoundLesson[], contents: PageContent[]): ReconciledLesson[] {
  if (lessons.length !== EXPECTED_LESSON_COUNT) throw new Error('GRADE7_UPPER_ENGLISH_REVIEW_LESSON_COUNT_MISMATCH')
  const seenLessonIds = new Set<number>()
  const ordered = [...lessons].sort((left, right) => (left.section.pageNumber ?? -1) - (right.section.pageNumber ?? -1) || left.id - right.id)
  const pages = contents.filter(item => item.pageNumber !== null).sort((left, right) => left.pageNumber! - right.pageNumber! || left.sortOrder - right.sortOrder)
  if (!pages.length) throw new Error('GRADE7_UPPER_ENGLISH_REVIEW_SOURCE_BODY_MISSING')

  return ordered.map((lesson, index) => {
    if (seenLessonIds.has(lesson.id) || lesson.section.pageNumber === null || normalized(lesson.title) !== normalized(lesson.section.sectionTitle)) {
      throw new Error('GRADE7_UPPER_ENGLISH_REVIEW_SCOPE_MISMATCH')
    }
    seenLessonIds.add(lesson.id)
    const start = lesson.section.pageNumber
    const end = ordered[index + 1]?.section.pageNumber ?? Number.POSITIVE_INFINITY
    const description = pages
      .filter(page => page.pageNumber! >= start && page.pageNumber! < end)
      .map(page => page.content.trim())
      .filter(Boolean)
      .join('\n\n')
      .trim()
    if (!description) throw new Error('GRADE7_UPPER_ENGLISH_REVIEW_SOURCE_BODY_MISSING')
    return { lessonId: lesson.id, title: lesson.title, sectionVersionRef: lesson.section.sectionRef, description }
  })
}

function applying() {
  return process.argv.includes('--apply')
}

async function main() {
  if (!applying()) throw new Error('GRADE7_UPPER_ENGLISH_REVIEW_APPLY_REQUIRED')
  const prisma = new PrismaClient()
  try {
    const receipt = await prisma.$transaction(async tx => {
      const candidates = await tx.course.findMany({
        where: { name: COURSE_NAME, status: 1 },
        select: {
          id: true,
          chapters: {
            where: { type: 'lesson' },
            select: {
              id: true,
              title: true,
              knowledgePoints: { select: { id: true, name: true, description: true, sortOrder: true } },
              contentScopeBindings: {
                where: { status: 'active' },
                select: {
                  id: true,
                  sectionVersion: { select: { id: true, sectionRef: true, sectionTitle: true, pageNumber: true } },
                  documentVersion: {
                    select: {
                      id: true,
                      status: true,
                      document: {
                        select: {
                          currentReadyVersionId: true,
                          knowledgeBase: { select: { createdById: true } },
                        },
                      },
                      contents: { select: { pageNumber: true, sortOrder: true, content: true }, orderBy: { sortOrder: 'asc' } },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { id: 'asc' },
      })
      const eligible = candidates.filter(course => course.chapters.length === EXPECTED_LESSON_COUNT
        && course.chapters.every(lesson => lesson.contentScopeBindings.length === 1))
      if (eligible.length !== 1) throw new Error('GRADE7_UPPER_ENGLISH_REVIEW_COURSE_AMBIGUOUS')
      const course = eligible[0]
      const bindings = course.chapters.map(lesson => ({ lesson, binding: lesson.contentScopeBindings[0] }))
      const version = bindings[0]?.binding.documentVersion
      if (!version || version.status !== 'ready' || version.document.currentReadyVersionId !== version.id
        || bindings.some(({ binding }) => binding.documentVersion.id !== version.id || !binding.sectionVersion)) {
        throw new Error('GRADE7_UPPER_ENGLISH_REVIEW_VERSION_NOT_READY')
      }
      const lessons = buildReconciledLessons(
        bindings.map(({ lesson, binding }) => ({ id: lesson.id, title: lesson.title, section: binding.sectionVersion! })),
        version.contents,
      )
      const byLessonId = new Map(course.chapters.map(lesson => [lesson.id, lesson]))
      for (const [sortOrder, entry] of lessons.entries()) {
        const existing = byLessonId.get(entry.lessonId)!.knowledgePoints
        if (!existing.length) {
          const point = await tx.knowledgePoint.create({
            data: { chapterId: entry.lessonId, name: entry.title, description: entry.description, difficulty: 1, sortOrder },
            select: { id: true },
          })
          await tx.auditLog.create({ data: {
            userId: version.document.knowledgeBase.createdById,
            auditType: 'textbook_kp_reconciliation', targetType: 'knowledge_point', targetId: point.id,
            action: 'grade7_upper_english_source_body_bound', beforeValue: Prisma.JsonNull,
            afterValue: { afterValue: { lessonRef: `lesson:${entry.lessonId}`, sectionVersionRef: entry.sectionVersionRef, source: 'document-version-page-range.v1' }, context: { courseId: course.id } },
            ipAddress: 'server',
          } })
          continue
        }
        for (const point of existing) {
          await tx.knowledgePoint.update({
            where: { id: point.id },
            data: { name: reconciledKnowledgePointName(point, entry.title), description: entry.description },
          })
        }
      }
      const knowledgePoints = await tx.knowledgePoint.count({ where: { chapterId: { in: lessons.map(entry => entry.lessonId) } } })
      if (knowledgePoints < EXPECTED_LESSON_COUNT) throw new Error('GRADE7_UPPER_ENGLISH_REVIEW_KNOWLEDGE_POINT_COUNT_MISMATCH')
      return { action: 'grade7_upper_english_review_reconciliation', courseId: course.id, documentVersionId: version.id, lessons: lessons.length, knowledgePoints, sourceCharacters: lessons.reduce((total, entry) => total + entry.description.length, 0) }
    })
    process.stdout.write(`${JSON.stringify(receipt)}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE7_UPPER_ENGLISH_REVIEW_RECONCILIATION_FAILED'}\n`)
    process.exitCode = 1
  })
}
