/**
 * Private #93 batch vocabulary. It deliberately has no public/root interface:
 * only the PaperAssessment owner may create, decode, or advance this aggregate.
 */
export const PAPER_ASSESSMENT_BATCH_ITEM_PHASES = [
  'awaiting_grant', 'grant_issued', 'asset_bound', 'attempt_linked',
  'abandon_pending', 'abandoned', 'expiry_pending', 'expired',
] as const

export const PAPER_ASSESSMENT_BATCH_KINDS = ['micro_3', 'reviewed_whole_paper'] as const

export type PaperAssessmentBatchItemPhase = typeof PAPER_ASSESSMENT_BATCH_ITEM_PHASES[number]
export type PaperAssessmentBatchKind = typeof PAPER_ASSESSMENT_BATCH_KINDS[number]
export type PaperAssessmentBatchTeacherRef = `teacher:${number}`

export type PaperAssessmentBatchItemState = {
  itemRef: string
  learnerRef: `student:${number}`
  assessmentKind: PaperAssessmentBatchKind
  ordinal: number
  phase: PaperAssessmentBatchItemPhase
  itemVersion: number
  activeGrantRef?: string
  grantLeaseExpiresAt?: Date
  assetRef?: string
  attemptRef?: string
  wholePaperChildRef?: string
}

type PaperAssessmentBatchShared = {
  batchRef: string
  businessKey: string
  operatorRef: PaperAssessmentBatchTeacherRef
  privacyOwnerRef: PaperAssessmentBatchTeacherRef
  classRef: `class:${number}`
  teachingScopeRef: `course-content-binding:${string}`
  stateVersion: number
  expiresAt?: Date
  items: PaperAssessmentBatchItemState[]
}

export type PaperAssessmentBatchState = PaperAssessmentBatchShared & (
  | { assessmentKind: 'micro_3', unitRef: `lesson:${number}`, bindingRef?: never, courseRef?: never }
  | { assessmentKind: 'reviewed_whole_paper', unitRef?: never, bindingRef: `course-content-binding:${string}`, courseRef: `course:${number}` }
)

export type PaperAssessmentBatchNewItem = Omit<PaperAssessmentBatchItemState, 'assessmentKind' | 'phase' | 'itemVersion' | 'activeGrantRef' | 'assetRef' | 'attemptRef' | 'wholePaperChildRef'>
type PaperAssessmentBatchCreationShared = Omit<PaperAssessmentBatchShared, 'stateVersion' | 'items'> & { items: PaperAssessmentBatchNewItem[] }

/** Existing permit recovery may omit the sealed kind; it is always the legacy three-question kind. */
export type Micro3PaperAssessmentBatchCreation = PaperAssessmentBatchCreationShared & { assessmentKind?: 'micro_3', unitRef: `lesson:${number}`, bindingRef?: never, courseRef?: never }
export type ReviewedWholePaperBatchCreation = PaperAssessmentBatchCreationShared & { assessmentKind: 'reviewed_whole_paper', unitRef?: never, bindingRef: `course-content-binding:${string}`, courseRef: `course:${number}` }
export type PaperAssessmentBatchCreation = Micro3PaperAssessmentBatchCreation | ReviewedWholePaperBatchCreation

export type PaperAssessmentBatchScope = {
  batchRef: string
  privacyOwnerRef: PaperAssessmentBatchTeacherRef
  classRef: `class:${number}`
  teachingScopeRef: `course-content-binding:${string}`
  stateVersion: number
} & (
  | { assessmentKind: 'micro_3', unitRef: `lesson:${number}`, bindingRef?: never, courseRef?: never }
  | { assessmentKind: 'reviewed_whole_paper', unitRef?: never, bindingRef: `course-content-binding:${string}`, courseRef: `course:${number}` }
)

export type PaperAssessmentBatchItemAdvance = {
  expectedBatchVersion: number
  expectedItemVersion: number
  phase: PaperAssessmentBatchItemPhase
  activeGrantRef?: string
  grantLeaseExpiresAt?: Date
  assetRef?: string
  attemptRef?: string
  wholePaperChildRef?: string
}

