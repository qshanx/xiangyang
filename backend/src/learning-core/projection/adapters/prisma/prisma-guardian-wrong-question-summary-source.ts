import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type { GuardianWrongQuestionSummary, GuardianWrongQuestionSummarySource, GuardianWrongQuestionSummarySourceResult } from '../../implementation/guardian-wrong-question-summary-source'

type Clock = () => string
type Point = { id: number; name: string | null; chapter: { subjectId: number | null } | null }
type WrongQuestionRow = { id: number; questionId: number; wrongCount: number; updatedAt: Date; question: { id: number; subjectId: number | null; knowledgePointId: number | null; subject: { id: number; name: string | null } | null; knowledgePoints: Array<{ knowledgePoint: Point | null }> } | null }
export type GuardianWrongQuestionSummaryStore = { user: { findUnique(args: unknown): Promise<{ id: number; name: string | null } | null> }; wrongQuestion: { findMany(args: unknown): Promise<WrongQuestionRow[]> }; knowledgePoint: { findMany(args: unknown): Promise<Point[]> } }
type Row = WrongQuestionRow & { directKnowledgePoint: Point | null }
type Group = { name: string; rows: Row[] }

export class PrismaGuardianWrongQuestionSummarySource implements GuardianWrongQuestionSummarySource {
  constructor(private readonly prisma: GuardianWrongQuestionSummaryStore, private readonly clock: Clock = () => new Date().toISOString()) {}

  async read(query: { learnerRef: string }): Promise<GuardianWrongQuestionSummarySourceResult> {
    try {
      const learnerId = readCanonicalNumericLearningRef(query.learnerRef, 'student')
      if (learnerId === null) return this.unavailable()
      const [child, wrongQuestions] = await Promise.all([
        this.prisma.user.findUnique({ where: { id: learnerId }, select: { id: true, name: true } }),
        this.prisma.wrongQuestion.findMany({
          where: { userId: learnerId, photoSupersededAt: null },
          select: {
            id: true, questionId: true, wrongCount: true, updatedAt: true,
            question: { select: {
              id: true, subjectId: true, knowledgePointId: true,
              subject: { select: { id: true, name: true } },
              knowledgePoints: { select: { knowledgePoint: { select: { id: true, name: true, chapter: { select: { subjectId: true } } } } } },
            } },
          },
        }),
      ])
      const directIds = [...new Set(wrongQuestions.flatMap(row => row.question?.knowledgePointId === null || row.question?.knowledgePointId === undefined ? [] : [row.question.knowledgePointId]))]
      const directPoints = directIds.length === 0 ? [] : await this.prisma.knowledgePoint.findMany({ where: { id: { in: directIds } }, select: { id: true, name: true, chapter: { select: { subjectId: true } } } })
      const directById = new Map(directPoints.map(point => [point.id, point]))
      const displayName = typeof child?.name === 'string' ? child.name.trim() : ''
      const generatedAt = this.clock()
      if (!child || child.id !== learnerId || !displayName || !this.isUtc(generatedAt)) return this.unavailable()
      const seen = new Set<number>(); const subjects = new Map<number, Group>(); const subjectNames = new Map<string, number>()
      for (const item of wrongQuestions) {
        if (seen.has(item.id)) return this.unavailable(); seen.add(item.id)
        const question = item.question
        if (!Number.isSafeInteger(item.id) || item.id <= 0 || !Number.isSafeInteger(item.questionId) || item.questionId <= 0 || !question || !Number.isSafeInteger(question.id) || question.id <= 0 || question.id !== item.questionId || !Number.isSafeInteger(item.wrongCount) || item.wrongCount < 0 || !this.isUtcDate(item.updatedAt) || !Number.isSafeInteger(question.subjectId) || question.subjectId === null || question.subjectId <= 0 || !question.subject || !Number.isSafeInteger(question.subject.id) || question.subject.id <= 0 || question.subject.id !== question.subjectId) return this.unavailable()
        const name = typeof question.subject.name === 'string' ? question.subject.name.trim() : ''
        if (!name || subjectNames.has(name) && subjectNames.get(name) !== question.subjectId) return this.unavailable()
        subjectNames.set(name, question.subjectId)
        const group = subjects.get(question.subjectId) ?? { name, rows: [] }; if (group.name !== name) return this.unavailable()
        group.rows.push({ ...item, directKnowledgePoint: question.knowledgePointId === null ? null : directById.get(question.knowledgePointId) ?? null }); subjects.set(question.subjectId, group)
      }
      return { learnerRef: query.learnerRef, child: { displayName }, generatedAt, freshness: 'current', subjects: [...subjects.values()].map(group => this.subject(group)).sort((a, b) => a.subject.localeCompare(b.subject, 'zh-Hans-CN')) }
    } catch { return this.unavailable() }
  }

