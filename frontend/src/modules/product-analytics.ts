import { createActiveUsageClock } from './product-usage-clock'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session'

export function canViewProductAnalytics(role: string, permissions: string[]) {
  return role === 'admin_super' || (['admin_authorized', 'admin_regular'].includes(role) && permissions.includes('product_analytics:view'))
}

/** Telemetry has its own transport: a failed request must never interrupt learning or log the user out. */
export function trackProductEvent(module: 'ai_coach' | 'wrong_book', action: 'module_viewed' | 'question_viewed' | 'coaching_opened', questionId?: number) {
  sendProductEvent({ module, action, ...(questionId ? { questionId } : {}) })
}

/** One student-perceived AI answer round for the V2 coach; V1 streaming reports through the journey-latency channel. */
export function trackAiAnswer(entry: 'chat_v2', outcome: 'success' | 'failed' | 'cancelled', elapsedMs: number, extra?: { firstContentMs?: number; chars?: number }) {
  const bounded = (value: number, max: number) => Math.min(max, Math.max(1, Math.round(value)))
  sendProductEvent({ module: 'ai_coach', action: 'ai_answer', details: { entry, outcome, elapsedMs: bounded(elapsedMs, 600_000),
    ...(Number.isFinite(extra?.firstContentMs) ? { firstContentMs: bounded(extra!.firstContentMs!, 600_000) } : {}),
    ...(Number.isSafeInteger(extra?.chars) ? { chars: Math.min(100_000, Math.max(0, extra!.chars!)) } : {}) } })
}

type PracticeEntry = 'chat_v1' | 'wrong_coach' | 'photo_coach'
type PracticeMetric = 'practice_question_ready' | 'practice_feedback_ready'
export type RenderEntry = PracticeEntry | 'chat_v2' | 'wrong_book'
export type RenderMetric = 'view_ready' | 'history_rendered' | 'answer_rendered' | PracticeMetric

/** Browser timing for page updates and practice milestones. `sinceLoad` applies to `view_ready` only. */
export function trackRenderTiming(entry: RenderEntry, metric: RenderMetric, elapsedMs: number, sinceLoad?: number) {
  const module = entry === 'chat_v1' || entry === 'chat_v2' ? 'ai_coach' : 'wrong_book'
  const bounded = (value: number, max: number) => Math.min(max, Math.max(1, Math.round(value)))
  sendProductEvent({ module, action: 'render_timing', details: { entry, metric, elapsedMs: bounded(elapsedMs, 300_000),
    ...(metric === 'view_ready' && Number.isFinite(sinceLoad) ? { sinceLoad: bounded(sinceLoad!, 3_600_000) } : {}) } })
}

/** Measures setup → first painted frame; call `viewReady()` after mount (optionally after `nextTick`). */
export function beginViewRender(entry: RenderEntry) {
  const startedAt = performance.now(), sinceLoad = Math.round(startedAt)
  let reported = false
  return {
    viewReady() {
      if (reported) return
      reported = true
      requestAnimationFrame(() => { trackRenderTiming(entry, 'view_ready', Math.max(0, Math.round(performance.now() - startedAt)), sinceLoad) })
    },
  }
}

export function beginPracticeTiming(entry: PracticeEntry) {
  const startedAt = performance.now()
  const epoch = captureSessionEpoch()
  let reported = false
  return (metric: PracticeMetric) => {
    if (reported || !isSessionEpochCurrent(epoch) || document.visibilityState !== 'visible') return
    reported = true
    try { trackRenderTiming(entry, metric, performance.now() - startedAt) }
    catch { /* Telemetry cannot interrupt the practice flow. */ }
  }
}

function sendProductEvent(event: Record<string, unknown>) {
  const token = localStorage.getItem('xy-token') || localStorage.getItem('token')
  if (!token) return
  const epoch = captureSessionEpoch()
  const eventId = globalThis.crypto?.randomUUID?.() || `event-${Date.now()}-${Math.random().toString(36).slice(2)}`
  const body = JSON.stringify({ eventId, ...event })
  const send = async (attempt: number) => {
    if (!isSessionEpochCurrent(epoch)) return
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4000)
    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || '/api'}/product-analytics/events`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body, signal: controller.signal, keepalive: true,
      })
      if (response.status >= 500 || response.status === 429) throw new Error('telemetry_unavailable')
    } catch {
      if (attempt === 0 && isSessionEpochCurrent(epoch)) setTimeout(() => void send(1), 1500)
    } finally { clearTimeout(timeout) }
  }
  void send(0)
}


export function usageModuleForPath(path: string): 'ai_coach' | 'wrong_book' | null {
  if (path === '/student/wrong-book' || /^\/student\/ai-teacher\/wrong-question\/\d+$/.test(path)) return 'wrong_book'
  if (path === '/student/ai-teacher' || path === '/student/ai-teacher-v2') return 'ai_coach'
  return null
}

export function startProductUsageTracking(module: 'ai_coach' | 'wrong_book') {
  const newUsageId = () => globalThis.crypto?.randomUUID?.() || `usage-${Date.now()}-${Math.random().toString(36).slice(2)}`
  let usageId = newUsageId(), lastActivity = performance.now(), stopped = false
  const epoch = captureSessionEpoch()
  const eligible = () => document.visibilityState === 'visible' && document.hasFocus()
  const clock = createActiveUsageClock(seconds => {
    if (isSessionEpochCurrent(epoch)) sendProductEvent({ module, action: 'active_time', usageId, activeSeconds: seconds })
  }, lastActivity, eligible())
  const rotateAfterIdle = (now: number) => {
    if (now - lastActivity >= 30 * 60_000) { clock.flush(now); usageId = newUsageId() }
    lastActivity = now
  }
  const interact = () => {
    if (!eligible()) return
    const now = performance.now(); rotateAfterIdle(now); clock.interact(now)
  }
  const visibility = () => {
    const now = performance.now()
    if (eligible()) rotateAfterIdle(now)
    clock.setEligible(now, eligible())
  }
  const hide = () => clock.setEligible(performance.now(), false)
  const interval = setInterval(() => clock.tick(performance.now()), 5000)
  const inputs = ['pointerdown', 'keydown', 'scroll', 'wheel', 'touchstart']
  inputs.forEach(name => document.addEventListener(name, interact, { capture: true, passive: true }))
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('focus', visibility)
  window.addEventListener('blur', visibility)
  window.addEventListener('pagehide', hide)
  window.addEventListener('pageshow', visibility)
  let unsubscribe = () => {}
  const stop = () => {
    if (stopped) return
    stopped = true
    clock.flush(performance.now()); clearInterval(interval)
    inputs.forEach(name => document.removeEventListener(name, interact, true))
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('focus', visibility); window.removeEventListener('blur', visibility)
    window.removeEventListener('pagehide', hide); window.removeEventListener('pageshow', visibility)
    unsubscribe()
  }
  unsubscribe = subscribeSessionEpoch(stop)
  return stop
}
