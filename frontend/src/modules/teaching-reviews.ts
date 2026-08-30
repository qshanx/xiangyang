import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import type { TeachingReviewSelector } from '@/api/teaching-reviews'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type TeachingReviewSummary = {
  reviewRef: string
  localStart: string
  localEnd: string
  timezone: string
  revision: number
  revisedFromRef?: string
  summary: ReviewAggregate
}
export type TeachingReviewDetail = TeachingReviewSummary & {
  metadata: {
    generatedAt: string
    inputCompleteness: { rosterCount: number; coveredLearnerCount: number; insufficientDataCount: number }
    suggestionCandidates: Array<{ actionType: 'needs_reinforcement' | 'incomplete_follow_up'; evidence: { numerator: number; denominator: number } }>
  }
}
export type ReviewAggregate = {
  schemaVersion: 1
  reducerVersion: number
  roster: { count: number; coveredCount: number; insufficientDataCount: number }
  learning: { activityCount: number; contentCoverageCount: number; knowledgePointCoverageCount: number }
  tasks: {
    completedCount: number
    pendingCount: number
    skippedCount: number
    totalCount: number
    cohortAtClose?: { denominator: number; completedEarly: number; completedOnTime: number; completedLateInPeriod: number; pendingAtClose: number; skipped: number }
    effectAtClose?: { denominator: number; notMeasurable: number; pending: number; inProgress: number; needsReinforcement: number; verifiedEffective: number; incompleteFollowUp: number; notApplicable: number; temporarilyUnavailable: number }
  }
}
export type TeachingReviewJob = { jobRef: string; status: 'pending' | 'processing' | 'completed' | 'failed'; reviewRef?: string }
export type TeachingReviewNotification = {
  notificationRef: string
  reviewRef: string
  classRef: `class:${number}`
  type: 'week' | 'month'
  localStart: string
  localEnd: string
  timezone: string
  revision: number
  changeKind: 'generated' | 'revised'
  generatedAt: string
}

type ResourceState<T> = { status: 'loading' } | { status: 'failed' } | { status: 'empty' } | { status: 'ready'; result: T }
type GenerateState = { status: 'idle' } | { status: 'submitting' } | { status: 'failed' } | { status: 'watching'; job: TeachingReviewJob }
export type TeachingReviewNotificationState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; items: readonly TeachingReviewNotification[]; unreadCount: number; markingRef: string | null; actionError: boolean }

