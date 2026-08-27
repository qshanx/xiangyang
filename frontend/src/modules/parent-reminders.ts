import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent } from './auth-session.ts'

export type ParentReminderListState =
  | { status: 'loading' }
  | { status: 'loaded'; items: unknown[] }
  | { status: 'failed' }

export type ParentReminderListResource = {
  state: DeepReadonly<Ref<ParentReminderListState>>
  refresh(): void
}

export function createParentReminderListResource(
  loadReminders: () => Promise<unknown[]>,
): ParentReminderListResource {
  const state = ref<ParentReminderListState>({ status: 'loading' })
  let loadRun = 0

  function refresh() {
    const currentRun = ++loadRun
    const sessionEpoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    try {
      void loadReminders()
        .then(items => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'loaded', items }
        })
        .catch(() => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'failed' }
        })
    } catch {
      if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
      state.value = { status: 'failed' }
    }
  }

  return { state: readonly(state), refresh }
}
