import { computed, onScopeDispose, ref, watch, type Ref } from 'vue'

/** Wall-clock request feedback, not a prediction or model-only latency. */
export function useRequestElapsed(pending: Ref<boolean>) {
  const elapsedMs = ref<number | null>(null)
  let started = 0, timer: ReturnType<typeof setInterval> | undefined
  const update = () => { elapsedMs.value = Math.max(0, performance.now() - started) }
  const clear = () => { if (timer !== undefined) clearInterval(timer); timer = undefined }
  watch(pending, value => {
    clear()
    if (value) { started = performance.now(); elapsedMs.value = 0; timer = setInterval(update, 250) }
    else if (elapsedMs.value !== null) update()
  }, { flush: 'sync' })
  onScopeDispose(clear)
  return { elapsedSeconds: computed(() => elapsedMs.value === null ? null : (elapsedMs.value / 1000).toFixed(1)) }
}
