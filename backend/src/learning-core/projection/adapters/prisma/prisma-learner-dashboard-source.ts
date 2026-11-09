import { LearningCoreError } from '../../../public/v1/errors'
import type { LearningCalendarPolicy } from '../../../public/v1'
import type { LearnerDashboardData, LearnerDashboardSource } from '../../implementation/learner-dashboard-source'

export class PrismaLearnerDashboardSource implements LearnerDashboardSource {
  constructor(private readonly prisma: any, private readonly calendar: Pick<LearningCalendarPolicy, 'localDate' | 'range'>) {}

  async read(query: { learnerRef: string; occurredAt: string }): Promise<LearnerDashboardData> {
    const learnerId = this.toId(query.learnerRef)
    const occurredAt = new Date(query.occurredAt)
    const weekAgo = new Date(occurredAt.getTime() - 7 * 86400000)
    try {
      const { localDate } = await this.calendar.localDate({ learnerRef: `student:${learnerId}`, occurredAt: query.occurredAt })
      const { periodStart, periodEnd } = await this.calendar.range({ startDate: localDate, endDate: localDate })
      const [user, weeklyAggregate, todayAggregate, practiceRecords, lessonRecords, unresolvedRows] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: learnerId },
          include: { studentProfile: { include: { grade: { select: { name: true } } } } },
        }),
        this.prisma.studyRecord.aggregate({
          where: { userId: learnerId, recordDate: { gte: weekAgo } },
          _sum: { durationMinutes: true },
        }),
        this.prisma.studyRecord.aggregate({
          where: { userId: learnerId, recordDate: { gte: new Date(periodStart), lt: new Date(periodEnd) } },
          _sum: { durationMinutes: true },
        }),
        this.readPracticeSummary(learnerId),
        this.prisma.studyRecord.findMany({
          where: { userId: learnerId, activityType: 'lesson_complete' },
          select: { contentId: true, recordDate: true },
          orderBy: { recordDate: 'desc' },
        }),
        this.prisma.wrongQuestion.groupBy({
          by: ['questionId'],
          where: { userId: learnerId, photoSupersededAt: null, wrongCount: { gt: 0 } },
          _count: true,
        }),
      ])
      if (!user) throw new LearningCoreError('not_found', '学习者不存在')

      const totalCorrect = practiceRecords.correct
      const totalQuestions = practiceRecords.total
      const accuracy = totalQuestions > 0 ? Math.round(totalCorrect / totalQuestions * 100) : 0
      const weakKnowledge = await this.readWeakKnowledge(unresolvedRows)
      const recentCourses = await this.readRecentCourses(learnerId, lessonRecords)
      const streakDays = await this.readStreakDays(learnerId, occurredAt)
      const learningIndex = Math.min(100, Math.round(50 + accuracy * 0.3 + streakDays * 3))
      const learningIndexText = learningIndex >= 85
        ? '非常适合学习'
        : learningIndex >= 70
          ? '学习状态良好'
          : learningIndex >= 60
            ? '需要继续稳定'
            : '需要加强学习'
      const hour = occurredAt.getHours()
      const greeting = hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好'
      const weakCount = weakKnowledge.reduce((sum, item) => sum + item.count, 0)

      return {
        profile: {
          greeting,
          name: user.name || '同学',
          gradeName: user.studentProfile?.grade?.name || null,
          learningGoal: user.studentProfile?.learningGoal || null,
          userId: learnerId,
          avatar: user.avatar || '',
        },
        summary: {
          learningIndex,
          learningIndexText,
          weekStudyMinutes: weeklyAggregate._sum.durationMinutes || 0,
          totalPracticeQuestions: totalQuestions,
          accuracy,
          streakDays,
        },
        today: {
          studyMinutes: todayAggregate._sum.durationMinutes || 0,
          completedLessons: lessonRecords.length,
          practiceQuestions: totalQuestions,
          correctQuestions: totalCorrect,
          wrongQuestions: totalQuestions - totalCorrect,
          aiChats: 0,
        },
        quickEntries: {
          courses: { label: '我的课程', badge: '去选课', count: recentCourses.length },
          practice: { label: '练习中心', badge: `今日${totalQuestions}题`, count: totalQuestions },
          teacherChat: { label: '老师对话', badge: '今日0次', count: 0 },
          wrongBook: { label: '错题本', badge: `${weakCount}道待订正`, count: weakCount },
          report: { label: '成长档案', badge: '查看数据', count: 0 },
          profile: { label: '个人中心', badge: '查看资料', completionRate: 50 },
        },
        recentCourses,
        weakPoints: weakKnowledge.map(item => ({
          subject: item.subject,
          knowledgePoint: '',
          wrongCount: item.count,
          badgeText: `${item.count}道待订正`,
          route: '/student/wrong-book',
        })),
        trends: { last7Days: [] },
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生学习看板暂时不可用')
    }
  }

  private async readWeakKnowledge(rows: Array<{ questionId: number }>) {
    const questionIds = rows.map(row => row.questionId)
    if (questionIds.length === 0) return [] as Array<{ subject: string; count: number }>
    const questions = await this.prisma.question.findMany({
      where: { id: { in: questionIds } },
      select: { id: true, subjectId: true },
    })
    const subjectIds = [...new Set(questions.map((question: any) => question.subjectId).filter(Boolean))]
    const subjects = subjectIds.length === 0
      ? []
      : await this.prisma.subject.findMany({ where: { id: { in: subjectIds } }, select: { id: true, name: true } })
    const names = new Map<number, string>(subjects.map((subject: any) => [subject.id, String(subject.name)]))
    const counts = new Map<string, number>()
    for (const question of questions) {
      const name = question.subjectId ? (names.get(question.subjectId) || '未知') : '未知'
      counts.set(name, (counts.get(name) || 0) + 1)
    }
    return [...counts.entries()].map(([subject, count]) => ({ subject, count }))
  }

  private async readRecentCourses(learnerId: number, lessonRecords: Array<{ contentId: number | null; recordDate: Date }>) {
    const lessonIds = lessonRecords.map(record => record.contentId).filter(Boolean) as number[]
    if (lessonIds.length === 0) return [] as LearnerDashboardData['recentCourses']
    const lessons = await this.prisma.chapter.findMany({
      where: { id: { in: lessonIds } },
      select: { id: true, courseId: true },
    })
    const courseIds = [...new Set(lessons.map((lesson: any) => lesson.courseId))]
    if (courseIds.length === 0) return []
    const [courses, allLessons] = await Promise.all([
      this.prisma.course.findMany({
        where: { id: { in: courseIds } },
        include: { subject: { select: { name: true } } },
      }),
      this.prisma.chapter.findMany({
        where: { type: 'lesson', courseId: { in: courseIds } },
        select: { id: true, courseId: true },
      }),
    ])
    const lessonCourseIds = new Map<number, number>(lessons.map((lesson: any) => [lesson.id, lesson.courseId]))
    const lastStudy = new Map<number, string>()
    for (const record of lessonRecords) {
      const courseId = record.contentId ? lessonCourseIds.get(record.contentId) : undefined
      if (courseId && !lastStudy.has(courseId)) lastStudy.set(courseId, record.recordDate.toISOString().slice(0, 10))
    }
    const totals = new Map<number, number>()
    const completed = new Map<number, number>()
    const completedLessonIds = new Set(lessonIds)
    for (const lesson of allLessons) {
      totals.set(lesson.courseId, (totals.get(lesson.courseId) || 0) + 1)
      if (completedLessonIds.has(lesson.id)) completed.set(lesson.courseId, (completed.get(lesson.courseId) || 0) + 1)
    }
    return courses.map((course: any) => {
      const totalLessons = totals.get(course.id) || 0
      const completedLessons = completed.get(course.id) || 0
      return {
        id: course.id,
        name: course.name,
        subject: course.subject?.name || '',
        progress: totalLessons > 0 ? Math.round(completedLessons / totalLessons * 100) : 0,
        lastStudy: lastStudy.get(course.id) || null,
        completedLessons,
        totalLessons,
      }
    })
  }

  private async readPracticeSummary(learnerId: number) {
    const rows = await this.prisma.$queryRaw<Array<{ correct: unknown; total: unknown }>>`
      SELECT
        COALESCE(SUM(CASE
          WHEN jsonb_typeof(result -> 'correct') = 'number'
           AND jsonb_typeof(result -> 'total') = 'number'
          THEN (result ->> 'correct')::numeric ELSE 0 END), 0) AS correct,
        COALESCE(SUM(CASE
          WHEN jsonb_typeof(result -> 'correct') = 'number'
           AND jsonb_typeof(result -> 'total') = 'number'
          THEN (result ->> 'total')::numeric ELSE 0 END), 0) AS total
      FROM study_records
      WHERE user_id = ${learnerId} AND activity_type = 'practice'
    `
    const correct = Number(rows[0]?.correct ?? 0)
    const total = Number(rows[0]?.total ?? 0)
    if (!Number.isFinite(correct) || !Number.isFinite(total)) {
      throw new LearningCoreError('dependency_unavailable', '学生学习看板暂时不可用')
    }
    return { correct, total }
  }

  private async readStreakDays(learnerId: number, occurredAt: Date) {
    const todayStart = new Date(occurredAt.getFullYear(), occurredAt.getMonth(), occurredAt.getDate())
    const windowStart = new Date(todayStart)
    windowStart.setDate(windowStart.getDate() - 366)
    const rows = await this.prisma.studyRecord.groupBy({
      by: ['recordDate'],
      where: { userId: learnerId, recordDate: { gte: windowStart, lt: new Date(todayStart.getTime() + 86400000) } },
    }) as Array<{ recordDate: Date }>
    const activeDays = new Set(rows.map(row => {
      const date = new Date(row.recordDate)
      return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
    }))
    let streakDays = 0
    const cursor = new Date(todayStart)
    while (activeDays.has(Date.UTC(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()))) {
      streakDays += 1
      cursor.setUTCDate(cursor.getUTCDate() - 1)
    }
    return streakDays
  }

  private toId(ref: string) {
    const matched = /^student:(\d+)$/.exec(ref)
    const id = Number(matched?.[1])
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new LearningCoreError('invalid_command', '学生看板引用无效')
    }
    return id
  }
}
