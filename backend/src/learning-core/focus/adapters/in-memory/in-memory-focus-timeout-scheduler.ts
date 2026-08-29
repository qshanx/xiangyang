import type { FocusTimeoutScheduler } from '../../implementation/focus-session-ports'

export class InMemoryFocusTimeoutScheduler implements FocusTimeoutScheduler {
  schedule(expiresAt: string, callback: () => Promise<void>): () => void {
    const delay = Math.max(0, Date.parse(expiresAt) - Date.now())
    const timer = setTimeout(() => { void callback() }, delay)
    timer.unref()
    return () => clearTimeout(timer)
  }
}
