import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type PeriodicLearningSummaryType = 'stage' | 'week' | 'month'

export type StudentPeriodicLearningSummaryCard = {
  summaryRef: string
  generatedAt: string
  revision: number
  type: PeriodicLearningSummaryType
  status: 'completed' | 'insufficient_data'
  localStart: string
  localEnd: string
  timezone: string
}

export type StudentPeriodicLearningSummaryHistoryState =
  | { status: 'loading'; type: PeriodicLearningSummaryType }
  | { status: 'failed'; type: PeriodicLearningSummaryType }
  | { status: 'loaded'; type: PeriodicLearningSummaryType; items: readonly StudentPeriodicLearningSummaryCard[] }

export type StudentPeriodicLearningSummaryHistoryResource = {
  state: DeepReadonly<Ref<StudentPeriodicLearningSummaryHistoryState>>
  refresh(type: PeriodicLearningSummaryType): void
  dispose(): void
}

export function createStudentPeriodicLearningSummaryHistoryResource(): StudentPeriodicLearningSummaryHistoryResource {
  const state = ref<StudentPeriodicLearningSummaryHistoryState>({ status: 'loading', type: 'week' })
  let run = 0
  let controller: AbortController | undefined

  function refresh(type: PeriodicLearningSummaryType) {
    const current = ++run
    const epoch = captureSessionEpoch()
    controller?.abort()
    controller = new AbortController()
    state.value = { status: 'loading', type }
    void request.get<unknown, { data: unknown }>('/student/learning-summaries', {
      params: { type }, signal: controller.signal,
    }).then(response => {
      const result = decodeHistory(response.data, type)
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'loaded', type, items: result.items }
    }).catch(() => {
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'failed', type }
    })
  }

  function invalidate() {
    run += 1
    controller?.abort()
    controller = undefined
    state.value = { status: 'failed', type: state.value.type }
  }

  const unsubscribe = subscribeSessionEpoch(invalidate)
  return { state: readonly(state), refresh, dispose: () => { invalidate(); unsubscribe() } }
}

function decodeHistory(value: unknown, expectedType: PeriodicLearningSummaryType): { items: StudentPeriodicLearningSummaryCard[] } {
  if (!record(value) || !exactKeys(value, ['items', 'nextCursor']) || !Array.isArray(value.items) || !(typeof value.nextCursor === 'string' || value.nextCursor === null)) throw new Error('periodic_learning_summary_history_invalid')
  const items = value.items.map(item => decodeCard(item, expectedType))
  if (new Set(items.map(item => item.summaryRef)).size !== items.length) throw new Error('periodic_learning_summary_history_invalid')
  return { items }
}

function decodeCard(value: unknown, expectedType: PeriodicLearningSummaryType): StudentPeriodicLearningSummaryCard {
  if (!record(value) || !exactKeys(value, ['summaryRef', 'generatedAt', 'revision', 'type', 'status', 'localStart', 'localEnd', 'timezone', 'revised', 'revisionCount', 'payload'])) throw new Error('periodic_learning_summary_history_invalid')
  const type = value.type
  if (typeof value.summaryRef !== 'string' || !/^periodic-learning-summary:[A-Za-z0-9][A-Za-z0-9:_-]{0,159}$/.test(value.summaryRef)
    || !utc(value.generatedAt) || !positiveInteger(value.revision) || !summaryType(type) || type !== expectedType
    || (value.status !== 'completed' && value.status !== 'insufficient_data') || !localDate(value.localStart) || !localDate(value.localEnd) || value.localStart > value.localEnd
    || typeof value.timezone !== 'string' || !value.timezone.trim() || typeof value.revised !== 'boolean'
    || !positiveInteger(value.revisionCount) || value.revisionCount < value.revision || !studentPayload(value.payload, value.status)) throw new Error('periodic_learning_summary_history_invalid')
  return { summaryRef: value.summaryRef, generatedAt: value.generatedAt, revision: value.revision, type, status: value.status, localStart: value.localStart, localEnd: value.localEnd, timezone: value.timezone }
}

function studentPayload(value: unknown, status: 'completed' | 'insufficient_data') {
  const allowed = ['status', 'activityCount', 'activeDateCount', 'behaviorCounts', 'contentRefs', 'knowledgePointRefs', 'activityByLocalDate']
  return record(value) && Object.keys(value).every(key => allowed.includes(key)) && value.status === status
    && count(value.activityCount) && count(value.activeDateCount) && countMap(value.behaviorCounts)
    && stringArray(value.contentRefs) && stringArray(value.knowledgePointRefs) && countMap(value.activityByLocalDate)
}

function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function exactKeys(value: Record<string, unknown>, keys: readonly string[]) { const actual = Object.keys(value).sort(); return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index]) }
function positiveInteger(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function summaryType(value: unknown): value is PeriodicLearningSummaryType { return value === 'stage' || value === 'week' || value === 'month' }
function count(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function countMap(value: unknown) { return record(value) && Object.values(value).every(count) }
function stringArray(value: unknown) { return Array.isArray(value) && value.every(item => typeof item === 'string' && item.length > 0) }
function utc(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value }
function localDate(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value }
