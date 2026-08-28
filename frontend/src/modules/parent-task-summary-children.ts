import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type ParentTaskSummaryChild = {
  id: number
  name: string
  accessMode: 'shared_self' | 'guardian_binding'
}

export function createParentTaskSummaryChildrenResource(load: (signal: AbortSignal) => Promise<unknown>) {
  const children = ref<ParentTaskSummaryChild[]>([])
  const selectedChildId = ref<number | null>(null)
  const state = ref<'loading' | 'loaded' | 'failed'>('loading')
  let controller: AbortController | undefined
  let run = 0
  const clear = () => {
    ++run
    controller?.abort()
    children.value = []
    selectedChildId.value = null
    state.value = 'failed'
  }
  const refresh = () => {
    controller?.abort()
    const current = ++run
    const epoch = captureSessionEpoch()
    controller = new AbortController()
    children.value = []
    selectedChildId.value = null
    state.value = 'loading'
    void load(controller.signal).then(value => {
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      const decoded = decode(value)
      if (!decoded) { state.value = 'failed'; return }
      children.value = decoded
      if (decoded.length === 1 && decoded[0].accessMode === 'shared_self') selectedChildId.value = decoded[0].id
      state.value = 'loaded'
    }).catch(() => {
      if (current === run && isSessionEpochCurrent(epoch)) clear()
    })
  }
  const unsubscribe = subscribeSessionEpoch(clear)
  return {
    children: readonly(children) as DeepReadonly<Ref<ParentTaskSummaryChild[]>>,
    selectedChildId: readonly(selectedChildId) as DeepReadonly<Ref<number | null>>,
    state: readonly(state) as DeepReadonly<Ref<'loading' | 'loaded' | 'failed'>>,
    refresh,
    clear,
    select: (id: number | null) => { selectedChildId.value = children.value.some(child => child.id === id) ? id : null },
    dispose: () => { ++run; controller?.abort(); unsubscribe() },
  }
}

function decode(value: unknown): ParentTaskSummaryChild[] | null {
  const payload = (value as any)?.data?.data ?? (value as any)?.data ?? value
  if (!Array.isArray(payload)) return null
  const children = payload.flatMap((child: any): ParentTaskSummaryChild[] => (
    Number.isSafeInteger(child?.id) && child.id > 0 && typeof child.name === 'string'
      && (child.accessMode === 'shared_self' || child.accessMode === 'guardian_binding')
      ? [{ id: child.id, name: child.name, accessMode: child.accessMode }]
      : []
  ))
  return children.length === payload.length ? children : null
}
