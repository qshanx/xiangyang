/**
 * Private #93 batch vocabulary. It deliberately has no public/root interface:
 * only the PaperAssessment owner may create, decode, or advance this aggregate.
 */
export const PAPER_ASSESSMENT_BATCH_ITEM_PHASES = [
  'awaiting_grant', 'grant_issued', 'asset_bound', 'attempt_linked',
  'abandon_pending', 'abandoned', 'expiry_pending', 'expired',
] as const

export type PaperAssessmentBatchItemPhase = typeof PAPER_ASSESSMENT_BATCH_ITEM_PHASES[number]
export type PaperAssessmentBatchTeacherRef = `teacher:${number}`

export type PaperAssessmentBatchItemState = {
  itemRef: string
  learnerRef: `student:${number}`
  ordinal: number
  phase: PaperAssessmentBatchItemPhase
  itemVersion: number
  activeGrantRef?: string
  assetRef?: string
  attemptRef?: string
}

export type PaperAssessmentBatchState = {
  batchRef: string
  businessKey: string
  operatorRef: PaperAssessmentBatchTeacherRef
  privacyOwnerRef: PaperAssessmentBatchTeacherRef
  classRef: `class:${number}`
  unitRef: `lesson:${number}`
  teachingScopeRef: `course-content-binding:${string}`
  stateVersion: number
  expiresAt?: Date
  items: PaperAssessmentBatchItemState[]
}

export type PaperAssessmentBatchCreation = Omit<PaperAssessmentBatchState, 'stateVersion' | 'items'> & {
  items: Array<Omit<PaperAssessmentBatchItemState, 'phase' | 'itemVersion' | 'activeGrantRef' | 'assetRef' | 'attemptRef'>>
}

export type PaperAssessmentBatchItemAdvance = {
  expectedBatchVersion: number
  expectedItemVersion: number
  phase: PaperAssessmentBatchItemPhase
  activeGrantRef?: string
  assetRef?: string
  attemptRef?: string
}

const BATCH_REF = /^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ITEM_REF = /^paper-assessment-batch-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const BUSINESS_KEY = /^[a-z][a-z0-9:_-]{0,159}$/
const TEACHER_REF = /^teacher:[1-9]\d*$/
const STUDENT_REF = /^student:[1-9]\d*$/
const CLASS_REF = /^class:[1-9]\d*$/
const UNIT_REF = /^lesson:[1-9]\d*$/
const TEACHING_SCOPE_REF = /^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const GRANT_REF = /^paper-assessment-grant:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ATTEMPT_REF = /^paper-assessment:[1-9]\d*$/
const TERMINAL_OR_RECOVERY_PHASES = new Set<PaperAssessmentBatchItemPhase>(['abandon_pending', 'abandoned', 'expiry_pending', 'expired'])

export function createPaperAssessmentBatch(value: PaperAssessmentBatchCreation): PaperAssessmentBatchState {
  return decodePaperAssessmentBatch({
    ...value,
    stateVersion: 1,
    items: value.items.map(item => ({ ...item, phase: 'awaiting_grant', itemVersion: 1 })),
  })
}

