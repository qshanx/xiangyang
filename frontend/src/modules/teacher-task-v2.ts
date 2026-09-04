import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

type Bucket = 'active' | 'needs_action' | 'ended'
type Execution = 'pending' | 'completed' | 'skipped'
type FollowUpStep = 'awaiting_completion' | 'awaiting_assessment' | 'awaiting_teachback' | 'awaiting_retest' | 'finished'
type Effect = 'not_measurable' | 'pending' | 'in_progress' | 'needs_reinforcement' | 'verified_effective' | 'incomplete_follow_up' | 'not_applicable' | 'temporarily_unavailable'

export type TeacherTaskWorklistItem = {
  publicationRef: string
  title: string
  bucket: Bucket
  publicationStatus: 'active' | 'cancelled'
  targetSummary: { kind: 'class' | 'learners' | 'legacy'; learnerCount: number | null; provenance: 'fixed_target' | 'legacy_daily_task' | 'unavailable' }
  knowledgePoints: { displayNames: readonly string[]; total: number; truncated: boolean }
  execution: TeacherTaskAxis
  closure: TeacherTaskAxis
  followUp: TeacherTaskAxis
  effect: TeacherTaskAxis
  completeness: 'complete' | 'partial' | 'unavailable'
  updatedAt: string
  canReadRecovery: boolean
}

export type TeacherTaskAxis = {
  completeness: 'complete' | 'partial' | 'unavailable'
  hasExactCounts: boolean
  counts: ReadonlyArray<{ key: string; count: number }>
}

export type TeacherTaskRecoveryItem = {
  execution: Execution
  followUpStep: FollowUpStep
  effect: Effect
}

export type TeacherTaskWorklistState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded'; items: readonly TeacherTaskWorklistItem[] }

export type TeacherTaskRecoveryState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded'; items: readonly TeacherTaskRecoveryItem[] }

