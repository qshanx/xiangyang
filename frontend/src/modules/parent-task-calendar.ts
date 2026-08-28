import { ref, readonly, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type CalendarDay = { localDate: string; planned: number; completed: number; pending: number; skipped: number }
export type CalendarItem = { safeTitle: string; taskType: 'practice' | 'review' | 'lesson' | 'daily'; status: 'pending' | 'completed' | 'skipped'; plannedAt?: string; dueAt?: string }
const keys = (v: object) => Object.keys(v).sort().join(',')
const iso = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(Date.parse(v)).toISOString() === v
const opaque = (v: unknown) => typeof v === 'string' && /^pts1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v)
const isCanonicalLocalDate = (v: unknown) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  return new Date(`${v}T00:00:00.000Z`).toISOString().slice(0, 10) === v
}

export function decodeCalendarMonth(value: any): { days: CalendarDay[]; calendarScope: string } | null {
  const body = value?.data || value
  if (!body || typeof body !== 'object' || keys(body) !== 'calendarScope,days' || !Array.isArray(body.days) || !opaque(body.calendarScope)) return null
  const seen = new Set<string>()
  const days: CalendarDay[] = []
  for (const row of body.days) {
    if (!row || typeof row !== 'object' || keys(row) !== 'completed,localDate,pending,planned,skipped' || !isCanonicalLocalDate(row.localDate) || seen.has(row.localDate)) return null
    if (![row.planned, row.completed, row.pending, row.skipped].every(Number.isSafeInteger) || row.planned < 0 || row.completed < 0 || row.pending < 0 || row.skipped < 0 || row.planned !== row.completed + row.pending + row.skipped) return null
    seen.add(row.localDate); days.push(row)
  }
  if (days.length > 31) return null
  return { days, calendarScope: body.calendarScope }
}
export function decodeCalendarDay(value: any): { items: CalendarItem[]; nextCursor: string | null } | null {
  const body = value?.data || value
  if (!body || typeof body !== 'object' || keys(body) !== 'items,nextCursor' || !Array.isArray(body.items) || !(body.nextCursor === null || opaque(body.nextCursor))) return null
  const items: CalendarItem[] = []
  for (const row of body.items) {
    if (!row || typeof row !== 'object' || !['练习任务', '复习任务', '课程学习任务', '每日学习任务'].includes(row.safeTitle) || !['practice', 'review', 'lesson', 'daily'].includes(row.taskType) || !['pending', 'completed', 'skipped'].includes(row.status)) return null
    const allowed = row.plannedAt === undefined && row.dueAt === undefined ? 'safeTitle,status,taskType' : row.dueAt === undefined ? 'plannedAt,safeTitle,status,taskType' : 'dueAt,plannedAt,safeTitle,status,taskType'
    if (keys(row) !== allowed || (row.plannedAt !== undefined && !iso(row.plannedAt)) || (row.dueAt !== undefined && !iso(row.dueAt))) return null
    items.push(row)
  }
  return items.length <= 50 ? { items, nextCursor: body.nextCursor } : null
}

export type CalendarContext = { activeRole: string; learnerId: number | null; month: string }
export function createParentTaskCalendarResource(
  monthLoad: (input: { learnerId: number; month: string; signal: AbortSignal }) => Promise<unknown>,
  dayLoad: (input: { learnerId: number; localDate: string; calendarScope: string; cursor?: string; signal: AbortSignal }) => Promise<unknown>,
) {
  const days = ref<CalendarDay[]>([]); const items = ref<CalendarItem[]>([]); const scope = ref(''); const loading = ref(false); const dayLoading = ref(false); const failed = ref(false); const nextCursor = ref<string | null>(null)
  let monthAbort: AbortController | undefined; let dayAbort: AbortController | undefined; let monthRun = 0; let dayRun = 0; let monthKey = ''; let dayKey = ''
  const clear = () => { monthAbort?.abort(); dayAbort?.abort(); ++monthRun; ++dayRun; monthKey = ''; dayKey = ''; days.value = []; items.value = []; scope.value = ''; nextCursor.value = null; loading.value = false; dayLoading.value = false; failed.value = false }
  const unsubscribe = subscribeSessionEpoch(clear)
  async function loadMonth(context: CalendarContext) {
    clear(); const learnerId = context.learnerId
    if (context.activeRole !== 'parent' || !Number.isSafeInteger(learnerId) || learnerId === null || learnerId <= 0 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(context.month)) return
    const run = ++monthRun; const epoch = captureSessionEpoch(); const abort = new AbortController(); monthAbort = abort; monthKey = `${epoch}|${context.activeRole}|${context.learnerId}|${context.month}`; loading.value = true; failed.value = false
    try { const result = decodeCalendarMonth(await monthLoad({ learnerId, month: context.month, signal: abort.signal })); if (!result || result.days.some(day => !day.localDate.startsWith(`${context.month}-`))) throw new Error('calendar_decode'); if (run !== monthRun || abort.signal.aborted || !isSessionEpochCurrent(epoch) || monthKey !== `${epoch}|${context.activeRole}|${learnerId}|${context.month}`) return; days.value = result.days; scope.value = result.calendarScope; failed.value = false }
    catch { if (run === monthRun && !abort.signal.aborted) { days.value = []; items.value = []; scope.value = ''; nextCursor.value = null; failed.value = true } }
    finally { if (run === monthRun) loading.value = false }
  }
  async function loadDay(context: CalendarContext, localDate: string, cursor?: string) {
    const learnerId = context.learnerId
    if (context.activeRole !== 'parent' || !Number.isSafeInteger(learnerId) || learnerId === null || learnerId <= 0 || !scope.value || !days.value.some(day => day.localDate === localDate) || !isCanonicalLocalDate(localDate) || (cursor !== undefined && !opaque(cursor))) { clear(); return }
    dayAbort?.abort(); const run = ++dayRun; const epoch = captureSessionEpoch(); const abort = new AbortController(); dayAbort = abort; dayLoading.value = true; failed.value = false; const boundScope = scope.value; const key = `${monthKey}|${localDate}|${boundScope}`; dayKey = key
    try { const result = decodeCalendarDay(await dayLoad({ learnerId, localDate, calendarScope: boundScope, ...(cursor ? { cursor } : {}), signal: abort.signal })); if (!result) throw new Error('calendar_decode'); if (run !== dayRun || abort.signal.aborted || !isSessionEpochCurrent(epoch) || dayKey !== key || monthKey !== `${epoch}|${context.activeRole}|${learnerId}|${context.month}` || boundScope !== scope.value) return; items.value = cursor ? [...items.value, ...result.items] : result.items; nextCursor.value = result.nextCursor; failed.value = false }
    catch { if (run === dayRun && !abort.signal.aborted) { days.value = []; items.value = []; scope.value = ''; nextCursor.value = null; monthKey = ''; dayKey = ''; failed.value = true } }
    finally { if (run === dayRun) dayLoading.value = false }
  }
  return { days: readonly(days) as DeepReadonly<Ref<CalendarDay[]>>, items: readonly(items) as DeepReadonly<Ref<CalendarItem[]>>, scope: readonly(scope), loading: readonly(loading), dayLoading: readonly(dayLoading), failed: readonly(failed), nextCursor: readonly(nextCursor), loadMonth, loadDay, clear, dispose: () => { clear(); unsubscribe() } }
}
