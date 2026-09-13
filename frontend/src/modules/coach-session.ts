import { ref, watch } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

type Model = { id: number; [key: string]: any }
type Session = { id: number; selectedModel?: Model | null; [key: string]: any }
type Transport = {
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
  let disposed = false
  const current = (epoch: number) => !disposed && isSessionEpochCurrent(epoch)
  // Existing creation/deletion paths also assign the current id. They must invalidate
  // pending reads just like opening history or starting a draft does.
  const stopSelection = watch(currentSessionId, () => {
    ++selectionVersion; ++listRun; ++historyRun
  }, { flush: 'sync' })

  function reset() {
    ++selectionVersion; ++listRun; ++historyRun; ++modelVersion
    currentSessionId.value = null
    messages.value = []
    sessionHistoryState.value = 'ready'
    modelSwitchPending.value = false
  }
  const unsubscribe = subscribeSessionEpoch(() => {
    reset()
    sessions.value = []
    selectedModelId.value = null
  })

  async function refresh() {
    const epoch = captureSessionEpoch(), run = ++listRun, version = modelVersion
    const valid = () => current(epoch) && run === listRun && version === modelVersion && !modelSwitchPending.value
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
    if (disposed || modelSwitchPending.value) return false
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
    unsubscribe()
    stopSelection()
  }
  return { sessions, currentSessionId, selectedModelId, messages, sessionHistoryState, modelSwitchPending,
    refresh, open, selectModel, reset, dispose }
}
