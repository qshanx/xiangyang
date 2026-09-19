type LegacySection = {
  sectionNo: string
  sectionTitle: string
  sortOrder: number
}

type LegacyOutline = {
  chapterNo: number
  chapterLabel: string
  chapterTitle: string
  sortOrder: number
  sections: LegacySection[]
}

type LegacyDocument = {
  id: number
  filePath: string
  fileHash: string
  totalChunks: number
  currentReadyVersionId: number | null
  outlines: LegacyOutline[]
}

type LegacyKnowledgeBase = {
  id: number
  name: string
  gradeId: number | null
  subjectId: number | null
  grade?: { name?: string | null } | null
  subject?: { name?: string | null } | null
  documents: LegacyDocument[]
}

type LessonPlan = { title: string; sortOrder: number; content: string }
type UnitPlan = { title: string; sortOrder: number; lessons: LessonPlan[] }
type BootstrapOptions = { allowUnstructuredFallback?: boolean; sourceFileHash?: string; sourceDocumentId?: number }

/**
 * Builds a student course from an already accepted textbook RAG source.
 * It deliberately does not infer missing headings.  An explicitly permitted
 * fallback exposes the RAG as 教材导学 rather than inventing a directory.
 */
export class StagedTextbookCourseBootstrap {
  constructor(private readonly prisma: { $transaction: (callback: (tx: any) => Promise<any>) => Promise<any> }) {}

  async run(knowledgeBaseId: number, courseName: string, sortOrder: number, sourcePathPrefix: string, options: BootstrapOptions = {}) {
    if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1 || !Number.isSafeInteger(sortOrder)
      || typeof courseName !== 'string' || !courseName.trim() || courseName.trim().length > 200
      || typeof sourcePathPrefix !== 'string' || !sourcePathPrefix.startsWith('/')) {
      throw new Error('STAGED_TEXTBOOK_COURSE_INPUT_INVALID')
    }

    return this.prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock(hashtext($1))', `staged-textbook-course:${knowledgeBaseId}`)
      const knowledgeBase = await tx.knowledgeBase.findUnique({
        where: { id: knowledgeBaseId },
        select: {
          id: true, name: true, gradeId: true, subjectId: true,
          grade: { select: { name: true } }, subject: { select: { name: true } },
          documents: {
            select: {
              id: true, filePath: true, fileHash: true, totalChunks: true, currentReadyVersionId: true,
              outlines: {
                orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }],
                select: {
                  chapterNo: true, chapterLabel: true, chapterTitle: true, sortOrder: true,
                  sections: {
                    orderBy: [{ sortOrder: 'asc' }, { sectionNo: 'asc' }],
                    select: { sectionNo: true, sectionTitle: true, sortOrder: true },
                  },
                },
              },
            },
          },
        },
      }) as LegacyKnowledgeBase | null
      const source = stagedTextbookLegacySource(knowledgeBase, sourcePathPrefix, options)
      const plans = stagedTextbookCoursePlans(source.outlines, options)
      await tx.knowledgeBase.update({ where: { id: knowledgeBaseId }, data: { isActive: 1, status: 1 } })

      let course = await tx.course.findFirst({
        where: { defaultKnowledgeBaseId: knowledgeBaseId, status: { not: 2 } },
      })
      if (!course) {
        course = await tx.course.create({
          data: {
            name: courseName.trim(), templateType: 'whole_book', gradeId: knowledgeBase!.gradeId!, subjectId: knowledgeBase!.subjectId!,
            defaultKnowledgeBaseId: knowledgeBaseId, status: 0, sortOrder,
            description: `${knowledgeBase!.grade?.name || ''}${knowledgeBase!.subject?.name || ''}教材学习课程；单元与课时仅来自已验收的教材目录。`,
          },
        })
      } else if (course.name !== courseName.trim()) {
        course = await tx.course.update({ where: { id: course.id }, data: { name: courseName.trim(), sortOrder } })
      }

      const existing = await tx.chapter.findMany({ where: { courseId: course.id }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
      if (!options.allowUnstructuredFallback || source.outlines.length > 0) assertExistingTree(existing, plans)
      for (const plan of plans) {
        let unit = existing.find((row: any) => row.parentId === null && row.type === 'unit' && row.sortOrder === plan.sortOrder)
        if (!unit) unit = await tx.chapter.create({ data: { courseId: course.id, title: plan.title, type: 'unit', sortOrder: plan.sortOrder } })
        for (const lessonPlan of plan.lessons) {
          let lesson = existing.find((row: any) => row.parentId === unit.id && row.type === 'lesson' && row.sortOrder === lessonPlan.sortOrder)
          if (!lesson) lesson = await tx.chapter.create({
            data: { courseId: course.id, parentId: unit.id, title: lessonPlan.title, type: 'lesson', sortOrder: lessonPlan.sortOrder, durationMinutes: 45, content: lessonPlan.content },
          })
          else if (!String(lesson.content ?? '').trim()) {
            lesson = await tx.chapter.update({ where: { id: lesson.id }, data: { content: lessonPlan.content } })
          }
          const points = await tx.knowledgePoint.findMany({ where: { chapterId: lesson.id } })
          if (!points.length) await tx.knowledgePoint.create({
            data: { chapterId: lesson.id, name: lessonPlan.title, description: '由教材目录生成的学习主题。', sortOrder: 0, difficulty: 1 },
          })
        }
      }
      await tx.course.update({ where: { id: course.id }, data: { status: 1, sortOrder } })
      return { courseId: course.id, sourceDocumentId: source.id, units: plans.length, lessons: plans.reduce((total, plan) => total + plan.lessons.length, 0), status: 'published' as const }
    })
  }
}

