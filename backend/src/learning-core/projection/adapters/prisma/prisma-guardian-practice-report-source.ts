import type { PrismaClient } from '@prisma/client'
import type { GuardianPracticeReport } from '../../public/v1/guardian-practice-report'
import { PrismaGuardianProgressReportSource } from './prisma-guardian-progress-report-source'
import type { GuardianReportDates } from '../../public/v1/guardian-progress-report'

// Private read source. Called only after LearningAccess has authorized this learner.
export class PrismaGuardianPracticeReportSource {
  constructor(private readonly prisma: PrismaClient, private readonly now = () => new Date()) {}

  readProgress(dates: Partial<GuardianReportDates>, learnerId: number) {
    return new PrismaGuardianProgressReportSource(this.prisma, this.now).read(learnerId, dates)
  }

  async read(learnerId: number): Promise<GuardianPracticeReport> {
    const until = this.now()
    const localDay = new Date(until.getTime() + 8 * 3600000).toISOString().slice(0, 10)
    const from = new Date(new Date(`${localDay}T00:00:00+08:00`).getTime() - 6 * 86400000)
    const range = { gte: from, lte: until }
    const reviews = await this.prisma.wrongQuestionReview.findMany({
      where: { userId: learnerId, testCenterAttemptId: null, createdAt: range, reviewResult: { not: 2 }, wrongQuestion: { userId: learnerId } },
      select: { id: true, wrongQuestionId: true, reviewResult: true, createdAt: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 5001,
    })
    let partial = false
    // Older databases may not yet contain these sources. A schema gap is shown as
    // partial coverage; connection/query failures must fail, never masquerade as zero.
    const optional = async <T>(read: () => Promise<T[]>): Promise<T[]> => {
      try { return await read() } catch (error) {
        if ((error as { code?: string }).code === 'P2021') { partial = true; return [] }
        throw error
      }
    }
    const sets = await optional(() => this.prisma.studentUploadedWrongQuestionTrainingSet.findMany({
      where: { userId: learnerId, updatedAt: range, status: { in: ['mastered', 'retry_required'] }, wrongQuestion: { userId: learnerId } },
      select: { wrongQuestionId: true, submittedAnswers: true, updatedAt: true }, take: 5001,
    }))
    const variants = await optional(() => this.prisma.learningEvidenceRecord.findMany({
      where: { learnerId, occurredAt: range, behaviorType: 'practice_submitted', sourceType: 'practice', sourceRef: { startsWith: 'variant-practice:wrong-question:' } },
      select: { sourceRef: true, result: true, occurredAt: true }, take: 5001,
    }))
    if ([reviews, sets, variants].some(rows => rows.length > 5000)) throw new Error('report_range_too_large')
    type Progress = { correction: 'correct' | 'incorrect' | 'unrecorded'; answered: number; correct: number; last: Date }
    const progress = new Map<number, Progress>()
    const at = (id: number, date: Date) => {
      if (!Number.isSafeInteger(id) || id <= 0) throw new Error('invalid_report_reference')
      const item = progress.get(id) ?? { correction: 'unrecorded', answered: 0, correct: 0, last: date }
      if (date > item.last) item.last = date
      progress.set(id, item)
      return item
    }
    for (const review of reviews) {
      if (review.reviewResult !== 0 && review.reviewResult !== 1) {
        // An unknown latest result must not preserve an earlier "correct" verdict.
        throw new Error('invalid_correction_result')
      }
      at(review.wrongQuestionId, review.createdAt).correction = review.reviewResult === 1 ? 'correct' : 'incorrect'
    }
    for (const set of sets) {
      if (!Array.isArray(set.submittedAnswers) || !set.submittedAnswers.length) { partial = true; continue }
      for (const answer of set.submittedAnswers) {
        const value = answer as { correct?: unknown } | null
        if (typeof value?.correct !== 'boolean') { partial = true; continue }
        const item = at(set.wrongQuestionId, set.updatedAt)
        item.answered++; if (value.correct) item.correct++
      }
    }
    for (const variant of variants) {
      const match = /^variant-practice:wrong-question:(\d+):question:\d+$/.exec(variant.sourceRef)
      const result = variant.result as { correct?: unknown } | null
      if (!match || typeof result?.correct !== 'boolean') { partial = true; continue }
      const item = at(Number(match[1]), variant.occurredAt)
      item.answered++; if (result.correct) item.correct++
    }
    const rows = progress.size ? await this.prisma.wrongQuestion.findMany({
      where: { userId: learnerId, id: { in: [...progress.keys()] } },
      select: { id: true, question: { select: { knowledgePointId: true, subject: { select: { name: true } } } } },
    }) : []
    if (rows.length !== progress.size) throw new Error('report_learner_mismatch')
    const pointIds = [...new Set(rows.flatMap(row => row.question.knowledgePointId ? [row.question.knowledgePointId] : []))]
    const points = pointIds.length ? await this.prisma.knowledgePoint.findMany({ where: { id: { in: pointIds } }, select: { id: true, name: true } }) : []
    const names = new Map(points.map(point => [point.id, point.name]))
    const items = rows.map(row => {
      const item = progress.get(row.id)!
      return {
        subject: row.question.subject?.name || '学科待补充',
        knowledgePoint: names.get(row.question.knowledgePointId!) || null,
        correction: item.correction,
        variant: { answered: item.answered, correct: item.correct },
        lastPracticedAt: item.last.toISOString(),
      }
    }).sort((a, b) => b.lastPracticedAt.localeCompare(a.lastPracticedAt))
    return {
      period: { from: from.toISOString(), until: until.toISOString() }, generatedAt: until.toISOString(),
      coverage: partial ? 'partial' : 'complete',
      summary: {
        practiced: items.length, corrected: items.filter(item => item.correction === 'correct').length,
        needsPractice: items.filter(item => item.correction === 'incorrect').length,
        variantOnly: items.filter(item => item.correction === 'unrecorded').length,
      }, items,
    }
  }
}