/** Every persisted row is decoded before use; unknown historic/private data fails closed. */
export function decodePaperAssessmentBatch(value: unknown): PaperAssessmentBatchState {
  if (!isRecord(value)
    || !isString(value.batchRef, BATCH_REF)
    || !isString(value.businessKey, BUSINESS_KEY)
    || !isString(value.operatorRef, TEACHER_REF)
    || value.privacyOwnerRef !== value.operatorRef
    || !isString(value.classRef, CLASS_REF)
    || !isString(value.unitRef, UNIT_REF)
    || !isString(value.teachingScopeRef, TEACHING_SCOPE_REF)
    || !isIntegerIn(value.stateVersion, 1, Number.MAX_SAFE_INTEGER)
    || !Array.isArray(value.items)
    || value.items.length < 2 || value.items.length > 60
    || (value.expiresAt !== undefined && (!(value.expiresAt instanceof Date) || Number.isNaN(value.expiresAt.getTime())))) {
    throw new Error('paper_assessment_batch_state_invalid')
  }
  const items = value.items.map(decodePaperAssessmentBatchItem)
  if (new Set(items.map(item => item.itemRef)).size !== items.length
    || new Set(items.map(item => item.learnerRef)).size !== items.length
    || new Set(items.map(item => item.ordinal)).size !== items.length
    || new Set(items.flatMap(item => item.activeGrantRef ? [item.activeGrantRef] : [])).size !== items.filter(item => item.activeGrantRef).length
    || new Set(items.flatMap(item => item.assetRef ? [item.assetRef] : [])).size !== items.filter(item => item.assetRef).length
    || new Set(items.flatMap(item => item.attemptRef ? [item.attemptRef] : [])).size !== items.filter(item => item.attemptRef).length
    || items.some(item => item.ordinal > value.items.length)) {
    throw new Error('paper_assessment_batch_state_invalid')
  }
  return {
    batchRef: value.batchRef,
    businessKey: value.businessKey,
    operatorRef: value.operatorRef as PaperAssessmentBatchTeacherRef,
    privacyOwnerRef: value.privacyOwnerRef as PaperAssessmentBatchTeacherRef,
    classRef: value.classRef as `class:${number}`,
    unitRef: value.unitRef as `lesson:${number}`,
    teachingScopeRef: value.teachingScopeRef as `course-content-binding:${string}`,
    stateVersion: value.stateVersion,
    ...(value.expiresAt ? { expiresAt: value.expiresAt } : {}),
    items,
  }
}

export function samePaperAssessmentBatchCreation(current: PaperAssessmentBatchState, created: PaperAssessmentBatchState): boolean {
  return current.batchRef === created.batchRef
    && current.businessKey === created.businessKey
    && current.operatorRef === created.operatorRef
    && current.privacyOwnerRef === created.privacyOwnerRef
    && current.classRef === created.classRef
    && current.unitRef === created.unitRef
    && current.teachingScopeRef === created.teachingScopeRef
    && current.expiresAt?.getTime() === created.expiresAt?.getTime()
    && current.items.length === created.items.length
    && current.items.every(item => {
      const candidate = created.items.find(candidate => candidate.ordinal === item.ordinal)
      return candidate !== undefined && item.itemRef === candidate.itemRef && item.learnerRef === candidate.learnerRef
    })
}

/**
 * Pure transition guard shared by the store's transaction. The expected
 * versions are validated here; the adapter repeats them in SQL CAS predicates.
 */
export function advancePaperAssessmentBatchItem(
  current: PaperAssessmentBatchState,
  itemRef: string,
  advance: PaperAssessmentBatchItemAdvance,
): PaperAssessmentBatchState {
  if (!isIntegerIn(advance.expectedBatchVersion, 1, Number.MAX_SAFE_INTEGER)
    || !isIntegerIn(advance.expectedItemVersion, 1, Number.MAX_SAFE_INTEGER)
    || !PAPER_ASSESSMENT_BATCH_ITEM_PHASES.includes(advance.phase)
    || (advance.activeGrantRef !== undefined && !GRANT_REF.test(advance.activeGrantRef))
    || (advance.assetRef !== undefined && !UUID.test(advance.assetRef))
    || (advance.attemptRef !== undefined && !ATTEMPT_REF.test(advance.attemptRef))) {
    throw new Error('paper_assessment_batch_transition_invalid')
  }
  if (current.stateVersion !== advance.expectedBatchVersion) throw new Error('paper_assessment_batch_version_conflict')
  const index = current.items.findIndex(item => item.itemRef === itemRef)
  if (index < 0) throw new Error('paper_assessment_batch_item_not_found')
  const item = current.items[index]
  if (item.itemVersion !== advance.expectedItemVersion) throw new Error('paper_assessment_batch_version_conflict')
  if (item.phase === 'abandoned' || item.phase === 'expired') throw new Error('paper_assessment_batch_terminal')
  if (!canAdvance(item.phase, advance.phase)) throw new Error('paper_assessment_batch_transition_invalid')

  assertImmutableRef(item.activeGrantRef, advance.activeGrantRef)
  assertImmutableRef(item.assetRef, advance.assetRef)
  assertImmutableRef(item.attemptRef, advance.attemptRef)
  const activeGrantRef = advance.activeGrantRef ?? item.activeGrantRef
  const assetRef = advance.assetRef ?? item.assetRef
  const attemptRef = advance.attemptRef ?? item.attemptRef
  const nextItem: PaperAssessmentBatchItemState = {
    ...item,
    phase: advance.phase,
    itemVersion: item.itemVersion + 1,
    ...(activeGrantRef ? { activeGrantRef } : {}),
    ...(assetRef ? { assetRef } : {}),
    ...(attemptRef ? { attemptRef } : {}),
  }
  assertPhaseRefs(nextItem)
  if (nextItem.attemptRef && current.items.some(candidate => candidate.itemRef !== item.itemRef && candidate.attemptRef === nextItem.attemptRef)) {
    throw new Error('paper_assessment_batch_transition_invalid')
  }
  return decodePaperAssessmentBatch({ ...current, stateVersion: current.stateVersion + 1, items: current.items.map((candidate, candidateIndex) => candidateIndex === index ? nextItem : candidate) })
}

