import {
  TeacherClassCourseProgressInvalidStateError,
  type TeacherClassCourseProgressSnapshot,
  type TeacherClassCourseProgressSource,
} from '../../implementation/teacher-class-course-progress-source'
import type { PrismaClient } from '@prisma/client'
import type { QuestionSupply } from '../../../content/public/v1'

export class PrismaTeacherClassCourseProgressSource implements TeacherClassCourseProgressSource {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly questions: Pick<QuestionSupply, 'countAvailableForLessons'>,
  ) {}

  async read(query: { classRef: string; includePreparation?: boolean }): Promise<TeacherClassCourseProgressSnapshot> {
    const classId = this.id(query.classRef, 'class')
    try {
      const projectClasses = await this.prisma.projectClass.findMany({
        where: { classId, status: 1, class: { status: 1 }, project: { status: 1 } },
        select: { projectId: true },
      })
      const projectIds = [...new Set(projectClasses.map((item: { projectId: number }) => item.projectId))]
      if (projectIds.length === 0) return { courses: [] }

      const [bindings, memberships] = await Promise.all([
        this.prisma.projectCourse.findMany({
          where: { projectId: { in: projectIds }, course: { status: 1 } },
          select: { courseId: true, course: { select: { id: true, name: true } } },
        }),
        this.prisma.classStudent.findMany({
          where: { classId, status: 1, student: { status: 1, roles: { some: { role: { name: 'student' } } } } },
          select: { studentId: true },
        }),
      ])
      const courses = new Map<number, { id: number; title: string }>()
      for (const binding of bindings) {
        if (!binding.course || binding.course.id !== binding.courseId || !this.text(binding.course.name)) {
          throw new TeacherClassCourseProgressInvalidStateError('invalid_course_binding')
        }
        courses.set(binding.courseId, { id: binding.course.id, title: binding.course.name.trim() })
      }
      const learnerIds = [...new Set(memberships.map((item: { studentId: number }) => item.studentId))]
      if (learnerIds.length !== memberships.length || learnerIds.some(id => !Number.isSafeInteger(id) || id < 1)) {
        throw new TeacherClassCourseProgressInvalidStateError('invalid_class_membership')
      }
      const courseIds = [...courses.keys()].sort((left, right) => left - right)
      if (courseIds.length === 0) return { courses: [] }

      const lessons = await this.prisma.chapter.findMany({
        where: { courseId: { in: courseIds }, type: 'lesson' },
        select: { id: true, courseId: true, title: true, parentId: true, sortOrder: true },
        orderBy: [{ courseId: 'asc' }, { parentId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      })
      const lessonIds = lessons.map((lesson: { id: number }) => lesson.id)
      const records = learnerIds.length === 0 || lessonIds.length === 0
        ? []
        : await this.prisma.studyRecord.findMany({
            where: {
              userId: { in: learnerIds },
              activityType: 'lesson_complete',
              contentType: 'lesson',
              contentId: { in: lessonIds },
            },
            select: { userId: true, contentId: true },
          })
      const lessonCourse = new Map<number, number>()
      const lessonsByCourse = new Map<number, Array<{ id: number; title: string }>>()
      const totals = new Map<number, number>()
      for (const lesson of lessons) {
        if (!courses.has(lesson.courseId) || !Number.isSafeInteger(lesson.id) || lesson.id < 1 || !this.text(lesson.title)) {
          throw new TeacherClassCourseProgressInvalidStateError('invalid_lesson')
        }
        lessonCourse.set(lesson.id, lesson.courseId)
        const inCourse = lessonsByCourse.get(lesson.courseId) ?? []
        inCourse.push({ id: lesson.id, title: lesson.title.trim() })
        lessonsByCourse.set(lesson.courseId, inCourse)
        totals.set(lesson.courseId, (totals.get(lesson.courseId) ?? 0) + 1)
      }
      const completed = new Map<number, number>()
      const completedByLesson = new Map<number, number>()
      const seenSlots = new Set<string>()
      for (const record of records) {
        const courseId = record.contentId === null ? undefined : lessonCourse.get(record.contentId)
        if (!learnerIds.includes(record.userId) || courseId === undefined) {
          throw new TeacherClassCourseProgressInvalidStateError('invalid_completion_record')
        }
        const slot = `${record.userId}:${record.contentId}`
        if (seenSlots.has(slot)) continue
        seenSlots.add(slot)
        completed.set(courseId, (completed.get(courseId) ?? 0) + 1)
        completedByLesson.set(record.contentId!, (completedByLesson.get(record.contentId!) ?? 0) + 1)
      }
      const availableByLesson = new Map<number, number>()
      if (query.includePreparation) {
        const availability = await this.questions.countAvailableForLessons({
          lessonRefs: lessons.map((lesson: { id: number }) => `lesson:${lesson.id}`),
        })
        if (availability.length !== lessons.length) throw new TeacherClassCourseProgressInvalidStateError('invalid_question_availability')
        for (const item of availability) {
          const lessonId = this.id(item.lessonRef, 'lesson')
          if (!lessonCourse.has(lessonId) || !Number.isSafeInteger(item.availableQuestionCount) || item.availableQuestionCount < 0 || availableByLesson.has(lessonId)) {
            throw new TeacherClassCourseProgressInvalidStateError('invalid_question_availability')
          }
          availableByLesson.set(lessonId, item.availableQuestionCount)
        }
      }
      return {
        courses: courseIds.map(courseId => {
          const totalLessons = totals.get(courseId) ?? 0
          const totalLessonSlots = learnerIds.length * totalLessons
          const completedLessonSlots = completed.get(courseId) ?? 0
          if (!Number.isSafeInteger(totalLessonSlots) || completedLessonSlots > totalLessonSlots) {
            throw new TeacherClassCourseProgressInvalidStateError('invalid_course_totals')
          }
          return {
            courseRef: `course:${courseId}`,
            courseTitle: courses.get(courseId)!.title,
            learnerCount: learnerIds.length,
            totalLessons,
            totalLessonSlots,
            completedLessonSlots,
            completionRate: totalLessonSlots === 0 ? 0 : Math.round(completedLessonSlots / totalLessonSlots * 100),
            ...(query.includePreparation ? { lessons: (lessonsByCourse.get(courseId) ?? []).map(lesson => {
              const completedLessonSlots = completedByLesson.get(lesson.id) ?? 0
              const totalLessonSlots = learnerIds.length
              if (completedLessonSlots > totalLessonSlots) throw new TeacherClassCourseProgressInvalidStateError('invalid_lesson_totals')
              return {
                lessonRef: `lesson:${lesson.id}`,
                lessonTitle: lesson.title,
                totalLessonSlots,
                completedLessonSlots,
                completionRate: totalLessonSlots === 0 ? 0 : Math.round(completedLessonSlots / totalLessonSlots * 100),
                availableQuestionCount: availableByLesson.get(lesson.id) ?? 0,
              }
            }) } : {}),
          }
        }),
      }
    } catch (error) {
      if (error instanceof TeacherClassCourseProgressInvalidStateError) throw error
      throw error
    }
  }

  private id(ref: string, prefix: string): number {
    const id = Number(new RegExp(`^${prefix}:(\\d+)$`).exec(ref)?.[1])
    if (!Number.isSafeInteger(id) || id < 1) throw new TeacherClassCourseProgressInvalidStateError('invalid_ref')
    return id
  }

  private text(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }
}