  private subject(group: Group) {
    const points = new Map<number, Group>(); const pointNames = new Map<string, number>(); let unclassifiedWrong = 0
    for (const row of group.rows) {
      const question = row.question!; const pointById = new Map<number, Point>(); const relationIds = new Set<number>()
      if (question.knowledgePointId !== null) { if (!row.directKnowledgePoint) throw new Error('missing direct point'); pointById.set(question.knowledgePointId, row.directKnowledgePoint) }
      for (const relation of question.knowledgePoints) { const point = relation.knowledgePoint; if (!point || relationIds.has(point.id)) throw new Error('invalid point relation'); relationIds.add(point.id); pointById.set(point.id, point) }
      if (pointById.size === 0) { unclassifiedWrong += 1; continue }
      for (const [id, point] of pointById) {
        if (!Number.isSafeInteger(id) || id <= 0 || point.id !== id || point.chapter?.subjectId !== question.subjectId) throw new Error('point subject mismatch')
        const name = typeof point.name === 'string' ? point.name.trim() : ''
        if (!name || pointNames.has(name) && pointNames.get(name) !== id) throw new Error('ambiguous point')
        pointNames.set(name, id); const item = points.get(id) ?? { name, rows: [] }; if (item.name !== name) throw new Error('inconsistent point'); item.rows.push(row); points.set(id, item)
      }
    }
    const totalWrong = group.rows.length; const pendingCorrection = group.rows.filter(row => row.wrongCount > 0).length; const corrected = group.rows.filter(row => row.wrongCount === 0).length
    if (totalWrong !== pendingCorrection + corrected || unclassifiedWrong > totalWrong) throw new Error('invalid totals')
    return { subject: group.name, totalWrong, pendingCorrection, corrected, unclassifiedWrong, updatedAt: this.latest(group.rows), knowledgePoints: [...points.values()].map(point => this.point(point)).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN')) }
  }
  private point(group: Group) { const totalWrong = group.rows.length; const pendingCorrection = group.rows.filter(row => row.wrongCount > 0).length; const corrected = group.rows.filter(row => row.wrongCount === 0).length; if (totalWrong !== pendingCorrection + corrected) throw new Error('invalid point totals'); return { name: group.name, totalWrong, pendingCorrection, corrected, updatedAt: this.latest(group.rows) } }
  private latest(rows: Row[]): string { const dates = rows.map(row => row.updatedAt.toISOString()); if (dates.some(value => !this.isUtc(value))) throw new Error('invalid date'); return dates.sort().at(-1)! }
  private isUtc(value: unknown): value is string { const time = typeof value === 'string' ? Date.parse(value) : NaN; return Number.isFinite(time) && new Date(time).toISOString() === value }
  private isUtcDate(value: unknown): value is Date { return value instanceof Date && this.isUtc(value.toISOString()) }
  private unavailable(): GuardianWrongQuestionSummarySourceResult { return { learnerRef: 'student:invalid', freshness: 'unavailable', subjects: [] } }
}
