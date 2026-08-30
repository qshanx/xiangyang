export const TEACHER_PAPER_BATCH_PERMIT_STATUSES = ['issued', 'claimed', 'consumed', 'expired', 'revoked'] as const
export type TeacherPaperBatchPermitStatus = typeof TEACHER_PAPER_BATCH_PERMIT_STATUSES[number]

type TeacherPaperBatchPermitShared = {
  permitRef: string
  actorRef: `teacher:${number}`
  activeRole: 'teacher'
  classRef: `class:${number}`
  teachingScopeRef: `course-content-binding:${string}`
  learnerRefs: Array<`student:${number}`>
  requestFingerprint: string
  businessKey: string
  credentialHash: string
  status: TeacherPaperBatchPermitStatus
  stateVersion: number
  expiresAt: Date
  claimedAt?: Date
  consumedAt?: Date
  consumedBatchRef?: string
}

export type TeacherPaperBatchPermitScope =
  | { assessmentKind: 'micro_3'; unitRef: `lesson:${number}`; bindingRef?: never; courseRef?: never }
  | { assessmentKind: 'reviewed_whole_paper'; unitRef?: never; bindingRef: `course-content-binding:${string}`; courseRef: `course:${number}` }

export type TeacherPaperBatchPermitState = TeacherPaperBatchPermitShared & TeacherPaperBatchPermitScope
export type TeacherPaperBatchPermitIssue = Omit<TeacherPaperBatchPermitShared, 'status' | 'stateVersion' | 'claimedAt' | 'consumedAt' | 'consumedBatchRef'> & (
  | { assessmentKind?: 'micro_3'; unitRef: `lesson:${number}`; bindingRef?: never; courseRef?: never }
  | Extract<TeacherPaperBatchPermitScope, { assessmentKind: 'reviewed_whole_paper' }>
)
export type TeacherPaperBatchPermitClaim = Pick<TeacherPaperBatchPermitShared, 'permitRef' | 'actorRef' | 'activeRole' | 'classRef' | 'teachingScopeRef' | 'learnerRefs' | 'requestFingerprint' | 'businessKey'> & {
  assessmentKind?: TeacherPaperBatchPermitScope['assessmentKind']
  unitRef?: `lesson:${number}`
  bindingRef?: `course-content-binding:${string}`
  courseRef?: `course:${number}`
  credentialHash: string
  expectedVersion: number
  claimedAt: Date
}

export type TeacherPaperBatchPermitClaimInput = Omit<TeacherPaperBatchPermitClaim, 'credentialHash'> & { credential: string }
export type TeacherPaperBatchPermitRecovery = Omit<TeacherPaperBatchPermitShared, 'credentialHash' | 'status' | 'claimedAt' | 'consumedAt' | 'consumedBatchRef'> & TeacherPaperBatchPermitScope

const PERMIT_REF = /^teacher-paper-batch-permit:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const TEACHER_REF = /^teacher:[1-9]\d*$/
const CLASS_REF = /^class:[1-9]\d*$/
const UNIT_REF = /^lesson:[1-9]\d*$/
const SCOPE_REF = /^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const COURSE_REF = /^course:[1-9]\d*$/
const STUDENT_REF = /^student:[1-9]\d*$/
const HASH = /^[a-f0-9]{64}$/
const BUSINESS_KEY = /^[a-z][a-z0-9:_-]{0,159}$/
const BATCH_REF = /^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function createTeacherPaperBatchPermit(value: TeacherPaperBatchPermitIssue): TeacherPaperBatchPermitState {
  return decodeTeacherPaperBatchPermit({ ...value, assessmentKind: value.assessmentKind ?? 'micro_3', status: 'issued', stateVersion: 1 })
}

