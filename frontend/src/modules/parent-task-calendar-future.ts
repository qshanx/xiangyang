import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type ParentFutureCalendarItem = {
  safeTitle: '练习任务' | '复习任务' | '课程学习任务' | '每日学习任务'
  taskType: 'practice' | 'review' | 'lesson' | 'daily'
  status: 'pending'
  plannedAt?: string
  dueAt?: string
  localDate?: string
}

export type ParentFutureCalendar = {
  todayLocalDate: string
  throughLocalDate: string
  days: Array<{ localDate: string; pending: number }>
  overdue: { pending: number }
  futureScope: string
}

const keys = (value: object) => Object.keys(value).sort().join(',')
const opaque = (value: unknown): value is string => typeof value === 'string' && /^pts1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)
const isLocalDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
const isUtc = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value
const taskTitles = ['练习任务', '复习任务', '课程学习任务', '每日学习任务'] as const
const taskTypes = ['practice', 'review', 'lesson', 'daily'] as const

function body(value: unknown): unknown { return (value as { data?: unknown } | null)?.data ?? value }
function futureDates(today: string) {
  const date = new Date(`${today}T00:00:00.000Z`)
  return Array.from({ length: 7 }, (_, index) => new Date(date.getTime() + index * 86_400_000).toISOString().slice(0, 10))
}

export function decodeParentFutureCalendar(value: unknown): ParentFutureCalendar | null {
  const result = body(value)
  if (!result || typeof result !== 'object' || keys(result) !== 'days,futureScope,overdue,throughLocalDate,todayLocalDate') return null
  const calendar = result as Record<string, unknown>
  if (!isLocalDate(calendar.todayLocalDate) || !isLocalDate(calendar.throughLocalDate) || !opaque(calendar.futureScope) || !Array.isArray(calendar.days) || !calendar.overdue || typeof calendar.overdue !== 'object' || keys(calendar.overdue as object) !== 'pending' || !Number.isSafeInteger((calendar.overdue as Record<string, unknown>).pending) || (calendar.overdue as Record<string, number>).pending < 0) return null
  const expected = futureDates(calendar.todayLocalDate)
  if (calendar.throughLocalDate !== expected[6] || calendar.days.length !== expected.length) return null
  const days: Array<{ localDate: string; pending: number }> = []
  for (const [index, day] of calendar.days.entries()) {
    if (!day || typeof day !== 'object' || keys(day) !== 'localDate,pending') return null
    const value = day as Record<string, unknown>
    if (value.localDate !== expected[index] || !Number.isSafeInteger(value.pending) || (value.pending as number) < 0) return null
    days.push({ localDate: value.localDate as string, pending: value.pending as number })
  }
  return { todayLocalDate: calendar.todayLocalDate, throughLocalDate: calendar.throughLocalDate, days, overdue: { pending: (calendar.overdue as Record<string, number>).pending }, futureScope: calendar.futureScope }
}

export function decodeParentFutureCalendarPage(value: unknown, overdue = false): { items: ParentFutureCalendarItem[]; nextCursor: string | null } | null {
  const result = body(value)
  if (!result || typeof result !== 'object' || keys(result) !== 'items,nextCursor') return null
  const page = result as Record<string, unknown>
  if (!Array.isArray(page.items) || !(page.nextCursor === null || opaque(page.nextCursor))) return null
  const items: ParentFutureCalendarItem[] = []
  for (const row of page.items) {
    if (!row || typeof row !== 'object') return null
    const item = row as Record<string, unknown>
    const expectedKeys = [
      'safeTitle', 'taskType', 'status',
      ...(item.plannedAt === undefined ? [] : ['plannedAt']),
      ...(item.dueAt === undefined ? [] : ['dueAt']),
      ...(overdue ? ['localDate'] : []),
    ].sort().join(',')
    if (keys(item) !== expectedKeys || !taskTitles.includes(item.safeTitle as typeof taskTitles[number]) || !taskTypes.includes(item.taskType as typeof taskTypes[number]) || item.status !== 'pending' || (item.plannedAt !== undefined && !isUtc(item.plannedAt)) || (item.dueAt !== undefined && !isUtc(item.dueAt)) || (overdue && !isLocalDate(item.localDate))) return null
    items.push({ safeTitle: item.safeTitle as ParentFutureCalendarItem['safeTitle'], taskType: item.taskType as ParentFutureCalendarItem['taskType'], status: 'pending', ...(item.plannedAt ? { plannedAt: item.plannedAt as string } : {}), ...(item.dueAt ? { dueAt: item.dueAt as string } : {}), ...(overdue ? { localDate: item.localDate as string } : {}) })
  }
  return items.length <= 50 ? { items, nextCursor: page.nextCursor as string | null } : null
}

type FutureContext = { activeRole: string; learnerId: number | null }
type FutureLoad = (input: { learnerId: number; signal: AbortSignal }) => Promise<unknown>
type FuturePageLoad = (input: { learnerId: number; futureScope: string; localDate?: string; cursor?: string; signal: AbortSignal }) => Promise<unknown>
type FutureCalendarOptions = { onAccessRevoked?: () => void }

function responseStatus(error: unknown): number | null {
  const status = (error as { response?: { status?: unknown } } | null)?.response?.status
  return typeof status === 'number' ? status : null
}

