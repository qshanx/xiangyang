export const TUTOR_QUALITY_FEEDBACK_SNAPSHOT_SCHEMA_VERSION = 1 as const
export const TUTOR_QUALITY_FEEDBACK_SANITIZER_VERSION = 'tutor-quality-feedback-sanitizer.v1' as const

const MAX_QUESTION_CODE_POINTS = 4_000
const MAX_ANSWER_CODE_POINTS = 8_000
const MAX_SOURCES = 20

type TutorQualityFeedbackRating = 'HELPFUL' | 'NOT_HELPFUL'

/**
 * A private context reader supplies this shape only after it has proved the
 * answer, learner, and session relationship. It deliberately contains no
 * attachment metadata or raw source payload contract.
 */
export type TutorQualityFeedbackSnapshotInput = {
  rating: TutorQualityFeedbackRating
  questionText: unknown
  answerText: unknown
  hasAttachment: unknown
  sources: readonly TutorQualityFeedbackSnapshotSourceInput[]
}

/** Unknown source fields are intentionally ignored rather than persisted. */
export type TutorQualityFeedbackSnapshotSourceInput = {
  citationLabel: unknown
  documentRef: unknown
  contentRef: unknown
  chapter?: unknown
  pageStart?: unknown
  pageEnd?: unknown
  fileHash?: unknown
  [field: string]: unknown
}

export type TutorQualityFeedbackSourceSnapshot = {
  citationLabel: string
  documentRef: string
  contentRef: string
  chapter: string | null
  pageStart: number | null
  pageEnd: number | null
  fileHash: string | null
}

export type TutorQualityFeedbackSnapshot = {
  snapshotSchemaVersion: typeof TUTOR_QUALITY_FEEDBACK_SNAPSHOT_SCHEMA_VERSION
  sanitizerVersion: typeof TUTOR_QUALITY_FEEDBACK_SANITIZER_VERSION
  questionSnapshot: string | null
  answerSnapshot: string | null
  sourcesSnapshot: TutorQualityFeedbackSourceSnapshot[] | null
  hasAttachment: boolean
  questionTruncated: boolean
  answerTruncated: boolean
  sourcesTruncated: boolean
}

/**
 * Pure, versioned persistence sanitizer shared by future canonical submits and
 * V2 backfill. It never performs I/O and never returns attachment or raw
 * source fields outside the fixed allowlist below.
 */
export function sanitizeTutorQualityFeedbackSnapshot(input: TutorQualityFeedbackSnapshotInput): TutorQualityFeedbackSnapshot {
  if (input.rating === 'HELPFUL') return emptySnapshot()
  if (input.rating !== 'NOT_HELPFUL' || typeof input.questionText !== 'string'
    || typeof input.answerText !== 'string' || typeof input.hasAttachment !== 'boolean'
    || !Array.isArray(input.sources)) {
    throw new TypeError('invalid_tutor_quality_feedback_snapshot')
  }

  const question = sanitizeText(input.questionText, MAX_QUESTION_CODE_POINTS)
  const answer = sanitizeText(input.answerText, MAX_ANSWER_CODE_POINTS)
  const sources = input.sources.slice(0, MAX_SOURCES).map(sanitizeSource)
  return {
    snapshotSchemaVersion: TUTOR_QUALITY_FEEDBACK_SNAPSHOT_SCHEMA_VERSION,
    sanitizerVersion: TUTOR_QUALITY_FEEDBACK_SANITIZER_VERSION,
    questionSnapshot: question.value,
    answerSnapshot: answer.value,
    sourcesSnapshot: sources,
    hasAttachment: input.hasAttachment,
    questionTruncated: question.truncated,
    answerTruncated: answer.truncated,
    sourcesTruncated: input.sources.length > MAX_SOURCES,
  }
}

function emptySnapshot(): TutorQualityFeedbackSnapshot {
  return {
    snapshotSchemaVersion: TUTOR_QUALITY_FEEDBACK_SNAPSHOT_SCHEMA_VERSION,
    sanitizerVersion: TUTOR_QUALITY_FEEDBACK_SANITIZER_VERSION,
    questionSnapshot: null,
    answerSnapshot: null,
    sourcesSnapshot: null,
    hasAttachment: false,
    questionTruncated: false,
    answerTruncated: false,
    sourcesTruncated: false,
  }
}

function sanitizeText(value: string, maximumCodePoints: number): { value: string; truncated: boolean } {
  const codePoints = Array.from(value.normalize('NFC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, ''))
  return {
    value: codePoints.slice(0, maximumCodePoints).join(''),
    truncated: codePoints.length > maximumCodePoints,
  }
}

function sanitizeSource(source: TutorQualityFeedbackSnapshotSourceInput): TutorQualityFeedbackSourceSnapshot {
  const pageStart = positivePage(source.pageStart)
  const pageEnd = positivePage(source.pageEnd)
  if (pageStart !== null && pageEnd !== null && pageEnd < pageStart) throw new TypeError('invalid_tutor_quality_feedback_snapshot_source')
  return {
    citationLabel: requiredText(source.citationLabel),
    documentRef: stableRef(source.documentRef, 'document'),
    contentRef: stableRef(source.contentRef, 'knowledge-base'),
    chapter: optionalText(source.chapter),
    pageStart,
    pageEnd,
    fileHash: optionalFileHash(source.fileHash),
  }
}

function requiredText(value: unknown): string {
  const sanitized = optionalText(value)
  if (sanitized === null) throw new TypeError('invalid_tutor_quality_feedback_snapshot_source')
  return sanitized
}

function optionalText(value: unknown): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw new TypeError('invalid_tutor_quality_feedback_snapshot_source')
  return sanitizeText(value, Number.MAX_SAFE_INTEGER).value || null
}

function stableRef(value: unknown, prefix: 'document' | 'knowledge-base'): string {
  if (typeof value !== 'string' || !new RegExp(`^${prefix}:[1-9]\\d*$`).test(value)) {
    throw new TypeError('invalid_tutor_quality_feedback_snapshot_source')
  }
  return value
}

function positivePage(value: unknown): number | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new TypeError('invalid_tutor_quality_feedback_snapshot_source')
  return value
}

function optionalFileHash(value: unknown): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/i.test(value)) throw new TypeError('invalid_tutor_quality_feedback_snapshot_source')
  return value.toLowerCase()
}