/** Strict decode for persisted state: order is security-relevant and never normalized. */
export function decodeTeacherPaperBatchPermit(value: unknown): TeacherPaperBatchPermitState {
  if (!isRecord(value)
    || !isString(value.permitRef, PERMIT_REF)
    || !isString(value.actorRef, TEACHER_REF)
    || value.activeRole !== 'teacher'
    || !isString(value.classRef, CLASS_REF)
    || !isString(value.teachingScopeRef, SCOPE_REF)
    || !Array.isArray(value.learnerRefs)
    || value.learnerRefs.length < 2 || value.learnerRefs.length > 60
    || value.learnerRefs.some(learner => !isString(learner, STUDENT_REF))
    || new Set(value.learnerRefs).size !== value.learnerRefs.length
    || !isString(value.requestFingerprint, HASH)
    || !isString(value.businessKey, BUSINESS_KEY)
    || !isString(value.credentialHash, HASH)
    || typeof value.status !== 'string' || !TEACHER_PAPER_BATCH_PERMIT_STATUSES.includes(value.status as TeacherPaperBatchPermitStatus)
    || !isInteger(value.stateVersion)
    || !isValidDate(value.expiresAt)
    || (value.claimedAt !== undefined && !isValidDate(value.claimedAt))
    || (value.consumedAt !== undefined && !isValidDate(value.consumedAt))
    || (value.consumedBatchRef !== undefined && !isString(value.consumedBatchRef, BATCH_REF))) {
    throw new Error('teacher_paper_batch_permit_state_invalid')
  }
  const claimed = value.claimedAt !== undefined
  const hasConsumedAt = value.consumedAt !== undefined
  const hasConsumedBatchRef = value.consumedBatchRef !== undefined
  if (value.status === 'issued' && (claimed || hasConsumedAt || hasConsumedBatchRef)
    || value.status === 'claimed' && (!claimed || hasConsumedAt || hasConsumedBatchRef)
    || value.status === 'consumed' && (!claimed || !hasConsumedAt || !hasConsumedBatchRef)
    || ['expired', 'revoked'].includes(value.status) && (hasConsumedAt || hasConsumedBatchRef)) {
    throw new Error('teacher_paper_batch_permit_state_invalid')
  }
  if (value.assessmentKind === 'micro_3'
    && isString(value.unitRef, UNIT_REF) && value.bindingRef === undefined && value.courseRef === undefined) {
    return value as TeacherPaperBatchPermitState
  }
  if (value.assessmentKind === 'reviewed_whole_paper'
    && value.unitRef === undefined && isString(value.bindingRef, SCOPE_REF)
    && value.bindingRef === value.teachingScopeRef && isString(value.courseRef, COURSE_REF)) {
    return value as TeacherPaperBatchPermitState
  }
  throw new Error('teacher_paper_batch_permit_state_invalid')
}

export function sameTeacherPaperBatchPermitIssue(current: TeacherPaperBatchPermitState, issued: TeacherPaperBatchPermitState): boolean {
  return current.actorRef === issued.actorRef
    && current.activeRole === issued.activeRole
    && current.classRef === issued.classRef
    && current.assessmentKind === issued.assessmentKind
    && current.unitRef === issued.unitRef
    && current.bindingRef === issued.bindingRef
    && current.courseRef === issued.courseRef
    && current.teachingScopeRef === issued.teachingScopeRef
    && current.requestFingerprint === issued.requestFingerprint
    // expiresAt belongs to the first successful issuance. Replays can cross
    // an hour boundary and must reuse that sealed deadline rather than become
    // an idempotency conflict.
    && current.businessKey === issued.businessKey
    && sameLearners(current.learnerRefs, issued.learnerRefs)
}

export function claimTeacherPaperBatchPermit(current: TeacherPaperBatchPermitState, claim: TeacherPaperBatchPermitClaim): { permit: TeacherPaperBatchPermitState, replayed: boolean } {
  assertSameClaimScope(current, claim)
  if (claim.claimedAt.getTime() >= current.expiresAt.getTime()) throw new Error('teacher_paper_batch_permit_claim_invalid')
  if (current.status === 'issued') {
    if (claim.expectedVersion !== current.stateVersion) {
      throw new Error('teacher_paper_batch_permit_claim_invalid')
    }
    return { permit: decodeTeacherPaperBatchPermit({ ...current, status: 'claimed', stateVersion: current.stateVersion + 1, claimedAt: claim.claimedAt }), replayed: false }
  }
  if (current.status === 'claimed'
    && claim.expectedVersion === current.stateVersion - 1
    && sameCredentialHash(current.credentialHash, claim.credentialHash)) {
    return { permit: current, replayed: true }
  }
  throw new Error('teacher_paper_batch_permit_claim_conflict')
}

