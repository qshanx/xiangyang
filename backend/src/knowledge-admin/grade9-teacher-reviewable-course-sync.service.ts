import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import { CourseContentBindingService } from '../courses-admin/course-content-binding.service'
import { Grade8MathCourseBootstrap } from '../courses-admin/grade8-math-course-bootstrap'
import { grade9MathSourceBody } from './grade9-math-structured-manifest'

export type Grade9TeacherReviewableSource = {
  sha256: string
  grade: 9
  subject: 'math' | 'english'
  volume: 'upper' | 'all-in-one'
}

type Profile = {
  knowledgeBaseId: number
  knowledgeBaseName: string
  courseId: number
  courseName: string
  sourceHash: string
  subjectCode: 'math' | 'english'
  units: number
  lessons: number
  outlineHash: string
}

const profiles: Profile[] = [
  { subjectCode: 'math', knowledgeBaseId: 70, knowledgeBaseName: '【教材】九年级上册数学鲁教版（五·四学制）', courseId: 78, courseName: '九年级上册数学鲁教版（五·四学制）', sourceHash: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', units: 5, lessons: 30, outlineHash: 'e240500acff881eadbb263379b52d44b6c55ec142a602aa93a575aa142befdcf' },
  { subjectCode: 'english', knowledgeBaseId: 73, knowledgeBaseName: '鲁教版 英语 九年级全一册高清电子课本', courseId: 81, courseName: '九年级全一册英语鲁教版（五·四学制）', sourceHash: '383051f1fbed0db9898105940cb335b46c0b3fe2261ab1b874e39725aed73c81', units: 20, lessons: 20, outlineHash: 'aa0769e3953e4dd1298ac29aa23a0299b5d66356915cf129f1650afb9ddb6956' },
]

const sourceAnchorMarker = '<!-- textbook-source-anchor -->'
const placeholderPointName = '教材导学'
const placeholderPointDescription = '由教材目录生成的学习主题。'
const placeholderLessonContent = '本课程已接入教材知识库，可直接向 AI 学习教练提问教材内容。章节目录正在整理中，暂不以此入口展示未校验的章节名称。'

function anchorDescription(page: number | null | undefined, versionRef: string, title: string) {
  return `${sourceAnchorMarker}\n教材正文已接入 AI 教练；知识点细化待教师复核。\n原书物理页：${page ?? '待确认'}\n来源版本：${versionRef}\n对应栏目：${title}`
}

function isSourceAnchor(point: { name: string; description?: string | null }, name: string, title: string, page?: number | null, versionRef?: string) {
  const recordedVersion = versionRef || point.description?.match(/\n来源版本：(document-version:[1-9]\d*:[1-9]\d*)\n/)?.[1]
  return !!recordedVersion && point.name === name && point.description === anchorDescription(page, recordedVersion, title)
}

function isPlaceholder(chapters: Array<any>) {
  const units = chapters.filter(chapter => chapter.type === 'unit' && chapter.parentId === null)
  const lessons = chapters.filter(chapter => chapter.type === 'lesson')
  const point = lessons[0]?.knowledgePoints?.[0]
  return chapters.length === 2 && units.length === 1 && lessons.length === 1
    && units[0].title === '教材知识库' && lessons[0].title === '教材导学'
    && units[0].sortOrder === 0 && lessons[0].sortOrder === 0 && lessons[0].parentId === units[0].id
    && chapters.every(chapter => chapter.contentScopeBindings.length === 0)
    && units[0].content == null && units[0].lessonContent == null
    && lessons[0].content === placeholderLessonContent && lessons[0].lessonContent == null
    && units[0].knowledgePoints.length === 0 && lessons[0].knowledgePoints.length === 1
    && point?.name === placeholderPointName && point.description === placeholderPointDescription
    && point.questions.length === 0 && !point.textbookReview && point.children.length === 0
}

export function grade9TeacherReviewableProfile(source: Grade9TeacherReviewableSource): Profile | null {
  return profiles.find(profile => source.grade === 9 && profile.sourceHash === source.sha256
    && ((source.subject === 'math' && source.volume === 'upper' && profile.courseId === 78)
      || (source.subject === 'english' && source.volume === 'all-in-one' && profile.courseId === 81))) || null
}

@Injectable()
export class Grade9TeacherReviewableCourseSyncService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly contentBindings: CourseContentBindingService,
  ) {}

  async assertTarget(knowledgeBaseId: number, source: Grade9TeacherReviewableSource) {
    const profile = grade9TeacherReviewableProfile(source)
    if (!profile || knowledgeBaseId !== profile.knowledgeBaseId) throw new BadRequestException('待复核教材仅允许导入已确认的九上数学或九年级全一册英语原书')
    const knowledgeBase = await (this.prisma as any).knowledgeBase.findUnique({
      where: { id: knowledgeBaseId }, select: { id: true, name: true, isActive: true, grade: { select: { code: true } }, subject: { select: { code: true } } },
    })
    if (!knowledgeBase || knowledgeBase.name !== profile.knowledgeBaseName || knowledgeBase.isActive !== 1 || knowledgeBase.grade?.code !== 'grade_9' || knowledgeBase.subject?.code !== profile.subjectCode) {
      throw new ConflictException('待复核教材目标知识库身份不匹配或未启用')
    }
    return profile
  }

  /**
   * Runs before document promotion so an unsafe course tree is rejected
   * before it can make a new textbook version current.
   */
  async preflight(knowledgeBaseId: number, source: Grade9TeacherReviewableSource, outlines: Array<{ chapterLabel: string; chapterTitle: string; pageStart?: number | null; pageEnd?: number | null; sections: Array<{ sectionTitle: string; pageNumber?: number | null }> }>) {
    const profile = await this.assertTarget(knowledgeBaseId, source)
    const outlineHash = createHash('sha256').update(JSON.stringify(outlines.map(outline => ({ chapterLabel: outline.chapterLabel, chapterTitle: outline.chapterTitle, pageStart: outline.pageStart ?? null, pageEnd: outline.pageEnd ?? null, sections: outline.sections.map(section => ({ sectionTitle: section.sectionTitle, pageNumber: section.pageNumber ?? null })) })))).digest('hex')
    const expectedTitles = outlines.flatMap(outline => outline.sections.map(section => section.sectionTitle))
    if (outlineHash !== profile.outlineHash || outlines.length !== profile.units || expectedTitles.length !== profile.lessons
      || outlines.some(outline => ![outline.chapterLabel, outline.chapterTitle].filter(Boolean).join(' ').trim())
      || expectedTitles.some(title => !title)) throw new ConflictException('待复核教材原书目录不符合课程范围')
    const course = await (this.prisma as any).course.findUnique({
      where: { id: profile.courseId },
      select: { defaultKnowledgeBaseId: true, templateType: true, grade: { select: { code: true } }, subject: { select: { code: true } }, chapters: {
        select: { id: true, type: true, parentId: true, sortOrder: true, title: true, content: true, lessonContent: true, contentScopeBindings: { where: { status: 'active' }, select: { id: true, documentVersionId: true, documentVersion: { select: { versionRef: true, status: true, sourceFileHash: true, document: { select: { knowledgeBaseId: true } } } }, outlineVersion: { select: { chapterNo: true, chapterLabel: true, chapterTitle: true, pageStart: true, pageEnd: true, sortOrder: true } }, sectionVersion: { select: { sectionNo: true, sectionTitle: true, pageNumber: true, sortOrder: true } } } }, knowledgePoints: { select: { id: true, name: true, description: true, questions: { select: { questionId: true } }, textbookReview: { select: { knowledgePointId: true } }, children: { select: { id: true } } } } },
      } },
    })
    if (!course || course.defaultKnowledgeBaseId !== profile.knowledgeBaseId || course.templateType !== 'whole_book' || course.grade?.code !== 'grade_9' || course.subject?.code !== profile.subjectCode) throw new ConflictException('待复核教材课程身份不匹配')
    const units = course.chapters.filter((chapter: any) => chapter.type === 'unit' && chapter.parentId === null)
    const lessons = course.chapters.filter((chapter: any) => chapter.type === 'lesson')
    if (isPlaceholder(course.chapters)) return profile
    if (units.length !== profile.units || lessons.length !== profile.lessons || course.chapters.length !== profile.units + profile.lessons) throw new ConflictException('待复核教材课程目录不符合原书范围')
    const orderedUnits = [...units].sort((left: any, right: any) => left.sortOrder - right.sortOrder || left.id - right.id)
    for (const [unitIndex, outline] of outlines.entries()) {
      const unit = orderedUnits[unitIndex]
      const expectedUnitTitle = [outline.chapterLabel, outline.chapterTitle].filter(Boolean).join(' ')
      const unitLessons = lessons.filter((lesson: any) => lesson.parentId === unit.id).sort((left: any, right: any) => left.sortOrder - right.sortOrder || left.id - right.id)
      if (unit.title !== expectedUnitTitle || unit.sortOrder !== unitIndex || unit.knowledgePoints.length || unit.contentScopeBindings.length || unitLessons.length !== outline.sections.length
        || unitLessons.some((lesson: any, index: number) => lesson.title !== outline.sections[index]?.sectionTitle || lesson.sortOrder !== index)) {
        throw new ConflictException('待复核教材课程目录标题或层级与原书不匹配')
      }
      for (const [index, lesson] of unitLessons.entries()) {
        const section = outline.sections[index]
        const name = profile.courseId === 81 ? `${expectedUnitTitle}｜教材内容待复核` : section.sectionTitle
        const binding = lesson.contentScopeBindings[0]
        if (binding && (binding.documentVersion.status !== 'ready' || binding.documentVersion.sourceFileHash !== profile.sourceHash
          || binding.documentVersion.document.knowledgeBaseId !== profile.knowledgeBaseId
          || binding.outlineVersion?.chapterLabel !== outline.chapterLabel || binding.outlineVersion?.chapterTitle !== outline.chapterTitle
          || binding.outlineVersion?.pageStart !== outline.pageStart || binding.outlineVersion?.pageEnd !== outline.pageEnd || binding.outlineVersion?.sortOrder !== unitIndex
          || binding.sectionVersion?.sectionTitle !== section.sectionTitle || binding.sectionVersion?.pageNumber !== section.pageNumber || binding.sectionVersion?.sortOrder !== index)) {
          throw new ConflictException('待复核教材现有绑定原书或小节范围不匹配')
        }
        const sourceBody = binding && profile.subjectCode === 'math' && lesson.knowledgePoints.some((point: any) => !isSourceAnchor(point, name, section.sectionTitle, section.pageNumber, binding.documentVersion.versionRef)) ? await this.sourceBody(this.prisma, binding.documentVersionId, binding.outlineVersion.chapterNo, binding.sectionVersion.sectionNo) : null
        if (lesson.contentScopeBindings.length > 1 || lesson.knowledgePoints.length > 1 || lesson.knowledgePoints.some((point: any) => point.questions.length || point.textbookReview || point.children.length
          || !binding || !(isSourceAnchor(point, name, section.sectionTitle, section.pageNumber, binding.documentVersion.versionRef)
            || (sourceBody && point.name === name && point.description === sourceBody)))) {
          throw new ConflictException('待复核教材课程存在不可替换的绑定或知识点')
        }
      }
    }
    return profile
  }

  async sync(input: { knowledgeBaseId: number; actorId: number; source: Grade9TeacherReviewableSource; versionRef: string }) {
    return (this.prisma as any).$transaction(async (tx: any) => {
      // This entry point replays a ready receipt. Promotion calls
      // syncInTransaction before changing the root pointer instead.
      const version = await tx.knowledgeDocumentVersion.findUnique({
        where: { versionRef: input.versionRef }, select: { id: true, documentId: true },
      })
      if (!version) throw new ConflictException('待复核教材回执版本不是当前 ready 版本')
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock($1)', version.documentId)
      await tx.$executeRawUnsafe('SELECT "id" FROM rag."knowledge_documents" WHERE "id" = $1 FOR UPDATE', version.documentId)
      const root = await tx.knowledgeDocument.findUnique({ where: { id: version.documentId }, select: { currentReadyVersionId: true } })
      if (!root || root.currentReadyVersionId !== version.id) throw new ConflictException('待复核教材回执版本不是当前 ready 版本')
      return this.syncInTransaction(tx, input)
    }, { isolationLevel: 'Serializable', timeout: 60_000 })
  }

  async syncInTransaction(tx: PrismaClient, input: { knowledgeBaseId: number; actorId: number; source: Grade9TeacherReviewableSource; versionRef: string }) {
    const scoped = new Proxy(tx as any, { get(target, property) { return property === '$transaction' ? async (work: any) => work(target) : target[property] } })
    const service = new Grade9TeacherReviewableCourseSyncService(scoped, new CourseContentBindingService(scoped))
    return service.syncWithinTransaction(input)
  }

  private async syncWithinTransaction(input: { knowledgeBaseId: number; actorId: number; source: Grade9TeacherReviewableSource; versionRef: string }) {
    const profile = await this.assertTarget(input.knowledgeBaseId, input.source)
    const version = await (this.prisma as any).knowledgeDocumentVersion.findUnique({
      where: { versionRef: input.versionRef },
      select: { status: true, sourceFileHash: true, document: { select: { knowledgeBaseId: true } }, outlines: { orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }], select: { chapterLabel: true, chapterTitle: true, pageStart: true, pageEnd: true, sections: { orderBy: [{ sortOrder: 'asc' }, { sectionNo: 'asc' }], select: { sectionTitle: true, pageNumber: true } } } } },
    })
    if (!version || version.status !== 'ready' || version.sourceFileHash !== profile.sourceHash || version.document.knowledgeBaseId !== profile.knowledgeBaseId) throw new ConflictException('待复核教材版本原书身份不匹配')
    await this.preflight(profile.knowledgeBaseId, input.source, version?.outlines || [])
    // Snapshot only descriptions accepted against the old immutable binding.
    // Bootstrap can then replace bindings without weakening edit protection.
    const previousPoints = await (this.prisma as any).knowledgePoint.findMany({ where: { chapter: { courseId: profile.courseId } }, select: { id: true, description: true } })
    const replaceableDescriptions = new Map<number, string | null>(previousPoints.map((point: any) => [point.id, point.description]))
    await (this.prisma as any).$transaction(async (tx: any) => {
      const course = await tx.course.findUnique({
        where: { id: profile.courseId },
        include: { grade: { select: { code: true } }, subject: { select: { code: true } }, chapters: { include: { knowledgePoints: { include: { questions: true, textbookReview: true, children: true } }, contentScopeBindings: true } } },
      })
      if (!course || course.defaultKnowledgeBaseId !== profile.knowledgeBaseId || course.templateType !== 'whole_book' || course.grade?.code !== 'grade_9' || course.subject?.code !== profile.subjectCode) {
        throw new ConflictException('待复核教材课程身份不匹配')
      }
      const unit = course.chapters.find((chapter: any) => chapter.type === 'unit' && chapter.parentId === null)
      const lesson = course.chapters.find((chapter: any) => chapter.type === 'lesson')
      const point = lesson?.knowledgePoints[0]
      if (isPlaceholder(course.chapters)) {
        await tx.knowledgePoint.delete({ where: { id: point.id } })
        await tx.chapter.delete({ where: { id: lesson.id } })
        await tx.chapter.delete({ where: { id: unit.id } })
      }
      await tx.knowledgeBase.update({ where: { id: profile.knowledgeBaseId }, data: {
        textbookId: 2, parseStatus: 2, embeddingStatus: 2,
        description: `${profile.courseName}原书已接入教材与 AI 教练；内容和知识点仍待教师复核。`,
      } })
      await tx.course.update({ where: { id: profile.courseId }, data: {
        name: profile.courseName, textbookId: 2, status: 1,
        description: `${profile.courseName}教材与 AI 教练课程；每节原书来源可打开，知识点细化待教师复核。`,
      } })
    }, { isolationLevel: 'Serializable' })

    const receipt = await new Grade8MathCourseBootstrap(this.prisma as any, this.contentBindings).run({
      knowledgeBaseId: profile.knowledgeBaseId, documentVersionRefs: [input.versionRef], courseName: profile.courseName, actorId: input.actorId, courseStatus: 1, replaceActiveBindings: true,
    })
    if (receipt.courseId !== profile.courseId || receipt.units !== profile.units || receipt.lessons !== profile.lessons || receipt.bindings !== profile.lessons) {
      throw new ConflictException('待复核教材课程目录或绑定数量不符合原书范围')
    }
    const anchors = await this.syncAnchors(profile, input, replaceableDescriptions)
    return { ...receipt, knowledgePoints: anchors }
  }

  private async sourceBody(tx: any, documentVersionId: number, chapterNo: number, sectionNo: string): Promise<string | null> {
    if (!Number.isSafeInteger(chapterNo) || typeof sectionNo !== 'string') return null
    const content = await tx.documentVersionContent.findFirst({
      where: { documentVersionId, AND: [
        { metadata: { path: ['textbookChapterNo'], equals: chapterNo } },
        { metadata: { path: ['textbookSectionNo'], equals: sectionNo } },
      ] }, orderBy: { sortOrder: 'asc' }, select: { metadata: true },
    })
    return grade9MathSourceBody(content?.metadata)
  }

  private async syncAnchors(profile: Profile, input: { actorId: number; versionRef: string }, replaceableDescriptions: Map<number, string | null>) {
    return (this.prisma as any).$transaction(async (tx: any) => {
      const version = await tx.knowledgeDocumentVersion.findUnique({
        where: { versionRef: input.versionRef }, select: { id: true, outlines: { orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }], select: { id: true, chapterNo: true, chapterLabel: true, chapterTitle: true, sections: { orderBy: [{ sortOrder: 'asc' }, { sectionNo: 'asc' }], select: { id: true, sectionNo: true, sectionTitle: true, pageNumber: true } } } } },
      })
      const course = await tx.course.findUnique({
        where: { id: profile.courseId }, select: { chapters: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, type: true, parentId: true, sortOrder: true, title: true, contentScopeBindings: { where: { status: 'active' }, select: { documentVersionId: true, outlineVersionId: true, sectionVersionId: true } }, knowledgePoints: { select: { id: true, name: true, description: true, questions: { select: { questionId: true } }, textbookReview: { select: { knowledgePointId: true } }, children: { select: { id: true } } } } } } },
      })
      const sections = version?.outlines.flatMap((outline: any) => outline.sections.map((section: any) => ({
        outlineId: outline.id, chapterNo: outline.chapterNo, sectionId: section.id, sectionNo: section.sectionNo, title: section.sectionTitle, page: section.pageNumber, label: `${outline.chapterLabel} ${outline.chapterTitle}`.trim(),
      }))) || []
      const units = new Map<number, any>((course?.chapters || []).filter((chapter: any) => chapter.type === 'unit' && chapter.parentId === null).map((unit: any) => [unit.id, unit]))
      const lessons = (course?.chapters || []).filter((chapter: any) => chapter.type === 'lesson').sort((left: any, right: any) => {
        const leftUnit = units.get(left.parentId)
        const rightUnit = units.get(right.parentId)
        if (!leftUnit || !rightUnit) return 0
        return leftUnit.sortOrder - rightUnit.sortOrder || left.sortOrder - right.sortOrder || left.id - right.id
      })
      if (!course || sections.length !== profile.lessons || lessons.length !== profile.lessons) throw new ConflictException('待复核教材课时锚点数量不匹配')
      let created = 0
      let updated = 0
      for (const [index, lesson] of lessons.entries()) {
        const section = sections[index]
        if (lesson.title !== section.title) throw new ConflictException('待复核教材课时与原书小节不匹配')
        const bindings = lesson.contentScopeBindings
        if (bindings.length !== 1 || bindings[0].documentVersionId !== version.id
          || bindings[0].outlineVersionId !== section.outlineId || bindings[0].sectionVersionId !== section.sectionId) {
          throw new ConflictException('待复核教材课时缺少当前小节唯一有效绑定')
        }
        const name = profile.courseId === 81 ? `${section.label}｜教材内容待复核` : section.title
        const sourceBody = profile.subjectCode === 'math' ? await this.sourceBody(tx, version.id, section.chapterNo, section.sectionNo) : null
        if (profile.subjectCode === 'math' && !sourceBody) throw new ConflictException('九上数学小节缺少有效结构正文，不能覆盖为来源占位')
        const description = sourceBody || anchorDescription(section.page, input.versionRef, section.title)
        const existing = lesson.knowledgePoints
        if (existing.length > 1 || existing.some((point: any) => point.questions.length || point.textbookReview || point.children.length || !(isSourceAnchor(point, name, section.title, section.page) || (point.name === name && replaceableDescriptions.has(point.id) && point.description === replaceableDescriptions.get(point.id))))) throw new ConflictException('待复核教材课时已有不可替换的知识点')
        if (!existing.length) {
          await tx.knowledgePoint.create({ data: { chapterId: lesson.id, name, description, difficulty: 1, sortOrder: 0 } })
          created += 1
        } else if (existing[0].name !== name || existing[0].description !== description) {
          await tx.knowledgePoint.update({ where: { id: existing[0].id }, data: { name, description } })
          updated += 1
        }
      }
      return { total: sections.length, created, updated }
    }, { isolationLevel: 'Serializable' })
  }
}
