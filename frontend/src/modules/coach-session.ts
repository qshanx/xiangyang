import { ref, watch } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

type Model = { id: number; [key: string]: any }
type Session = { id: number; selectedModel?: Model | null; [key: string]: any }
type CreationInput = { subject: string; grade: string; [key: string]: any }
type Transport = {
  create?(payload: CreationInput, requestId: string): Promise<Session>
  list(): Promise<Session[]>
  messages(id: number): Promise<any[]>
  selectModel(sessionId: number, modelId: number): Promise<unknown>
}

/** Owns conversation selection and asynchronous snapshot reconciliation.
 * Route navigation and composer drafts stay with the page; learning facts stay on the server.
 */
export function createCoachSession(transport: Transport) {
  const sessions = ref<Session[]>([])
  const currentSessionId = ref<number | null>(null)
  const selectedModelId = ref<number | null>(null)
  const messages = ref<any[]>([])
  const sessionHistoryState = ref<'ready' | 'loading' | 'failed'>('ready')
  const modelSwitchPending = ref(false)
  let selectionVersion = 0, listRun = 0, historyRun = 0, modelVersion = 0
  const creationPending = ref(false)
  const creationRetries = new Map<string, { encoded: string; requestId: string }>()
  let creationRun = 0
  let pendingCreationScope = '', pendingCreationInput = ''
  let pendingCreation: Promise<Session | null> | null = null
  let disposed = false
  const current = (epoch: number) => !disposed && isSessionEpochCurrent(epoch)
  // Existing creation/deletion paths also assign the current id. They must invalidate
  // pending reads just like opening history or starting a draft does.
  const stopSelection = watch(currentSessionId, () => {
    ++selectionVersion; ++listRun; ++historyRun
  }, { flush: 'sync' })

  function reset() {
    ++creationRun
    pendingCreation = null
    creationPending.value = false
    ++selectionVersion; ++listRun; ++historyRun; ++modelVersion
    currentSessionId.value = null
    messages.value = []
    sessionHistoryState.value = 'ready'
    modelSwitchPending.value = false
  }
  const unsubscribe = subscribeSessionEpoch(() => {
    reset()
    sessions.value = []
    creationRetries.clear()
    selectedModelId.value = null
  })

  function create(scope: string, payload: CreationInput): Promise<Session | null> {
    if (disposed) return Promise.resolve(null)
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

  async function refresh() {
    const epoch = captureSessionEpoch(), run = ++listRun, version = modelVersion
    const valid = () => current(epoch) && run === listRun && version === modelVersion && !modelSwitchPending.value && !creationPending.value
    try {
      const result = await transport.list()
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

  async function open(id: number) {
    if (disposed || modelSwitchPending.value) return false
    currentSessionId.value = id
    const epoch = captureSessionEpoch(), run = ++historyRun
    ++listRun
    const modelAtStart = modelVersion
    messages.value = []
    selectedModelId.value = sessions.value.find(item => item.id === id)?.selectedModel?.id ?? null
    sessionHistoryState.value = 'loading'
    const valid = () => current(epoch) && run === historyRun && currentSessionId.value === id
    try {
      const result = await transport.messages(id)
      if (!valid()) return false
      messages.value = result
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
    reset()
    creationRetries.clear()
    unsubscribe()
    stopSelection()
  }
  return { sessions, currentSessionId, selectedModelId, messages, sessionHistoryState, modelSwitchPending,
    creationPending, create, refresh, open, selectModel, reset, dispose }
}
