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
}

export type ReviewedWholePaperAttemptCreation = Omit<ReviewedWholePaperAttemptState, 'state' | 'attemptVersion' | 'activeRevision'>

export type ReviewedWholePaperSnapshotBinding = {
  snapshotRef: string
  snapshotVersion: number
  snapshotHash: string
  lessonRef: string
  knowledgePointRef: string
}

export type ReviewedWholePaperItemState = {
  itemRef: string
  ordinal: number
  state: 'active' | 'removed'
  itemVersion: number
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

const HASH = /^[a-f0-9]{64}$/
const ITEM_REF = /^reviewed-whole-paper-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SNAPSHOT_REF = /^question-snapshot:[1-9]\d*:[1-9]\d*$/
const TEACHER_REF = /^teacher:[1-9]\d*$/
const ATTEMPT_REF = /^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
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
    || !isIntegerIn(value.activeRevision, 0, Number.MAX_SAFE_INTEGER)) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }
  return value as ReviewedWholePaperAttemptState
}

/** The only valid initial state for a newly persisted #110 attempt. */
export function createReviewedWholePaperAttempt(value: ReviewedWholePaperAttemptCreation): ReviewedWholePaperAttemptState {
  return decodeReviewedWholePaperAttempt({ ...value, state: 'created', attemptVersion: 1, activeRevision: 0 })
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
    || !isString(value.snapshotRef, SNAPSHOT_REF)
    || !isIntegerIn(value.snapshotVersion, 1, Number.MAX_SAFE_INTEGER)
    || !isString(value.snapshotHash, HASH)
    || !isString(value.lessonRef, /^lesson:[1-9]\d*$/)
    || !isString(value.knowledgePointRef, /^knowledge-point:[1-9]\d*$/)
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
