import type { Prisma, PrismaClient } from '@prisma/client'
import type { WrongQuestionBookLegacyItem, WrongQuestionBookSummary } from '../implementation/wrong-question-book-legacy'
import { PRIVATE_COACH_CARD_ORIGIN } from '../public/v1/coach-card-wrong-question-owner.interface'
import { isPrivateCoachCardSource } from './prisma/coach-card-wrong-questions'
import type { WrongQuestionBookReader } from '../implementation/wrong-question-book-reader'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import { IMAGE_FIRST_WRONG_QUESTION_TITLE } from './prisma/uploaded-wrong-question-state'
import { localDateRangeBoundsUtc, resolveLearningTimezone } from '../../calendar/learning-calendar-policy'
import { projectWrongQuestionReflection, type WrongQuestionReflection, type WrongQuestionReflectionRange } from '../implementation/wrong-question-reflection'
import { projectReviewSchedule, reviewDateOffset, reviewLocalDate } from '../implementation/wrong-question-review-schedule'

const reviewScheduleSelect = {
  reviewAnchorDate: true,
  reviewCycleId: true,
  reviewCompletedThrough: true,
} satisfies Prisma.WrongQuestionSelect

const wrongQuestionSelect = {
  id: true,
  notebookId: true,
  questionId: true,
  sourceType: true,
  sourceContextRef: true,
  sourceContentVersion: true,
  correctionStatus: true,
  stateVersion: true,
  errorOccurrenceCount: true,
  sourceVersion: true,
  userAnswer: true,
  correctAnswer: true,
  errorReason: true,
  wrongCount: true,
  ...reviewScheduleSelect,
  uploadCoachCard: true,
  sourceImage: { select: { id: true } },
  coachingState: true,
  photoStudyCandidate: { select: { regions: true, source: true, session: { select: { coachingState: true } } } },
  createdAt: true,
} satisfies Prisma.WrongQuestionSelect

const questionSelect = {
  id: true,
  type: true,
  subjectId: true,
  createdById: true,
  origin: true,
  status: true,
  chapterId: true,
  knowledgePointId: true,
  authoringState: true,
  reviewStatus: true,
  reviewVersion: true,
  contentHash: true,
  sourceRef: true,
  correctAnswer: true,
  title: true,
  analysis: true,
  chapter: {
    select: {
      id: true,
      title: true,
      courseId: true,
      course: { select: { name: true } },
    },
  },
  knowledgePoints: {
    select: { knowledgePointId: true, knowledgePoint: { select: { id: true, name: true, chapterId: true } } },
  },
  options: {
    select: { label: true, content: true },
    orderBy: { sortOrder: 'asc' },
  },
} satisfies Prisma.QuestionSelect

const subjectSelect = {
  id: true,
  name: true,
} satisfies Prisma.SubjectSelect

const reflectionSelect = {
  id: true,
  questionId: true,
  sourceType: true,
  createdAt: true,
  lastWrongAt: true,
  question: { select: { title: true, reviewStatus: true, subject: { select: { name: true } } } },
} satisfies Prisma.WrongQuestionSelect

const reflectionReviewSelect = {
  id: true, reviewResult: true, submittedAnswer: true, createdAt: true,
} satisfies Prisma.WrongQuestionReviewSelect

type ReflectionRow = Prisma.WrongQuestionGetPayload<{ select: typeof reflectionSelect }> & {
  reviews: Prisma.WrongQuestionReviewGetPayload<{ select: typeof reflectionReviewSelect }>[]
}

const reflectionDays: Record<WrongQuestionReflectionRange, number> = { today: 1, week: 7, month: 30 }

type WrongQuestionRow = Prisma.WrongQuestionGetPayload<{ select: typeof wrongQuestionSelect }>
type QuestionRow = Prisma.QuestionGetPayload<{ select: typeof questionSelect }>
type SubjectRow = Prisma.SubjectGetPayload<{ select: typeof subjectSelect }>

type WrongQuestionSummaryWhere = {
  userId: number
  photoSupersededAt?: null
  wrongCount?: { gt: number } | { equals: 0 }
  OR?: Array<Record<string, unknown>>
  photoStudyCandidate?: { session: null } | { session: { coachingState: { path: string[]; not: number } } }
  coachingState?: { path: string[]; not: number }
}

