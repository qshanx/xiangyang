import { createHash } from 'node:crypto'

/**
 * Private #110 aggregate vocabulary. It deliberately has no dependency on the
 * root LearningUnit interface: no role HTTP adapter can construct or decode it.
 */
export const REVIEWED_WHOLE_PAPER_STATES = [
  'created', 'recognizing', 'recognition_failed', 'review_required', 'grading',
  'ready_to_confirm', 'publishing', 'confirmed', 'abandoned', 'expired',
] as const

export type ReviewedWholePaperState = typeof REVIEWED_WHOLE_PAPER_STATES[number]
export type ReviewedWholePaperFollowUpDisposition = 'no_follow_up' | 'follow_up' | 'score_only'
export type ReviewedWholePaperTeacherRef = `teacher:${number}`

export type ReviewedWholePaperAttemptState = {
  attemptRef: string
  operatorRef: ReviewedWholePaperTeacherRef
  privacyOwnerRef: ReviewedWholePaperTeacherRef
  learnerRef: `student:${number}`
  classRef: `class:${number}`
  bindingRef: `course-content-binding:${string}`
  courseRef: `course:${number}`
  assetRef: string
  assetContentHash: string
  state: ReviewedWholePaperState
  attemptVersion: number
  activeRevision: number
  ocrGeneration: number
}

export type ReviewedWholePaperAttemptCreation = Omit<ReviewedWholePaperAttemptState, 'state' | 'attemptVersion' | 'activeRevision' | 'ocrGeneration'>

export type ReviewedWholePaperSnapshotBinding = {
  questionRef: string
  snapshotRef: string
  snapshotVersion: number
  snapshotHash: string
  answerRuleHash: string
  lessonRef: string
  knowledgePointRef: string
  answerIsCorrect: boolean
}

export type ReviewedWholePaperItemState = {
  itemRef: string
  ordinal: number
  state: 'active' | 'removed'
  itemVersion: number
  questionText?: string
  studentAnswer?: string
  maxPointsCenti?: number
  earnedPointsCenti?: number
  followUpDisposition?: ReviewedWholePaperFollowUpDisposition
  snapshotBinding?: ReviewedWholePaperSnapshotBinding
}

export type ReviewedWholePaperRevisionState = {
  revision: number
  privacyOwnerRef: ReviewedWholePaperTeacherRef
  itemCount: number
  totalMaxPointsCenti: number
  totalEarnedPointsCenti: number
  followUpItemCount: number
  snapshotHash: string
}

export type ReviewedWholePaperPublicationReceiptState = {
  receiptRef: string
  attemptRef: string
  revision: number
  publicationKey: string
  idempotencyKey: string
  commandFingerprint: string
  privacyOwnerRef: ReviewedWholePaperTeacherRef
  state: 'pending' | 'published' | 'failed'
}

export type TrustedReviewedWholePaperOcrPage = {
  pageNumber: number
  text: string
}

/** Private normalized OCR projection: never the upstream OCR JSON payload. */
export type ReviewedWholePaperPageBlockState = {
  blockRef: string
  ocrGeneration: number
  pageNumber: number
  normalizedText: string
  normalizedTextHash: string
  segmentationInputHash: string
}

const HASH = /^[a-f0-9]{64}$/
const ITEM_REF = /^reviewed-whole-paper-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SNAPSHOT_REF = /^question-snapshot:[1-9]\d*:[1-9]\d*$/
const TEACHER_REF = /^teacher:[1-9]\d*$/
const ATTEMPT_REF = /^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const BLOCK_REF = /^reviewed-whole-paper-block:[a-f0-9]{64}$/
const DISPOSITIONS = new Set<ReviewedWholePaperFollowUpDisposition>(['no_follow_up', 'follow_up', 'score_only'])

export function decodeReviewedWholePaperAttempt(value: unknown): ReviewedWholePaperAttemptState {
  if (!isRecord(value)
    || !isString(value.attemptRef, ATTEMPT_REF)
    || !isString(value.operatorRef, TEACHER_REF)
    || value.privacyOwnerRef !== value.operatorRef
    || !isString(value.learnerRef, /^student:[1-9]\d*$/)
    || !isString(value.classRef, /^class:[1-9]\d*$/)
    || !isString(value.bindingRef, /^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    || !isString(value.courseRef, /^course:[1-9]\d*$/)
    || !isString(value.assetRef, UUID)
    || !isString(value.assetContentHash, HASH)
    || typeof value.state !== 'string' || !REVIEWED_WHOLE_PAPER_STATES.includes(value.state as ReviewedWholePaperState)
    || !isIntegerIn(value.attemptVersion, 1, Number.MAX_SAFE_INTEGER)
    || !isIntegerIn(value.activeRevision, 0, Number.MAX_SAFE_INTEGER)
    || !isIntegerIn(value.ocrGeneration, 0, Number.MAX_SAFE_INTEGER)) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }
  return value as ReviewedWholePaperAttemptState
}

