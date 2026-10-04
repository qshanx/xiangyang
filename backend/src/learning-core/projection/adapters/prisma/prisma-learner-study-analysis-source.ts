import { LearningCoreError } from '../../../public/v1/errors'
import type { LearnerStudyAnalysisData, LearnerStudyAnalysisSource } from '../../implementation/learner-study-analysis-source'

export class PrismaLearnerStudyAnalysisSource implements LearnerStudyAnalysisSource {
  constructor(private readonly prisma: any) {}

  async read(query: { learnerRef: string; occurredAt: string }): Promise<LearnerStudyAnalysisData> {
    const learnerId = this.toId(query.learnerRef)
    const occurredAt = new Date(query.occurredAt)
    const sevenDaysAgo = new Date(occurredAt)
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    try {
      const [records, courseIds, unresolvedRows] = await Promise.all([
        this.prisma.studyRecord.findMany({ where: { userId: learnerId }, orderBy: { recordDate: 'desc' } }),
        this.readAuthorizedCourseIds(learnerId),
        this.prisma.wrongQuestion.groupBy({
          by: ['questionId'],
          where: { userId: learnerId, photoSupersededAt: null, wrongCount: { gt: 0 } },
          _count: true,
        }),
      ])
      let totalMinutes = 0
      let lessonCount = 0
      let practiceTotalQuestions = 0
      let practiceCorrect = 0
      const dayMap = new Map<string, { total: number; correct: number }>()
      for (const record of records) {
        if (record.activityType === 'lesson_complete') {
          totalMinutes += record.durationMinutes || 0
          lessonCount += 1
          continue
        }
        if (record.activityType !== 'practice') continue
        const result = record.result as any
        if (result) {
          practiceTotalQuestions += result.total || 0
          practiceCorrect += result.correct || 0
        }
        if (record.recordDate < sevenDaysAgo || !result || result.total <= 0) continue
        const day = record.recordDate.toISOString().slice(0, 10)
        const entry = dayMap.get(day) || { total: 0, correct: 0 }
        entry.total += result.total || 0
        entry.correct += result.correct || 0
        dayMap.set(day, entry)
      }
      const [courseProgress, weakKnowledge] = await Promise.all([
        this.readCourseProgress(learnerId, courseIds),
        this.readWeakKnowledge(unresolvedRows),
      ])
      const totalAvailable = courseProgress.reduce((sum, course) => sum + course.total, 0)
      const totalCompleted = courseProgress.reduce((sum, course) => sum + course.completed, 0)
      const accuracy = practiceTotalQuestions > 0
        ? Math.round(practiceCorrect / practiceTotalQuestions * 100)
        : 0
      const accuracyTrend = this.toAccuracyTrend(dayMap, occurredAt)
      return {
        stats: {
          totalMinutes,
          lessonCount,
          completionRate: totalAvailable > 0 ? Math.round(totalCompleted / totalAvailable * 100) : 0,
          accuracy,
        },
        accuracyTrend,
        courseProgress,
        weakKnowledge,
        suggestions: this.toSuggestions({
          accuracy,
          records,
          occurredAt,
          lessonCount,
          weakKnowledge,
        }),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生学习分析暂时不可用')
    }
  }

  private async readCourseProgress(learnerId: number, courseIds: number[]) {
    if (courseIds.length === 0) return [] as LearnerStudyAnalysisData['courseProgress']
    const [courses, lessons, lessonRecords] = await Promise.all([
      this.prisma.course.findMany({ where: { id: { in: courseIds }, status: 1 }, select: { id: true, name: true } }),
      this.prisma.chapter.findMany({ where: { type: 'lesson', courseId: { in: courseIds } }, select: { id: true, courseId: true } }),
      this.prisma.studyRecord.findMany({
        where: { userId: learnerId, activityType: 'lesson_complete' },
        select: { contentId: true },
      }),
    ])
    const completedLessonIds = new Set(lessonRecords.map((record: any) => record.contentId))
    const byCourse = new Map<number, { total: number; completed: number }>()
    for (const lesson of lessons) {
      const stats = byCourse.get(lesson.courseId) || { total: 0, completed: 0 }
      stats.total += 1
      if (completedLessonIds.has(lesson.id)) stats.completed += 1
      byCourse.set(lesson.courseId, stats)
    }
    return courses.map((course: any) => {
      const stats = byCourse.get(course.id) || { total: 0, completed: 0 }
      return {
        courseId: course.id,
        courseName: course.name,
        completed: stats.completed,
        total: stats.total,
        percent: stats.total > 0 ? Math.round(stats.completed / stats.total * 100) : 0,
      }
    })
  }

  private async readWeakKnowledge(rows: Array<{ questionId: number }>) {
    const questionIds = rows.map(row => row.questionId)
    if (questionIds.length === 0) return [] as LearnerStudyAnalysisData['weakKnowledge']
    const questions = await this.prisma.question.findMany({
      where: { id: { in: questionIds } },
      select: { subjectId: true },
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

  private toAccuracyTrend(dayMap: Map<string, { total: number; correct: number }>, occurredAt: Date) {
    const trend: LearnerStudyAnalysisData['accuracyTrend'] = []
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date(occurredAt)
      date.setDate(date.getDate() - offset)
      const key = date.toISOString().slice(0, 10)
      const entry = dayMap.get(key)
      trend.push({
        date: key.slice(5),
        accuracy: entry && entry.total > 0 ? Math.round(entry.correct / entry.total * 100) : -1,
      })
    }
    return trend
  }

  private toSuggestions(input: {
    accuracy: number
    records: Array<{ recordDate: Date }>
    occurredAt: Date
    lessonCount: number
    weakKnowledge: LearnerStudyAnalysisData['weakKnowledge']
  }) {
    const suggestions: string[] = []
    if (input.accuracy > 0 && input.accuracy < 60) {
      suggestions.push('近期正确率偏低，建议重新学习错误较多的课时，巩固基础后再做练习。')
    }
    const lastRecord = input.records[0]?.recordDate
    if (lastRecord) {
      const daysSinceLast = Math.floor((input.occurredAt.getTime() - lastRecord.getTime()) / 86400000)
      if (daysSinceLast >= 3) suggestions.push(`已连续 ${daysSinceLast} 天未学习，保持学习连续性有助于知识巩固。`)
    }
    const worst = [...input.weakKnowledge].sort((left, right) => right.count - left.count)[0]
    if (worst?.count >= 2) suggestions.push(`${worst.subject} 错误较多（${worst.count}次），建议优先复习该科目。`)
    if (input.lessonCount === 0) suggestions.push('还没有完成过课时学习，去课程页选一门课开始吧！')
    if (suggestions.length === 0) suggestions.push('学习情况良好，继续保持当前节奏！')
    return suggestions
  }

  private async readAuthorizedCourseIds(learnerId: number): Promise<number[]> {
    const [studentProjects, classMemberships] = await Promise.all([
      this.prisma.projectStudent.findMany({ where: { studentId: learnerId, status: 1 }, select: { projectId: true } }),
      this.prisma.classStudent.findMany({ where: { studentId: learnerId, status: 1 }, select: { classId: true } }),
    ])
    const directProjectIds = studentProjects.map((entry: any) => entry.projectId)
    const classProjectIds = classMemberships.length === 0
      ? []
      : await this.prisma.projectClass.findMany({
        where: { classId: { in: classMemberships.map((entry: any) => entry.classId) }, status: 1 },
        select: { projectId: true },
      })
    const projectIds = [...new Set([...directProjectIds, ...classProjectIds.map((entry: any) => entry.projectId)])]
    if (projectIds.length === 0) return []
    const courseBindings = await this.prisma.projectCourse.findMany({
      where: { projectId: { in: projectIds } },
      select: { courseId: true },
    })
    return [...new Set<number>(courseBindings.map((entry: any) => Number(entry.courseId)))]
  }

  private toId(ref: string): number {
    const matched = /^student:(\d+)$/.exec(ref)
    const id = Number(matched?.[1])
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new LearningCoreError('invalid_command', '学生学习分析引用无效')
    }
    return id
  }
}
