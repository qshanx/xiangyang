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
  totalChunks: number
  currentReadyVersionId: number | null
  outlines: LegacyOutline[]
}

type LegacyKnowledgeBase = {
  id: number
  name?: string | null
  gradeId: number | null
  subjectId: number | null
  textbookId: number | null
  grade?: { name?: string | null } | null
  subject?: { name?: string | null } | null
  documents: LegacyDocument[]
}

type LessonPlan = {
  title: string
  sortOrder: number
  content: string
}

type UnitPlan = {
  title: string
  sortOrder: number
  lessons: LessonPlan[]
}

/**
 * Publishes a navigable course over an already parsed legacy textbook.  It
 * deliberately reads the existing RAG directory/chunks only: importing or
 * rewriting the original file is a separate, explicitly approved migration.
 */
export class Grade8MathLegacyRagCourseBootstrap {
  constructor(private readonly prisma: { $transaction: (callback: (tx: any) => Promise<any>) => Promise<any> }) {}

  async run(knowledgeBaseId: number, courseName: string) {
    if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1 || typeof courseName !== 'string' || !courseName.trim() || courseName.trim().length > 200) {
      throw new Error('GRADE8_LEGACY_RAG_COURSE_INPUT_INVALID')
    }

    return this.prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock(hashtext($1))', `grade8-legacy-rag-course:${knowledgeBaseId}`)
      const knowledgeBase = await tx.knowledgeBase.findUnique({
        where: { id: knowledgeBaseId },
        select: {
          id: true, name: true, gradeId: true, subjectId: true, textbookId: true,
          grade: { select: { name: true } }, subject: { select: { name: true } },
          documents: {
            select: {
              id: true, totalChunks: true, currentReadyVersionId: true,
              outlines: {
                orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }],
                select: {
                  chapterNo: true, chapterLabel: true, chapterTitle: true, sortOrder: true,
                  sections: { orderBy: [{ sortOrder: 'asc' }, { sectionNo: 'asc' }], select: { sectionNo: true, sectionTitle: true, sortOrder: true } },
                },
              },
            },
          },
        },
      }) as LegacyKnowledgeBase | null
      const source = studentTextbookLegacyRagSource(knowledgeBase)
      if (!knowledgeBase?.gradeId || !knowledgeBase.subjectId || !knowledgeBase.textbookId) throw new Error('GRADE8_LEGACY_RAG_COURSE_KNOWLEDGE_BASE_INVALID')
      const plans = legacyCoursePlans(source.outlines)

      let course = await tx.course.findFirst({
        where: {
          name: courseName.trim(), templateType: 'whole_book', gradeId: knowledgeBase.gradeId,
          subjectId: knowledgeBase.subjectId, textbookId: knowledgeBase.textbookId,
          defaultKnowledgeBaseId: knowledgeBase.id, status: { not: 2 },
        },
      })
      if (!course) {
        course = await tx.course.create({
          data: {
            name: courseName.trim(), templateType: 'whole_book', gradeId: knowledgeBase.gradeId,
            subjectId: knowledgeBase.subjectId, textbookId: knowledgeBase.textbookId,
            defaultKnowledgeBaseId: knowledgeBase.id, status: 0,
            description: `${knowledgeBase.grade?.name || ''}${knowledgeBase.subject?.name || ''}教材学习课程；目录与问答只读现有知识库 RAG 内容。`,
          },
        })
      }

      const existing = await tx.chapter.findMany({ where: { courseId: course.id }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
      this.assertExistingTree(existing, plans)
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

          const existingPoints = await tx.knowledgePoint.findMany({ where: { chapterId: lesson.id } })
          if (!existingPoints.length) {
            await tx.knowledgePoint.create({
              data: {
                chapterId: lesson.id,
                name: lessonPlan.title,
                description: '本课历史教材 RAG 的学习主题，用于定位学习轮次和可保存答题卡。',
                sortOrder: 0,
                difficulty: 1,
              },
            })
          }
        }
      }
      await tx.course.update({ where: { id: course.id }, data: { status: 1 } })
      return { courseId: course.id, sourceDocumentId: source.id, units: plans.length, lessons: plans.reduce((count, plan) => count + plan.lessons.length, 0), status: 'published' as const }
    })
  }

  private assertExistingTree(existing: any[], plans: UnitPlan[]) {
    const units = existing.filter(row => row.parentId === null)
    if (units.some(row => row.type !== 'unit') || units.length > plans.length) throw new Error('GRADE8_LEGACY_RAG_COURSE_EXISTING_TREE_DRIFT')
    for (const unit of units) {
      const plan = plans.find(candidate => candidate.sortOrder === unit.sortOrder)
      if (!plan || unit.title !== plan.title) throw new Error('GRADE8_LEGACY_RAG_COURSE_EXISTING_TREE_DRIFT')
      const lessons = existing.filter(row => row.parentId === unit.id)
      if (lessons.some(row => row.type !== 'lesson') || lessons.length > plan.lessons.length) throw new Error('GRADE8_LEGACY_RAG_COURSE_EXISTING_TREE_DRIFT')
      for (const lesson of lessons) {
        const lessonPlan = plan.lessons.find(candidate => candidate.sortOrder === lesson.sortOrder)
        if (!lessonPlan || lesson.title !== lessonPlan.title) throw new Error('GRADE8_LEGACY_RAG_COURSE_EXISTING_TREE_DRIFT')
      }
    }
  }
}

