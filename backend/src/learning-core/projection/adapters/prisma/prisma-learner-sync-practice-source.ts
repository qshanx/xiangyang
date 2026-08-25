import { readLearnerCourseProjectAccess } from '../../../implementation/learner-course-project-access'
import { LearningCoreError } from '../../../public/v1/errors'
import type { LearnerSyncPracticeCourse, LearnerSyncPracticeSource } from '../../implementation/learner-sync-practice-source'

export class PrismaLearnerSyncPracticeSource implements LearnerSyncPracticeSource {
  constructor(private readonly prisma: any) {}

  async read(query: { learnerRef: string }): Promise<LearnerSyncPracticeCourse[]> {
    const learnerId = this.toId(query.learnerRef)
    try {
      const projectAccess = await readLearnerCourseProjectAccess(this.prisma, learnerId)
      const projectIds = projectAccess.map(entry => entry.projectId)
      if (projectIds.length === 0) return []

      const projectCourses = await this.prisma.projectCourse.findMany({
        where: { projectId: { in: projectIds } },
        include: {
          project: { select: { id: true, name: true, status: true } },
          course: {
            select: {
              id: true,
              name: true,
              status: true,
              grade: { select: { name: true } },
              subject: { select: { name: true } },
            },
          },
        },
      })
      const courses = new Map<number, any>()
      for (const binding of projectCourses) {
        if (!binding.project || binding.project.status !== 1 || !binding.course || binding.course.status !== 1) continue
        if (!courses.has(binding.courseId)) courses.set(binding.courseId, binding)
      }
      const courseIds = [...courses.keys()]
      if (courseIds.length === 0) return []

      const units = await this.prisma.chapter.findMany({
        where: { courseId: { in: courseIds }, parentId: null },
        orderBy: [{ courseId: 'asc' }, { sortOrder: 'asc' }],
        select: { id: true, courseId: true, title: true },
      })
      const unitIds = units.map((unit: any) => unit.id)
      const lessons = unitIds.length === 0
        ? []
        : await this.prisma.chapter.findMany({
            where: { parentId: { in: unitIds }, type: 'lesson' },
            orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }],
            select: { id: true, courseId: true, parentId: true, title: true },
          })
      const lessonIds = lessons.map((lesson: any) => lesson.id)
      const [questionCounts, records] = await Promise.all([
        lessonIds.length === 0
          ? []
          : this.prisma.question.groupBy({ by: ['chapterId'], where: { chapterId: { in: lessonIds }, status: 1 }, _count: true }),
        lessonIds.length === 0
          ? []
          : this.prisma.studyRecord.findMany({
              where: { userId: learnerId, activityType: 'practice', contentId: { in: lessonIds } },
              select: { contentId: true, recordDate: true, result: true },
            }),
      ])
      const questionCountByLesson = new Map<number, number>(questionCounts.map((item: any) => [item.chapterId, item._count]))
      const practiceByLesson = new Map<number, { completed: number; total: number; lastPractice: Date | null }>()
      for (const record of records) {
        const result = record.result as any
        if (!record.contentId || !result?.total) continue
        const current = practiceByLesson.get(record.contentId) || { completed: 0, total: 0, lastPractice: null }
        current.completed += result.correct || 0
        current.total += result.total || 0
        if (!current.lastPractice || record.recordDate > current.lastPractice) current.lastPractice = record.recordDate
        practiceByLesson.set(record.contentId, current)
      }
      const unitsByCourse = new Map<number, any[]>()
      const unitById = new Map<number, any>()
      for (const unit of units) {
        const courseUnits = unitsByCourse.get(unit.courseId) || []
        courseUnits.push(unit)
        unitsByCourse.set(unit.courseId, courseUnits)
        unitById.set(unit.id, unit)
      }
      const lessonsByCourse = new Map<number, any[]>()
      for (const lesson of lessons) {
        const courseLessons = lessonsByCourse.get(lesson.courseId) || []
        courseLessons.push(lesson)
        lessonsByCourse.set(lesson.courseId, courseLessons)
      }

      return courseIds.map(courseId => {
        const binding = courses.get(courseId)
        const courseUnits = unitsByCourse.get(courseId) || []
        const courseLessons = lessonsByCourse.get(courseId) || []
        return {
          courseRef: `course:${courseId}`,
          courseName: binding.course.name,
          subjectName: binding.course.subject?.name || '',
          gradeName: binding.course.grade?.name || '',
          projectRef: `project:${binding.projectId}`,
          projectName: binding.project.name,
          units: courseUnits.map((unit: any) => ({ unitRef: `chapter:${unit.id}`, title: unit.title })),
          lessons: courseLessons.map((lesson: any) => {
            const practice = practiceByLesson.get(lesson.id)
            const questionCount = questionCountByLesson.get(lesson.id) || 0
            const unit = unitById.get(lesson.parentId)
            return {
              lessonRef: `lesson:${lesson.id}`,
              title: lesson.title,
              unitRef: `chapter:${lesson.parentId}`,
              unitTitle: unit?.title || '',
              hasQuestions: questionCount > 0,
              questionCount,
              completedCount: practice?.completed || 0,
              totalAnswered: practice?.total || 0,
              accuracy: practice && practice.total > 0 ? Math.round(practice.completed / practice.total * 100) : 0,
              lastPractice: practice?.lastPractice || null,
            }
          }),
        }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生同步练习暂时不可用')
    }
  }

  private toId(ref: string): number {
    const id = Number(/^student:(\d+)$/.exec(ref)?.[1])
    if (!Number.isSafeInteger(id) || id <= 0) throw new LearningCoreError('invalid_command', '学生同步练习引用无效')
    return id
  }
}