type WrongQuestionBookStore = {
  wrongQuestion: {
    findMany(args: {
      where: { userId: number; photoSupersededAt?: null }
      orderBy: { createdAt: 'desc' }
      select: typeof wrongQuestionSelect
    }): Promise<WrongQuestionRow[]>
    countSummary(args: { where: WrongQuestionSummaryWhere }): Promise<number>
    findNextSummary(args: {
      where: WrongQuestionSummaryWhere
      orderBy: { createdAt: 'desc' }
      select: { id: true }
    }): Promise<{ id: number } | null>
    findReflection?(userId: number, start: Date, end: Date): Promise<ReflectionRow[]>
    findReviewSummary?(userId: number, latestAnchorDate: Date): Promise<Array<Pick<
      WrongQuestionRow, 'id' | keyof typeof reviewScheduleSelect
    > & { question: { title: string } }>>
  }
  question: {
    findMany(args: {
      where: { id: { in: number[] } }
      select: typeof questionSelect
    }): Promise<QuestionRow[]>
  }
  subject: {
    findMany(args: {
      where: { id: { in: number[] } }
      select: typeof subjectSelect
    }): Promise<SubjectRow[]>
  }
}

// First publication writes one fact per learner, submission and frozen question.
// The legacy counter can include older results with no fact. Never add the two.
async function reconcileTestErrors(prisma: PrismaClient, userId: number, rows: WrongQuestionRow[]) {
  if (!rows.some(row => row.sourceType === 'test_center' && row.sourceContextRef && row.errorOccurrenceCount !== null)) return rows

  const counts = await prisma.$queryRaw<Array<{ id: number; context: string; errors: number }>>`
    SELECT w.id, w.source_context_ref AS context, COUNT(*)::int AS errors
    FROM wrong_questions w
    JOIN learner_question_attempts f ON f.learner_id = w.user_id AND f.question_id = w.question_id
    JOIN test_center_attempts a ON a.student_id = f.learner_id AND f.source_ref = 'test_center:' || a.id
    JOIN test_center_tasks t ON t.id = a.task_id
    JOIN test_center_versions v ON v.id = t.version_id
    JOIN questions q ON q.id = f.question_id
    WHERE w.user_id = ${userId} AND w.source_type = 'test_center' AND w.photo_superseded_at IS NULL
      AND f.source_type = 'test_center' AND f.attempt_number = 1 AND a.state = 'published'
      AND f.outcome IN ('incorrect', 'partial') AND f.earned_score < f.max_score
      AND q.origin = 'test_center' AND q.content_version = f.question_content_version
      AND q.content_hash = f.question_content_hash
      AND q.source_ref = 'test:' || v.paper_id || ':' || v.revision || ':' || (q.content->>'id')
      AND f.attempt_ref = 'test-attempt:' || a.id || ':question:' || (q.content->>'id')
    GROUP BY w.id
    HAVING bool_or(w.source_context_ref = 'test-attempt:' || a.id)
  `
  const byId = new Map(counts.map(count => [count.id, count]))
  return rows.map(row => {
    const count = byId.get(row.id)
    if (!count || row.sourceType !== 'test_center' || row.sourceContextRef !== count.context
      || row.errorOccurrenceCount === null || row.errorOccurrenceCount >= count.errors) return row
    return { ...row, errorOccurrenceCount: count.errors }
  })
}