export function grade8MathLegacyRagSource(knowledgeBase: LegacyKnowledgeBase | null): LegacyDocument {
  if (knowledgeBase?.grade?.name !== '八年级' || knowledgeBase.subject?.name !== '数学' || !knowledgeBase.gradeId || !knowledgeBase.subjectId || !knowledgeBase.textbookId) {
    throw new Error('GRADE8_LEGACY_RAG_COURSE_KNOWLEDGE_BASE_INVALID')
  }
  try {
    return studentTextbookLegacyRagSource(knowledgeBase)
  } catch (error) {
    if ((error as Error).message === 'STUDENT_TEXTBOOK_COURSE_LEGACY_SOURCE_SET_INVALID') throw new Error('GRADE8_LEGACY_RAG_COURSE_SOURCE_SET_INVALID')
    throw error
  }
}

export function studentTextbookLegacyRagSource(knowledgeBase: LegacyKnowledgeBase | null): LegacyDocument {
  if (knowledgeBase?.grade?.name === '八年级' && knowledgeBase.subject?.name === '数学' && String(knowledgeBase.name || '').includes('八年级上册数学')) {
    throw new Error('STUDENT_TEXTBOOK_COURSE_REFERENCE_ONLY')
  }
  if (!['七年级', '八年级'].includes(String(knowledgeBase?.grade?.name)) || !['数学', '英语'].includes(String(knowledgeBase?.subject?.name)) || !knowledgeBase?.gradeId || !knowledgeBase.subjectId || !knowledgeBase.textbookId) {
    throw new Error('STUDENT_TEXTBOOK_COURSE_KNOWLEDGE_BASE_INVALID')
  }
  const sources = knowledgeBase.documents.filter(document => document.currentReadyVersionId === null && document.totalChunks > 0 && document.outlines.length > 0)
  if (sources.length !== 1) throw new Error('STUDENT_TEXTBOOK_COURSE_LEGACY_SOURCE_SET_INVALID')
  return sources[0]
}

function legacyCoursePlans(outlines: LegacyOutline[]): UnitPlan[] {
  const plans = outlines.map((outline, unitIndex) => {
    const title = [outline.chapterLabel, outline.chapterTitle].filter(Boolean).join(' ').trim()
    if (!title) throw new Error('GRADE8_LEGACY_RAG_COURSE_SOURCE_SET_INVALID')
    const lessons = outline.sections.length > 0
      ? outline.sections.map((section, lessonIndex) => legacyLessonPlan(section.sectionTitle.trim(), lessonIndex))
      : [legacyLessonPlan(title, 0)]
    if (lessons.some(lesson => !lesson.title)) throw new Error('GRADE8_LEGACY_RAG_COURSE_SOURCE_SET_INVALID')
    return { title, sortOrder: unitIndex, lessons }
  })
  if (!plans.length) throw new Error('GRADE8_LEGACY_RAG_COURSE_SOURCE_SET_INVALID')
  return plans
}

function legacyLessonPlan(title: string, sortOrder: number): LessonPlan {
  return {
    title,
    sortOrder,
    content: `本课学习主题：${title}。\n\n进入 AI 学习教练后，先完成课前小测，再进行苏格拉底式学习和课后答题卡测评。`,
  }
}
