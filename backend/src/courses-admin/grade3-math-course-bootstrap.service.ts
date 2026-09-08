import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { CourseContentBindingService } from './course-content-binding.service'
import { grade3MathUpperKnowledgePoint } from './grade3-math-upper-content-policy'

type BindingPlan = { lessonId: number; documentVersionRef: string; outlineVersionRef: string; sectionVersionRef?: string }

export function grade3MathUpperStudentLessonContent(input: { title: string; knowledgePoint: { name: string; description: string } }) {
  const name = input.knowledgePoint.name
  const description = input.knowledgePoint.description
  return {
    introduction: `本课学习“${name}”。先阅读教材原页，再用练习检验自己是否掌握。`,
    learningGoals: [`说清楚“${name}”的含义。`, `运用“${name}”完成本课练习。`],
    knowledgePoints: [{ title: name, content: `${description}\n\n教材讲解和图示由本课关联的人教版教材 RAG 提供。` }],
    aiInteraction: { question: `你能用自己的话说明“${name}”吗？`, guidance: '遇到不明白的地方，可以向 AI 教练提问并查看教材依据。' },
    summary: `本课重点：${description}`,
    nextLessonGuide: '完成本课练习后，再进入下一课继续学习。',
  }
}

@Injectable()
export class Grade3MathCourseBootstrapService {
  constructor(@Inject('PRISMA') private readonly prisma: any, private readonly contentBindings: CourseContentBindingService) {}

  async run(knowledgeBaseId: number, courseName: string, actorId: number) {
    if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1 || !Number.isSafeInteger(actorId) || actorId < 1 || !courseName?.trim() || courseName.trim().length > 200) {
      throw new BadRequestException('建课参数不合法')
    }
    const prepared = await this.prisma.$transaction(async (tx: any) => {
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock(hashtext($1))', `grade3-math-course-bootstrap:${knowledgeBaseId}:${courseName.trim()}`)
      const knowledgeBase = await tx.knowledgeBase.findUnique({
        where: { id: knowledgeBaseId },
        select: { id: true, gradeId: true, subjectId: true, textbookId: true, grade: { select: { name: true } }, subject: { select: { name: true } }, textbook: { select: { name: true } } },
      })
      if (!knowledgeBase) throw new NotFoundException('知识库不存在')
      if (knowledgeBase.grade?.name !== '三年级' || knowledgeBase.subject?.name !== '数学' || !knowledgeBase.textbook?.name?.includes('人教')) {
        throw new ConflictException('仅能从三年级上册数学·人教版知识库建立本课程')
      }
      const versions = await tx.knowledgeDocumentVersion.findMany({
        where: { status: 'ready', document: { knowledgeBaseId } },
        select: {
          id: true, versionRef: true,
          document: { select: { id: true, currentReadyVersionId: true } },
          outlines: {
            orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }],
            select: { outlineRef: true, chapterNo: true, chapterLabel: true, chapterTitle: true, sortOrder: true, sections: { orderBy: [{ sortOrder: 'asc' }, { sectionNo: 'asc' }], select: { sectionRef: true, sectionNo: true, sectionTitle: true, sortOrder: true } } },
          },
        },
      })
      const currentVersions = versions.filter((item: any) => item.document.currentReadyVersionId === item.id && item.outlines.length > 0)
      const version = currentVersions[0]
      if (!version || currentVersions.length !== 1) {
        throw new ConflictException('知识库必须恰有一份已完成解析、索引和目录审核的教材版本')
      }
      if (version.outlines.length !== 9) throw new ConflictException('教材目录必须包含 7 个单元和 2 个实践专题')

