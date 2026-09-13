import type { PrismaClient } from '@prisma/client'
import { observedProgress, progressHistory } from '../../../correction/implementation/wrong-question-progress-history'
import { guardianReportPeriod } from '../../implementation/guardian-report-period'
import type { GuardianProgressReport, GuardianProgressItem, GuardianReportDates } from '../../public/v1/guardian-progress-report'

/** Called only inside the authorized LearningProjection boundary. */
export class PrismaGuardianProgressReportSource {
  constructor(private readonly prisma: PrismaClient, private readonly now = () => new Date()) {}

  async read(learnerId: number, dates: Partial<GuardianReportDates> = {}): Promise<GuardianProgressReport> {
    const now = this.now(), period = guardianReportPeriod(dates, now)
    const rows = await this.prisma.wrongQuestion.findMany({
      where: { userId: learnerId, createdAt: { lte: new Date(period.cutoff) } },
      select: {
        id: true, sourceType: true, createdAt: true, updatedAt: true, coachingState: true,
        question: { select: { subject: { select: { name: true } }, knowledgePointId: true } },
        reviews: { where: { createdAt: { gte: new Date(period.start), lte: new Date(period.cutoff) } }, select: { createdAt: true } },
      },
      orderBy: { id: 'asc' }, take: 5001,
    })
    if (rows.length > 5000) throw new Error('report_population_too_large')
    const pointIds = [...new Set(rows.flatMap(r => r.question.knowledgePointId ? [r.question.knowledgePointId] : []))]
    const points = pointIds.length ? await this.prisma.knowledgePoint.findMany({ where: { id: { in: pointIds } }, select: { id: true, name: true } }) : []
    const names = new Map(points.map(p => [p.id, p.name]))
    const within = (at: string | Date) => { const t = new Date(at).getTime(); return t >= period.start && t <= period.cutoff }
    const items: GuardianProgressItem[] = [], backlog: GuardianProgressItem[] = [], unclassified: GuardianProgressItem[] = []
    let uploaded = 0, processed = 0, completed = 0, unfinished = 0, partial = false
    for (const [index, row] of rows.entries()) {
      const history = progressHistory(row.coachingState)
      const events = history?.events.filter(e => Date.parse(e.at) <= period.cutoff) || []
      const uploadedInPeriod = row.sourceType === 'student_upload' && within(row.createdAt)
      if (uploadedInPeriod) uploaded++
      const inPeriod = events.filter(e => e.activity && within(e.at))
      const processedInPeriod = inPeriod.length > 0 || row.reviews.length > 0
      const firstComplete = events.find(e => e.completed)
      const completedInPeriod = !!firstComplete?.activity && within(firstComplete.at)
      // Old mutable coach JSON cannot establish when earlier actions happened.
      // Untouched newly uploaded rows are the only safe pre-history exception.
      const untouched = row.sourceType === 'student_upload' && row.createdAt.getTime() === row.updatedAt.getTime()
        && observedProgress(row.coachingState).stage === 'not_started'
      const covered = untouched || !!history && Date.parse(history.since) <= Math.max(period.start, row.createdAt.getTime())
      if (!covered) partial = true
      const stage = events.at(-1)?.stage ?? (untouched ? 'not_started' : !period.historical ? observedProgress(row.coachingState).stage : 'unknown')
      const lastActivityAt = [...inPeriod.map(e => e.at), ...row.reviews.map(r => r.createdAt.toISOString())].sort().at(-1) || null
      const lastEvidence = events.at(-1)
      const practiceResult = lastEvidence?.practiceResult ?? (lastEvidence?.practicePassed === true ? 'passed' : 'unverified')
      const item: GuardianProgressItem = { key: `item-${index + 1}`, subject: row.question.subject?.name || '学科待补充', knowledgePoint: names.get(row.question.knowledgePointId!) || null,
        stage, practiceResult, uploadedInPeriod, processedInPeriod, completedInPeriod, lastActivityAt }
      if (processedInPeriod) processed++
      if (completedInPeriod) completed++
      if (within(row.createdAt) || processedInPeriod) {
        items.push(item)
        if (stage !== 'complete' && stage !== 'unknown') unfinished++
      } else if (!covered || stage === 'unknown') unclassified.push(item)
      else if (stage !== 'complete') backlog.push(item)
    }
    items.sort((a, b) => (b.lastActivityAt || '').localeCompare(a.lastActivityAt || ''))
    return {
      period: { from: period.from, to: period.to, asOf: new Date(period.cutoff).toISOString(), timezone: 'Asia/Shanghai' }, generatedAt: now.toISOString(),
      coverage: partial ? 'partial' : 'complete',
      summary: { uploaded, processed: partial ? null : processed, completed: partial ? null : completed, unfinished: partial ? null : unfinished },
      items, backlog, unclassified,
    }
  }
}
