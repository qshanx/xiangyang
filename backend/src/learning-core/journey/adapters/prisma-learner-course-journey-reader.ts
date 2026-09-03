import type { PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import type {
  LearnerCourseJourneyQuery,
  LearnerCourseJourneyResult,
} from '../public/v1'
import {
  LearnerCourseJourneyNotFound,
  type LearnerCourseJourneyReader,
  type LearnerCourseGoalSourceSnapshot,
} from '../implementation/learner-course-journey-reader'
import { readLearnerCourseProjectAccess } from '../../implementation/learner-course-project-access'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import { createLessonProgressVersion, createLessonSourceVersion } from '../../implementation/lesson-source-version'

type LearnerCourseJourneyStore = Pick<
  PrismaClient,
  | 'projectStudent'
  | 'projectCourse'
  | 'course'
  | 'studyRecord'
  | 'chapter'
  | 'classStudent'
  | 'projectClass'
  | 'projectKnowledgeBase'
>

export class PrismaLearnerCourseJourneyReader implements LearnerCourseJourneyReader {
  constructor(private readonly store: LearnerCourseJourneyStore) {}

  async read(query: LearnerCourseJourneyQuery): Promise<LearnerCourseJourneyResult> {
    if (query.view === 'course') return this.readCourse(query.actorRef, query.courseRef)
    if (query.view === 'lesson') return this.readLesson(query.actorRef, query.lessonRef)
    if (query.view === 'continuation') return this.readContinuation(query.actorRef)
    return this.readCourses(query.actorRef)
  }

  /** Internal owner capability for LearningUnit; revoked-vs-missing stays private below. */
  async readGoalSource(request: { actorRef: string; lessonRef: string }): Promise<LearnerCourseGoalSourceSnapshot> {
    const userId = requireCanonicalNumericLearningRef(request.actorRef, 'student')
    const lessonId = requireCanonicalNumericLearningRef(request.lessonRef, 'lesson')
    const lesson = await this.store.chapter.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        courseId: true,
        title: true,
        type: true,
        course: { select: { id: true, status: true, defaultKnowledgeBaseId: true } },
      },
    })
    if (!lesson || lesson.type !== 'lesson' || lesson.course?.status !== 1) {
      throw new LearnerCourseJourneyNotFound('lesson')
    }
    const access = await readLearnerCourseProjectAccess(this.store, userId)
    const projectIds = access.map(item => item.projectId)
    const courseAssignments = projectIds.length === 0 ? [] : await this.store.projectCourse.findMany({
      where: { projectId: { in: projectIds }, courseId: lesson.courseId },
      select: { projectId: true, courseId: true },
    })
    const isPublishedTextbookCourse = typeof lesson.course.defaultKnowledgeBaseId === 'number'
    if (courseAssignments.length === 0 && !isPublishedTextbookCourse) {
      throw new LearnerCourseJourneyNotFound('lesson')
    }
    const assignedProjectIds = [...new Set(courseAssignments.map(item => item.projectId))].sort((a, b) => a - b)
    const bindings = assignedProjectIds.length === 0 ? [] : await this.store.projectKnowledgeBase.findMany({
      where: { projectId: { in: assignedProjectIds } },
      select: { projectId: true, knowledgeBaseId: true, isPrimary: true, createdAt: true },
    })
    // A course's configured textbook is part of its published learning scope.
    // Older projects may predate the project-level inherited binding, so keep
    // this read-only course mapping alongside any project supplements.
    const contentRefs = [...new Set([
      ...bindings.map(item => item.knowledgeBaseId),
      ...(typeof lesson.course.defaultKnowledgeBaseId === 'number' ? [lesson.course.defaultKnowledgeBaseId] : []),
    ])]
      .sort((a, b) => a - b)
      .map(id => `knowledge-base:${id}`)
    const assignmentByProject = new Map(access.map(item => [item.projectId, item.receivedAt?.toISOString() || null]))
    const lessonEligibilityRevision = createHash('sha256').update(JSON.stringify({
      lessonId,
      courseId: lesson.courseId,
      courseStatus: lesson.course.status,
      courseDefaultKnowledgeBaseId: lesson.course.defaultKnowledgeBaseId,
      projects: assignedProjectIds.map(projectId => [projectId, assignmentByProject.get(projectId) || null]),
      contentBindings: bindings
        .map(item => [item.projectId, item.knowledgeBaseId, item.isPrimary, item.createdAt.toISOString()])
        .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right))),
    })).digest('hex')
    return {
      lessonRef: request.lessonRef,
      courseRef: `course:${lesson.courseId}`,
      lessonTitle: lesson.title,
      contentRefs,
      lessonEligibilityRevision,
    }
  }

  /** Not exposed from public/v1: caller already supplies a persisted round binding. */
  async checkBoundSource(request: { actorRef: string; binding: { lessonRef: string; courseRef: string } }) {
    const userId = requireCanonicalNumericLearningRef(request.actorRef, 'student')
    const lessonId = requireCanonicalNumericLearningRef(request.binding.lessonRef, 'lesson')
    const courseId = requireCanonicalNumericLearningRef(request.binding.courseRef, 'course')
    const lesson = await this.store.chapter.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        courseId: true,
        type: true,
        course: { select: { status: true, defaultKnowledgeBaseId: true } },
      },
    })
    if (!lesson || lesson.courseId !== courseId || lesson.type !== 'lesson' || lesson.course?.status !== 1) {
      return 'missing' as const
    }
    if (typeof lesson.course.defaultKnowledgeBaseId === 'number') return 'authorized' as const
    const projectIds = (await readLearnerCourseProjectAccess(this.store, userId)).map(item => item.projectId)
    if (projectIds.length === 0) return 'revoked' as const
    const assignment = await this.store.projectCourse.findFirst({
      where: { projectId: { in: projectIds }, courseId },
      select: { courseId: true },
    })
    return assignment ? 'authorized' as const : 'revoked' as const
  }

  private async readCourses(actorRef: string): Promise<LearnerCourseJourneyResult> {
    const userId = requireCanonicalNumericLearningRef(actorRef, 'student')
    const projectEntries = await readLearnerCourseProjectAccess(this.store, userId)
    const projectIds = projectEntries.map(entry => entry.projectId)

    const receivedAtByProject = new Map<number, string>()
    for (const entry of projectEntries) {
      if (entry.receivedAt) {
        receivedAtByProject.set(entry.projectId, entry.receivedAt.toISOString())
      }
    }
    const projectCourses = projectIds.length === 0 ? [] : await this.store.projectCourse.findMany({
      where: { projectId: { in: projectIds } },
      select: { projectId: true, courseId: true },
    })
    const courseIds = [...new Set(projectCourses.map(entry => entry.courseId))]
    const courses = await this.store.course.findMany({
          where: {
            status: 1,
            OR: [{ id: { in: courseIds } }, { defaultKnowledgeBaseId: { not: null } }],
          },
          select: {
            id: true,
            name: true,
            status: true,
            defaultKnowledgeBaseId: true,
            updatedAt: true,
            grade: { select: { id: true, name: true } },
            subject: { select: { id: true, name: true } },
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
      where: { type: 'lesson', courseId: { in: courses.map(course => course.id) } },
      orderBy: [{ courseId: 'asc' }, { parentId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        courseId: true,
        parentId: true,
        sortOrder: true,
        title: true,
        content: true,
        lessonContent: true,
        updatedAt: true,
      },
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
      where: {
        userId,
        activityType: 'lesson_complete',
        contentType: 'lesson',
        contentId: { in: lessons.map(lesson => lesson.id) },
      },
      orderBy: [{ recordDate: 'desc' }, { id: 'desc' }],
      select: { contentId: true, recordDate: true },
    })
    const lessonById = new Map(lessons.map(lesson => [lesson.id, lesson]))
    const lastStudyByCourse = new Map<number, string>()
    const lastCompletedAtByCourse = new Map<number, string>()
    for (const record of recentRecords) {
      const lesson = record.contentId === null ? undefined : lessonById.get(record.contentId)
      if (lesson && record.recordDate && !lastStudyByCourse.has(lesson.courseId)) {
        lastStudyByCourse.set(lesson.courseId, record.recordDate.toISOString().slice(0, 10))
        lastCompletedAtByCourse.set(lesson.courseId, record.recordDate.toISOString())
      }
    }

    return {
      view: 'courses',
      courses: [
        ...projectCourses,
        ...courses
          .filter(course => !projectCourses.some(entry => entry.courseId === course.id))
          .map(course => ({ courseId: course.id, projectId: null })),
      ].flatMap(entry => {
        const course = courseById.get(entry.courseId)
        if (!course || course.status !== 1) return []
        const totalLessons = totals.get(course.id) ?? 0
        const completedLessons = completed.get(course.id) ?? 0
        return [{
          courseRef: `course:${course.id}`,
          ...(entry.projectId ? { projectRef: `project:${entry.projectId}` } : {}),
          name: course.name,
          subject: course.subject?.name ?? '',
          grade: course.grade?.name ?? '',
          subjectRef: `subject:${course.subject?.id}`,
          gradeRef: course.grade?.id ? `grade:${course.grade.id}` : undefined,
          totalLessons,
          completedLessons,
          progress: totalLessons > 0 ? Math.round(completedLessons / totalLessons * 100) : 0,
          ...(lastStudyByCourse.has(course.id)
            ? { lastStudy: lastStudyByCourse.get(course.id) }
            : {}),
          ...(lastCompletedAtByCourse.has(course.id)
            ? { lastCompletedAt: lastCompletedAtByCourse.get(course.id) }
            : {}),
          catalogVersion: this.createVersion({
            course: { id: course.id, status: course.status, updatedAt: this.toIso(course.updatedAt) },
            lessons: lessons
              .filter(lesson => lesson.courseId === course.id)
              .map(lesson => ({
                id: lesson.id,
                parentId: lesson.parentId,
                sortOrder: lesson.sortOrder,
                title: lesson.title,
                content: lesson.content,
                lessonContent: lesson.lessonContent,
                updatedAt: this.toIso(lesson.updatedAt),
              })),
          }),
          ...(() => {
            const nextLesson = lessons.find(lesson => lesson.courseId === course.id
              && !completedLessonIds.has(lesson.id)
              && this.hasLessonContent(lesson.content, lesson.lessonContent))
            return nextLesson ? {
              nextLessonRef: `lesson:${nextLesson.id}`,
              nextLessonTitle: nextLesson.title,
            } : {}
          })(),
          ...(entry.projectId && receivedAtByProject.has(entry.projectId)
            ? { receivedAt: receivedAtByProject.get(entry.projectId) }
            : {}),
        }]
      }),
    }
  }

  private async readContinuation(actorRef: string): Promise<LearnerCourseJourneyResult> {
    const userId = requireCanonicalNumericLearningRef(actorRef, 'student')
    const courseIds = [...await this.readAuthorizedCourseIds(userId)]
    if (courseIds.length === 0) return { view: 'continuation', continuation: null }

    const courses = await this.store.course.findMany({
      where: { id: { in: courseIds }, status: 1 },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: { id: true, status: true, sortOrder: true },
    })
    if (courses.length === 0) return { view: 'continuation', continuation: null }

    const authorizedCourseIds = new Set(courses.map(course => course.id))
    const lessons = await this.store.chapter.findMany({
      where: { courseId: { in: courses.map(course => course.id) }, type: 'lesson' },
      orderBy: [{ courseId: 'asc' }, { parentId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        courseId: true,
        parentId: true,
        sortOrder: true,
        type: true,
        title: true,
        content: true,
        lessonContent: true,
        durationMinutes: true,
        updatedAt: true,
      },
    })
    const lessonIds = lessons.map(lesson => lesson.id)
    if (lessonIds.length === 0) return { view: 'continuation', continuation: null }

    const completedRecords = await this.store.studyRecord.findMany({
      where: {
        userId,
        activityType: 'lesson_complete',
        contentType: 'lesson',
        contentId: { in: lessonIds },
      },
      orderBy: [{ recordDate: 'desc' }, { id: 'desc' }],
      select: { contentId: true, recordDate: true },
    })
    const lessonById = new Map(lessons.map(lesson => [lesson.id, lesson]))
    const completedLessonIds = new Set<number>()
    const recentCourseIds: number[] = []
    for (const record of completedRecords) {
      if (record.contentId === null) continue
      const lesson = lessonById.get(record.contentId)
      if (!lesson || !authorizedCourseIds.has(lesson.courseId)) continue
      completedLessonIds.add(lesson.id)
      if (!recentCourseIds.includes(lesson.courseId)) recentCourseIds.push(lesson.courseId)
    }

    const lessonsByCourse = new Map<number, typeof lessons>()
    for (const lesson of lessons) {
      const courseLessons = lessonsByCourse.get(lesson.courseId) ?? []
      courseLessons.push(lesson)
      lessonsByCourse.set(lesson.courseId, courseLessons)
    }
    const candidateCourseIds = [
      ...recentCourseIds,
      ...courses.map(course => course.id).filter(courseId => !recentCourseIds.includes(courseId)),
    ]
    for (const courseId of candidateCourseIds) {
      const course = courses.find(item => item.id === courseId)
      const courseLessons = lessonsByCourse.get(courseId) ?? []
      const completedLessons = courseLessons.filter(lesson => completedLessonIds.has(lesson.id)).length
      const nextLesson = courseLessons.find(lesson => (
        !completedLessonIds.has(lesson.id) && this.hasLessonContent(lesson.content, lesson.lessonContent)
      ))
      if (!course || !nextLesson) continue
      const progress = {
        totalLessons: courseLessons.length,
        completedLessons,
        percent: courseLessons.length > 0 ? Math.round(completedLessons / courseLessons.length * 100) : 0,
      }
      const lessonSourceVersion = this.createVersion({
        schemaVersion: 1,
        course: { id: course.id, status: course.status },
        lesson: {
          id: nextLesson.id,
          courseId: nextLesson.courseId,
          parentId: nextLesson.parentId,
          sortOrder: nextLesson.sortOrder,
          type: nextLesson.type,
          title: nextLesson.title,
          content: nextLesson.content,
          lessonContent: nextLesson.lessonContent,
          durationMinutes: nextLesson.durationMinutes,
          updatedAt: this.toIso(nextLesson.updatedAt),
        },
      })
      return {
        view: 'continuation',
        continuation: {
          courseRef: `course:${course.id}`,
          lessonRef: `lesson:${nextLesson.id}`,
          progress,
          lessonSourceVersion,
          continuationVersion: this.createVersion({
            schemaVersion: 1,
            courseId: course.id,
            lessonId: nextLesson.id,
            completedLessonIds: courseLessons
              .filter(lesson => completedLessonIds.has(lesson.id))
              .map(lesson => lesson.id),
            progress,
            lessonSourceVersion,
          }),
        },
      }
    }
    return { view: 'continuation', continuation: null }
  }

  private async readCourse(actorRef: string, courseRef: string): Promise<LearnerCourseJourneyResult> {
    const userId = requireCanonicalNumericLearningRef(actorRef, 'student')
    const courseId = requireCanonicalNumericLearningRef(courseRef, 'course')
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
    const userId = requireCanonicalNumericLearningRef(actorRef, 'student')
    const lessonId = requireCanonicalNumericLearningRef(lessonRef, 'lesson')
    const lesson = await this.store.chapter.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        courseId: true,
        parentId: true,
        sortOrder: true,
        type: true,
        title: true,
        content: true,
        lessonContent: true,
        durationMinutes: true,
        updatedAt: true,
        parent: { select: { title: true } },
        course: { select: { id: true, name: true, subjectId: true, gradeId: true, status: true } },
      },
    })
    if (!lesson) throw new LearnerCourseJourneyNotFound('lesson')
    const authorizedCourseIds = await this.readAuthorizedCourseIds(userId)
    if (!authorizedCourseIds.has(lesson.courseId)) {
      throw new LearnerCourseJourneyNotFound('lesson')
    }

    const allLessons = await this.store.chapter.findMany({
      where: { courseId: lesson.courseId, type: 'lesson' },
      orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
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
    const completedLessonRefs = [...new Set(completedRecords.flatMap(record => (
      record.contentId === null ? [] : [`lesson:${record.contentId}`]
    )))]
    const completedLessons = completedLessonRefs.length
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
        lessonSourceVersion: createLessonSourceVersion({
          courseId: lesson.courseId,
          courseStatus: lesson.course?.status ?? null,
          lessonId: lesson.id,
          lessonCourseId: lesson.courseId,
          parentId: lesson.parentId,
          sortOrder: lesson.sortOrder,
          type: lesson.type,
          title: lesson.title,
          content: lesson.content,
          lessonContent: lesson.lessonContent,
          durationMinutes: lesson.durationMinutes,
          updatedAt: lesson.updatedAt,
        }),
        progressVersion: createLessonProgressVersion({
          learnerRef: actorRef,
          courseRef: `course:${lesson.courseId}`,
          lessonRefs: allLessons.map(item => `lesson:${item.id}`),
          completedLessonRefs,
        }),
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
    const projectIds = (await readLearnerCourseProjectAccess(this.store, userId))
      .map(item => item.projectId)
    const projectCourses = projectIds.length === 0 ? [] : await this.store.projectCourse.findMany({
      where: { projectId: { in: projectIds } },
      select: { projectId: true, courseId: true },
    })
    const textbookCourses = await this.store.course.findMany({
      where: { status: 1, defaultKnowledgeBaseId: { not: null } },
      select: { id: true },
    })
    return new Set([...projectCourses.map(item => item.courseId), ...textbookCourses.map(item => item.id)])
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

  private hasLessonContent(content: string | null, lessonContent: unknown): boolean {
    return Boolean(content?.trim()) || Boolean(this.buildLessonDisplayContent(lessonContent).trim())
  }

  private createVersion(value: unknown): string {
    return createHash('sha256')
      .update(JSON.stringify(this.normalizeVersionValue(value)))
      .digest('hex')
  }

  private normalizeVersionValue(value: unknown): unknown {
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return value
    }
    if (value instanceof Date) return value.toISOString()
    if (Array.isArray(value)) return value.map(item => this.normalizeVersionValue(item))
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, this.normalizeVersionValue(item)]))
    }
    return null
  }

  private toIso(value: Date | undefined): string | null {
    return value instanceof Date ? value.toISOString() : null
  }

}
