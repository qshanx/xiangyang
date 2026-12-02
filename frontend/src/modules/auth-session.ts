export type SessionEpochGate = {
  capture(): number
  invalidate(): number
  beginTransition(): SessionTransition
  completeTransition(transition: SessionTransition, apply: () => void): boolean
  subscribe(listener: () => void): () => void
  isTransitionCurrent(transition: SessionTransition): boolean
  isTransitioning(): boolean
  isRequestAllowed(url?: string): boolean
  isCurrent(epoch: number): boolean
  commit(epoch: number, apply: () => void): boolean
}

export type SessionTransition = {
  readonly epoch: number
}

export function createSessionEpochGate(): SessionEpochGate {
  let epoch = 0
  let transition: SessionTransition | null = null
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach(listener => listener())
  const isTransitionCurrent = (candidate: SessionTransition) => transition === candidate && candidate.epoch === epoch

  return {
    capture: () => epoch,
    invalidate: () => {
      transition = null
      const next = ++epoch
      notify()
      return next
    },
    beginTransition: () => {
      const next = { epoch: ++epoch }
      transition = next
      notify()
      return next
    },
    completeTransition(candidate, apply) {
      if (!isTransitionCurrent(candidate)) return false
      apply()
      transition = null
      ++epoch
      notify()
      return true
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    isTransitionCurrent,
    isTransitioning: () => transition !== null,
    isRequestAllowed: (url) => transition === null || isActiveRoleSwitchUrl(url),
    isCurrent: candidate => transition === null && candidate === epoch,
    commit(candidate, apply) {
      if (transition !== null || candidate !== epoch) return false
      apply()
      return true
    },
  }
}

function isActiveRoleSwitchUrl(url?: string): boolean {
  return url === '/auth/active-role'
}

const sessionEpochGate = createSessionEpochGate()

export function captureSessionEpoch(): number {
  return sessionEpochGate.capture()
}

export function invalidateSessionEpoch(): number {
  return sessionEpochGate.invalidate()
}

export function beginSessionTransition(): SessionTransition {
  return sessionEpochGate.beginTransition()
}

export function completeSessionTransition(transition: SessionTransition, apply: () => void): boolean {
  return sessionEpochGate.completeTransition(transition, apply)
}

export function isSessionTransitionCurrent(transition: SessionTransition): boolean {
  return sessionEpochGate.isTransitionCurrent(transition)
}

export function subscribeSessionEpoch(listener: () => void): () => void {
  return sessionEpochGate.subscribe(listener)
}

export function isSessionTransitionInProgress(): boolean {
  return sessionEpochGate.isTransitioning()
}

export function isSessionRequestAllowed(url?: string): boolean {
  return sessionEpochGate.isRequestAllowed(url)
}

export function isSessionEpochCurrent(epoch: number): boolean {
  return sessionEpochGate.isCurrent(epoch)
}

export function commitSessionEpoch(epoch: number, apply: () => void): boolean {
  return sessionEpochGate.commit(epoch, apply)
}
