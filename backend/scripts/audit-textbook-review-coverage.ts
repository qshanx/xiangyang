type Scope = { gradeId: number | null; subjectId: number | null; textbookId: number | null }
type Binding = {
  id: number
  status: string
  sectionVersionId: number | null
  documentVersion: { id: number; status: string; document: { id: number; knowledgeBase: Scope } }
}
type Chapter = {
  id: number
  type: string
  knowledgePoints: Array<{ id: number; description: string | null }>
  contentScopeBindings: Binding[]
}
type Course = Scope & { id: number; chapters: Chapter[] }
type Document = { id: number; knowledgeBase: Scope; currentReadyVersion: { id: number; status: string } | null }

function sameScope(left: Scope, right: Scope): boolean {
  return left.gradeId === right.gradeId && left.subjectId === right.subjectId && left.textbookId === right.textbookId
}

export function projectTextbookReviewCoverage(courses: Course[], documents: Document[]) {
  return courses.map(course => {
    let knowledgePointCount = 0
    let nonemptyDescriptionCount = 0
    let uniqueReadySectionBindingCount = 0
    let ambiguousBindingCount = 0
    for (const chapter of course.chapters) {
      const activeBindings = chapter.contentScopeBindings.filter(binding => binding.status === 'active')
      for (const point of chapter.knowledgePoints) {
        knowledgePointCount++
        if (point.description?.trim().length) nonemptyDescriptionCount++
        if (activeBindings.length > 1) ambiguousBindingCount++
        if (activeBindings.length === 1) {
          const binding = activeBindings[0]
          if (binding.sectionVersionId !== null && binding.documentVersion.status === 'ready'
            && sameScope(binding.documentVersion.document.knowledgeBase, course)) {
            uniqueReadySectionBindingCount++
          }
        }
      }
    }
    return {
      gradeId: course.gradeId,
      subjectId: course.subjectId,
      textbookId: course.textbookId,
      courseId: course.id,
      readyDocumentCount: new Set(documents.filter(document => sameScope(document.knowledgeBase, course)
        && document.currentReadyVersion?.status === 'ready').map(document => document.id)).size,
      lessonCount: course.chapters.filter(chapter => chapter.type === 'lesson').length,
      knowledgePointCount,
      nonemptyDescriptionCount,
      uniqueReadySectionBindingCount,
      ambiguousBindingCount,
    }
  })
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl || decodeURIComponent(new URL(databaseUrl).pathname).replace(/^\//, '') !== 'xiangyang_staging') {
    throw new Error('只允许使用 DATABASE_URL 指向 xiangyang_staging 执行盘点')
  }
  const { PrismaClient } = require('@prisma/client')
  const prisma = new PrismaClient()
  try {
    const result = await prisma.$transaction(async (tx: any) => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY')
      const courses = await tx.course.findMany({
        where: {
          grade: { code: { in: ['grade_7', 'grade_8'] } },
          subject: { code: { in: ['math', 'english'] } },
          textbookId: { not: null },
        },
        select: {
          id: true, gradeId: true, subjectId: true, textbookId: true,
          chapters: { select: {
            id: true, type: true,
            knowledgePoints: { select: { id: true, description: true } },
            contentScopeBindings: { where: { status: 'active' }, select: {
              id: true, status: true, sectionVersionId: true,
              documentVersion: { select: { id: true, status: true, document: {
                select: { id: true, knowledgeBase: { select: { gradeId: true, subjectId: true, textbookId: true } } },
              } } },
            } },
          } },
        },
        orderBy: { id: 'asc' },
      })
      const documents = await tx.knowledgeDocument.findMany({
        where: {
          knowledgeBase: {
            grade: { code: { in: ['grade_7', 'grade_8'] } },
            subject: { code: { in: ['math', 'english'] } },
            textbookId: { not: null },
          },
          currentReadyVersion: { status: 'ready' },
        },
        select: {
          id: true,
          knowledgeBase: { select: { gradeId: true, subjectId: true, textbookId: true } },
          currentReadyVersion: { select: { id: true, status: true } },
        },
      })
      return projectTextbookReviewCoverage(courses, documents)
    }, { isolationLevel: 'RepeatableRead' })
    for (const row of result) process.stdout.write(`${JSON.stringify(row)}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
