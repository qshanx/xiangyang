import { readonly, ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent } from './auth-session.ts'

export function createSessionReadResource<Result, Loaded extends { status: 'loaded' }>(
  load: () => Promise<Result>,
  toLoaded: (result: Result) => Loaded,
) {
  const state = ref<Loaded | { status: 'loading' } | { status: 'failed' }>({ status: 'loading' })
  let loadRun = 0

  function refresh() {
    const currentRun = ++loadRun
    const sessionEpoch = captureSessionEpoch()
    const isCurrent = () => currentRun === loadRun && isSessionEpochCurrent(sessionEpoch)
    const fail = () => {
      if (isCurrent()) state.value = { status: 'failed' }
    }
    state.value = { status: 'loading' }
    try {
      void load().then(result => {
        if (isCurrent()) state.value = toLoaded(result)
      }).catch(fail)
    } catch {
      fail()
    }
  }

  return { state: readonly(state), refresh }
}
