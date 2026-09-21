import { readonly, ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '../../modules/auth-session.ts'

type State = { status: 'idle' | 'checking' | 'ready' | 'recovering' | 'failed'; failure: 'network' | 'data' | null; recoveries: number }
/** Serializes probes and recovery, including callers that ignore cancellation. */
export function createCoachConnection(input: {
  probe(signal: AbortSignal): Promise<boolean>
  recover(signal: AbortSignal): Promise<boolean>
}) {
  const state = ref<State>({ status: 'idle', failure: null, recoveries: 0 })
  let disposed = false, started = false, generation = 0, needsRecovery = false
  let timer: ReturnType<typeof setTimeout> | undefined, controller: AbortController | undefined
  let pending: Promise<void> | undefined
  function stop() {
    ++generation; started = false; clearTimeout(timer); timer = undefined
    controller?.abort(); controller = undefined; pending = undefined
    state.value = { ...state.value, status: 'idle', failure: null }
  }
  const unsubscribe = subscribeSessionEpoch(stop)
  async function bounded<T>(task: (signal: AbortSignal) => Promise<T>, next: AbortController, timeout: number) {
    let deadline: ReturnType<typeof setTimeout> | undefined, onAbort: () => void = () => {}
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => reject(new Error('connection_cancelled'))
      next.signal.addEventListener('abort', onAbort, { once: true })
      deadline = setTimeout(() => next.abort(), timeout)
    })
    try { return await Promise.race([Promise.resolve().then(() => {
      if (next.signal.aborted) throw new Error('connection_cancelled')
      return task(next.signal)
    }), aborted]) }
    finally { clearTimeout(deadline); next.signal.removeEventListener('abort', onAbort) }
  }
  function run() {
    if (disposed || !started) return Promise.resolve()
    if (pending) return pending
    clearTimeout(timer); timer = undefined
    const epoch = captureSessionEpoch(), version = generation, next = new AbortController()
    controller = next
    const valid = () => !disposed && started && version === generation && isSessionEpochCurrent(epoch)
    pending = (async () => {
      let stage: 'network' | 'data' = 'network'
      try {
        state.value = { ...state.value, status: 'checking' }
        if (!await bounded(input.probe, next, 10000)) throw new Error('connection_unavailable')
        if (!valid()) return
        if (needsRecovery || state.value.failure) {
          stage = 'data'; state.value = { ...state.value, status: 'recovering' }
          if (!await bounded(input.recover, next, 30000)) throw new Error('recovery_failed')
          if (!valid()) return
          needsRecovery = false
          state.value = { status: 'ready', failure: null, recoveries: state.value.recoveries + 1 }
        } else state.value = { ...state.value, status: 'ready', failure: null }
      } catch {
        if (valid()) { needsRecovery = true; state.value = { ...state.value, status: 'failed', failure: stage } }
      } finally {
        if (valid()) { pending = undefined; controller = undefined; timer = setTimeout(run, 15000) }
      }
    })()
    return pending
  }
  return {
    state: readonly(state),
    start(recover = false) { if (disposed) return Promise.resolve(); needsRecovery ||= recover; if (started) return pending || Promise.resolve(); started = true; return run() },
    retry() { if (disposed) return Promise.resolve(); needsRecovery = true; started = true; return run() },
    dispose() { disposed = true; stop(); unsubscribe() },
  }
}
