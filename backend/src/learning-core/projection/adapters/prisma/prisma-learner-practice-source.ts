import { LearningCoreError } from '../../../public/v1/errors'
import type { LearnerPracticeItem, LearnerPracticeKind, LearnerPracticeSource } from '../../implementation/learner-practice-source'

export class PrismaLearnerPracticeSource implements LearnerPracticeSource {
  constructor(private readonly prisma: any) {}

  async read(query: { learnerRef: string; kind: LearnerPracticeKind }): Promise<LearnerPracticeItem[]> {
    const learnerId = this.toId(query.learnerRef)
    try {
      const records = await this.prisma.studyRecord.findMany({
        where: { userId: learnerId, activityType: 'practice' },
        select: { contentId: true, recordDate: true, result: true },
      })
      const stats = new Map<number, { total: number; correct: number; lastPractice: Date | null }>()
      for (const record of records) {
        const result = record.result as any
        if (!record.contentId || !result?.total) continue
        const current = stats.get(record.contentId) || { total: 0, correct: 0, lastPractice: null }
        current.total += result.total || 0
        current.correct += result.correct || 0
        if (!current.lastPractice || record.recordDate > current.lastPractice) current.lastPractice = record.recordDate
        stats.set(record.contentId, current)
      }
      if (stats.size === 0) return []
      const lessonIds = [...stats.keys()]
      const [lessons, questionCounts] = await Promise.all([
        this.prisma.chapter.findMany({
          where: { id: { in: lessonIds }, type: 'lesson' },
          include: { parent: { select: { title: true } }, course: { select: { id: true, name: true, grade: { select: { name: true } }, subject: { select: { name: true } } } } },
        }),
        this.prisma.question.groupBy({ by: ['chapterId'], where: { chapterId: { in: lessonIds }, status: 1 }, _count: true }),
      ])
      const available = new Map<number, number>(questionCounts.map((item: any) => [item.chapterId, item._count]))
      const items = lessons.flatMap((lesson: any) => {
        const item = stats.get(lesson.id)
        const availableQuestions = available.get(lesson.id) || 0
        if (!item || availableQuestions === 0) return []
        const base: LearnerPracticeItem = {
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          unitTitle: lesson.parent?.title || '',
          courseId: lesson.course?.id,
          courseName: lesson.course?.name || '',
          subjectName: lesson.course?.subject?.name || '',
          gradeName: lesson.course?.grade?.name || '',
          totalQuestions: item.total,
          wrongCount: item.total - item.correct,
          correctCount: item.correct,
          accuracy: Math.round(item.correct / item.total * 100),
          availableQuestions,
          lastPractice: item.lastPractice,
        }
        return [base]
      })
      if (query.kind === 'special') return items.sort((left, right) => left.accuracy - right.accuracy)
      const weak = items.filter(item => item.accuracy < 60).sort((left, right) => left.accuracy - right.accuracy || right.wrongCount - left.wrongCount)
      const review = items.filter(item => item.accuracy >= 60).sort((left, right) => (right.lastPractice?.getTime() || 0) - (left.lastPractice?.getTime() || 0))
      return [
        ...weak.slice(0, 10).map(({ courseId: _courseId, gradeName: _gradeName, ...item }) => ({ ...item, reason: `薄弱项优先推荐 — 正确率仅 ${item.accuracy}%` })),
        ...review.slice(0, 5).map(({ courseId: _courseId, gradeName: _gradeName, ...item }) => ({ ...item, reason: `巩固练习 — 正确率 ${item.accuracy}%` })),
      ]
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '学生练习推荐暂时不可用')
    }
  }

  private toId(ref: string) {
    const id = Number(/^student:(\d+)$/.exec(ref)?.[1])
    if (!Number.isSafeInteger(id) || id <= 0) throw new LearningCoreError('invalid_command', '学生练习引用无效')
    return id
  }
}
