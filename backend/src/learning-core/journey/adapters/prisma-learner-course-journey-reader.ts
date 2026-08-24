import type { PrismaClient } from '@prisma/client'
import type {
  LearnerCourseJourneyQuery,
  LearnerCourseJourneyResult,
} from '../public/v1'
import {
  LearnerCourseJourneyNotFound,
  type LearnerCourseJourneyReader,
} from '../implementation/learner-course-journey-reader'

type LearnerCourseJourneyStore = Pick<
  PrismaClient,
  | 'projectStudent'
  | 'projectCourse'
  | 'course'
  | 'studyRecord'
  | 'chapter'
  | 'classStudent'
  | 'projectClass'
>

export class PrismaLearnerCourseJourneyReader implements LearnerCourseJourneyReader {
  constructor(private readonly store: LearnerCourseJourneyStore) {}

  async read(query: LearnerCourseJourneyQuery): Promise<LearnerCourseJourneyResult> {
    if (query.view === 'course') return this.readCourse(query.actorRef, query.courseRef)
    if (query.view === 'lesson') return this.readLesson(query.actorRef, query.lessonRef)
    return this.readCourses(query.actorRef)
  }

  private async readCourses(actorRef: string): Promise<LearnerCourseJourneyResult> {
    const userId = this.readRef(actorRef)
    const projectEntries = await this.readAuthorizedProjects(userId)
    const projectIds = projectEntries.map(entry => entry.projectId)
    if (projectIds.length === 0) return { view: 'courses', courses: [] }

    const receivedAtByProject = new Map<number, string>()
    for (const entry of projectEntries) {
      if (entry.receivedAt) {
        receivedAtByProject.set(entry.projectId, entry.receivedAt.toISOString())
      }
    }
    const projectCourses = await this.store.projectCourse.findMany({
      where: { projectId: { in: projectIds } },
      select: { projectId: true, courseId: true },
    })
    const courseIds = [...new Set(projectCourses.map(entry => entry.courseId))]
    const courses = courseIds.length === 0
      ? []
      : await this.store.course.findMany({
          where: { id: { in: courseIds }, status: 1 },
          select: {
            id: true,
            name: true,
            status: true,
            grade: { select: { name: true } },
            subject: { select: { name: true } },
          },
          orderBy: { sortOrder: 'asc' },
        })
    const courseById = new Map(courses.map(course => [course.id, course]))
    const completedRecords = await this.store.studyRecord.findMany({
      where: { userId, activityType: 'lesson_complete', contentType: 'lesson' },
      select: { contentId: true },
    })
    const completedLessonIds = new Set(completedRecords.flatMap(record => (
      record.contentId === null ? [] : [record.contentId]
    )))
    const lessons = await this.store.chapter.findMany({
      where: { type: 'lesson', courseId: { in: courseIds } },
      select: { id: true, courseId: true },
    })
    const totals = new Map<number, number>()
    const completed = new Map<number, number>()
    for (const lesson of lessons) {
      totals.set(lesson.courseId, (totals.get(lesson.courseId) ?? 0) + 1)
      if (completedLessonIds.has(lesson.id)) {
        completed.set(lesson.courseId, (completed.get(lesson.courseId) ?? 0) + 1)
      }
    }
    const recentRecords = await this.store.studyRecord.findMany({
      where: { userId },
      orderBy: { recordDate: 'desc' },
      take: 10,
      select: { contentId: true, recordDate: true },
    })
    const lessonById = new Map(lessons.map(lesson => [lesson.id, lesson]))
    const lastStudyByCourse = new Map<number, string>()
    for (const record of recentRecords) {
      const lesson = record.contentId === null ? undefined : lessonById.get(record.contentId)
      if (lesson && record.recordDate && !lastStudyByCourse.has(lesson.courseId)) {
        lastStudyByCourse.set(lesson.courseId, record.recordDate.toISOString().slice(0, 10))
      }
    }

    return {
      view: 'courses',
      courses: projectCourses.flatMap(entry => {
        const course = courseById.get(entry.courseId)
        if (!course || course.status !== 1) return []
        const totalLessons = totals.get(course.id) ?? 0
        const completedLessons = completed.get(course.id) ?? 0
        return [{
          courseRef: `course:${course.id}`,
          projectRef: `project:${entry.projectId}`,
          name: course.name,
          subject: course.subject?.name ?? '',
          grade: course.grade?.name ?? '',
          totalLessons,
          completedLessons,
          progress: totalLessons > 0 ? Math.round(completedLessons / totalLessons * 100) : 0,
          ...(lastStudyByCourse.has(course.id)
            ? { lastStudy: lastStudyByCourse.get(course.id) }
            : {}),
          ...(receivedAtByProject.has(entry.projectId)
            ? { receivedAt: receivedAtByProject.get(entry.projectId) }
            : {}),
        }]
      }),
    }
  }