export function createPrismaWrongQuestionBookStore(prisma: PrismaClient): WrongQuestionBookStore {
  return {
    wrongQuestion: {
      findMany: async args => reconcileTestErrors(prisma, args.where.userId, await prisma.wrongQuestion.findMany(args)),
      countSummary: args => prisma.wrongQuestion.count(args),
      findNextSummary: args => prisma.wrongQuestion.findFirst(args),
      findReflection: (userId, start, end) => {
        const dates = { gte: start, lt: end }
        return prisma.wrongQuestion.findMany({
          where: {
            userId,
            photoSupersededAt: null,
            AND: [
              { OR: [{ question: { origin: { not: PRIVATE_COACH_CARD_ORIGIN } } }, { question: { createdById: userId } }] },
              { OR: [
                { createdAt: dates },
                { lastWrongAt: dates },
                { reviews: { some: { userId, testCenterAttemptId: null, createdAt: dates } } },
              ] },
            ],
          },
          select: {
            ...reflectionSelect,
            reviews: {
              where: { userId, testCenterAttemptId: null, createdAt: { lt: end } },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              take: 1,
              select: reflectionReviewSelect,
            },
          },
        })
      },
      findReviewSummary: (userId, latestAnchorDate) => prisma.wrongQuestion.findMany({
        where: {
          userId,
          photoSupersededAt: null,
          wrongCount: 0,
          OR: [{ correctionStatus: null }, { correctionStatus: 'resolved' }],
          sourceType: { not: 'student_upload' },
          question: { reviewStatus: { not: 'retired' } },
          reviewAnchorDate: { lte: latestAnchorDate },
          reviewCycleId: { not: null },
          reviewCompletedThrough: { in: [0, 3] },
        },
        select: { id: true, ...reviewScheduleSelect, question: { select: { title: true } } },
      }),
    },
    question: {
      findMany: args => prisma.question.findMany(args),
    },
    subject: {
      findMany: args => prisma.subject.findMany(args),
    },
  }
}

export class PrismaWrongQuestionBookReader implements WrongQuestionBookReader {
  constructor(private readonly store: WrongQuestionBookStore) {}

  async reflection(actorRef: string, range: WrongQuestionReflectionRange): Promise<WrongQuestionReflection> {
    const userId = requireCanonicalNumericLearningRef(actorRef, 'student')
    if (!this.store.wrongQuestion.findReflection) throw new Error('wrong question reflection store missing')
    const today = reviewLocalDate(new Date())
    const localStart = reviewDateOffset(new Date(today), 1 - reflectionDays[range]).toISOString().slice(0, 10)
    const { periodStart, periodEnd } = localDateRangeBoundsUtc({
      startDate: localStart,
      endDate: today,
      timezone: resolveLearningTimezone(),
    })
    const start = new Date(periodStart)
    const rows = await this.store.wrongQuestion.findReflection(userId, start, new Date(periodEnd))
    return projectWrongQuestionReflection(rows, range, today, start)
  }