/** The only valid initial state for a newly persisted #110 attempt. */
export function createReviewedWholePaperAttempt(value: ReviewedWholePaperAttemptCreation): ReviewedWholePaperAttemptState {
  return decodeReviewedWholePaperAttempt({ ...value, state: 'created', attemptVersion: 1, activeRevision: 0, ocrGeneration: 0 })
}

export function sameReviewedWholePaperAttemptCreation(current: ReviewedWholePaperAttemptState, created: ReviewedWholePaperAttemptState): boolean {
  return current.attemptRef === created.attemptRef
    && current.operatorRef === created.operatorRef
    && current.privacyOwnerRef === created.privacyOwnerRef
    && current.learnerRef === created.learnerRef
    && current.classRef === created.classRef
    && current.bindingRef === created.bindingRef
    && current.courseRef === created.courseRef
    && current.assetRef === created.assetRef
    && current.assetContentHash === created.assetContentHash
}

/**
 * The OCR adapter is trusted, but its page payload is still normalized and
 * bounded before it reaches persistence. Empty pages deliberately remain blocks.
 */
export function createReviewedWholePaperPageBlocks(input: {
  assetContentHash: string
  ocrGeneration: number
  pages: TrustedReviewedWholePaperOcrPage[]
}): ReviewedWholePaperPageBlockState[] {
  if (!isString(input.assetContentHash, HASH) || !isIntegerIn(input.ocrGeneration, 1, Number.MAX_SAFE_INTEGER)
    || !Array.isArray(input.pages) || input.pages.length < 1 || input.pages.length > 30) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }
  const pages = input.pages.map(page => {
    if (!isRecord(page) || !isIntegerIn(page.pageNumber, 1, 30) || typeof page.text !== 'string') {
      throw new Error('reviewed_whole_paper_state_invalid')
    }
    return { pageNumber: page.pageNumber, normalizedText: normalizeOcrText(page.text) }
  }).sort((left, right) => left.pageNumber - right.pageNumber)
  if (new Set(pages.map(page => page.pageNumber)).size !== pages.length
    || pages.some((page, index) => page.pageNumber !== index + 1)
    || pages.reduce((total, page) => total + Array.from(page.normalizedText).length, 0) > 200_000) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }
  return pages.map(page => pageBlock(input.assetContentHash, input.ocrGeneration, page.pageNumber, page.normalizedText))
}

/** Decoder for persisted page rows; derived identities are rechecked by the Store. */
export function decodeReviewedWholePaperPageBlock(value: unknown): ReviewedWholePaperPageBlockState {
  if (!isRecord(value) || !isString(value.blockRef, BLOCK_REF)
    || !isIntegerIn(value.ocrGeneration, 1, Number.MAX_SAFE_INTEGER)
    || !isIntegerIn(value.pageNumber, 1, 30) || typeof value.normalizedText !== 'string'
    || value.normalizedText !== normalizeOcrText(value.normalizedText)
    || !isString(value.normalizedTextHash, HASH) || !isString(value.segmentationInputHash, HASH)) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }
  return value as ReviewedWholePaperPageBlockState
}

export function sameReviewedWholePaperPageBlocks(left: ReviewedWholePaperPageBlockState[], right: ReviewedWholePaperPageBlockState[]) {
  return left.length === right.length && left.every((block, index) => {
    const other = right[index]
    return !!other && block.blockRef === other.blockRef && block.ocrGeneration === other.ocrGeneration
      && block.pageNumber === other.pageNumber && block.normalizedText === other.normalizedText
      && block.normalizedTextHash === other.normalizedTextHash && block.segmentationInputHash === other.segmentationInputHash
  })
}

export function assertReviewedWholePaperPageBlocks(assetContentHash: string, blocks: ReviewedWholePaperPageBlockState[]) {
  for (const block of blocks) {
    const expected = pageBlock(assetContentHash, block.ocrGeneration, block.pageNumber, block.normalizedText)
    if (!sameReviewedWholePaperPageBlocks([block], [expected])) throw new Error('reviewed_whole_paper_state_invalid')
  }
}

