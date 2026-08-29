import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type PeriodicSummaryNotification = {
  notificationRef: string
  type: 'week' | 'month'
  localStart: string
  localEnd: string
  generatedAt: string
  readAt: string | null
}

type NotificationList = {
  items: PeriodicSummaryNotification[]
  nextCursor: string | null
}

export type StudentPeriodicSummaryNotificationState =
  | { status: 'loading' }
  | { status: 'failed' }
  | {
      status: 'loaded'
      items: readonly PeriodicSummaryNotification[]
      markingRef: string | null
      actionError: boolean
    }

export type StudentPeriodicSummaryNotificationResource = {
  state: DeepReadonly<Ref<StudentPeriodicSummaryNotificationState>>
  refresh(): void
  markRead(notificationRef: string): void
  markLatestRead(): void
  dispose(): void
}

export function createStudentPeriodicSummaryNotificationResource(
  api: { list(): Promise<unknown>; markRead(notificationRef: string): Promise<unknown> },
): StudentPeriodicSummaryNotificationResource {
  const state = ref<StudentPeriodicSummaryNotificationState>({ status: 'loading' })
  let run = 0

  function refresh() {
    const current = ++run
    const epoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    void api.list().then(raw => {
      const result = decodeNotificationList(raw)
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'loaded', items: result.items, markingRef: null, actionError: false }
    }).catch(() => {
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'failed' }
    })
  }

  function markLatestRead() {
    if (state.value.status !== 'loaded' || state.value.markingRef) return
    const latest = state.value.items.find(item => item.readAt === null)
    if (!latest) return
    markRead(latest.notificationRef)
  }

  function markRead(notificationRef: string) {
    if (state.value.status !== 'loaded' || state.value.markingRef) return
    const notification = state.value.items.find(item => item.notificationRef === notificationRef && item.readAt === null)
    if (!notification) return
    const current = ++run
    const epoch = captureSessionEpoch()
    const items = state.value.items
    state.value = { status: 'loaded', items, markingRef: notification.notificationRef, actionError: false }
    void api.markRead(notification.notificationRef).then(() => {
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = {
        status: 'loaded',
        items: items.map(item => item.notificationRef === notification.notificationRef
          ? { ...item, readAt: new Date().toISOString() }
          : item),
        markingRef: null,
        actionError: false,
      }
    }).catch(() => {
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'loaded', items, markingRef: null, actionError: true }
    })
  }

  function invalidate() {
    run += 1
    state.value = { status: 'failed' }
  }

  const unsubscribe = subscribeSessionEpoch(invalidate)
  return { state: readonly(state), refresh, markRead, markLatestRead, dispose: unsubscribe }
}

export function latestUnreadNotification(
  state: StudentPeriodicSummaryNotificationState,
): PeriodicSummaryNotification | null {
  return state.status === 'loaded' ? state.items.find(item => item.readAt === null) ?? null : null
}

function decodeNotificationList(value: unknown): NotificationList {
  if (!isRecord(value) || !exactKeys(value, ['items', 'nextCursor']) || !Array.isArray(value.items)
    || !(typeof value.nextCursor === 'string' || value.nextCursor === null)) {
    throw new Error('periodic_summary_notification_invalid_list')
  }
  return { items: value.items.map(decodeNotification), nextCursor: value.nextCursor }
}

function decodeNotification(value: unknown): PeriodicSummaryNotification {
  if (!isRecord(value) || !exactKeys(value, ['notificationRef', 'type', 'localStart', 'localEnd', 'generatedAt', 'readAt'])
    || typeof value.notificationRef !== 'string' || !/^periodic-summary-notification:[A-Za-z0-9-]{1,80}$/.test(value.notificationRef)
    || (value.type !== 'week' && value.type !== 'month') || !localDate(value.localStart) || !localDate(value.localEnd)
    || value.localStart > value.localEnd || !utc(value.generatedAt) || !(value.readAt === null || utc(value.readAt))) {
    throw new Error('periodic_summary_notification_invalid_item')
  }
  return {
    notificationRef: value.notificationRef,
    type: value.type,
    localStart: value.localStart,
    localEnd: value.localEnd,
    generatedAt: value.generatedAt,
    readAt: value.readAt,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function exactKeys(value: Record<string, unknown>, keys: string[]) {
  const actual = Object.keys(value).sort()
  return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index])
}

function utc(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString() === value
}

function localDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value)
    && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
}
