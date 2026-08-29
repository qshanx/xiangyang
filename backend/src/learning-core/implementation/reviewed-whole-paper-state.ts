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

const HASH = /^[a-f0-9]{64}$/
const ITEM_REF = /^reviewed-whole-paper-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SNAPSHOT_REF = /^question-snapshot:[1-9]\d*:[1-9]\d*$/
const TEACHER_REF = /^teacher:[1-9]\d*$/
const DISPOSITIONS = new Set<ReviewedWholePaperFollowUpDisposition>(['no_follow_up', 'follow_up', 'score_only'])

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
    || !isString(value.snapshotHash, HASH)) {
    throw new Error('reviewed_whole_paper_state_invalid')
  }
  return value as ReviewedWholePaperRevisionState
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
