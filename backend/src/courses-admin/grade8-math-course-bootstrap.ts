import { createHash } from 'node:crypto'
import type { CourseContentBindingService } from './course-content-binding.service'

type RunInput = {
  knowledgeBaseId: number
  documentVersionRefs: string[]
  courseName: string
  actorId: number
  /** Candidate textbooks remain review-only and never become student courses. */
  courseStatus?: 0 | 1
  /** Only the locked Grade 9 reviewable importer may replace an active source binding. */
  replaceActiveBindings?: boolean
}

type BindingPlan = {
  lessonId: number
  documentVersionRef: string
  outlineVersionRef: string
  sectionVersionRef?: string
}

export function isSupplementaryTextbookOutline(outline: { sourceText?: string | null }) {
  return outline.sourceText?.includes('非课程单元') === true
}

/**
 * One controlled bootstrap for a whole-book textbook course. It creates
 * only navigation units/lessons; reviewed atomic knowledge points are a later
 * content-catalog concern and are never inferred from section titles here.
 */
export class Grade8MathCourseBootstrap {
  constructor(
    private readonly prisma: { $transaction: (callback: (tx: any) => Promise<any>) => Promise<any> },
    private readonly contentBindings: Pick<CourseContentBindingService, 'create' | 'list' | 'replace'>,
  ) {}