function decodePaperAssessmentBatchItem(value: unknown): PaperAssessmentBatchItemState {
  if (!isRecord(value)
    || !isString(value.itemRef, ITEM_REF)
    || !isString(value.learnerRef, STUDENT_REF)
    || !isIntegerIn(value.ordinal, 1, 60)
    || typeof value.phase !== 'string' || !PAPER_ASSESSMENT_BATCH_ITEM_PHASES.includes(value.phase as PaperAssessmentBatchItemPhase)
    || !isIntegerIn(value.itemVersion, 1, Number.MAX_SAFE_INTEGER)
    || (value.activeGrantRef !== undefined && !isString(value.activeGrantRef, GRANT_REF))
    || (value.assetRef !== undefined && !isString(value.assetRef, UUID))
    || (value.attemptRef !== undefined && !isString(value.attemptRef, ATTEMPT_REF))) {
    throw new Error('paper_assessment_batch_state_invalid')
  }
  const item = {
    itemRef: value.itemRef,
    learnerRef: value.learnerRef as `student:${number}`,
    ordinal: value.ordinal,
    phase: value.phase as PaperAssessmentBatchItemPhase,
    itemVersion: value.itemVersion,
    ...(value.activeGrantRef === undefined ? {} : { activeGrantRef: value.activeGrantRef }),
    ...(value.assetRef === undefined ? {} : { assetRef: value.assetRef }),
    ...(value.attemptRef === undefined ? {} : { attemptRef: value.attemptRef }),
  }
  assertPhaseRefs(item)
  return item
}

function assertPhaseRefs(item: Pick<PaperAssessmentBatchItemState, 'phase' | 'activeGrantRef' | 'assetRef' | 'attemptRef'>): void {
  const hasGrant = item.activeGrantRef !== undefined
  const hasAsset = item.assetRef !== undefined
  const hasAttempt = item.attemptRef !== undefined
  if (item.phase === 'awaiting_grant' && (hasGrant || hasAsset || hasAttempt)
    || item.phase === 'grant_issued' && (!hasGrant || hasAsset || hasAttempt)
    || item.phase === 'asset_bound' && (!hasGrant || !hasAsset || hasAttempt)
    || item.phase === 'attempt_linked' && (!hasGrant || !hasAsset || !hasAttempt)
    || TERMINAL_OR_RECOVERY_PHASES.has(item.phase) && (hasAsset && !hasGrant || hasAttempt && (!hasGrant || !hasAsset))) {
    throw new Error('paper_assessment_batch_state_invalid')
  }
}

function assertImmutableRef(current: string | undefined, next: string | undefined): void {
  if (current !== undefined && next !== undefined && current !== next) throw new Error('paper_assessment_batch_transition_invalid')
}

function canAdvance(current: PaperAssessmentBatchItemPhase, next: PaperAssessmentBatchItemPhase): boolean {
  const transitions: Record<PaperAssessmentBatchItemPhase, readonly PaperAssessmentBatchItemPhase[]> = {
    awaiting_grant: ['grant_issued', 'abandon_pending', 'expiry_pending'],
    grant_issued: ['asset_bound', 'abandon_pending', 'expiry_pending'],
    asset_bound: ['attempt_linked', 'abandon_pending', 'expiry_pending'],
    attempt_linked: ['abandon_pending', 'expiry_pending'],
    abandon_pending: ['abandoned'],
    abandoned: [],
    expiry_pending: ['expired'],
    expired: [],
  }
  return transitions[current].includes(next)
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
