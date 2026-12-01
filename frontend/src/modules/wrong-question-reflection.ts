import { decodeReviewOutcome, type ReviewOutcome } from './wrong-question-correction'

export const reflectionRanges = [
  { value: 'today', label: '今天' },
  { value: 'week', label: '近 7 天' },
  { value: 'month', label: '近 30 天' },
] as const

export type ReflectionRange = typeof reflectionRanges[number]['value']
export type ReflectionStatus = 'correct' | 'incorrect' | 'pending'
type ReflectionReason = 'collected' | 'repeated_wrong' | 'unpracticed' | 'reviewed'

export type ReflectionReceipt = {
  id: number
  status: ReflectionStatus
  submittedAt: string
  submittedAnswer: string | null
}

export type ReflectionItem = {
  id: number
  questionId: number
  title: string
  subject: string | null
  collectedAt: string
  lastWrongAt: string | null
  section: 'review' | 'history'
  reason: ReflectionReason
  canPractice: boolean
  latestReview?: ReflectionReceipt
}

export type ReflectionOverview = {
  range: ReflectionRange
  today: string
  items: ReflectionItem[]
  recommendedId: number | null
}

export type ReflectionState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; overview: ReflectionOverview }

export const reflectionStatusLabels: Record<ReflectionStatus, string> = {
  correct: '这次答对',
  incorrect: '这次又错',
  pending: '结果待确认',
}

function inconsistent(): never {
  throw new Error('wrong_question_reflection_invalid_response')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function id(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) inconsistent()
  return value
}

function text(value: unknown): string {
  if (typeof value !== 'string') inconsistent()
  return value
}

function instant(value: unknown): string {
  const timestamp = text(value)
  if (!Number.isFinite(Date.parse(timestamp))) inconsistent()
  return timestamp
}

function decodeReceipt(value: unknown): ReflectionReceipt {
  if (!isRecord(value)) inconsistent()
  const { status, submittedAnswer } = value
  if (status !== 'correct' && status !== 'incorrect' && status !== 'pending') inconsistent()
  return {
    id: id(value.id),
    status,
    submittedAt: instant(value.submittedAt),
    submittedAnswer: submittedAnswer === null ? null : text(submittedAnswer),
  }
}

export function decodeReflectionOverview(value: unknown, range: ReflectionRange): ReflectionOverview {
  if (!isRecord(value) || value.range !== range || !Array.isArray(value.items)) inconsistent()
  const today = text(value.today)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || !Number.isFinite(Date.parse(today))) inconsistent()
  const seen = new Set<number>()
  const items = value.items.map((item): ReflectionItem => {
    if (!isRecord(item)) inconsistent()
    const { section, reason, canPractice } = item
    if ((section !== 'review' && section !== 'history') || typeof canPractice !== 'boolean'
      || (reason !== 'collected' && reason !== 'repeated_wrong' && reason !== 'unpracticed' && reason !== 'reviewed')) inconsistent()
    const itemId = id(item.id)
    if (seen.has(itemId)) inconsistent()
    seen.add(itemId)
    return {
      id: itemId,
      questionId: id(item.questionId),
      title: text(item.title),
      subject: item.subject === null ? null : text(item.subject),
      collectedAt: instant(item.collectedAt),
      lastWrongAt: item.lastWrongAt === null ? null : instant(item.lastWrongAt),
      section,
      reason,
      canPractice,
      ...(item.latestReview === undefined ? {} : { latestReview: decodeReceipt(item.latestReview) }),
    }
  })
  const recommendedId = value.recommendedId === null ? null : id(value.recommendedId)
  if (recommendedId !== null && !items.some(item => item.id === recommendedId && item.section === 'review' && item.canPractice)) inconsistent()
  return { range, today, items, recommendedId }
}

export function decodeReflectionSubmission(value: unknown): { receipt: ReflectionReceipt; outcome: ReviewOutcome | null } {
  if (!isRecord(value)) inconsistent()
  const receipt = decodeReceipt(value.reflection)
  if (!receipt.submittedAnswer?.trim()) inconsistent()
  if (receipt.status === 'pending') {
    if (value.isCorrect !== null) inconsistent()
    return { receipt, outcome: null }
  }
  const outcome = decodeReviewOutcome(value)
  if (outcome.isCorrect !== (receipt.status === 'correct')) inconsistent()
  return { receipt, outcome }
}