  async run(raw: RunInput) {
    const input = this.input(raw)
    const prepared = await this.prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock(hashtext($1))', `student-textbook-course-bootstrap:${input.knowledgeBaseId}:${input.courseName}`)
      const knowledgeBase = await tx.knowledgeBase.findUnique({
        where: { id: input.knowledgeBaseId },
        select: { id: true, gradeId: true, subjectId: true, textbookId: true, grade: { select: { name: true } }, subject: { select: { name: true } } },
      })
      if (!knowledgeBase?.gradeId || !knowledgeBase.subjectId || !knowledgeBase.textbookId) throw new Error('GRADE8_COURSE_KNOWLEDGE_BASE_INVALID')
      const versions = await tx.knowledgeDocumentVersion.findMany({
        where: { versionRef: { in: input.documentVersionRefs } },
        select: {
          id: true, versionRef: true, status: true, document: { select: { knowledgeBaseId: true } },
          outlines: {
            orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }],
            select: {
              id: true, outlineRef: true, chapterNo: true, chapterLabel: true, chapterTitle: true, sortOrder: true, sourceText: true,
              sections: { orderBy: [{ sortOrder: 'asc' }, { sectionNo: 'asc' }], select: { id: true, sectionRef: true, sectionNo: true, sectionTitle: true, sortOrder: true } },
            },
          },
        },
      })
      const byRef = new Map(versions.map((version: any) => [version.versionRef, version]))
      if (versions.length !== input.documentVersionRefs.length || input.documentVersionRefs.some(ref => {
        const version: any = byRef.get(ref)
        return !version || version.status !== 'ready' || version.document.knowledgeBaseId !== input.knowledgeBaseId
      })) throw new Error('GRADE8_COURSE_SOURCE_SET_INVALID')

      let course = await tx.course.findFirst({
        where: {
          name: input.courseName, templateType: 'whole_book', gradeId: knowledgeBase.gradeId, subjectId: knowledgeBase.subjectId,
          textbookId: knowledgeBase.textbookId, defaultKnowledgeBaseId: input.knowledgeBaseId, status: { not: 2 },
        },
      })
      if (!course) {
        course = await tx.course.create({
          data: {
            name: input.courseName, templateType: 'whole_book', gradeId: knowledgeBase.gradeId, subjectId: knowledgeBase.subjectId,
            textbookId: knowledgeBase.textbookId, defaultKnowledgeBaseId: input.knowledgeBaseId, status: input.courseStatus,
            description: `${knowledgeBase.grade?.name || ''}${knowledgeBase.subject?.name || ''}教材 RAG 学习课程；知识点目录待审核后单独接入。`,
          },
        })
      }
      const existing = await tx.chapter.findMany({ where: { courseId: course.id }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
      const plans: BindingPlan[] = []
      let unitOrder = 0
      for (const versionRef of input.documentVersionRefs) {
        const version: any = byRef.get(versionRef)
        for (const outline of version.outlines) {
          if (isSupplementaryTextbookOutline(outline)) continue
          const unitTitle = [outline.chapterLabel, outline.chapterTitle].filter(Boolean).join(' ')
          let unit = existing.find((row: any) => row.parentId === null && row.type === 'unit' && row.sortOrder === unitOrder)
          if (unit && unit.title !== unitTitle) throw new Error('GRADE8_COURSE_EXISTING_TREE_DRIFT')
          if (!unit) unit = await tx.chapter.create({ data: { courseId: course.id, title: unitTitle, type: 'unit', sortOrder: unitOrder } })
          const scopes = outline.sections.length > 0
            ? outline.sections.map((section: any) => ({ title: section.sectionTitle, sectionVersionRef: section.sectionRef }))
            : [{ title: unitTitle }]
          let lessonOrder = 0
          for (const scope of scopes) {
            let lesson = existing.find((row: any) => row.parentId === unit.id && row.type === 'lesson' && row.sortOrder === lessonOrder)
            if (lesson && lesson.title !== scope.title) throw new Error('GRADE8_COURSE_EXISTING_TREE_DRIFT')
            if (!lesson) lesson = await tx.chapter.create({ data: { courseId: course.id, parentId: unit.id, title: scope.title, type: 'lesson', sortOrder: lessonOrder, durationMinutes: 45 } })
            plans.push({ lessonId: lesson.id, documentVersionRef: version.versionRef, outlineVersionRef: outline.outlineRef, ...(scope.sectionVersionRef ? { sectionVersionRef: scope.sectionVersionRef } : {}) })
            lessonOrder += 1
          }
          unitOrder += 1
        }
      }
      return { courseId: course.id, units: unitOrder, plans }
    })

    for (const plan of prepared.plans) {
      const existing = await this.contentBindings.list(plan.lessonId)
      const activeBindings = existing.filter((binding: any) => binding.status === 'active')
      if (activeBindings.length > 1) throw new Error('GRADE8_COURSE_ACTIVE_BINDING_AMBIGUOUS')
      const active = activeBindings[0]
      if (active?.documentVersionRef === plan.documentVersionRef
        && active.outlineVersionRef === plan.outlineVersionRef
        && active.sectionVersionRef === plan.sectionVersionRef) continue
      const fingerprint = createHash('sha256').update(JSON.stringify(plan)).digest('hex')
      const command = {
        ...plan,
        idempotencyKey: `grade8-bootstrap:${fingerprint}`,
        context: { requestId: `grade8-bootstrap-${prepared.courseId}`, correlationId: `grade8-course-${prepared.courseId}` },
      }
      if (active && !input.replaceActiveBindings) throw new Error('GRADE8_COURSE_ACTIVE_BINDING_REPLACEMENT_REQUIRES_EXPLICIT_AUTHORIZATION')
      if (active) await this.contentBindings.replace(active.bindingRef, { ...command, reason: '教材原书版本更新' }, input.actorId)
      else await this.contentBindings.create(command, input.actorId)
    }
    await this.prisma.$transaction(async tx => {
      await tx.course.update({ where: { id: prepared.courseId }, data: { status: input.courseStatus } })
    })
    return { courseId: prepared.courseId, units: prepared.units, lessons: prepared.plans.length, bindings: prepared.plans.length, status: input.courseStatus === 1 ? 'published' as const : 'draft' as const }
  }

  private input(value: RunInput): RunInput {
    if (!Number.isSafeInteger(value.knowledgeBaseId) || value.knowledgeBaseId < 1 || !Number.isSafeInteger(value.actorId) || value.actorId < 1) throw new Error('GRADE8_COURSE_INPUT_INVALID')
    if (!Array.isArray(value.documentVersionRefs) || value.documentVersionRefs.length < 1 || value.documentVersionRefs.length > 2 || new Set(value.documentVersionRefs).size !== value.documentVersionRefs.length || value.documentVersionRefs.some(ref => !/^document-version:[1-9]\d*:[1-9]\d*$/.test(ref))) throw new Error('GRADE8_COURSE_INPUT_INVALID')
    if (typeof value.courseName !== 'string' || !value.courseName.trim() || value.courseName.trim().length > 200) throw new Error('GRADE8_COURSE_INPUT_INVALID')
    if (value.courseStatus !== undefined && value.courseStatus !== 0 && value.courseStatus !== 1) throw new Error('GRADE8_COURSE_INPUT_INVALID')
    if (value.replaceActiveBindings !== undefined && typeof value.replaceActiveBindings !== 'boolean') throw new Error('GRADE8_COURSE_INPUT_INVALID')
    return { ...value, courseName: value.courseName.trim(), courseStatus: value.courseStatus ?? 1 }
  }
}