      let course = await tx.course.findFirst({
        where: { name: courseName.trim(), templateType: 'whole_book', gradeId: knowledgeBase.gradeId, subjectId: knowledgeBase.subjectId, textbookId: knowledgeBase.textbookId, defaultKnowledgeBaseId: knowledgeBaseId, status: { not: 2 } },
      })
      if (!course) {
        course = await tx.course.create({ data: {
          name: courseName.trim(), templateType: 'whole_book', gradeId: knowledgeBase.gradeId, subjectId: knowledgeBase.subjectId, textbookId: knowledgeBase.textbookId,
          defaultKnowledgeBaseId: knowledgeBaseId, status: 0,
          description: '三年级上册数学（人教版）教材课程，课时与题目均关联已审核教材目录。',
        } })
      }
      const existing = await tx.chapter.findMany({ where: { courseId: course.id }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
      const bindings: BindingPlan[] = []
      let lessonCount = 0
      for (let unitOrder = 0; unitOrder < version.outlines.length; unitOrder += 1) {
        const outline = version.outlines[unitOrder]
        const unitTitle = [outline.chapterLabel, outline.chapterTitle].filter(Boolean).join(' ')
        let unit = existing.find((item: any) => item.parentId === null && item.type === 'unit' && item.sortOrder === unitOrder)
        if (unit && unit.title !== unitTitle) throw new ConflictException('课程目录与教材目录不一致，不能覆盖')
        if (!unit) unit = await tx.chapter.create({ data: { courseId: course.id, title: unitTitle, type: 'unit', sortOrder: unitOrder } })
        if (outline.sections.length === 0) throw new ConflictException('教材目录缺少课时，不能建立练习关联')
        for (let lessonOrder = 0; lessonOrder < outline.sections.length; lessonOrder += 1) {
          const section = outline.sections[lessonOrder]
          const knowledgePoint = grade3MathUpperKnowledgePoint(outline.chapterNo, section.sectionNo)
          if (!knowledgePoint) throw new ConflictException(`教材目录缺少已审核知识点映射：${outline.chapterNo}/${section.sectionNo}`)
          let lesson = existing.find((item: any) => item.parentId === unit.id && item.type === 'lesson' && item.sortOrder === lessonOrder)
          if (lesson && lesson.title !== section.sectionTitle) throw new ConflictException('课程课时与教材目录不一致，不能覆盖')
          if (!lesson) lesson = await tx.chapter.create({ data: { courseId: course.id, parentId: unit.id, title: section.sectionTitle, type: 'lesson', sortOrder: lessonOrder, durationMinutes: 45 } })
          const currentPoints = await tx.knowledgePoint.findMany({ where: { chapterId: lesson.id }, orderBy: { sortOrder: 'asc' } })
          const current = currentPoints[0]
          if (current && (current.name !== knowledgePoint.name || current.description !== knowledgePoint.description)) throw new ConflictException('课程知识点与教材审核目录不一致，不能覆盖')
          if (!current) await tx.knowledgePoint.create({ data: { chapterId: lesson.id, name: knowledgePoint.name, description: knowledgePoint.description, difficulty: knowledgePoint.difficulty, sortOrder: 0 } })
          bindings.push({ lessonId: lesson.id, documentVersionRef: version.versionRef, outlineVersionRef: outline.outlineRef, sectionVersionRef: section.sectionRef })
          lessonCount += 1
        }
      }
      return { courseId: course.id, units: version.outlines.length, lessons: lessonCount, bindings }
    })