export function createTeacherTaskWorklistResource(load: (classId: number, bucket: Bucket, signal: AbortSignal) => Promise<unknown>) {
  const state = ref<TeacherTaskWorklistState>({ status: 'loading' })
  let run = 0
  let controller: AbortController | undefined
  const invalidate = () => { ++run; controller?.abort(); state.value = { status: 'failed' } }
  const unsubscribe = subscribeSessionEpoch(invalidate)

  const refresh = (classId: number, bucket: Bucket) => {
    controller?.abort()
    const current = ++run
    const epoch = captureSessionEpoch()
    const next = new AbortController()
    controller = next
    state.value = { status: 'loading' }
    void load(classId, bucket, next.signal).then(value => {
      const decoded = decodeTeacherTaskWorklist(value, classId, bucket)
      if (current === run && !next.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'loaded', items: decoded }
    }).catch(() => {
      if (current === run && !next.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' }
    })
  }
  return { state: readonly(state) as DeepReadonly<Ref<TeacherTaskWorklistState>>, refresh, dispose: () => { invalidate(); unsubscribe() } }
}

export function createTeacherTaskRecoveryResource(load: (publicationId: number, signal: AbortSignal) => Promise<unknown>) {
  const state = ref<TeacherTaskRecoveryState>({ status: 'loading' })
  let run = 0
  let controller: AbortController | undefined
  const invalidate = () => { ++run; controller?.abort(); state.value = { status: 'failed' } }
  const unsubscribe = subscribeSessionEpoch(invalidate)

  const refresh = (publicationId: number) => {
    controller?.abort()
    const current = ++run
    const epoch = captureSessionEpoch()
    const next = new AbortController()
    controller = next
    state.value = { status: 'loading' }
    void load(publicationId, next.signal).then(value => {
      const decoded = decodeTeacherTaskRecovery(value, publicationId)
      if (current === run && !next.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'loaded', items: decoded }
    }).catch(() => {
      if (current === run && !next.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' }
    })
  }
  return { state: readonly(state) as DeepReadonly<Ref<TeacherTaskRecoveryState>>, refresh, dispose: () => { invalidate(); unsubscribe() } }
}

export function decodeTeacherTaskWorklist(value: unknown, classId: number, bucket: Bucket): TeacherTaskWorklistItem[] {
  if (!isRecord(value) || !exactKeys(value, ['asOf', 'classRef', 'contractVersion', 'nextCursor', 'publications', 'summary', 'view', 'viewRevision'])
    || value.view !== 'teacher_task_worklist' || value.contractVersion !== 2 || value.classRef !== `class:${classId}` || !utc(value.asOf)
    || typeof value.viewRevision !== 'string' || !/^[a-f0-9]{64}$/.test(value.viewRevision) || !(typeof value.nextCursor === 'string' || value.nextCursor === null)
    || !isWorklistSummary(value.summary) || !Array.isArray(value.publications)) throw new Error('teacher_task_worklist_invalid')
  return value.publications.map(item => decodeWorklistItem(item, classId, bucket))
}

export function decodeTeacherTaskRecovery(value: unknown, publicationId: number): TeacherTaskRecoveryItem[] {
  if (!isRecord(value) || !exactKeys(value, ['publicationRef', 'targets', 'view']) || value.view !== 'teacher_task_recovery'
    || value.publicationRef !== `teacher-task-publication:${publicationId}` || !Array.isArray(value.targets)) throw new Error('teacher_task_recovery_invalid')
  return value.targets.map(decodeRecoveryItem)
}

function decodeWorklistItem(value: unknown, classId: number, expectedBucket: Bucket): TeacherTaskWorklistItem {
  if (!isRecord(value) || !exactKeys(value, ['allowedActions', 'bucket', 'classRef', 'completeness', 'closure', 'createdAt', 'dueAt', 'effect', 'execution', 'feedbackPending', 'followUp', 'guidance', 'knowledgePointSummary', 'publicationRef', 'publicationStatus', 'publisher', 'scheduledFor', 'stateVersion', 'targetSummary', 'taskType', 'title', 'updatedAt'])
    || !publicationRef(value.publicationRef) || value.classRef !== `class:${classId}` || value.bucket !== expectedBucket
    || (value.publicationStatus !== 'active' && value.publicationStatus !== 'cancelled') || !nonBlank(value.title, 300)
    || !utc(value.scheduledFor) || !(value.dueAt === null || utc(value.dueAt)) || !utc(value.createdAt) || !utc(value.updatedAt)
    || !safePositive(value.stateVersion) || !taskType(value.taskType) || !guidance(value.guidance) || !publisher(value.publisher)
    || !targetSummary(value.targetSummary) || !knowledgeSummary(value.knowledgePointSummary) || !countProjection(value.execution, ['pending', 'completed', 'skipped'])
    || !countProjection(value.closure, ['unsubmitted', 'correctionPending', 'completed', 'skipped'])
    || !countProjection(value.followUp, ['awaitingCompletion', 'awaitingAssessment', 'awaitingTeachback', 'awaitingRetest', 'finished'])
    || !countProjection(value.effect, ['notMeasurable', 'pending', 'inProgress', 'needsReinforcement', 'verifiedEffective', 'incompleteFollowUp', 'notApplicable', 'temporarilyUnavailable'])
    || !countProjection(value.feedbackPending, ['matching', 'notMatching']) || !completeness(value.completeness) || !allowedActions(value.allowedActions)) throw new Error('teacher_task_worklist_item_invalid')
  return {
    publicationRef: value.publicationRef as string,
    title: value.title as string,
    bucket: value.bucket as Bucket,
    publicationStatus: value.publicationStatus as 'active' | 'cancelled',
    targetSummary: value.targetSummary as TeacherTaskWorklistItem['targetSummary'],
    knowledgePoints: knowledgePointSummary(value.knowledgePointSummary as Record<string, unknown>),
    execution: axis(value.execution as CountProjection, ['pending', 'completed', 'skipped']),
    closure: axis(value.closure as CountProjection, ['unsubmitted', 'correctionPending', 'completed', 'skipped']),
    followUp: axis(value.followUp as CountProjection, ['awaitingCompletion', 'awaitingAssessment', 'awaitingTeachback', 'awaitingRetest', 'finished']),
    effect: axis(value.effect as CountProjection, ['notMeasurable', 'pending', 'inProgress', 'needsReinforcement', 'verifiedEffective', 'incompleteFollowUp', 'notApplicable', 'temporarilyUnavailable']),
    completeness: value.completeness as TeacherTaskWorklistItem['completeness'],
    updatedAt: value.updatedAt as string,
    canReadRecovery: value.allowedActions.readRecovery,
  }
}

function decodeRecoveryItem(value: unknown): TeacherTaskRecoveryItem {
  if (!isRecord(value) || !exactKeys(value, ['effect', 'execution', 'feedback', 'followUpStep', 'learnerRef', 'privateNotes', 'targetRef'])
    || !targetRef(value.targetRef) || !studentRef(value.learnerRef) || !execution(value.execution) || !followUpStep(value.followUpStep) || !effect(value.effect)
    || !Array.isArray(value.feedback) || !value.feedback.every(feedback) || !Array.isArray(value.privateNotes) || !value.privateNotes.every(privateNote)) throw new Error('teacher_task_recovery_item_invalid')
  return { execution: value.execution, followUpStep: value.followUpStep, effect: value.effect }
}

function isWorklistSummary(value: unknown) {
  if (!isRecord(value) || !exactKeys(value, ['batches', 'completeness', 'targetDenominator', 'targets', 'updatedAt'])
    || !isRecord(value.batches) || !exactKeys(value.batches, ['active', 'ended', 'needsAction']) || !safeCount(value.batches.active) || !safeCount(value.batches.ended) || !safeCount(value.batches.needsAction)
    || !(value.targetDenominator === null || safeCount(value.targetDenominator)) || !completeness(value.completeness) || !(value.updatedAt === null || utc(value.updatedAt))) return false
  const targets = value.targets
  if (!isRecord(targets) || !exactKeys(targets, ['correctionPending', 'feedbackPending', 'followUpInProgress', 'incompleteFollowUp', 'needsReinforcement', 'pending', 'temporarilyUnavailable'])) return false
  return ['correctionPending', 'feedbackPending', 'followUpInProgress', 'incompleteFollowUp', 'needsReinforcement', 'pending', 'temporarilyUnavailable'].every(key => countProjection(targets[key], ['matching', 'notMatching']))
}

type CountProjection = {
  completeness: TeacherTaskAxis['completeness']
  denominator: number | null
  unknown: number | null
  values: Record<string, number>
}
function countProjection(value: unknown, keys: string[]): value is CountProjection {
  if (!isRecord(value) || !exactKeys(value, ['completeness', 'denominator', 'unknown', 'values']) || !completeness(value.completeness)
    || !(value.denominator === null || safeCount(value.denominator)) || !(value.unknown === null || safeCount(value.unknown))) return false
  const values = value.values
  if (!isRecord(values) || !exactKeys(values, keys)) return false
  if (!keys.every(key => safeCount(values[key]))) return false
  const total = keys.reduce((sum, key) => sum + (values[key] as number), 0)
  return value.denominator === null
    ? value.unknown === null
    : typeof value.unknown === 'number' && total + value.unknown === value.denominator
}
function axis(value: CountProjection, keys: string[]): TeacherTaskAxis {
  return {
    completeness: value.completeness,
    hasExactCounts: value.denominator !== null && value.completeness === 'complete',
    counts: keys.map(key => ({ key, count: value.values[key] })),
  }
}
function knowledgePointSummary(value: Record<string, unknown>): TeacherTaskWorklistItem['knowledgePoints'] {
  const items = value.items as Array<Record<string, unknown>>
  return {
    displayNames: items.map(item => item.displayName as string),
    total: value.total as number,
    truncated: value.truncated as boolean,
  }
}
function guidance(value: unknown) { return isRecord(value) && exactKeys(value, ['completionCriteria', 'estimatedMinutes', 'nextStep', 'reason']) && nonBlank(value.reason, 500) && safeCount(value.estimatedMinutes) && nonBlank(value.completionCriteria, 500) && nonBlank(value.nextStep, 500) }
function publisher(value: unknown) { return isRecord(value) && exactKeys(value, ['displayName']) && nonBlank(value.displayName, 120) }
function targetSummary(value: unknown) { return isRecord(value) && exactKeys(value, ['kind', 'learnerCount', 'provenance']) && ['class', 'learners', 'legacy'].includes(String(value.kind)) && (value.learnerCount === null || safeCount(value.learnerCount)) && ['fixed_target', 'legacy_daily_task', 'unavailable'].includes(String(value.provenance)) }
function knowledgeSummary(value: unknown) {
  if (!isRecord(value) || !exactKeys(value, ['items', 'total', 'truncated']) || !safeCount(value.total) || typeof value.truncated !== 'boolean' || !Array.isArray(value.items) || value.items.length > 20
    || value.items.length !== Math.min(value.total, 20) || value.truncated !== (value.total > 20) || !value.items.every(item => isRecord(item) && exactKeys(item, ['displayName', 'knowledgePointRef']) && /^knowledge-point:[1-9]\d*$/.test(String(item.knowledgePointRef)) && nonBlank(item.displayName, 200))) return false
  return new Set(value.items.map(item => (item as Record<string, unknown>).knowledgePointRef)).size === value.items.length
}
function allowedActions(value: unknown): value is { readRecovery: boolean } { return isRecord(value) && exactKeys(value, ['addPrivateNote', 'cancel', 'readRecovery', 'reissue', 'sendFeedback']) && Object.values(value).every(item => typeof item === 'boolean') && typeof value.readRecovery === 'boolean' }
function feedback(value: unknown) { return isRecord(value) && exactKeys(value, ['correlationId', 'createdAt', 'feedbackRef', 'message', 'stateVersion', 'taskRef', 'teacherRef']) && /^teacher-task-feedback:[1-9]\d*$/.test(String(value.feedbackRef)) && /^teacher:[1-9]\d*$/.test(String(value.teacherRef)) && /^daily-task:[1-9]\d*$/.test(String(value.taskRef)) && nonBlank(value.message, 2000) && typeof value.correlationId === 'string' && value.correlationId.length > 0 && safePositive(value.stateVersion) && utc(value.createdAt) }
function privateNote(value: unknown) { return isRecord(value) && exactKeys(value, ['createdAt', 'learnerRef', 'message', 'noteRef', 'supersedesNoteRef']) && /^teacher-task-private-note:[A-Za-z0-9_-]{1,150}$/.test(String(value.noteRef)) && (value.learnerRef === null || studentRef(value.learnerRef)) && nonBlank(value.message, 2000) && utc(value.createdAt) && (value.supersedesNoteRef === null || /^teacher-task-private-note:[A-Za-z0-9_-]{1,150}$/.test(String(value.supersedesNoteRef))) }
function taskType(value: unknown) { return typeof value === 'string' && ['practice', 'review', 'lesson', 'daily'].includes(value) }
function completeness(value: unknown) { return value === 'complete' || value === 'partial' || value === 'unavailable' }
function execution(value: unknown): value is Execution { return value === 'pending' || value === 'completed' || value === 'skipped' }
function followUpStep(value: unknown): value is FollowUpStep { return typeof value === 'string' && ['awaiting_completion', 'awaiting_assessment', 'awaiting_teachback', 'awaiting_retest', 'finished'].includes(value) }
function effect(value: unknown): value is Effect { return typeof value === 'string' && ['not_measurable', 'pending', 'in_progress', 'needs_reinforcement', 'verified_effective', 'incomplete_follow_up', 'not_applicable', 'temporarily_unavailable'].includes(value) }
function publicationRef(value: unknown): value is string { return typeof value === 'string' && /^teacher-task-publication:[1-9]\d*$/.test(value) }
function targetRef(value: unknown): value is string { return typeof value === 'string' && /^teacher-task-target:[1-9]\d*$/.test(value) }
function studentRef(value: unknown): value is string { return typeof value === 'string' && /^student:[1-9]\d*$/.test(value) }
function safePositive(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function safeCount(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function nonBlank(value: unknown, max: number) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
function utc(value: unknown) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function exactKeys(value: Record<string, unknown>, keys: string[]) { const actual = Object.keys(value).sort(); const expected = [...keys].sort(); return actual.length === expected.length && actual.every((key, index) => key === expected[index]) }