  private async readCourse(actorRef: string, courseRef: string): Promise<LearnerCourseJourneyResult> {
    const userId = this.readRef(actorRef)
    const courseId = this.readRef(courseRef)
    const authorizedCourseIds = await this.readAuthorizedCourseIds(userId)
    if (!authorizedCourseIds.has(courseId)) throw new LearnerCourseJourneyNotFound('course')

    const course = await this.store.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        name: true,
        status: true,
        grade: { select: { name: true } },
        subject: { select: { name: true } },
        chapters: {
          where: { parentId: null },
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            title: true,
            type: true,
            durationMinutes: true,
            isFree: true,
          },
        },
      },
    })
    if (!course || course.status !== 1) throw new LearnerCourseJourneyNotFound('course')

    const unitIds = course.chapters.map(unit => unit.id)
    const lessons = unitIds.length === 0
      ? []
      : await this.store.chapter.findMany({
          where: { parentId: { in: unitIds } },
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            courseId: true,
            parentId: true,
            title: true,
            type: true,
            durationMinutes: true,
            isFree: true,
            content: true,
          },
        })
    const lessonIds = lessons.map(lesson => lesson.id)
    const records = lessonIds.length === 0
      ? []
      : await this.store.studyRecord.findMany({
          where: { userId, contentId: { in: lessonIds }, activityType: 'lesson_complete' },
          select: { contentId: true },
        })
    const completedIds = new Set(records.flatMap(record => (
      record.contentId === null ? [] : [record.contentId]
    )))
    const lessonsByUnit = new Map<number, typeof lessons>()
    for (const lesson of lessons) {
      if (lesson.parentId === null) continue
      const siblings = lessonsByUnit.get(lesson.parentId) ?? []
      siblings.push(lesson)
      lessonsByUnit.set(lesson.parentId, siblings)
    }
    const totalLessons = lessons.length
    const completedLessons = completedIds.size

    return {
      view: 'course',
      course: {
        courseRef,
        name: course.name,
        subject: course.subject?.name ?? '',
        grade: course.grade?.name ?? '',
        totalLessons,
        completedLessons,
        progress: totalLessons > 0 ? Math.round(completedLessons / totalLessons * 100) : 0,
        units: course.chapters.map(unit => {
          const unitLessons = lessonsByUnit.get(unit.id) ?? []
          return {
            unitRef: `chapter:${unit.id}`,
            title: unit.title,
            type: unit.type,
            durationMinutes: unitLessons.reduce(
              (total, lesson) => total + (lesson.durationMinutes ?? 0),
              0,
            ),
            isFree: unit.isFree === 1,
            lessons: unitLessons.map(lesson => ({
              lessonRef: `lesson:${lesson.id}`,
              title: lesson.title,
              type: lesson.type,
              durationMinutes: lesson.durationMinutes ?? 0,
              isFree: lesson.isFree === 1,
              completed: completedIds.has(lesson.id),
              hasContent: Boolean(lesson.content),
            })),
          }
        }),
      },
    }
  }

  private async readLesson(actorRef: string, lessonRef: string): Promise<LearnerCourseJourneyResult> {
    const userId = this.readRef(actorRef)
    const lessonId = this.readRef(lessonRef)
    const lesson = await this.store.chapter.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        courseId: true,
        title: true,
        content: true,
        lessonContent: true,
        durationMinutes: true,
        parent: { select: { title: true } },
        course: { select: { id: true, name: true, subjectId: true, gradeId: true } },
      },
    })
    if (!lesson) throw new LearnerCourseJourneyNotFound('lesson')
    const authorizedCourseIds = await this.readAuthorizedCourseIds(userId)
    if (!authorizedCourseIds.has(lesson.courseId)) {
      throw new LearnerCourseJourneyNotFound('lesson')
    }

    const allLessons = await this.store.chapter.findMany({
      where: { courseId: lesson.courseId, type: 'lesson' },
      orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }],
      select: { id: true, courseId: true, title: true },
    })
    const currentIndex = allLessons.findIndex(item => item.id === lessonId)
    if (currentIndex < 0) throw new LearnerCourseJourneyNotFound('lesson')
    const record = await this.store.studyRecord.findFirst({
      where: { userId, contentId: lessonId, activityType: 'lesson_complete' },
      select: { durationMinutes: true, recordDate: true },
    })
    const completedRecords = await this.store.studyRecord.findMany({
      where: {
        userId,
        contentId: { in: allLessons.map(item => item.id) },
        activityType: 'lesson_complete',
      },
      select: { contentId: true },
    })
    const totalLessons = allLessons.length
    const completedLessons = completedRecords.length
    const previous = currentIndex > 0 ? allLessons[currentIndex - 1] : undefined
    const next = currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : undefined

    return {
      view: 'lesson',
      lesson: {
        lessonRef,
        courseRef: `course:${lesson.courseId}`,
        title: lesson.title,
        content: lesson.lessonContent
          ? this.buildLessonDisplayContent(lesson.lessonContent)
          : (lesson.content ?? ''),
        durationMinutes: lesson.durationMinutes || 15,
        courseName: lesson.course?.name ?? '',
        chapterTitle: lesson.parent?.title ?? '',
        completed: Boolean(record),
        ...(record ? { completedAt: record.recordDate.toISOString() } : {}),
        progress: {
          totalLessons,
          completedLessons,
          percent: totalLessons > 0 ? Math.round(completedLessons / totalLessons * 100) : 0,
        },
        ...(previous ? {
          previousLesson: {
            lessonRef: `lesson:${previous.id}`,
            title: previous.title,
            index: currentIndex,
          },
        } : {}),
        ...(next ? {
          nextLesson: {
            lessonRef: `lesson:${next.id}`,
            title: next.title,
            index: currentIndex + 2,
          },
        } : {}),
      },
    }
  }

  private async readAuthorizedCourseIds(userId: number): Promise<Set<number>> {
    const projectIds = (await this.readAuthorizedProjects(userId))
      .map(item => item.projectId)
    if (projectIds.length === 0) return new Set()
    const projectCourses = await this.store.projectCourse.findMany({
      where: { projectId: { in: projectIds } },
      select: { projectId: true, courseId: true },
    })
    return new Set(projectCourses.map(item => item.courseId))
  }

  private async readAuthorizedProjects(userId: number): Promise<Array<{
    projectId: number
    receivedAt?: Date
  }>> {
    const directProjects = await this.store.projectStudent.findMany({
      where: { studentId: userId, status: 1 },
      select: { projectId: true, assignedAt: true },
    })
    const classes = await this.store.classStudent.findMany({
      where: { studentId: userId, status: 1 },
      select: { classId: true },
    })
    const classProjects = classes.length === 0
      ? []
      : await this.store.projectClass.findMany({
          where: { classId: { in: classes.map(item => item.classId) }, status: 1 },
          select: { projectId: true, createdAt: true },
        })
    const projects = new Map<number, { projectId: number; receivedAt?: Date }>()
    for (const project of directProjects) {
      projects.set(project.projectId, {
        projectId: project.projectId,
        receivedAt: project.assignedAt,
      })
    }
    for (const project of classProjects) {
      if (!projects.has(project.projectId)) {
        projects.set(project.projectId, {
          projectId: project.projectId,
          receivedAt: project.createdAt,
        })
      }
    }
    return [...projects.values()]
  }

  private buildLessonDisplayContent(value: unknown): string {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return ''
    const content = value as Record<string, unknown>
    const parts: string[] = []
    if (typeof content.introduction === 'string') parts.push('📌 ' + content.introduction)
    if (Array.isArray(content.learningGoals) && content.learningGoals.length > 0) {
      parts.push('\n---\n🎯 学习目标')
      for (const goal of content.learningGoals) {
        if (typeof goal === 'string') parts.push('- ' + goal)
      }
    }
    if (Array.isArray(content.knowledgePoints) && content.knowledgePoints.length > 0) {
      parts.push('\n---\n📖 知识讲解')
      for (const point of content.knowledgePoints) {
        if (!point || typeof point !== 'object' || Array.isArray(point)) continue
        const item = point as Record<string, unknown>
        if (typeof item.title === 'string') parts.push('\n### ' + item.title)
        if (typeof item.content === 'string') parts.push(item.content)
      }
    }
    if (Array.isArray(content.examples) && content.examples.length > 0) {
      parts.push('\n---\n💡 示例/案例')
      for (const example of content.examples) {
        if (!example || typeof example !== 'object' || Array.isArray(example)) continue
        const item = example as Record<string, unknown>
        if (typeof item.title === 'string') parts.push('\n**' + item.title + '**')
        if (typeof item.content === 'string') parts.push(item.content)
        if (typeof item.analysis === 'string') parts.push('> 💡 ' + item.analysis)
      }
    }
    if (content.aiInteraction && typeof content.aiInteraction === 'object'
      && !Array.isArray(content.aiInteraction)) {
      const interaction = content.aiInteraction as Record<string, unknown>
      if (typeof interaction.question === 'string') {
        parts.push('\n---\n🤔 思考与互动')
        parts.push(interaction.question)
      }
    }
    if (typeof content.summary === 'string') {
      parts.push('\n---\n📌 本课总结')
      parts.push(content.summary)
    }
    if (typeof content.nextLessonGuide === 'string') {
      parts.push('\n---\n👉 下一课预告')
      parts.push(content.nextLessonGuide)
    }
    return parts.join('\n\n')
  }

  private readRef(ref: string): number {
    return Number(ref.slice(ref.indexOf(':') + 1))
  }
}
