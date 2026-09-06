import type { TeacherAssignableScope } from '../public/v1'
import { TeacherAssignableContentInvalidStateError, type TeacherAssignableContentSource } from '../implementation/teacher-assignable-content-source'

export class PrismaTeacherAssignableContentSource implements TeacherAssignableContentSource {
  constructor(private readonly store: any, private readonly audit: (event: { event: string; count: number }) => void = value => console.warn(JSON.stringify(value))) {}

  async list(query: Parameters<TeacherAssignableContentSource['list']>[0]): Promise<TeacherAssignableScope[]> {
    const classId = this.id(query.classRef, 'class')
    if (!classId) throw new TeacherAssignableContentInvalidStateError()
    const projects = await this.store.projectCourse.findMany({
      where: { course: { status: 1 }, project: { status: 1, classes: { some: { classId, status: 1 } }, knowledgeBases: { some: { knowledgeBase: { isActive: 1 } } } } },
      select: { courseId: true, project: { select: { knowledgeBases: { where: { knowledgeBase: { isActive: 1 } }, select: { knowledgeBaseId: true } } } } },
    })
    let pairs = projects.flatMap((row: any) => row.project.knowledgeBases.map((kb: any) => ({ courseId: row.courseId, knowledgeBaseId: kb.knowledgeBaseId })))
    if (!pairs.length) {
      const classroom = await this.store.class.findFirst({ where: { id: classId, status: 1 }, select: { gradeId: true } })
      if (classroom?.gradeId) {
        const courses = await this.store.course.findMany({
          where: { status: 1, gradeId: classroom.gradeId, defaultKnowledgeBaseId: { not: null } },
          select: { id: true, defaultKnowledgeBaseId: true },
        })
        pairs = courses.map((course: any) => ({ courseId: course.id, knowledgeBaseId: course.defaultKnowledgeBaseId }))
      }
    }
    if (!pairs.length) return []
    const after = query.after ? { courseId: this.id(query.after.courseRef, 'course'), lessonId: this.id(query.after.lessonRef, 'lesson'), bindingRef: query.after.bindingRef } : undefined
    if (after && (!after.courseId || !after.lessonId || typeof after.bindingRef !== 'string')) throw new TeacherAssignableContentInvalidStateError()
    const text = query.normalizedQuery
    const search = text ? { OR: [
      { lesson: { course: { name: { contains: text, mode: 'insensitive' } } } }, { lesson: { title: { contains: text, mode: 'insensitive' } } },
      { lesson: { course: { subject: { name: { contains: text, mode: 'insensitive' } } } } }, { lesson: { course: { grade: { name: { contains: text, mode: 'insensitive' } } } } },
      { lesson: { course: { textbook: { name: { contains: text, mode: 'insensitive' } } } } }, { lesson: { knowledgePoints: { some: { name: { contains: text, mode: 'insensitive' } } } } },
      { documentVersion: { sourceFileNameSnapshot: { contains: text, mode: 'insensitive' } } }, { documentVersion: { document: { knowledgeBase: { name: { contains: text, mode: 'insensitive' } } } } },
      { outlineVersion: { chapterTitle: { contains: text, mode: 'insensitive' } } }, { sectionVersion: { sectionTitle: { contains: text, mode: 'insensitive' } } },
    ] } : {}
    const keyset = after ? { OR: [
      { lesson: { courseId: { gt: after.courseId } } },
      { lesson: { courseId: after.courseId, id: { gt: after.lessonId } } },
      { lesson: { courseId: after.courseId, id: after.lessonId }, bindingRef: { gt: after.bindingRef } },
    ] } : {}
    const rows = await this.store.courseContentScopeBinding.findMany({
      where: { status: 'active', documentVersion: { status: 'ready', document: { knowledgeBase: { isActive: 1 } } }, lesson: { type: 'lesson' }, OR: pairs.map(pair => ({ lesson: { courseId: pair.courseId }, documentVersion: { document: { knowledgeBaseId: pair.knowledgeBaseId } } })), AND: [search, keyset] },
      select: {
        bindingRef: true, stateVersion: true,
        lesson: { select: {
          id: true, title: true, type: true,
          course: { select: { id: true, name: true, subject: { select: { name: true } }, grade: { select: { name: true } }, textbook: { select: { name: true } } } },
          knowledgePoints: { select: { id: true, name: true, chapterId: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
        } },
        documentVersion: { select: {
          versionRef: true, generation: true, status: true, sourceFileNameSnapshot: true,
          document: { select: { id: true, knowledgeBase: { select: { id: true, name: true } } } },
        } },
        outlineVersion: { select: { outlineRef: true, chapterTitle: true } },
        sectionVersion: { select: { sectionRef: true, sectionTitle: true } },
      },
      orderBy: [{ lesson: { courseId: 'asc' } }, { lessonId: 'asc' }, { bindingRef: 'asc' }], take: query.limit + 1,
    })
    return rows.map((row: any) => this.item(row))
  }

  private item(row: any): TeacherAssignableScope {
    const lesson = row.lesson; const course = lesson?.course; const version = row.documentVersion; const document = version?.document
    if (!lesson || lesson.type !== 'lesson' || !course || !version || version.status !== 'ready' || !document || !document.knowledgeBase || !this.bindingRef(row.bindingRef) || !Number.isSafeInteger(row.stateVersion) || row.stateVersion < 1 || !Number.isSafeInteger(version.generation) || version.generation < 1 || !this.versionRef(version.versionRef) || !this.text(lesson.title) || !this.text(course.name) || !this.text(course.subject?.name) || !this.text(document.knowledgeBase.name) || !this.text(version.sourceFileNameSnapshot)) throw new TeacherAssignableContentInvalidStateError()
    const foreign = lesson.knowledgePoints.filter((point: any) => point.chapterId !== lesson.id)
    if (foreign.length) this.audit({ event: 'teacher_assignable_content_excluded_non_lesson_knowledge_points', count: foreign.length })
    return { bindingRef: row.bindingRef, bindingVersion: row.stateVersion, contentRef: `knowledge-base:${document.knowledgeBase.id}`, contentTitle: document.knowledgeBase.name, courseRef: `course:${course.id}`, courseTitle: course.name, lessonRef: `lesson:${lesson.id}`, lessonTitle: lesson.title, documentRef: `document:${document.id}`, documentVersionRef: version.versionRef, documentVersionGeneration: version.generation, documentTitle: version.sourceFileNameSnapshot, ...(row.outlineVersion ? { outlineVersionRef: row.outlineVersion.outlineRef, outlineTitle: row.outlineVersion.chapterTitle } : {}), ...(row.sectionVersion ? { sectionVersionRef: row.sectionVersion.sectionRef, sectionTitle: row.sectionVersion.sectionTitle } : {}), subject: course.subject.name, grade: course.grade?.name ?? null, textbook: course.textbook?.name ?? null, knowledgePoints: lesson.knowledgePoints.filter((point: any) => point.chapterId === lesson.id).map((point: any) => ({ knowledgePointRef: `knowledge-point:${point.id}`, displayName: point.name })) }
  }
  private id(ref: string, prefix: string) { const value = typeof ref === 'string' && ref.startsWith(`${prefix}:`) ? Number(ref.slice(prefix.length + 1)) : NaN; return Number.isSafeInteger(value) && value > 0 ? value : null }
  private bindingRef(value: unknown) { return typeof value === 'string' && /^course-content-binding:[0-9a-f-]{36}$/i.test(value) }
  private versionRef(value: unknown) { return typeof value === 'string' && /^document-version:[1-9]\d*:[1-9]\d*$/.test(value) }
  private text(value: unknown) { return typeof value === 'string' && !!value.trim() }
}