type ReviewListLoader = { latest(classId: number, signal: AbortSignal): Promise<unknown>; history(classId: number, signal: AbortSignal): Promise<unknown> }
export function createTeachingReviewListResource(loader: ReviewListLoader) {
  const state = ref<ResourceState<{ latest: TeachingReviewSummary | null; history: TeachingReviewSummary[] }>>({ status: 'loading' })
  let run = 0
  let controller: AbortController | undefined
  const invalidate = () => { ++run; controller?.abort(); state.value = { status: 'failed' } }
  const refresh = (classId: number) => {
    controller?.abort(); const current = ++run; const epoch = captureSessionEpoch(); const next = new AbortController(); controller = next; state.value = { status: 'loading' }
    void Promise.all([loader.latest(classId, next.signal), loader.history(classId, next.signal)]).then(([latest, history]) => {
      if (current !== run || next.signal.aborted || !isSessionEpochCurrent(epoch)) return
      const decodedHistory = decodeTeachingReviewHistory(history)
      const decodedLatest = latest === null ? null : decodeTeachingReviewSummary(latest)
      if (decodedLatest !== null && !decodedHistory.some(item => item.reviewRef === decodedLatest.reviewRef)) throw new Error('teaching_review_latest_not_in_history')
      state.value = decodedHistory.length === 0 ? { status: 'empty' } : { status: 'ready', result: { latest: decodedLatest, history: decodedHistory } }
    }).catch(() => { if (current === run && !next.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' } })
  }
  const unsubscribe = subscribeSessionEpoch(invalidate)
  return { state: readonly(state) as DeepReadonly<Ref<typeof state.value>>, refresh, invalidate, dispose: () => { invalidate(); unsubscribe() } }
}

export function createTeachingReviewDetailResource(loader: { detail(classId: number, reviewRef: string, signal: AbortSignal): Promise<unknown>; revisions(classId: number, reviewRef: string, signal: AbortSignal): Promise<unknown> }) {
  const state = ref<ResourceState<{ detail: TeachingReviewDetail; revisions: TeachingReviewDetail[] }>>({ status: 'loading' })
  let run = 0
  let controller: AbortController | undefined
  const invalidate = () => { ++run; controller?.abort(); state.value = { status: 'failed' } }
  const refresh = (classId: number, reviewRef: string) => {
    controller?.abort(); const current = ++run; const epoch = captureSessionEpoch(); const next = new AbortController(); controller = next; state.value = { status: 'loading' }
    void Promise.all([loader.detail(classId, reviewRef, next.signal), loader.revisions(classId, reviewRef, next.signal)]).then(([detail, revisions]) => {
      if (current !== run || next.signal.aborted || !isSessionEpochCurrent(epoch)) return
      const decodedDetail = decodeTeachingReviewDetail(detail)
      const decodedRevisions = decodeTeachingReviewDetails(revisions)
      if (decodedDetail.reviewRef !== reviewRef || !decodedRevisions.some(item => item.reviewRef === reviewRef)) throw new Error('teaching_review_revision_chain_invalid')
      state.value = { status: 'ready', result: { detail: decodedDetail, revisions: decodedRevisions } }
    }).catch(() => { if (current === run && !next.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' } })
  }
  const unsubscribe = subscribeSessionEpoch(invalidate)
  return { state: readonly(state) as DeepReadonly<Ref<typeof state.value>>, refresh, invalidate, dispose: () => { invalidate(); unsubscribe() } }
}

export function createTeachingReviewGenerationResource(api: { create(classId: number, selector: TeachingReviewSelector, idempotencyKey: string, signal: AbortSignal): Promise<unknown>; job(jobRef: string, signal: AbortSignal): Promise<unknown> }) {
  const state = ref<GenerateState>({ status: 'idle' })
  let controller: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let run = 0
  let lastFingerprint = ''
  let lastKey = ''
  const stop = () => { ++run; controller?.abort(); if (timer) clearTimeout(timer); timer = undefined; if (state.value.status === 'watching' || state.value.status === 'submitting') state.value = { status: 'idle' } }
  const finishTerminal = (job: TeachingReviewJob, onCompleted: (reviewRef: string) => void) => {
    if (timer) clearTimeout(timer)
    timer = undefined
    controller = undefined
    lastFingerprint = ''
    lastKey = ''
    if (job.status === 'completed' && job.reviewRef) {
      state.value = { status: 'idle' }
      onCompleted(job.reviewRef)
      return
    }
    state.value = { status: 'failed' }
  }
  const submit = (classId: number, selector: TeachingReviewSelector, onCompleted: (reviewRef: string) => void) => {
    stop(); const current = ++run; const epoch = captureSessionEpoch(); const fingerprint = JSON.stringify({ classId, selector })
    if (fingerprint !== lastFingerprint) { lastFingerprint = fingerprint; lastKey = crypto.randomUUID() }
    const next = new AbortController(); controller = next; state.value = { status: 'submitting' }
    void api.create(classId, selector, lastKey, next.signal).then(value => {
      if (current !== run || next.signal.aborted || !isSessionEpochCurrent(epoch)) return
      const job = decodeTeachingReviewJob(value); state.value = { status: 'watching', job }
      if (job.status === 'completed' || job.status === 'failed') { finishTerminal(job, onCompleted); return }
      poll(job.jobRef, 2000)
    }).catch(() => { if (current === run && !next.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' } })
    const poll = (jobRef: string, delay: number) => {
      timer = setTimeout(() => {
        if (current !== run || !isSessionEpochCurrent(epoch)) return
        const polling = new AbortController(); controller = polling
        void api.job(jobRef, polling.signal).then(value => {
          if (current !== run || polling.signal.aborted || !isSessionEpochCurrent(epoch)) return
          const job = decodeTeachingReviewJob(value); state.value = { status: 'watching', job }
          if (job.status === 'completed' || job.status === 'failed') { finishTerminal(job, onCompleted); return }
          poll(job.jobRef, Math.min(30000, delay * 2))
        }).catch(() => { if (current === run && !polling.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' } })
      }, delay)
    }
  }
  const unsubscribe = subscribeSessionEpoch(stop)
  return { state: readonly(state) as DeepReadonly<Ref<GenerateState>>, submit, stop, dispose: () => { stop(); unsubscribe() } }
}

export function createTeachingReviewNotificationResource(api: { list(signal: AbortSignal): Promise<unknown>; markRead(notificationRef: string, signal: AbortSignal): Promise<unknown> }) {
  const state = ref<TeachingReviewNotificationState>({ status: 'loading' })
  let run = 0
  let controller: AbortController | undefined
  const invalidate = () => { ++run; controller?.abort(); state.value = { status: 'failed' } }
  const refresh = () => {
    controller?.abort(); const current = ++run; const epoch = captureSessionEpoch(); const next = new AbortController(); controller = next; state.value = { status: 'loading' }
    void api.list(next.signal).then(raw => {
      if (current !== run || next.signal.aborted || !isSessionEpochCurrent(epoch)) return
      const page = decodeTeachingReviewNotificationPage(raw)
      state.value = { status: 'ready', items: page.items, unreadCount: page.unreadCount, markingRef: null, actionError: false }
    }).catch(() => { if (current === run && !next.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' } })
  }
  const markRead = (notificationRef: string, onMarked: (notification: TeachingReviewNotification) => void) => {
    const currentState = state.value
    if (currentState.status !== 'ready' || currentState.markingRef) return
    const notification = currentState.items.find(item => item.notificationRef === notificationRef)
    if (!notification) return
    const current = ++run; const epoch = captureSessionEpoch(); const next = new AbortController(); controller?.abort(); controller = next
    state.value = { ...currentState, markingRef: notificationRef, actionError: false }
    void api.markRead(notificationRef, next.signal).then(raw => {
      if (current !== run || next.signal.aborted || !isSessionEpochCurrent(epoch)) return
      decodeTeachingReviewNotificationRead(raw, notificationRef)
      state.value = { status: 'ready', items: currentState.items.filter(item => item.notificationRef !== notificationRef), unreadCount: currentState.unreadCount - 1, markingRef: null, actionError: false }
      onMarked(notification)
    }).catch(() => { if (current === run && !next.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { ...currentState, markingRef: null, actionError: true } })
  }
  const unsubscribe = subscribeSessionEpoch(invalidate)
  return { state: readonly(state) as DeepReadonly<Ref<TeachingReviewNotificationState>>, refresh, markRead, invalidate, dispose: () => { invalidate(); unsubscribe() } }
}

export function decodeTeachingReviewSummary(value: unknown): TeachingReviewSummary {
  if (!isRecord(value) || !sameKeys(value, ['reviewRef', 'localStart', 'localEnd', 'timezone', 'revision', 'revisedFromRef', 'summary'], ['revisedFromRef'])
    || !reviewRef(value.reviewRef) || !date(value.localStart) || !date(value.localEnd) || value.localStart > value.localEnd || !nonBlank(value.timezone, 120) || !positive(value.revision) || (value.revisedFromRef !== undefined && !reviewRef(value.revisedFromRef)) || !aggregate(value.summary)) throw new Error('teaching_review_summary_invalid')
  return value as TeachingReviewSummary
}
export function decodeTeachingReviewHistory(value: unknown): TeachingReviewSummary[] {
  if (!Array.isArray(value)) throw new Error('teaching_review_history_invalid')
  const items = value.map(decodeTeachingReviewSummary)
  if (new Set(items.map(item => item.reviewRef)).size !== items.length) throw new Error('teaching_review_history_duplicate')
  return items
}
export function decodeTeachingReviewDetail(value: unknown): TeachingReviewDetail {
  if (!isRecord(value) || !sameKeys(value, ['reviewRef', 'localStart', 'localEnd', 'timezone', 'revision', 'revisedFromRef', 'summary', 'metadata'], ['revisedFromRef']) || !metadata(value.metadata)) throw new Error('teaching_review_detail_invalid')
  const { metadata: _metadata, ...summaryValue } = value
  const summary = decodeTeachingReviewSummary(summaryValue)
  return { ...summary, metadata: value.metadata as TeachingReviewDetail['metadata'] }
}
export function decodeTeachingReviewDetails(value: unknown): TeachingReviewDetail[] {
  if (!Array.isArray(value)) throw new Error('teaching_review_revisions_invalid')
  return value.map(decodeTeachingReviewDetail)
}
export function decodeTeachingReviewJob(value: unknown): TeachingReviewJob {
  if (!isRecord(value) || !sameKeys(value, ['jobRef', 'status', 'reviewRef'], ['reviewRef']) || !jobRef(value.jobRef) || !['pending', 'processing', 'completed', 'failed'].includes(String(value.status)) || (value.reviewRef !== undefined && !reviewRef(value.reviewRef)) || (value.status === 'completed' && value.reviewRef === undefined)) throw new Error('teaching_review_job_invalid')
  return value as TeachingReviewJob
}
export function decodeTeachingReviewNotificationPage(value: unknown): { items: TeachingReviewNotification[]; unreadCount: number; nextCursor: string | null } {
  if (!isRecord(value) || !sameKeys(value, ['items', 'unreadCount', 'nextCursor']) || !Array.isArray(value.items) || !count(value.unreadCount) || !(value.nextCursor === null || typeof value.nextCursor === 'string' && value.nextCursor.length > 0 && value.nextCursor.length <= 500)) throw new Error('teaching_review_notification_page_invalid')
  const items = value.items.map(decodeTeachingReviewNotification)
  if (items.length > value.unreadCount || new Set(items.map(item => item.notificationRef)).size !== items.length || items.some((item, index) => index > 0 && (items[index - 1].generatedAt < item.generatedAt || items[index - 1].generatedAt === item.generatedAt && items[index - 1].notificationRef <= item.notificationRef))) throw new Error('teaching_review_notification_page_invalid')
  return { items, unreadCount: value.unreadCount, nextCursor: value.nextCursor }
}
export function decodeTeachingReviewNotificationRead(value: unknown, notificationRef: string): { notificationRef: string; readAt: string } {
  if (!isRecord(value) || !sameKeys(value, ['notificationRef', 'readAt']) || value.notificationRef !== notificationRef || !notificationRefValue(value.notificationRef) || !utc(value.readAt)) throw new Error('teaching_review_notification_read_invalid')
  return value as { notificationRef: string; readAt: string }
}
function decodeTeachingReviewNotification(value: unknown): TeachingReviewNotification {
  if (!isRecord(value) || !sameKeys(value, ['notificationRef', 'reviewRef', 'classRef', 'type', 'localStart', 'localEnd', 'timezone', 'revision', 'changeKind', 'generatedAt'])
    || !notificationRefValue(value.notificationRef) || !reviewRef(value.reviewRef) || !/^class:[1-9]\d*$/.test(String(value.classRef))
    || (value.type !== 'week' && value.type !== 'month') || !date(value.localStart) || !date(value.localEnd) || value.localStart > value.localEnd || !nonBlank(value.timezone, 120)
    || !positive(value.revision) || (value.changeKind !== 'generated' && value.changeKind !== 'revised') || (value.changeKind === 'generated' && value.revision !== 1) || (value.changeKind === 'revised' && value.revision < 2) || !utc(value.generatedAt)) throw new Error('teaching_review_notification_invalid')
  return value as TeachingReviewNotification
}

function aggregate(value: unknown): value is ReviewAggregate {
  if (!isRecord(value) || !sameKeys(value, ['schemaVersion', 'reducerVersion', 'roster', 'learning', 'tasks']) || value.schemaVersion !== 1 || !positive(value.reducerVersion) || !roster(value.roster) || !learning(value.learning) || !tasks(value.tasks)) return false
  return true
}
function roster(value: unknown) { return isRecord(value) && sameKeys(value, ['count', 'coveredCount', 'insufficientDataCount']) && count(value.count) && count(value.coveredCount) && count(value.insufficientDataCount) && value.coveredCount + value.insufficientDataCount === value.count }
function learning(value: unknown) { return isRecord(value) && sameKeys(value, ['activityCount', 'contentCoverageCount', 'knowledgePointCoverageCount']) && count(value.activityCount) && count(value.contentCoverageCount) && count(value.knowledgePointCoverageCount) }
function tasks(value: unknown) {
  if (!isRecord(value) || !sameKeys(value, ['completedCount', 'pendingCount', 'skippedCount', 'totalCount', 'cohortAtClose', 'effectAtClose'], ['cohortAtClose', 'effectAtClose']) || !count(value.completedCount) || !count(value.pendingCount) || !count(value.skippedCount) || !count(value.totalCount) || value.completedCount + value.pendingCount + value.skippedCount !== value.totalCount) return false
  return (value.cohortAtClose === undefined || cohort(value.cohortAtClose)) && (value.effectAtClose === undefined || effect(value.effectAtClose))
}
function cohort(value: unknown) { return isRecord(value) && sameKeys(value, ['denominator', 'completedEarly', 'completedOnTime', 'completedLateInPeriod', 'pendingAtClose', 'skipped']) && Object.values(value).every(count) && value.completedEarly + value.completedOnTime + value.completedLateInPeriod + value.pendingAtClose + value.skipped === value.denominator }
function effect(value: unknown) { return isRecord(value) && sameKeys(value, ['denominator', 'notMeasurable', 'pending', 'inProgress', 'needsReinforcement', 'verifiedEffective', 'incompleteFollowUp', 'notApplicable', 'temporarilyUnavailable']) && Object.values(value).every(count) && value.notMeasurable + value.pending + value.inProgress + value.needsReinforcement + value.verifiedEffective + value.incompleteFollowUp + value.notApplicable + value.temporarilyUnavailable === value.denominator }
function metadata(value: unknown) {
  if (!isRecord(value) || !sameKeys(value, ['generatedAt', 'inputCompleteness', 'suggestionCandidates']) || !utc(value.generatedAt) || !isRecord(value.inputCompleteness) || !sameKeys(value.inputCompleteness, ['rosterCount', 'coveredLearnerCount', 'insufficientDataCount']) || !count(value.inputCompleteness.rosterCount) || !count(value.inputCompleteness.coveredLearnerCount) || !count(value.inputCompleteness.insufficientDataCount) || value.inputCompleteness.coveredLearnerCount + value.inputCompleteness.insufficientDataCount !== value.inputCompleteness.rosterCount || !Array.isArray(value.suggestionCandidates)) return false
  return value.suggestionCandidates.every(candidate => isRecord(candidate) && sameKeys(candidate, ['actionType', 'evidence']) && (candidate.actionType === 'needs_reinforcement' || candidate.actionType === 'incomplete_follow_up') && isRecord(candidate.evidence) && sameKeys(candidate.evidence, ['numerator', 'denominator']) && positive(candidate.evidence.denominator) && count(candidate.evidence.numerator) && candidate.evidence.numerator <= candidate.evidence.denominator)
}
function isRecord(value: unknown): value is Record<string, any> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function sameKeys(value: Record<string, unknown>, required: string[], optional: string[] = []) { const actual = Object.keys(value).sort(); const expected = [...required.filter(key => !optional.includes(key)), ...optional.filter(key => Object.prototype.hasOwnProperty.call(value, key))].sort(); return actual.length === expected.length && actual.every((key, index) => key === expected[index]) }
function count(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function positive(value: unknown): value is number { return count(value) && value > 0 }
function nonBlank(value: unknown, max: number) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
function date(value: unknown) { const time = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00.000Z`) : NaN; return typeof value === 'string' && Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value }
function utc(value: unknown) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value }
function reviewRef(value: unknown): value is string { return typeof value === 'string' && /^class-teaching-review:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
function jobRef(value: unknown): value is string { return typeof value === 'string' && /^class-teaching-review-job:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
function notificationRefValue(value: unknown): value is string { return typeof value === 'string' && /^class-teaching-review-notification:[a-f0-9]{48}$/.test(value) }