    for (const binding of prepared.bindings) {
      const current = await this.contentBindings.list(binding.lessonId)
      const fingerprint = createHash('sha256').update(JSON.stringify(binding)).digest('hex')
      const context = { requestId: `grade3-math-bootstrap-${prepared.courseId}`, correlationId: `grade3-math-course-${prepared.courseId}` }
      const active = current.filter((item: any) => item.status === 'active')
      const matching = active.find((item: any) => item.documentVersionRef === binding.documentVersionRef
        && item.outlineVersionRef === binding.outlineVersionRef && item.sectionVersionRef === binding.sectionVersionRef)
      const obsolete = active.filter((item: any) => item !== matching)
      if (!matching && obsolete.length > 0) {
        const predecessor = obsolete.shift()!
        await this.contentBindings.replace(predecessor.bindingRef, {
          ...binding,
          reason: '教材已更新为审核通过的新版本',
          idempotencyKey: `grade3-math-bootstrap:replace:${fingerprint}`,
          context,
        }, actorId)
      } else if (!matching) {
        await this.contentBindings.create({
          ...binding,
          idempotencyKey: `grade3-math-bootstrap:${fingerprint}`,
          context,
        }, actorId)
      }
      for (const item of obsolete) {
        await this.contentBindings.retire(item.bindingRef, {
          reason: '教材已更新为审核通过的新版本',
          idempotencyKey: `grade3-math-bootstrap:retire:${fingerprint}:${item.bindingRef.slice(-12)}`,
          context,
        }, actorId)
      }
    }
    await this.prisma.course.update({ where: { id: prepared.courseId }, data: { status: 1 } })
    return { courseId: prepared.courseId, units: prepared.units, lessons: prepared.lessons, bindings: prepared.bindings.length, status: 'published' as const }
  }

  async productionReadiness(knowledgeBaseId: number) {
    const knowledgeBase = await this.prisma.knowledgeBase.findUnique({
      where: { id: knowledgeBaseId },
      select: { id: true, createdById: true },
    })
    if (!knowledgeBase) throw new NotFoundException('知识库不存在')
    const versions = await this.prisma.knowledgeDocumentVersion.findMany({
      where: { status: 'ready', document: { knowledgeBaseId } },
      select: {
        id: true,
        document: { select: { currentReadyVersionId: true } },
        outlines: { select: { sections: { select: { id: true } } } },
      },
    })
    const current = versions.filter((item: any) => item.document.currentReadyVersionId === item.id)
    return {
      ready: current.length === 1 && current[0].outlines.length === 9 && current[0].outlines.every((outline: any) => outline.sections.length > 0),
      createdById: knowledgeBase.createdById,
      readyVersionCount: current.length,
    }
  }

  async runProduction(knowledgeBaseId: number, courseName: string) {
    const readiness = await this.productionReadiness(knowledgeBaseId)
    if (!readiness.ready) return { status: 'building' as const, readyVersionCount: readiness.readyVersionCount }
    return this.run(knowledgeBaseId, courseName, readiness.createdById)
  }

  async activateProductionKnowledgeBase(knowledgeBaseId: number, courseId: number) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, status: true, defaultKnowledgeBaseId: true },
    })
    if (!course || course.status !== 1 || course.defaultKnowledgeBaseId !== knowledgeBaseId) {
      throw new ConflictException('教材课程未发布，不能启用知识库')
    }
    await this.prisma.knowledgeBase.update({ where: { id: knowledgeBaseId }, data: { isActive: 1, status: 1 } })
  }

  async ensureStudentLessonContent(courseId: number) {
    const lessons = await this.prisma.chapter.findMany({
      where: { courseId, type: 'lesson' },
      select: {
        id: true,
        title: true,
        content: true,
        lessonContent: true,
        knowledgePoints: { orderBy: { sortOrder: 'asc' }, select: { name: true, description: true } },
      },
    })
    let created = 0
    for (const lesson of lessons) {
      if (lesson.content?.trim() || lesson.lessonContent || !lesson.knowledgePoints[0]) continue
      const lessonContent = grade3MathUpperStudentLessonContent({ title: lesson.title, knowledgePoint: lesson.knowledgePoints[0] })
      const markdown = `📌 ${lessonContent.introduction}\n\n---\n🎯 学习目标\n${lessonContent.learningGoals.map(goal => `- ${goal}`).join('\n')}\n\n---\n📖 知识讲解\n### ${lessonContent.knowledgePoints[0].title}\n${lessonContent.knowledgePoints[0].content}\n\n---\n🤔 思考与互动\n${lessonContent.aiInteraction.question}\n\n---\n📌 本课总结\n${lessonContent.summary}\n\n---\n👉 下一课预告\n${lessonContent.nextLessonGuide}`
      const updated = await this.prisma.chapter.updateMany({
        where: { id: lesson.id, content: null, lessonContent: null },
        data: { lessonContent, content: markdown },
      })
      created += updated.count
    }
    return { lessons: lessons.length, created }
  }
}