const BATCH_REF = /^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ITEM_REF = /^paper-assessment-batch-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const BUSINESS_KEY = /^[a-z][a-z0-9:_-]{0,159}$/
const TEACHER_REF = /^teacher:[1-9]\d*$/
const STUDENT_REF = /^student:[1-9]\d*$/
const CLASS_REF = /^class:[1-9]\d*$/
const UNIT_REF = /^lesson:[1-9]\d*$/
const TEACHING_SCOPE_REF = /^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const COURSE_REF = /^course:[1-9]\d*$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const GRANT_REF = /^paper-assessment-grant:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ATTEMPT_REF = /^paper-assessment:[1-9]\d*$/
const WHOLE_PAPER_CHILD_REF = /^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const TERMINAL_OR_RECOVERY_PHASES = new Set<PaperAssessmentBatchItemPhase>(['abandon_pending', 'abandoned', 'expiry_pending', 'expired'])

export function createPaperAssessmentBatch(value: PaperAssessmentBatchCreation): PaperAssessmentBatchState {
  const assessmentKind = value.assessmentKind ?? 'micro_3'
  return decodePaperAssessmentBatch({
    ...value,
    assessmentKind,
    stateVersion: 1,
    items: value.items.map(item => ({ ...item, assessmentKind, phase: 'awaiting_grant', itemVersion: 1 })),
  })
}

/** Every persisted row is decoded before use; unknown historic/private data fails closed. */
export function decodePaperAssessmentBatch(value: unknown): PaperAssessmentBatchState {
  const persistedItems = isRecord(value) ? value.items : undefined
  if (!isRecord(value)
    || !isString(value.batchRef, BATCH_REF)
    || !isString(value.businessKey, BUSINESS_KEY)
    || !isString(value.operatorRef, TEACHER_REF)
    || value.privacyOwnerRef !== value.operatorRef
    || !isString(value.classRef, CLASS_REF)
    || !isString(value.teachingScopeRef, TEACHING_SCOPE_REF)
    || typeof value.assessmentKind !== 'string' || !PAPER_ASSESSMENT_BATCH_KINDS.includes(value.assessmentKind as PaperAssessmentBatchKind)
    || !isIntegerIn(value.stateVersion, 1, Number.MAX_SAFE_INTEGER)
    || !Array.isArray(persistedItems)
    || persistedItems.length < 2 || persistedItems.length > 60
    || (value.expiresAt !== undefined && (!(value.expiresAt instanceof Date) || Number.isNaN(value.expiresAt.getTime())))) {
    throw new Error('paper_assessment_batch_state_invalid')
  }
  const items = persistedItems.map(decodePaperAssessmentBatchItem)
  const assessmentKind = value.assessmentKind as PaperAssessmentBatchKind
  if (!validScope(value, assessmentKind)) throw new Error('paper_assessment_batch_state_invalid')
  if (items.some(item => item.assessmentKind !== assessmentKind || !validItemKind(item, assessmentKind) || !validPhaseRefs(item, assessmentKind))) {
    throw new Error('paper_assessment_batch_state_invalid')
  }
  if (new Set(items.map(item => item.itemRef)).size !== items.length
    || new Set(items.map(item => item.learnerRef)).size !== items.length
    || new Set(items.map(item => item.ordinal)).size !== items.length
    || new Set(items.flatMap(item => item.activeGrantRef ? [item.activeGrantRef] : [])).size !== items.filter(item => item.activeGrantRef).length
    || new Set(items.flatMap(item => item.assetRef ? [item.assetRef] : [])).size !== items.filter(item => item.assetRef).length
    || new Set(items.flatMap(item => item.attemptRef ? [item.attemptRef] : [])).size !== items.filter(item => item.attemptRef).length
    || new Set(items.flatMap(item => item.wholePaperChildRef ? [item.wholePaperChildRef] : [])).size !== items.filter(item => item.wholePaperChildRef).length
    || items.some(item => item.ordinal > persistedItems.length)) {
    throw new Error('paper_assessment_batch_state_invalid')
  }
  const shared = {
    batchRef: value.batchRef,
    businessKey: value.businessKey,
    operatorRef: value.operatorRef as PaperAssessmentBatchTeacherRef,
    privacyOwnerRef: value.privacyOwnerRef as PaperAssessmentBatchTeacherRef,
    classRef: value.classRef as `class:${number}`,
    teachingScopeRef: value.teachingScopeRef as `course-content-binding:${string}`,
    stateVersion: value.stateVersion,
    ...(value.expiresAt ? { expiresAt: value.expiresAt } : {}),
    items,
  }
  if (assessmentKind === 'micro_3') return { ...shared, assessmentKind, unitRef: value.unitRef as `lesson:${number}` }
  return { ...shared, assessmentKind, bindingRef: value.bindingRef as `course-content-binding:${string}`, courseRef: value.courseRef as `course:${number}` }
}

