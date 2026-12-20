import { onScopeDispose, ref, watch } from 'vue'
import request from '@/api/request'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from '@/modules/auth-session'
import { coachComponentLifetime, type CoachCheckKind } from '@/modules/coach-agent-ui'
import { componentHeaders } from '@/utils/coachComponents'

// Deployment settings can narrow a grant, never authorize a student.
function available(coach: CoachCheckKind) {
  const flags = document.head.querySelector<HTMLMetaElement>('meta[name="xy-coach-components"]')?.content
  if (flags) return flags.split(/\s+/).includes(coach)
  const configured = coach === 'learning' ? import.meta.env.VITE_STUDENT_COACH_COMPONENTS_V1_ENABLED
    : import.meta.env.VITE_WRONG_COACH_COMPONENTS_V1_ENABLED
  return configured === undefined || configured === 'true'
}

export function useCoachComponents(coach: CoachCheckKind, ordinary: () => boolean) {
  const enabled = ref(false)
  const epoch = captureSessionEpoch()
  const token = () => localStorage.getItem('xy-token') || localStorage.getItem('token')
  const owner = token()
  let closed = false, pending: Promise<void> | undefined, controller: AbortController | undefined
  let expiry: number | undefined, recheck: number | undefined
  const current = () => !closed && isSessionEpochCurrent(epoch) && token() === owner

  function reset() {
    enabled.value = false
    clearTimeout(expiry)
    clearTimeout(recheck)
    controller?.abort()
    controller = pending = undefined
  }

  function refresh() {
    if (!owner || !current() || !ordinary() || !available(coach)) return reset()
    if (pending) return pending
    const active = controller = new AbortController()
    const start = performance.now()
    pending = request.get<unknown, { code: number; data: { refreshAfterMs?: number } }>('/student/coach-components', { signal: active.signal, timeout: 1500 })
      .then(response => {
        if (controller !== active) return
        if (!current() || !ordinary() || response?.code !== 200) return reset()
        const ttl = coachComponentLifetime(response.data, coach) - (performance.now() - start)
        if (ttl <= 0) return reset()
        enabled.value = true
        clearTimeout(expiry)
        clearTimeout(recheck)
        expiry = window.setTimeout(reset, Math.min(ttl, 2147483647))
        // The validated renewable grant avoids polling every student at the pilot interval.
        const interval = response.data.refreshAfterMs ?? 5000
        if (ttl > interval) recheck = window.setTimeout(refresh, interval)
      })
      .catch(() => { if (controller === active) reset() })
      .finally(() => { if (controller === active) controller = pending = undefined })
    return pending
  }

  const unsubscribe = subscribeSessionEpoch(() => { closed = true; reset() })
  watch(ordinary, refresh, { immediate: true, flush: 'sync' })
  window.addEventListener('focus', refresh)
  onScopeDispose(() => {
    closed = true
    window.removeEventListener('focus', refresh)
    unsubscribe()
    reset()
  })

  async function headers(desktop = false) {
    if (enabled.value || pending) await refresh()
    if (!current()) throw new DOMException('登录状态已变化，请重新进入。', 'AbortError')
    return componentHeaders(enabled.value && ordinary() && available(coach), desktop)
  }
  return { enabled, headers }
}
