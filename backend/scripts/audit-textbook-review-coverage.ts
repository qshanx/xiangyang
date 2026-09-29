type Scope = { gradeId: number | null; subjectId: number | null; textbookId: number | null }
type Binding = {
  id: number
  status: string
  sectionVersionId: number | null
  documentVersion: { id: number; status: string; document: {
    id: number; knowledgeBaseId: number; currentReadyVersionId: number | null; knowledgeBase: Scope
  } }
}
type Chapter = {
  id: number
  type: string
  knowledgePoints: Array<{ id: number; description: string | null }>
  contentScopeBindings: Binding[]
}
type Course = Scope & { id: number; defaultKnowledgeBaseId: number | null; chapters: Chapter[] }
type Document = { id: number; knowledgeBaseId: number; knowledgeBase: Scope; currentReadyVersion: {
  id: number; status: string; outlines: Array<{ id: number }>; sections: Array<{ id: number }>
} | null }

function sameScope(left: Scope, right: Scope): boolean {
  return left.gradeId === right.gradeId && left.subjectId === right.subjectId && left.textbookId === right.textbookId
}

export function projectTextbookReviewCoverage(courses: Course[], documents: Document[]) {
  function row(course: Course | null, scopedDocuments: Document[], documentScope?: Scope, knowledgeBaseId?: number) {
    const scope = course ?? documentScope!
    let knowledgePointCount = 0
    let nonemptyDescriptionCount = 0
    let lessonLevelCandidateCount = 0
    let ambiguousBindingCount = 0
    const descriptionLengths: Array<{ knowledgePointId: number; length: number }> = []
    for (const chapter of course?.chapters ?? []) {
      const activeBindings = chapter.contentScopeBindings.filter(binding => binding.status === 'active')
      if (chapter.type === 'lesson' && activeBindings.length > 1) ambiguousBindingCount++
      if (chapter.type === 'lesson' && activeBindings.length === 1) {
        const binding = activeBindings[0]
        const document = binding.documentVersion.document
        if (binding.sectionVersionId !== null && binding.documentVersion.status === 'ready'
          && course?.defaultKnowledgeBaseId !== null
          && document.knowledgeBaseId === course?.defaultKnowledgeBaseId
          && binding.documentVersion.id === document.currentReadyVersionId
          && sameScope(document.knowledgeBase, scope)) {
          lessonLevelCandidateCount++
        }
      }
      for (const point of chapter.knowledgePoints) {
        knowledgePointCount++
        const length = point.description?.trim().length ?? 0
        if (length) nonemptyDescriptionCount++
        descriptionLengths.push({ knowledgePointId: point.id, length })
      }
    }
    const readyDocuments = scopedDocuments.filter(document => document.currentReadyVersion?.status === 'ready')
    return {
      gradeId: scope.gradeId, subjectId: scope.subjectId, textbookId: scope.textbookId,
      courseId: course?.id ?? null,
      knowledgeBaseId: course?.defaultKnowledgeBaseId ?? knowledgeBaseId ?? null,
      readyDocumentCount: readyDocuments.length,
      readyOutlineCount: readyDocuments.reduce((sum, document) => sum + document.currentReadyVersion!.outlines.length, 0),
      readySectionCount: readyDocuments.reduce((sum, document) => sum + document.currentReadyVersion!.sections.length, 0),
      readyDocumentWithoutOutlineCount: readyDocuments.filter(document => !document.currentReadyVersion!.outlines.length).length,
      readyDocumentWithoutSectionCount: readyDocuments.filter(document => !document.currentReadyVersion!.sections.length).length,
      lessonCount: course?.chapters.filter(chapter => chapter.type === 'lesson').length ?? 0,
      knowledgePointCount, nonemptyDescriptionCount,
      emptyDescriptionCount: knowledgePointCount - nonemptyDescriptionCount,
      descriptionLengths: descriptionLengths.sort((left, right) => left.knowledgePointId - right.knowledgePointId),
      lessonLevelCandidateCount, ambiguousBindingCount,
      exactKnowledgePointSourceMapping: 'unavailable',
    }
  }
  const rows = courses.map(course => row(course, documents.filter(document => document.knowledgeBaseId === course.defaultKnowledgeBaseId
    && sameScope(document.knowledgeBase, course))))
  for (const document of documents) {
    if (!document.currentReadyVersion || document.currentReadyVersion.status !== 'ready') continue
    if (courses.some(course => course.defaultKnowledgeBaseId === document.knowledgeBaseId && sameScope(course, document.knowledgeBase))) continue
    if (rows.some(existing => existing.courseId === null && existing.knowledgeBaseId === document.knowledgeBaseId)) continue
    rows.push(row(null, documents.filter(candidate => candidate.knowledgeBaseId === document.knowledgeBaseId), document.knowledgeBase, document.knowledgeBaseId))
  }
  return rows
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
          id: true, gradeId: true, subjectId: true, textbookId: true, defaultKnowledgeBaseId: true,
          chapters: { select: {
            id: true, type: true,
            knowledgePoints: { select: { id: true, description: true } },
            contentScopeBindings: { where: { status: 'active' }, select: {
              id: true, status: true, sectionVersionId: true,
              documentVersion: { select: { id: true, status: true, document: {
                select: { id: true, knowledgeBaseId: true, currentReadyVersionId: true,
                  knowledgeBase: { select: { gradeId: true, subjectId: true, textbookId: true } } },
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
          id: true, knowledgeBaseId: true,
          knowledgeBase: { select: { gradeId: true, subjectId: true, textbookId: true } },
          currentReadyVersion: { select: { id: true, status: true,
            outlines: { select: { id: true } }, sections: { select: { id: true } },
          } },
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