/** Defensive boundary for a future Prisma store. Invalid persisted state fails closed. */
export function decodeReviewedWholePaperItem(value: unknown): ReviewedWholePaperItemState {
  if (!isRecord(value)
    || !isString(value.itemRef, ITEM_REF)
    || !isIntegerIn(value.ordinal, 1, 100)
    || (value.state !== 'active' && value.state !== 'removed')
    || !isIntegerIn(value.itemVersion, 1, Number.MAX_SAFE_INTEGER)) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }

  const hasScore = value.maxPointsCenti !== undefined || value.earnedPointsCenti !== undefined
  if (hasScore && (!isIntegerIn(value.maxPointsCenti, 0, 10_000_000)
    || !isIntegerIn(value.earnedPointsCenti, 0, value.maxPointsCenti))) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }

  const disposition = value.followUpDisposition
  if (disposition !== undefined && (typeof disposition !== 'string' || !DISPOSITIONS.has(disposition as ReviewedWholePaperFollowUpDisposition))) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }

  const snapshotBinding = value.snapshotBinding === undefined ? undefined : decodeSnapshotBinding(value.snapshotBinding)
  const hasText = value.questionText !== undefined || value.studentAnswer !== undefined
  if (hasText && (typeof value.questionText !== 'string' || typeof value.studentAnswer !== 'string'
    || value.questionText !== normalizeOcrText(value.questionText) || value.studentAnswer !== normalizeOcrText(value.studentAnswer)
    || !value.questionText || !value.studentAnswer || Array.from(value.questionText).length > 20_000 || Array.from(value.studentAnswer).length > 4_000)) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }
  if (snapshotBinding && !hasText) throw new Error('reviewed_whole_paper_state_invalid')
  if (disposition === 'follow_up' && (!hasScore || !snapshotBinding)) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }

  return {
    itemRef: value.itemRef,
    ordinal: value.ordinal,
    state: value.state,
    itemVersion: value.itemVersion,
    ...(hasScore ? { maxPointsCenti: value.maxPointsCenti as number, earnedPointsCenti: value.earnedPointsCenti as number } : {}),
    ...(disposition === undefined ? {} : { followUpDisposition: disposition as ReviewedWholePaperFollowUpDisposition }),
    ...(hasText ? { questionText: value.questionText as string, studentAnswer: value.studentAnswer as string } : {}),
    ...(snapshotBinding ? { snapshotBinding } : {}),
  }
}

export function decodeReviewedWholePaperRevision(value: unknown): ReviewedWholePaperRevisionState {
  if (!isRecord(value)
    || !isIntegerIn(value.revision, 1, Number.MAX_SAFE_INTEGER)
    || !isString(value.privacyOwnerRef, TEACHER_REF)
    || !isIntegerIn(value.itemCount, 1, 100)
    || !isIntegerIn(value.totalMaxPointsCenti, 0, 10_000_000)
    || !isIntegerIn(value.totalEarnedPointsCenti, 0, value.totalMaxPointsCenti)
    || !isIntegerIn(value.followUpItemCount, 0, value.itemCount)
    || !isString(value.snapshotHash, HASH)
    || ('privateSnapshot' in value && !isRecord(value.privateSnapshot))) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }
  return value as ReviewedWholePaperRevisionState
}

export function decodeReviewedWholePaperPublicationReceipt(value: unknown): ReviewedWholePaperPublicationReceiptState {
  if (!isRecord(value)
    || !isString(value.receiptRef, UUID)
    || !isString(value.attemptRef, ATTEMPT_REF)
    || !isIntegerIn(value.revision, 1, Number.MAX_SAFE_INTEGER)
    || !isString(value.publicationKey, /^whole-paper:reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[1-9]\d*$/)
    || !isString(value.idempotencyKey, /^.{1,160}$/)
    || !isString(value.commandFingerprint, HASH)
    || !isString(value.privacyOwnerRef, TEACHER_REF)
    || !['pending', 'published', 'failed'].includes(value.state as string)) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }
  return value as ReviewedWholePaperPublicationReceiptState
}

function decodeSnapshotBinding(value: unknown): ReviewedWholePaperSnapshotBinding {
  if (!isRecord(value)
    || !isString(value.questionRef, /^question:[1-9]\d*$/)
    || !isString(value.snapshotRef, SNAPSHOT_REF)
    || !isIntegerIn(value.snapshotVersion, 1, Number.MAX_SAFE_INTEGER)
    || !isString(value.snapshotHash, HASH)
    || !isString(value.answerRuleHash, HASH)
    || !isString(value.lessonRef, /^lesson:[1-9]\d*$/)
    || !isString(value.knowledgePointRef, /^knowledge-point:[1-9]\d*$/)
    || typeof value.answerIsCorrect !== 'boolean'
    || Number(value.questionRef.split(':')[1]) !== Number(value.snapshotRef.split(':')[1])
    || Number(value.snapshotRef.split(':')[2]) !== value.snapshotVersion) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }
  return value as ReviewedWholePaperSnapshotBinding
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isString(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value)
}

function isIntegerIn(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum
}

function normalizeOcrText(value: string) {
  return value.normalize('NFC').replace(/\r\n?/g, '\n').trim()
}

function pageBlock(assetContentHash: string, ocrGeneration: number, pageNumber: number, normalizedText: string): ReviewedWholePaperPageBlockState {
  const normalizedTextHash = hash(normalizedText)
  const identity = `${assetContentHash}:${ocrGeneration}:${pageNumber}:${normalizedTextHash}`
  return {
    blockRef: `reviewed-whole-paper-block:${hash(`block:${identity}`)}`,
    ocrGeneration,
    pageNumber,
    normalizedText,
    normalizedTextHash,
    segmentationInputHash: hash(`segmentation-input:${identity}`),
  }
}

function hash(value: string) { return createHash('sha256').update(value).digest('hex') }
