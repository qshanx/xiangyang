import type { WrongQuestionReflectionReceipt } from '../../public/v1'

export type WrongQuestionReflectionRange = 'today' | 'week' | 'month'

type ReflectionReason = 'collected' | 'repeated_wrong' | 'unpracticed' | 'reviewed'

type WrongQuestionReflectionItem = {
  id: number
  questionId: number
  title: string
  subject: string | null
  collectedAt: string
  lastWrongAt: string | null
  section: 'review' | 'history'
  reason: ReflectionReason
  canPractice: boolean
  latestReview?: WrongQuestionReflectionReceipt
}

export type WrongQuestionReflection = {
  range: WrongQuestionReflectionRange
  today: string
  items: WrongQuestionReflectionItem[]
  recommendedId: number | null
}

type WrongQuestionReflectionRow = {
  id: number
  questionId: number
  sourceType: string
  createdAt: Date
  lastWrongAt: Date | null
  question: {
    title: string
    reviewStatus: string
    subject: { name: string } | null
  }
  reviews: Array<{
    id: number
    reviewResult: number
    submittedAnswer: string | null
    createdAt: Date
  }>
}

const reviewStatuses: Partial<Record<number, WrongQuestionReflectionReceipt['status']>> = {
  0: 'incorrect',
  1: 'correct',
  2: 'pending',
}

const recommendationPriority: Record<ReflectionReason, number> = {
  repeated_wrong: 0,
  unpracticed: 1,
  collected: 2,
  reviewed: 3,
}

export function projectWrongQuestionReflection(
  rows: WrongQuestionReflectionRow[],
  range: WrongQuestionReflectionRange,
  today: string,
  start: Date,
): WrongQuestionReflection {
  const ranked = rows.flatMap(row => {
    const latest = row.reviews[0]
    const status = latest && reviewStatuses[latest.reviewResult]
    const latestReview = latest && status && latest.createdAt >= start ? {
      id: latest.id,
      status,
      submittedAt: latest.createdAt.toISOString(),
      submittedAnswer: latest.submittedAnswer,
    } : undefined
    const wrongAt = Math.max(row.lastWrongAt?.getTime() ?? 0, latestReview?.status === 'incorrect' ? latest.createdAt.getTime() : 0)
    const repeated = wrongAt >= start.getTime() && wrongAt > row.createdAt.getTime()
    const correctedAfterLastWrong = latestReview?.status === 'correct' && latest.createdAt.getTime() >= wrongAt
    const needsReview = !correctedAfterLastWrong && (repeated || row.createdAt >= start || latestReview?.status === 'incorrect')
    if (!needsReview && !latestReview) return []
    const reason = needsReview ? repeated ? 'repeated_wrong' : latest ? 'collected' : 'unpracticed' : 'reviewed'
    const item: WrongQuestionReflectionItem = {
      id: row.id,
      questionId: row.questionId,
      title: row.question.title,
      subject: row.question.subject?.name ?? null,
      collectedAt: row.createdAt.toISOString(),
      lastWrongAt: row.lastWrongAt?.toISOString() ?? null,
      section: needsReview ? 'review' : 'history',
      reason,
      canPractice: row.sourceType !== 'student_upload' && row.question.reviewStatus !== 'retired' && !!row.question.title.trim(),
      ...(latestReview ? { latestReview } : {}),
    }
    return [{ item, latestActivity: Math.max(row.createdAt.getTime(), wrongAt, latest?.createdAt.getTime() ?? 0) }]
  })

  ranked.sort((a, b) => recommendationPriority[a.item.reason] - recommendationPriority[b.item.reason]
    || b.latestActivity - a.latestActivity || a.item.id - b.item.id)
  const items = ranked.map(({ item }) => item)
  const recommendedId = items.find(item => item.section === 'review' && item.canPractice && item.latestReview?.status !== 'pending')?.id ?? null
  return { range, today, items, recommendedId }
}
