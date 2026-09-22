/** A monotonic clock. It never turns background, idle or suspended time into usage. */
export function createActiveUsageClock(emit: (seconds: number) => void, startedAt: number, initiallyEligible: boolean) {
  let lastTick = startedAt, lastInteraction = startedAt, eligible = initiallyEligible, pendingMs = 0
  function advance(now: number) {
    const elapsed = now - lastTick
    if (eligible && elapsed > 0 && elapsed <= 20_000) {
      pendingMs += Math.max(0, Math.min(now, lastInteraction + 60_000) - lastTick)
    }
    lastTick = now
  }
  function drain(flush: boolean) {
    while (pendingMs >= 15_000) { pendingMs -= 15_000; emit(15) }
    if (flush && pendingMs >= 1000) {
      const seconds = Math.floor(pendingMs / 1000)
      pendingMs -= seconds * 1000
      emit(seconds)
    }
  }
  return {
    tick(now: number) { advance(now); drain(false) },
    interact(now: number) { advance(now); lastInteraction = now; drain(false) },
    setEligible(now: number, next: boolean) {
      advance(now); drain(true)
      if (next && !eligible) lastInteraction = now
      eligible = next
    },
    flush(now: number) { advance(now); drain(true) },
  }
}