  async list(actorRef: string): Promise<WrongQuestionBookLegacyItem[]> {
    const userId = requireCanonicalNumericLearningRef(actorRef, 'student')
    const today = reviewLocalDate(new Date())
    const wrongQuestions = await this.store.wrongQuestion.findMany({
      where: { userId, photoSupersededAt: null },
      orderBy: { createdAt: 'desc' },
      select: wrongQuestionSelect,
    })
    const questionIds = wrongQuestions.map(item => item.questionId)
    const questions = await this.store.question.findMany({
      where: { id: { in: questionIds } },
      select: questionSelect,
    })
    const questionById = new Map(questions.map(question => [question.id, question]))
    const subjectIds = [...new Set(
      questions.flatMap(question => question.subjectId === null ? [] : [question.subjectId]),
    )]
    const subjects = subjectIds.length === 0
      ? []
      : await this.store.subject.findMany({
          where: { id: { in: subjectIds } },
          select: subjectSelect,
        })
    const subjectById = new Map(subjects.map(subject => [subject.id, subject.name]))

    return wrongQuestions.map(item => {
      const question = questionById.get(item.questionId)
      const reviewSchedule = item.wrongCount === 0 && (item.correctionStatus == null || item.correctionStatus === 'resolved')
        && item.sourceType !== 'student_upload' && question && question.reviewStatus !== 'retired'
        ? projectReviewSchedule(item, today)
        : undefined
      const canCorrectOriginal = item.sourceType === PRIVATE_COACH_CARD_ORIGIN && item.correctionStatus === 'pending'
        && item.wrongCount > 0 && Number.isSafeInteger(item.stateVersion) && Number(item.stateVersion) > 0
        && Number.isSafeInteger(item.errorOccurrenceCount) && Number(item.errorOccurrenceCount) > 0
        && typeof item.sourceVersion === 'string' && /^[a-f0-9]{64}$/.test(item.sourceVersion)
        && question && isPrivateCoachCardSource({ ...item, userId, question })
      const uploaded = uploadedQuestion(item.uploadCoachCard)
      const recognized = (item.uploadCoachCard as any)?.knowledgeTags?.recognizedQuestion
      const recognizedQuestion = uploadedQuestion(recognized)
      const uploadedTitle = uploaded.title === IMAGE_FIRST_WRONG_QUESTION_TITLE ? '' : uploaded.title
      const subject = question?.subjectId === null || question?.subjectId === undefined
        ? typeof recognized?.subject === 'string' ? recognized.subject : undefined
        : subjectById.get(question.subjectId)
      const matchedKnowledgePoints = question?.knowledgePoints.flatMap(link => link.knowledgePoint?.name ? [link.knowledgePoint.name] : []) || []
      const catalogKnowledgePoints = question?.knowledgePoints.flatMap(({ knowledgePoint: point }) => {
        if (!Number.isSafeInteger(point?.id) || point.id < 1 || !point.name.trim()) return []
        const chapter = question?.chapter
        return [{
          ref: `knowledge-point:${point.id}`,
          name: point.name,
          ...(chapter && point.chapterId === chapter.id && chapter.title.trim() ? { chapterTitle: chapter.title } : {}),
        }]
      }) || []
      const candidateKnowledgePoints = uploadedKnowledgePoints(item.uploadCoachCard)
      const privateTags = (item.uploadCoachCard as any)?.knowledgeTags
      const hasPrivateTags = Number.isSafeInteger(privateTags?.revision) && privateTags.revision > 0 && Array.isArray(privateTags.labels)
      const knowledgePoints = hasPrivateTags ? privateTags.labels.filter((label: unknown): label is string => typeof label === 'string') : matchedKnowledgePoints.length ? matchedKnowledgePoints : candidateKnowledgePoints
      const coachingState = (item.photoStudyCandidate?.session?.coachingState ?? item.coachingState) as any
      const completedAt = (coachingState?.conversation?.completion ?? coachingState?.completion)?.completedAt
      return {
        wrongQuestionRef: `wrong-question:${item.id}`,
        ...(canCorrectOriginal ? { canCorrectOriginal: true as const } : {}),
        notebookId: item.notebookId ?? null,
        questionRef: `question:${item.questionId}`,
        ...(subject ? { subject } : {}),
        title: uploadedTitle || recognizedQuestion.title || uploaded.title || question?.title || '',
        ...(uploaded.type || question?.type ? { questionType: uploaded.type || question?.type } : {}),
        ...(question?.chapter?.course?.name
          ? { sourceCourseName: question.chapter.course.name }
          : {}),
        ...(question?.chapter?.title
          ? { sourceLessonTitle: question.chapter.title }
          : {}),
        knowledgePoints,
        knowledgePointStatus: hasPrivateTags ? !knowledgePoints.length ? 'missing' : privateTags.status === 'matched' ? 'matched' : 'pending' : matchedKnowledgePoints.length ? 'matched' : candidateKnowledgePoints.length ? 'pending' : 'missing',
        ...(catalogKnowledgePoints.length ? { catalogKnowledgePoints } : {}),
        coachingStarted: Number(((item.photoStudyCandidate?.session?.coachingState ?? item.coachingState) as any)?.version) > 0,
        ...(typeof completedAt === 'string' && Number.isFinite(Date.parse(completedAt)) ? { coachingCompletedAt: completedAt } : {}),
        hasSourceImage: !!item.sourceImage || (item.photoStudyCandidate?.source as { kind?: string } | null)?.kind === 'whole_page' || (Array.isArray(item.photoStudyCandidate?.regions) && item.photoStudyCandidate.regions.length > 0),
        options: uploaded.options.length ? uploaded.options : question?.options.map(option => ({ ...option })) ?? [],
        learnerAnswer: item.userAnswer,
        correctAnswer: item.correctAnswer,
        ...(item.photoStudyCandidate && typeof (item.uploadCoachCard as any)?.analysis === 'string' && (item.uploadCoachCard as any).analysis ? { analysis: (item.uploadCoachCard as any).analysis } : question?.analysis ? { analysis: question.analysis } : {}),
        errorReason: item.errorReason || '练习错误',
        wrongCount: item.wrongCount,
        ...(item.errorOccurrenceCount !== null && item.errorOccurrenceCount > 0
          ? { errorOccurrenceCount: item.errorOccurrenceCount }
          : {}),
        resolved: item.wrongCount === 0,
        ...(reviewSchedule ? { reviewSchedule } : {}),
        createdAt: item.createdAt.toISOString(),
      }
    })
  }