/** Scope-only decoder intentionally omits members and child refs before authorization. */
export function decodePaperAssessmentBatchScope(value: unknown): PaperAssessmentBatchScope {
  if (!isRecord(value)
    || !isString(value.batchRef, BATCH_REF)
    || !isString(value.privacyOwnerRef, TEACHER_REF)
    || !isString(value.classRef, CLASS_REF)
    || !isString(value.teachingScopeRef, TEACHING_SCOPE_REF)
    || typeof value.assessmentKind !== 'string' || !PAPER_ASSESSMENT_BATCH_KINDS.includes(value.assessmentKind as PaperAssessmentBatchKind)
    || !isIntegerIn(value.stateVersion, 1, Number.MAX_SAFE_INTEGER)) {
    throw new Error('paper_assessment_batch_state_invalid')
  }
  const assessmentKind = value.assessmentKind as PaperAssessmentBatchKind
  if (!validScope(value, assessmentKind)) throw new Error('paper_assessment_batch_state_invalid')
  const shared = {
    batchRef: value.batchRef,
    privacyOwnerRef: value.privacyOwnerRef as PaperAssessmentBatchTeacherRef,
    classRef: value.classRef as `class:${number}`,
    teachingScopeRef: value.teachingScopeRef as `course-content-binding:${string}`,
    stateVersion: value.stateVersion,
  }
  if (assessmentKind === 'micro_3') return { ...shared, assessmentKind, unitRef: value.unitRef as `lesson:${number}` }
  return { ...shared, assessmentKind, bindingRef: value.bindingRef as `course-content-binding:${string}`, courseRef: value.courseRef as `course:${number}` }
}