function responseCode(error: unknown): string | null {
  const code = (error as { response?: { data?: { errorCode?: unknown } } } | null)?.response?.data?.errorCode
  return typeof code === 'string' ? code : null
}

function accessRevoked(error: unknown) {
  const status = responseStatus(error)
  return status === 401 || status === 403
}

function staleScope(error: unknown) {
  return responseStatus(error) === 409 && responseCode(error) === 'invalid_state'
}

export function createParentFutureCalendarResource(load: FutureLoad, loadDay: FuturePageLoad, loadOverdue: FuturePageLoad, options: FutureCalendarOptions = {}) {
  const overview = ref<ParentFutureCalendar | null>(null)
  const loading = ref(false); const failed = ref(false); const revoked = ref(false)
  const detail = ref<{ kind: 'day' | 'overdue'; localDate?: string; items: ParentFutureCalendarItem[]; nextCursor: string | null } | null>(null)
  const detailLoading = ref(false); const detailFailed = ref(false)
  let overviewAbort: AbortController | undefined; let detailAbort: AbortController | undefined; let overviewRun = 0; let detailRun = 0; let contextKey = ''
  const clear = () => { overviewAbort?.abort(); detailAbort?.abort(); ++overviewRun; ++detailRun; contextKey = ''; overview.value = null; loading.value = false; failed.value = false; revoked.value = false; detail.value = null; detailLoading.value = false; detailFailed.value = false }
  const unsubscribe = subscribeSessionEpoch(clear)
  const valid = (context: FutureContext) => context.activeRole === 'parent' && Number.isSafeInteger(context.learnerId) && context.learnerId !== null && context.learnerId > 0
  const key = (context: FutureContext, epoch: number) => `${epoch}|${context.activeRole}|${context.learnerId}`
  async function loadOverview(context: FutureContext) {
    clear()
    if (!valid(context)) return
    const epoch = captureSessionEpoch(); const current = ++overviewRun; const requestKey = key(context, epoch); const controller = new AbortController(); overviewAbort = controller; contextKey = requestKey; loading.value = true
    try {
      const result = decodeParentFutureCalendar(await load({ learnerId: context.learnerId!, signal: controller.signal }))
      if (!result) throw new Error('future_calendar_decode')
      if (current !== overviewRun || controller.signal.aborted || contextKey !== requestKey || !isSessionEpochCurrent(epoch)) return
      overview.value = result
    } catch (error) {
      if (current === overviewRun && !controller.signal.aborted && contextKey === requestKey && isSessionEpochCurrent(epoch)) {
        overview.value = null
        if (accessRevoked(error)) {
          clear()
          revoked.value = true
          options.onAccessRevoked?.()
        } else failed.value = true
      }
    } finally { if (current === overviewRun) loading.value = false }
  }
  async function loadDetail(context: FutureContext, kind: 'day' | 'overdue', localDate?: string, cursor?: string) {
    const currentOverview = overview.value; const epoch = captureSessionEpoch()
    if (!valid(context) || !currentOverview || contextKey !== key(context, epoch) || !opaque(currentOverview.futureScope) || (kind === 'day' && (!localDate || !currentOverview.days.some(day => day.localDate === localDate))) || (cursor !== undefined && !opaque(cursor))) return
    detailAbort?.abort(); const current = ++detailRun; const controller = new AbortController(); detailAbort = controller; detailLoading.value = true; detailFailed.value = false
    try {
      const response = kind === 'day'
        ? await loadDay({ learnerId: context.learnerId!, futureScope: currentOverview.futureScope, localDate, ...(cursor ? { cursor } : {}), signal: controller.signal })
        : await loadOverdue({ learnerId: context.learnerId!, futureScope: currentOverview.futureScope, ...(cursor ? { cursor } : {}), signal: controller.signal })
      const page = decodeParentFutureCalendarPage(response, kind === 'overdue')
      if (!page) throw new Error('future_calendar_decode')
      if (current !== detailRun || controller.signal.aborted || contextKey !== key(context, epoch) || overview.value?.futureScope !== currentOverview.futureScope || !isSessionEpochCurrent(epoch)) return
      detail.value = { kind, ...(localDate ? { localDate } : {}), items: cursor && detail.value?.kind === kind ? [...detail.value.items, ...page.items] : page.items, nextCursor: page.nextCursor }
    } catch (error) {
      if (current !== detailRun || controller.signal.aborted || contextKey !== key(context, epoch) || !isSessionEpochCurrent(epoch)) return
      if (accessRevoked(error)) {
        clear()
        revoked.value = true
        options.onAccessRevoked?.()
      } else if (staleScope(error)) {
        void loadOverview(context)
      } else {
        detail.value = null
        detailFailed.value = true
      }
    } finally { if (current === detailRun) detailLoading.value = false }
  }
  return { overview: readonly(overview) as DeepReadonly<Ref<ParentFutureCalendar | null>>, loading: readonly(loading), failed: readonly(failed), revoked: readonly(revoked), detail: readonly(detail), detailLoading: readonly(detailLoading), detailFailed: readonly(detailFailed), loadOverview, loadDay: (context: FutureContext, localDate: string, cursor?: string) => loadDetail(context, 'day', localDate, cursor), loadOverdue: (context: FutureContext, cursor?: string) => loadDetail(context, 'overdue', undefined, cursor), clear, dispose: () => { clear(); unsubscribe() } }
}
