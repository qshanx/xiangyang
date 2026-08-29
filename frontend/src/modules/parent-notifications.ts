import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type ParentNotificationPreview = {
  summary: '学习任务提醒' | '教师已就该任务提供反馈' | '学习报告已更新' | '班主任发出提醒' | '学生已提交回执'
  occurredAt: string
}

export type ParentNotificationItem = ParentNotificationPreview & {
  source: 'task_reminder' | 'teacher_feedback' | 'periodic_report' | 'collaboration_reminder'
  destination: { kind: 'task_detail' | 'teacher_feedback' | 'periodic_report' }
}

const keys = (value: object) => Object.keys(value).sort().join(',')
const isUtc = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value
const isCursor = (value: unknown): value is string => typeof value === 'string' && /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)
const allowedNotifications = new Set([
  'task_reminder|学习任务提醒|task_detail', 'teacher_feedback|教师已就该任务提供反馈|teacher_feedback', 'periodic_report|学习报告已更新|periodic_report', 'collaboration_reminder|班主任发出提醒|task_detail', 'collaboration_reminder|学生已提交回执|task_detail',
])

export function decodeParentNotificationPage(value: unknown): { items: ParentNotificationItem[]; nextCursor: string | null } | null {
  const body = (value as { data?: unknown } | null)?.data ?? value
  if (!body || typeof body !== 'object' || keys(body) !== 'items,nextCursor') return null
  const { items, nextCursor } = body as { items?: unknown; nextCursor?: unknown }
  if (!Array.isArray(items) || !(nextCursor === null || isCursor(nextCursor)) || items.length > 20) return null
  const decoded: ParentNotificationItem[] = []
  for (const item of items) {
    if (!item || typeof item !== 'object' || keys(item) !== 'destination,occurredAt,source,summary') return null
    const notification = item as Record<string, unknown>; const destination = notification.destination
    if (!destination || typeof destination !== 'object' || keys(destination) !== 'kind' || typeof (destination as Record<string, unknown>).kind !== 'string' || !isUtc(notification.occurredAt)) return null
    const source = notification.source; const summary = notification.summary; const kind = (destination as Record<string, unknown>).kind
    if (typeof source !== 'string' || typeof summary !== 'string' || !allowedNotifications.has(`${source}|${summary}|${kind}`)) return null
    decoded.push({ source: source as ParentNotificationItem['source'], summary: summary as ParentNotificationItem['summary'], occurredAt: notification.occurredAt, destination: { kind: kind as ParentNotificationItem['destination']['kind'] } })
  }
  return { items: decoded, nextCursor: nextCursor as string | null }
}

/** Keeps only the two fields needed by the Dashboard preview. */
export function decodeParentNotificationFeed(value: unknown): ParentNotificationPreview[] {
  const page = decodeParentNotificationPage(value)
  if (!page) throw new Error('parent_notification_feed_invalid')
  return page.items.map(({ summary, occurredAt }) => ({ summary, occurredAt }))
}

export type ParentNotificationState = { status: 'loading' } | { status: 'loaded'; items: ParentNotificationItem[]; nextCursor: string | null } | { status: 'failed' }

export function createParentNotificationResource(load: (cursor: string | undefined, signal: AbortSignal) => Promise<unknown>) {
  const state = ref<ParentNotificationState>({ status: 'loading' }); let controller: AbortController | undefined; let run = 0
  const request = (cursor?: string) => {
    controller?.abort(); controller = new AbortController(); const current = ++run; const epoch = captureSessionEpoch(); const previous = state.value
    state.value = cursor && previous.status === 'loaded' ? previous : { status: 'loading' }
    void load(cursor, controller.signal).then(value => {
      const page = decodeParentNotificationPage(value)
      if (current !== run || controller?.signal.aborted || !isSessionEpochCurrent(epoch)) return
      if (!page) { state.value = { status: 'failed' }; return }
      state.value = { status: 'loaded', items: cursor && previous.status === 'loaded' ? [...previous.items, ...page.items] : page.items, nextCursor: page.nextCursor }
    }).catch(() => { if (current === run && !controller?.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' } })
  }
  const unsubscribe = subscribeSessionEpoch(() => { ++run; controller?.abort(); state.value = { status: 'failed' } })
  return { state: readonly(state) as DeepReadonly<Ref<ParentNotificationState>>, refresh: () => request(), loadMore: () => { if (state.value.status === 'loaded' && state.value.nextCursor) request(state.value.nextCursor) }, abort: () => { ++run; controller?.abort(); state.value = { status: 'failed' } }, dispose: () => { ++run; controller?.abort(); unsubscribe() } }
}
