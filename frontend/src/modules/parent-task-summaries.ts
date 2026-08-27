import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type ParentTaskSummaryItem = {
  safeTitle: '练习任务' | '复习任务' | '课程学习任务' | '每日学习任务'
  lastReminderAt: string
  destination: { kind: 'parent_task_summary'; ref: string }
}

export type ParentTaskSummaryListState =
  | { status: 'loading' }
  | { status: 'loaded'; items: ParentTaskSummaryItem[]; cursor: string | null }
  | { status: 'failed' }

export function createParentTaskSummaryResource(load: (signal: AbortSignal) => Promise<unknown>) {
  const state = ref<ParentTaskSummaryListState>({ status: 'loading' })
  let controller: AbortController | undefined
  let run = 0
  const refresh = () => {
    controller?.abort()
    controller = new AbortController()
    const current = ++run
    const epoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    void load(controller.signal).then(value => {
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = decodeList(value) ?? { status: 'failed' }
    }).catch(() => {
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'failed' }
    })
  }
  const unsubscribe = subscribeSessionEpoch(() => {
    ++run
    controller?.abort()
    state.value = { status: 'failed' }
  })
  return {
    state: readonly(state) as DeepReadonly<Ref<ParentTaskSummaryListState>>,
    refresh,
    abort: () => { ++run; controller?.abort(); state.value = { status: 'failed' } },
    dispose: () => { ++run; controller?.abort(); unsubscribe() },
  }
}

function decodeList(value: unknown): Extract<ParentTaskSummaryListState, { status: 'loaded' }> | null {
  const payload = (value as any)?.data?.data ?? (value as any)?.data ?? value
  if (!payload || !Array.isArray(payload.items) || !(payload.cursor === null || typeof payload.cursor === 'string')) return null
  const items = payload.items.flatMap((item: any): ParentTaskSummaryItem[] => {
    if (!item || !['练习任务', '复习任务', '课程学习任务', '每日学习任务'].includes(item.safeTitle)
      || !isUtc(item.lastReminderAt) || item.destination?.kind !== 'parent_task_summary'
      || typeof item.destination.ref !== 'string' || !item.destination.ref.startsWith('pts1.')) return []
    return [{ safeTitle: item.safeTitle, lastReminderAt: item.lastReminderAt, destination: { kind: 'parent_task_summary', ref: item.destination.ref } }]
  })
  return items.length === payload.items.length ? { status: 'loaded', items, cursor: payload.cursor } : null
}

function isUtc(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value
}
