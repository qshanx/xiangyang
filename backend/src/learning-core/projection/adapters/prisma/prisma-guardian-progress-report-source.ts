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
        question: { select: { subject: { select: { name: true } }, knowledgePointId: true, content: true,
          knowledgePoints: { select: { knowledgePoint: { select: { name: true } } } } } },
        reviews: { where: { testCenterAttemptId: null, createdAt: { gte: new Date(period.start), lte: new Date(period.cutoff) } }, select: { createdAt: true } },
        uploadedTrainingSets: { where: { userId: learnerId, status: { in: ['mastered', 'retry_required'] } },
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 1,
          select: { status: true, submittedAnswers: true, updatedAt: true } },
      },
      orderBy: { id: 'asc' }, take: 5001,
    })
    if (rows.length > 5000) throw new Error('report_population_too_large')
    const pointIds = [...new Set(rows.flatMap(r => r.question.knowledgePointId ? [r.question.knowledgePointId] : []))]
    const points = pointIds.length ? await this.prisma.knowledgePoint.findMany({ where: { id: { in: pointIds } }, select: { id: true, name: true } }) : []
    const names = new Map(points.map(p => [p.id, p.name]))
    const within = (at: string | Date) => { const t = new Date(at).getTime(); return t >= period.start && t <= period.cutoff }
    const items: GuardianProgressItem[] = [], backlog: GuardianProgressItem[] = [], unclassified: GuardianProgressItem[] = []
    const legacyItems: NonNullable<GuardianProgressReport['legacyItems']> = []
    let uploaded = 0, processed = 0, completed = 0, unfinished = 0, partial = false
    for (const [index, row] of rows.entries()) {
      const history = progressHistory(row.coachingState)
      const events = history?.events.filter(e => Date.parse(e.at) <= period.cutoff) || []
      const uploadedInPeriod = row.sourceType === 'student_upload' && within(row.createdAt)
      if (uploadedInPeriod) uploaded++
      const inPeriod = events.filter(e => e.activity && within(e.at))
      const set = row.uploadedTrainingSets?.[0]
      const training = trainingResult(set)
      const datedTraining = training && set.updatedAt.getTime() <= period.cutoff ? training : null
      const processedInPeriod = inPeriod.length > 0 || row.reviews.length > 0 || !!datedTraining && within(set.updatedAt)
      const firstComplete = events.find(e => e.completed)
      const completedInPeriod = !!firstComplete?.activity && within(firstComplete.at)
      // Old mutable coach JSON cannot establish when earlier actions happened.
      // Untouched newly uploaded rows are the only safe pre-history exception.
      const untouched = row.sourceType === 'student_upload' && row.createdAt.getTime() === row.updatedAt.getTime()
        && observedProgress(row.coachingState).stage === 'not_started'
      const covered = untouched || !!history && Date.parse(history.since) <= Math.max(period.start, row.createdAt.getTime())
      if (!covered) partial = true
      const stage = events.at(-1)?.stage ?? (untouched ? 'not_started' : !period.historical ? legacyProgress(row.coachingState, datedTraining).stage : 'unknown')
      const lastActivityAt = [...inPeriod.map(e => e.at), ...row.reviews.map(r => r.createdAt.toISOString()),
        ...(datedTraining && within(set.updatedAt) ? [set.updatedAt.toISOString()] : [])].sort().at(-1) || null
      const lastEvidence = events.at(-1)
      const useTraining = datedTraining && (!lastEvidence || set.updatedAt.getTime() > Date.parse(lastEvidence.at))
      const practiceResult = useTraining ? datedTraining.practiceResult : lastEvidence?.practiceResult ?? (lastEvidence?.practicePassed === true ? 'passed' : 'unverified')
      const curriculum = names.get(row.question.knowledgePointId!) || row.question.knowledgePoints?.map(p => p.knowledgePoint.name).slice(0, 3).join('、')
      // Extract labels only; never expose raw question content, answers or coach chat.
      const content = row.question.content as { schemaVersion?: string; knowledgePoints?: unknown } | null
      const labels = content?.schemaVersion === 'student-uploaded-question.v1' && Array.isArray(content.knowledgePoints)
        ? [...new Set(content.knowledgePoints.filter((v): v is string => typeof v === 'string').map(v => v.trim())
          .filter(v => v.length > 0 && v.length <= 40 && !/[\r\n<>@]|https?:|\d{7,}/i.test(v)))].slice(0, 3) : []
      const knowledgePoint = curriculum || labels.join('、') || null
      const item: GuardianProgressItem = { key: `item-${index + 1}`, subject: row.question.subject?.name || '学科待补充', knowledgePoint,
        knowledgePointSource: curriculum ? 'curriculum' : labels.length ? 'ai' : 'unavailable',
        stage, practiceResult, practiceBasis: useTraining ? datedTraining.practiceBasis : lastEvidence?.practiceBasis ?? null, uploadedInPeriod, processedInPeriod, completedInPeriod, lastActivityAt }
      if (!covered) {
        const snapshot = legacyProgress(row.coachingState, training)
        legacyItems.push({ key: item.key, subject: item.subject, knowledgePoint: item.knowledgePoint,
          knowledgePointSource: item.knowledgePointSource, ...snapshot })
      }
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
      confirmedSummary: { processed, completed, unfinished }, items, backlog, unclassified, legacyItems,
    }
  }
}

type PracticeEvidence = Pick<GuardianProgressItem, 'practiceResult' | 'practiceBasis'>
function trainingResult(set: any): PracticeEvidence | null {
  if (!set || !['mastered', 'retry_required'].includes(set.status) || !Array.isArray(set.submittedAnswers)
    || set.submittedAnswers.length !== 5 || !set.submittedAnswers.every((a: any) => typeof a?.correct === 'boolean')) return null
  const passed = set.submittedAnswers.every((a: any) => a.correct)
  if (passed !== (set.status === 'mastered')) return null
  return { practiceResult: passed ? 'passed' : 'needs_review', practiceBasis: passed ? 'variant_passed' : 'variant_failed' }
}

function legacyProgress(value: any, training: PracticeEvidence | null) {
  const state = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const practice = state.dialoguePractice
  const assessed = practice?.status === 'complete' && Array.isArray(practice.rounds)
    && practice.rounds.some((r: any) => Array.isArray(r.responses) && r.responses.some((a: any) => ['correct', 'incorrect', 'unclear'].includes(a?.verdict)))
  const dialogue: PracticeEvidence | null = assessed && ['passed', 'needs_review'].includes(practice.endReason)
    ? { practiceResult: practice.endReason, practiceBasis: practice.endReason === 'passed' ? 'dialogue_passed' : 'dialogue_needs_review' } : null
  const last = progressHistory(state)?.events.at(-1)
  const recorded: PracticeEvidence | null = last?.practiceResult && last.practiceResult !== 'unverified'
    ? { practiceResult: last.practiceResult, practiceBasis: last.practiceBasis ?? null } : last?.practicePassed ? { practiceResult: 'passed', practiceBasis: null } : null
  // Undated sources cannot be ordered against each other. Conflicts stay unverified.
  const evidence = recorded ?? (dialogue && training && dialogue.practiceResult !== training.practiceResult ? null : dialogue ?? training)
  const observed = observedProgress({ ...state, dialoguePractice: { ...practice, endReason: undefined } },
    evidence ? evidence.practiceResult === 'passed' : undefined)
  return { stage: observed.stage, practiceResult: evidence?.practiceResult ?? 'unverified', practiceBasis: evidence?.practiceBasis ?? null }
}
