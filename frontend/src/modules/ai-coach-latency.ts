export type CoachLatency = {
  traceId: string
  mode: 'ordinary' | 'learning'
  outcome: 'success' | 'failed' | 'cancelled' | 'timeout'
  fallback: boolean
  sessionReadyMs: number | null
  headersMs: number | null
  firstContentMs: number | null
  firstFrameMs: number | null
  elapsedMs: number
}

type Milestone = 'sessionReadyMs' | 'headersMs' | 'firstContentMs' | 'firstFrameMs'

/** All milestones are cumulative from the user's send action. */
export function createCoachLatency(traceId: string, mode: CoachLatency['mode'], now = () => performance.now()) {
  const started = now()
  const elapsed = () => Math.max(0, Math.round(now() - started))
  const metric: CoachLatency = { traceId, mode, outcome: 'failed', fallback: false,
    sessionReadyMs: null, headersMs: null, firstContentMs: null, firstFrameMs: null, elapsedMs: 0 }
  let finished = false
  return {
    setMode(mode: CoachLatency['mode']) { metric.mode = mode },
    mark(name: Milestone) { metric[name] ??= elapsed() },
    useFallback() { metric.fallback = true },
    finish(outcome: CoachLatency['outcome']) {
      if (finished) return
      metric.outcome = outcome
      metric.elapsedMs = elapsed()
      finished = true
    },
    snapshot: (): CoachLatency => ({ ...metric }),
  }
}