export function consumeTeacherPaperBatchPermit(current: TeacherPaperBatchPermitState, input: { expectedVersion: number, batchRef: string, consumedAt: Date }): { permit: TeacherPaperBatchPermitState, replayed: boolean } {
  if (!isString(input.batchRef, BATCH_REF) || !isValidDate(input.consumedAt)) throw new Error('teacher_paper_batch_permit_consume_invalid')
  if (current.status === 'claimed' && input.expectedVersion === current.stateVersion) {
    return { permit: decodeTeacherPaperBatchPermit({ ...current, status: 'consumed', stateVersion: current.stateVersion + 1, consumedAt: input.consumedAt, consumedBatchRef: input.batchRef }), replayed: false }
  }
  if (current.status === 'consumed' && input.expectedVersion === current.stateVersion - 1 && current.consumedBatchRef === input.batchRef) {
    return { permit: current, replayed: true }
  }
  throw new Error('teacher_paper_batch_permit_consume_conflict')
}

export function recoveryTeacherPaperBatchPermit(current: TeacherPaperBatchPermitState): TeacherPaperBatchPermitRecovery {
  if (current.status !== 'claimed') throw new Error('teacher_paper_batch_permit_recovery_invalid')
  const { credentialHash: _credentialHash, status: _status, claimedAt: _claimedAt, consumedAt: _consumedAt, consumedBatchRef: _consumedBatchRef, ...trusted } = current
  return { ...trusted, learnerRefs: [...trusted.learnerRefs], expiresAt: new Date(trusted.expiresAt.getTime()) }
}

export function expireTeacherPaperBatchPermit(current: TeacherPaperBatchPermitState, input: { expectedVersion: number, expiredAt: Date }): TeacherPaperBatchPermitState {
  if (!isValidDate(input.expiredAt) || input.expectedVersion !== current.stateVersion || !['issued', 'claimed'].includes(current.status) || input.expiredAt.getTime() < current.expiresAt.getTime()) {
    throw new Error('teacher_paper_batch_permit_expire_invalid')
  }
  return decodeTeacherPaperBatchPermit({ ...current, status: 'expired', stateVersion: current.stateVersion + 1 })
}

export function revokeTeacherPaperBatchPermit(current: TeacherPaperBatchPermitState, expectedVersion: number): TeacherPaperBatchPermitState {
  if (expectedVersion !== current.stateVersion || !['issued', 'claimed'].includes(current.status)) throw new Error('teacher_paper_batch_permit_revoke_invalid')
  return decodeTeacherPaperBatchPermit({ ...current, status: 'revoked', stateVersion: current.stateVersion + 1 })
}

function assertSameClaimScope(current: TeacherPaperBatchPermitState, claim: TeacherPaperBatchPermitClaim): void {
  if (current.permitRef !== claim.permitRef
    || current.actorRef !== claim.actorRef
    || current.activeRole !== claim.activeRole
    || current.classRef !== claim.classRef
    || current.assessmentKind !== (claim.assessmentKind ?? 'micro_3')
    || current.unitRef !== claim.unitRef
    || current.bindingRef !== claim.bindingRef
    || current.courseRef !== claim.courseRef
    || current.teachingScopeRef !== claim.teachingScopeRef
    || current.requestFingerprint !== claim.requestFingerprint
    || current.businessKey !== claim.businessKey
    || !sameLearners(current.learnerRefs, claim.learnerRefs)
    || !sameCredentialHash(current.credentialHash, claim.credentialHash)
    || !isValidDate(claim.claimedAt)) {
    throw new Error('teacher_paper_batch_permit_claim_conflict')
  }
}

function sameCredentialHash(left: string, right: string): boolean { return left === right }
function sameLearners(left: string[], right: string[]): boolean { return left.length === right.length && left.every((learner, index) => learner === right[index]) }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function isString(value: unknown, pattern: RegExp): value is string { return typeof value === 'string' && pattern.test(value) }
function isInteger(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function isValidDate(value: unknown): value is Date { return value instanceof Date && !Number.isNaN(value.getTime()) }