export function samePaperAssessmentBatchCreation(current: PaperAssessmentBatchState, created: PaperAssessmentBatchState): boolean {
  return current.batchRef === created.batchRef
    && current.businessKey === created.businessKey
    && current.operatorRef === created.operatorRef
    && current.privacyOwnerRef === created.privacyOwnerRef
    && current.classRef === created.classRef
    && current.assessmentKind === created.assessmentKind
    && current.unitRef === created.unitRef
    && current.bindingRef === created.bindingRef
    && current.courseRef === created.courseRef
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
    || (advance.grantLeaseExpiresAt !== undefined && (!(advance.grantLeaseExpiresAt instanceof Date) || Number.isNaN(advance.grantLeaseExpiresAt.getTime())))
    || (advance.assetRef !== undefined && !UUID.test(advance.assetRef))
    || (advance.attemptRef !== undefined && !ATTEMPT_REF.test(advance.attemptRef))
    || (advance.wholePaperChildRef !== undefined && !WHOLE_PAPER_CHILD_REF.test(advance.wholePaperChildRef))) {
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
  assertImmutableRef(item.wholePaperChildRef, advance.wholePaperChildRef)
  const activeGrantRef = advance.activeGrantRef ?? item.activeGrantRef
  const grantLeaseExpiresAt = advance.grantLeaseExpiresAt ?? item.grantLeaseExpiresAt
  const assetRef = advance.assetRef ?? item.assetRef
  const attemptRef = advance.attemptRef ?? item.attemptRef
  const wholePaperChildRef = advance.wholePaperChildRef ?? item.wholePaperChildRef
  const nextItem: PaperAssessmentBatchItemState = {
    ...item,
    phase: advance.phase,
    itemVersion: item.itemVersion + 1,
    ...(activeGrantRef ? { activeGrantRef } : {}),
    ...(grantLeaseExpiresAt ? { grantLeaseExpiresAt } : {}),
    ...(assetRef ? { assetRef } : {}),
    ...(attemptRef ? { attemptRef } : {}),
    ...(wholePaperChildRef ? { wholePaperChildRef } : {}),
  }
  if (!validItemKind(nextItem, current.assessmentKind) || !validPhaseRefs(nextItem, current.assessmentKind)) {
    throw new Error('paper_assessment_batch_transition_invalid')
  }
  if (nextItem.attemptRef && current.items.some(candidate => candidate.itemRef !== item.itemRef && candidate.attemptRef === nextItem.attemptRef)) {
    throw new Error('paper_assessment_batch_transition_invalid')
  }
  if (nextItem.wholePaperChildRef && current.items.some(candidate => candidate.itemRef !== item.itemRef && candidate.wholePaperChildRef === nextItem.wholePaperChildRef)) {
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
    || (value.grantLeaseExpiresAt !== undefined && (!(value.grantLeaseExpiresAt instanceof Date) || Number.isNaN(value.grantLeaseExpiresAt.getTime())))
    || (value.assetRef !== undefined && !isString(value.assetRef, UUID))
    || (value.attemptRef !== undefined && !isString(value.attemptRef, ATTEMPT_REF))
    || (value.wholePaperChildRef !== undefined && !isString(value.wholePaperChildRef, WHOLE_PAPER_CHILD_REF))) {
    throw new Error('paper_assessment_batch_state_invalid')
  }
  const item = {
    itemRef: value.itemRef,
    learnerRef: value.learnerRef as `student:${number}`,
    assessmentKind: value.assessmentKind as PaperAssessmentBatchKind,
    ordinal: value.ordinal,
    phase: value.phase as PaperAssessmentBatchItemPhase,
    itemVersion: value.itemVersion,
    ...(value.activeGrantRef === undefined ? {} : { activeGrantRef: value.activeGrantRef }),
    ...(value.grantLeaseExpiresAt === undefined ? {} : { grantLeaseExpiresAt: value.grantLeaseExpiresAt }),
    ...(value.assetRef === undefined ? {} : { assetRef: value.assetRef }),
    ...(value.attemptRef === undefined ? {} : { attemptRef: value.attemptRef }),
    ...(value.wholePaperChildRef === undefined ? {} : { wholePaperChildRef: value.wholePaperChildRef }),
  }
  return item
}

function validScope(value: Record<string, unknown>, assessmentKind: PaperAssessmentBatchKind): boolean {
  if (assessmentKind === 'micro_3') {
    return isString(value.unitRef, UNIT_REF) && value.bindingRef === undefined && value.courseRef === undefined
  }
  return value.unitRef === undefined
    && isString(value.bindingRef, TEACHING_SCOPE_REF)
    && value.bindingRef === value.teachingScopeRef
    && isString(value.courseRef, COURSE_REF)
}

function validItemKind(item: PaperAssessmentBatchItemState, assessmentKind: PaperAssessmentBatchKind): boolean {
  return item.assessmentKind === assessmentKind
    && (assessmentKind === 'micro_3' ? item.wholePaperChildRef === undefined : item.attemptRef === undefined)
}

function validPhaseRefs(item: Pick<PaperAssessmentBatchItemState, 'phase' | 'activeGrantRef' | 'grantLeaseExpiresAt' | 'assetRef' | 'attemptRef' | 'wholePaperChildRef'>, assessmentKind: PaperAssessmentBatchKind): boolean {
  const hasGrant = item.activeGrantRef !== undefined
  const hasAsset = item.assetRef !== undefined
  const hasChild = assessmentKind === 'micro_3' ? item.attemptRef !== undefined : item.wholePaperChildRef !== undefined
  return !(item.phase === 'awaiting_grant' && (hasGrant || hasAsset || hasChild)
    || item.phase === 'grant_issued' && (!hasGrant || (assessmentKind === 'reviewed_whole_paper' && !item.grantLeaseExpiresAt) || hasAsset || hasChild)
    || item.phase === 'asset_bound' && (!hasGrant || !hasAsset || hasChild)
    || item.phase === 'attempt_linked' && (!hasGrant || !hasAsset || !hasChild)
    || TERMINAL_OR_RECOVERY_PHASES.has(item.phase) && (hasAsset && !hasGrant || hasChild && (!hasGrant || !hasAsset)))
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
