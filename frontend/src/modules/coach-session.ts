import { computed, ref, shallowReadonly, watch } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

type Model = { id: number; [key: string]: any }
type Session = { id: number; selectedModel?: Model | null; [key: string]: any }
type CreationInput = { subject: string; grade: string; [key: string]: any }
type Transport = {
  create?(payload: CreationInput, requestId: string): Promise<Session>
  rename?(id: number, title: string): Promise<unknown>
  remove?(id: number): Promise<unknown>
  clear?(): Promise<{ message?: string }>
  list(signal?: AbortSignal): Promise<Session[]>
  messages(id: number, page: { limit: number; cursor?: string; direction: 'older' }): Promise<any[] | { items: any[]; nextCursor: string | null }>
  selectModel(sessionId: number, modelId: number): Promise<unknown>
}

/** Owns conversation selection and asynchronous snapshot reconciliation.
 * Route navigation stays with the page; drafts belong to the composer; learning facts stay on the server.
 */
export function createCoachSession(transport: Transport) {
  const sessions = ref<Session[]>([])
  const currentSessionId = ref<number | null>(null)
  const selectedModelId = ref<number | null>(null)
  const messages = ref<any[]>([])
  const sessionHistoryState = ref<'ready' | 'loading' | 'failed'>('ready')
  const olderHistoryState = ref<'ready' | 'loading' | 'failed'>('ready')
  const nextHistoryCursor = ref<string | null>(null)
  const historyCursors = new Set<string>()
  function resetHistory() {
    nextHistoryCursor.value = null
    olderHistoryState.value = 'ready'
    historyCursors.clear()
  }
  function historyPage(result: any[] | { items: any[]; nextCursor: string | null }) {
    if (Array.isArray(result)) return { items: result, nextCursor: null }
    if (!result || !Array.isArray(result.items)
      || (result.nextCursor !== null && (typeof result.nextCursor !== 'string' || !result.nextCursor))) throw new Error('历史消息分页无效')
    return result
  }
  function unseen(items: any[], existing: any[] = []) {
    const ids = new Set(existing.flatMap(item => item.id == null ? [] : [item.id]))
    return items.filter(item => {
      if (item.id == null) return true
      if (ids.has(item.id)) return false
      ids.add(item.id)
      return true
    })
  }
  const modelSwitchPending = ref(false)
  let selectionVersion = 0, listRun = 0, historyRun = 0, modelVersion = 0
  const listMutationPending = ref(false)
  let mutationRun = 0
  const creationPending = ref(false)
  const creationRetries = new Map<string, { encoded: string; requestId: string }>()
  let creationRun = 0
  let pendingCreationScope = '', pendingCreationInput = ''
  let pendingCreation: Promise<Session | null> | null = null
  let disposed = false
  const current = (epoch: number) => !disposed && isSessionEpochCurrent(epoch)
  // Every selection change invalidates pending reads, including accepted creation
  // and removal of the current conversation.
  const stopSelection = watch(currentSessionId, () => {
    ++selectionVersion; ++listRun; ++historyRun
    resetHistory()
  }, { flush: 'sync' })

  function reset() {
    ++creationRun
    pendingCreation = null
    creationPending.value = false
    ++selectionVersion; ++listRun; ++historyRun; ++modelVersion
    currentSessionId.value = null
    messages.value = []
    resetHistory()
    sessionHistoryState.value = 'ready'
    modelSwitchPending.value = false
  }
  const unsubscribe = subscribeSessionEpoch(() => {
    ++mutationRun
    listMutationPending.value = false
    reset()
    sessions.value = []
    creationRetries.clear()
    selectedModelId.value = null
  })

  function create(scope: string, payload: CreationInput): Promise<Session | null> {
    if (disposed || listMutationPending.value) return Promise.resolve(null)
    const encoded = JSON.stringify(payload)
    if (pendingCreation) return scope === pendingCreationScope && encoded === pendingCreationInput ? pendingCreation : Promise.resolve(null)
    pendingCreationScope = scope
    pendingCreationInput = encoded
    const snapshot = JSON.parse(encoded)
    let retry = creationRetries.get(scope)
    if (!retry || retry.encoded !== encoded) {
      retry = { encoded, requestId: crypto.randomUUID() }
      creationRetries.set(scope, retry)
    }
    const epoch = captureSessionEpoch(), selection = selectionVersion, run = ++creationRun
    const valid = () => current(epoch) && run === creationRun && selection === selectionVersion
    creationPending.value = true
    // Invalidate reads started before creation; accepted creation invalidates later reads too.
    ++listRun; ++historyRun
    pendingCreation = (async () => {
      try {
        if (!transport.create) throw new Error('Conversation creation transport is required')
        const session = await transport.create(snapshot, retry.requestId)
        if (!valid()) return null
        creationRetries.delete(scope)
        ++listRun; ++historyRun
        if (!sessions.value.some(item => item.id === session.id)) sessions.value.unshift(session)
        currentSessionId.value = session.id
        messages.value = []
        sessionHistoryState.value = 'ready'
        selectedModelId.value = session.selectedModel?.id ?? null
        return session
      } catch (error) {
        if (!valid()) return null
        throw error
      } finally {
        if (run === creationRun) {
          pendingCreation = null
          creationPending.value = false
        }
      }
    })()
    return pendingCreation
  }

  async function refresh(signal?: AbortSignal) {
    const epoch = captureSessionEpoch(), run = ++listRun, version = modelVersion
    const valid = () => !signal?.aborted && current(epoch) && run === listRun && version === modelVersion && !modelSwitchPending.value && !creationPending.value && !listMutationPending.value
    try {
      const result = await transport.list(signal)
      if (!valid()) return false
      sessions.value = result
      if (currentSessionId.value && !result.some(item => item.id === currentSessionId.value)) reset()
      const selected = result.find(item => item.id === currentSessionId.value)
      if (selected) selectedModelId.value = selected.selectedModel?.id ?? null
      return true
    } catch (error) {
      if (valid()) throw error
      return false
    }
  }

  // Both ends fence reads: a list fetched while a write is in flight can be stale too.
  async function mutateList<T>(write: () => Promise<T>, apply: (result: T) => void): Promise<T | false> {
    if (disposed || listMutationPending.value || creationPending.value) return false
    const epoch = captureSessionEpoch(), run = ++mutationRun
    const valid = () => current(epoch) && run === mutationRun
    listMutationPending.value = true
    ++listRun
    try {
      const result = await write()
      if (!valid()) return false
      apply(result)
      return result
    } catch (error) {
      if (valid()) throw error
      return false
    } finally {
      if (valid()) {
        ++listRun
        listMutationPending.value = false
      }
    }
  }

  async function rename(id: number, title: string) {
    return mutateList(async () => {
      if (!transport.rename) throw new Error('Conversation rename transport is required')
      await transport.rename(id, title)
      return true
    }, () => {
      const session = sessions.value.find(item => item.id === id)
      if (session) session.title = title
    })
  }

  async function remove(id: number) {
    let removedCurrent = false
    const accepted = await mutateList(async () => {
      if (!transport.remove) throw new Error('Conversation deletion transport is required')
      await transport.remove(id)
      return true
    }, () => {
      sessions.value = sessions.value.filter(item => item.id !== id)
      removedCurrent = currentSessionId.value === id
      if (removedCurrent) reset()
    })
    return accepted ? { removedCurrent } : false
  }

  async function clear() {
    return mutateList(async () => {
      if (!transport.clear) throw new Error('Conversation clear transport is required')
      return transport.clear()
    }, () => {
      sessions.value = []
      reset()
    })
  }

  async function open(id: number) {
    if (disposed || modelSwitchPending.value) return false
    currentSessionId.value = id
    const epoch = captureSessionEpoch(), run = ++historyRun
    ++listRun
    const modelAtStart = modelVersion
    messages.value = []
    resetHistory()
    selectedModelId.value = sessions.value.find(item => item.id === id)?.selectedModel?.id ?? null
    sessionHistoryState.value = 'loading'
    const valid = () => current(epoch) && run === historyRun && currentSessionId.value === id
    try {
      const result = historyPage(await transport.messages(id, { limit: 30, direction: 'older' }))
      if (!valid()) return false
      messages.value = unseen(result.items)
      nextHistoryCursor.value = result.nextCursor
      if (modelAtStart === modelVersion) {
        selectedModelId.value = sessions.value.find(item => item.id === id)?.selectedModel?.id ?? null
      }
      sessionHistoryState.value = 'ready'
      return true
    } catch (error) {
      if (!valid()) return false
      sessionHistoryState.value = 'failed'
      throw error
    }
  }

  async function loadOlder() {
    const id = currentSessionId.value, cursor = nextHistoryCursor.value
    if (disposed || !id || !cursor || sessionHistoryState.value !== 'ready' || olderHistoryState.value === 'loading') return false
    const epoch = captureSessionEpoch(), run = historyRun
    const valid = () => current(epoch) && run === historyRun && currentSessionId.value === id
    olderHistoryState.value = 'loading'
    try {
      const page = historyPage(await transport.messages(id, { limit: 30, direction: 'older', cursor }))
      if (!valid()) return false
      if (page.nextCursor && (page.nextCursor === cursor || historyCursors.has(page.nextCursor))) throw new Error('历史消息游标未前进')
      messages.value.unshift(...unseen(page.items, messages.value))
      historyCursors.add(cursor)
      nextHistoryCursor.value = page.nextCursor
      olderHistoryState.value = 'ready'
      return true
    } catch (error) {
      if (!valid()) return false
      olderHistoryState.value = 'failed'
      throw error
    }
  }

  async function selectModel(model: Model) {
    if (disposed || modelSwitchPending.value || creationPending.value) return false
    if (selectedModelId.value === model.id) return true
    const epoch = captureSessionEpoch(), sessionId = currentSessionId.value
    const selection = selectionVersion, version = ++modelVersion
    const valid = () => current(epoch) && version === modelVersion && selection === selectionVersion
    if (!sessionId) { selectedModelId.value = model.id; return true }
    modelSwitchPending.value = true
    try {
      await transport.selectModel(sessionId, model.id)
      if (!valid()) return false
      const session = sessions.value.find(item => item.id === sessionId)
      if (session) session.selectedModel = { ...model }
      selectedModelId.value = model.id
      return true
    } catch (error) {
      if (valid()) throw error
      return false
    } finally {
      if (version === modelVersion) {
        ++modelVersion
        modelSwitchPending.value = false
      }
    }
  }

  function dispose() {
    disposed = true
    ++mutationRun
    listMutationPending.value = false
    reset()
    creationRetries.clear()
    unsubscribe()
    stopSelection()
  }
  return { sessions: computed(() => shallowReadonly(sessions.value)), currentSessionId: shallowReadonly(currentSessionId), selectedModelId, messages, sessionHistoryState, modelSwitchPending,
    olderHistoryState: shallowReadonly(olderHistoryState), hasOlderHistory: computed(() => nextHistoryCursor.value !== null), loadOlder,
    creationPending, listMutationPending: shallowReadonly(listMutationPending), rename, remove, clear, create, refresh, open, selectModel, reset, dispose }
}