export function stagedTextbookLegacySource(knowledgeBase: LegacyKnowledgeBase | null, sourcePathPrefix: string, options: BootstrapOptions = {}): LegacyDocument {
  if (!knowledgeBase?.gradeId || !knowledgeBase.subjectId) {
    throw new Error('STAGED_TEXTBOOK_COURSE_KNOWLEDGE_BASE_INVALID')
  }
  const prefix = sourcePathPrefix.endsWith('/') ? sourcePathPrefix : `${sourcePathPrefix}/`
  const sources = knowledgeBase.documents.filter(document => (options.sourceDocumentId
    ? document.id === options.sourceDocumentId
    : options.sourceFileHash
      ? document.fileHash === options.sourceFileHash
    : document.filePath.startsWith(prefix))
    && document.totalChunks > 0
    && (document.outlines.length > 0 || options.allowUnstructuredFallback))
  if (sources.length !== 1) throw new Error('STAGED_TEXTBOOK_COURSE_SOURCE_SET_INVALID')
  return sources[0]
}

export function stagedTextbookCoursePlans(outlines: LegacyOutline[], options: BootstrapOptions = {}): UnitPlan[] {
  if (!outlines.length && options.allowUnstructuredFallback) return unstructuredFallbackPlan()
  const hasMalformedTitle = outlines.some(outline => ![outline.chapterLabel, outline.chapterTitle].filter(Boolean).join(' ').trim()
    || outline.sections.some(section => !section.sectionTitle.trim()))
  if (hasMalformedTitle) {
    if (options.allowUnstructuredFallback) return unstructuredFallbackPlan()
    throw new Error('STAGED_TEXTBOOK_COURSE_SOURCE_SET_INVALID')
  }
  const plans = outlines.map((outline, unitIndex) => {
    const title = [outline.chapterLabel, outline.chapterTitle].filter(Boolean).join(' ').trim()
    const lessons = outline.sections.length > 0
      ? outline.sections.map((section, lessonIndex) => lessonPlan(section.sectionTitle.trim(), lessonIndex))
      : [lessonPlan(title, 0)]
    return { title, sortOrder: unitIndex, lessons }
  })
  if (!plans.length) {
    if (options.allowUnstructuredFallback) return unstructuredFallbackPlan()
    throw new Error('STAGED_TEXTBOOK_COURSE_SOURCE_SET_INVALID')
  }
  return plans
}

function unstructuredFallbackPlan(): UnitPlan[] {
  return [{
    title: '教材知识库',
    sortOrder: 0,
    lessons: [{
      title: '教材导学',
      sortOrder: 0,
      content: '本课程已接入教材知识库，可直接向 AI 学习教练提问教材内容。章节目录正在整理中，暂不以此入口展示未校验的章节名称。',
    }],
  }]
}

function lessonPlan(title: string, sortOrder: number): LessonPlan {
  return {
    title,
    sortOrder,
    content: `本课学习主题：${title}。\n\n进入 AI 学习教练后，可基于对应教材内容开始学习。`,
  }
}

function assertExistingTree(existing: any[], plans: UnitPlan[]) {
  const units = existing.filter(row => row.parentId === null)
  if (units.some(row => row.type !== 'unit') || units.length > plans.length) throw new Error('STAGED_TEXTBOOK_COURSE_EXISTING_TREE_DRIFT')
  for (const unit of units) {
    const plan = plans.find(candidate => candidate.sortOrder === unit.sortOrder)
    if (!plan || unit.title !== plan.title) throw new Error('STAGED_TEXTBOOK_COURSE_EXISTING_TREE_DRIFT')
    const lessons = existing.filter(row => row.parentId === unit.id)
    if (lessons.some(row => row.type !== 'lesson') || lessons.length > plan.lessons.length) throw new Error('STAGED_TEXTBOOK_COURSE_EXISTING_TREE_DRIFT')
    for (const lesson of lessons) {
      const lessonPlan = plan.lessons.find(candidate => candidate.sortOrder === lesson.sortOrder)
      if (!lessonPlan || lesson.title !== lessonPlan.title) throw new Error('STAGED_TEXTBOOK_COURSE_EXISTING_TREE_DRIFT')
    }
  }
}