  /**
   * Lightweight aggregation projects counts, ids, and the review calendar with
   * original titles. It loads neither answers nor the coachingState JSON.
   * "Started" follows the legacy list semantics in one ranked read: among all
   * pending rows, the newest one whose (session.coachingState ??
   * wrongQuestion.coachingState).version > 0 wins, regardless of which side
   * supplied the started state.
   */
  async summary(actorRef: string): Promise<WrongQuestionBookSummary> {
    const userId = requireCanonicalNumericLearningRef(actorRef, 'student')
    const today = reviewLocalDate(new Date())
    const pendingFilter = { userId, photoSupersededAt: null, wrongCount: { gt: 0 } }
    const pendingCount = await this.store.wrongQuestion.countSummary({ where: pendingFilter })
    const resolvedCount = await this.store.wrongQuestion.countSummary({ where: { userId, photoSupersededAt: null, wrongCount: { equals: 0 } } })
    const started = await this.store.wrongQuestion.findNextSummary({
      where: {
        ...pendingFilter,
        OR: [
          { photoStudyCandidate: { session: { coachingState: { path: ['version'], not: 0 } } } },
          { photoStudyCandidate: { session: null }, coachingState: { path: ['version'], not: 0 } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })
    const next = started ?? await this.store.wrongQuestion.findNextSummary({
      where: pendingFilter,
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })
    const reviewRows = await this.store.wrongQuestion.findReviewSummary?.(userId, reviewDateOffset(new Date(today), -3)) ?? []
    const dueReviews = reviewRows.flatMap(row => {
      const next = projectReviewSchedule(row, today)?.next
      if (!next?.isDue || !row.reviewAnchorDate) return []
      return [{
        id: row.id,
        review: {
          title: row.question.title,
          correctionDate: row.reviewAnchorDate.toISOString().slice(0, 10),
          dueDate: next.dueDate,
          round: next.round,
          isDueToday: next.dueDate === today,
        },
      }]
    }).sort((a, b) => a.review.dueDate.localeCompare(b.review.dueDate) || a.id - b.id)
    const firstDueReview = dueReviews[0]
    return {
      pendingCount,
      resolvedCount,
      nextWrongRef: next ? `wrong-question:${next.id}` : null,
      nextWrongCoachingStarted: started !== null,
      ...(firstDueReview ? {
        reviewDueCount: dueReviews.length,
        nextReviewWrongRef: `wrong-question:${firstDueReview.id}`,
        nextReview: firstDueReview.review,
      } : {}),
    }
  }
}

function uploadedQuestion(value: unknown): { title: string; type: string; options: Array<{ label: string; content: string }> } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { title: '', type: '', options: [] }
  const card = value as Record<string, unknown>
  const title = typeof card.title === 'string' ? card.title.trim() : ''
  const type = typeof card.type === 'string' ? card.type.trim() : ''
  if (!Array.isArray(card.options)) return { title, type, options: [] }
  const labels = new Set<string>()
  const options = card.options.flatMap(option => {
    if (!option || typeof option !== 'object' || Array.isArray(option)) return []
    const row = option as Record<string, unknown>
    if (typeof row.label !== 'string' || !row.label.trim() || typeof row.content !== 'string' || !row.content.trim() || labels.has(row.label)) return []
    labels.add(row.label)
    return [{ label: row.label, content: row.content }]
  })
  return options.length === card.options.length ? { title, type, options } : { title, type, options: [] }
}

function uploadedKnowledgePoints(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  const points = (value as Record<string, unknown>).knowledgePoints
  return Array.isArray(points)
    ? points.filter((point): point is string => typeof point === 'string' && !!point.trim()).map(point => point.trim())
    : []
}
