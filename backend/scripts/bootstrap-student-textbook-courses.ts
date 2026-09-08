import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { CourseContentBindingService } from '../src/courses-admin/course-content-binding.service'
import { StudentTextbookCourseBootstrapService } from '../src/courses-admin/grade8-math-course-bootstrap.service'

function applying() {
  return process.argv.includes('--apply')
}

function isReference(source: { name: string, grade: { name: string } | null, subject: { name: string } | null }) {
  return source.grade?.name === '八年级' && source.subject?.name === '数学' && source.name.includes('八年级上册数学')
}

async function main() {
  if (!applying()) throw new Error('STUDENT_TEXTBOOK_COURSE_APPLY_REQUIRED')
  const prisma = new PrismaClient()
  try {
    const actor = await prisma.user.findUnique({ where: { username: 'admin' }, select: { id: true } })
    if (!actor) throw new Error('STUDENT_TEXTBOOK_COURSE_ACTOR_NOT_FOUND')
    const sources = await prisma.knowledgeBase.findMany({
      where: { grade: { name: { in: ['七年级', '八年级'] } }, subject: { name: { in: ['数学', '英语'] } } },
      select: {
        id: true,
        name: true,
        grade: { select: { name: true } },
        subject: { select: { name: true } },
        documents: {
          select: {
            totalChunks: true,
            currentReadyVersionId: true,
            outlines: { select: { id: true }, take: 1 },
            currentReadyVersion: { select: { status: true, versionRef: true, outlines: { select: { id: true }, take: 1 } } },
          },
        },
      },
      orderBy: { id: 'asc' },
    })
    const bootstrap = new StudentTextbookCourseBootstrapService(prisma, new CourseContentBindingService(prisma))
    const results: Array<Record<string, unknown>> = []
    for (const source of sources) {
      if (isReference(source)) continue
      const eligible = source.documents.some(document => {
        const ready = document.currentReadyVersion
        return (ready?.status === 'ready' && !!ready.versionRef && ready.outlines.length > 0)
          || (document.currentReadyVersionId === null && document.totalChunks > 0 && document.outlines.length > 0)
      })
      if (!eligible) {
        results.push({ knowledgeBaseId: source.id, status: 'skipped_not_ready' })
        continue
      }
      const result = await bootstrap.run(source.id, `【教材】${source.name.replace(/^【教材】/, '')}`, actor.id)
      const [course, lessons] = await Promise.all([
        prisma.course.findUnique({ where: { id: result.courseId }, select: { status: true, defaultKnowledgeBaseId: true } }),
        prisma.chapter.count({ where: { courseId: result.courseId, type: 'lesson' } }),
      ])
      if (course?.status !== 1 || course.defaultKnowledgeBaseId !== source.id || lessons < 1) throw new Error('STUDENT_TEXTBOOK_COURSE_PUBLICATION_INVALID')
      results.push({ knowledgeBaseId: source.id, courseId: result.courseId, lessons, status: 'published' })
    }
    process.stdout.write(`${JSON.stringify({ action: 'student_textbook_course_bootstrap', results })}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'STUDENT_TEXTBOOK_COURSE_BOOTSTRAP_FAILED'}\n`)
    process.exitCode = 1
  })
}
