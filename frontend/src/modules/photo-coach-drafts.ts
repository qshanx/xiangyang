import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

// This only partitions browser storage. The coaching GET authorizes the session.
export function localActor() {
  try {
    const token = globalThis.localStorage?.getItem('xy-token') || globalThis.localStorage?.getItem('token') || globalThis.sessionStorage?.getItem('xy-token') || globalThis.sessionStorage?.getItem('token') || ''
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return Number.isSafeInteger(payload.sub) && payload.sub > 0 ? `${payload.sub}:${payload.activeRole || ''}` : null
  } catch { return null }
}

const prefix = 'photo-coach-text:'
let actor = localActor()

// Registered at app startup so signing out from another route also clears drafts.
// A storage event can arrive after the browser has already switched students.
subscribeSessionEpoch(() => {
  try {
    if (actor) for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix + actor + ':')) localStorage.removeItem(key)
    }
  } catch {}
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (/^photo-coach-draft:[^:]+(?::cards|:local:.*)?$/.test(key)) sessionStorage.removeItem(key)
    }
  } catch {}
  actor = localActor()
})

/** Only user edits are published. Rendering history or leaving a stale tab never writes. */
export function photoCoachDrafts(sessionId: string) {
  const owner = localActor(), epoch = captureSessionEpoch()
  if (!owner?.endsWith(':student')) return
  actor = owner
  const scope = prefix + owner + ':' + sessionId + ':'
  const current = () => isSessionEpochCurrent(epoch) && localActor() === owner
  const seen = new Map<string, string>()
  const fallback = 'photo-coach-draft:' + sessionId + ':local:'
  function save(field: string, raw: string) {
    try {
      localStorage.setItem(scope + field, raw)
      seen.set(field, raw)
      sessionStorage.removeItem(fallback + field)
    } catch {
      seen.delete(field)
      // A stale shared copy must not mask a newer tab draft after a quota error.
      try { sessionStorage.setItem(fallback + field, '1') } catch {}
    }
  }
  function read(field: string, received: (requestId: string) => boolean) {
    try {
      if (!current() || sessionStorage.getItem(fallback + field)) return
      const raw = localStorage.getItem(scope + field)
      if (!raw) return
      const draft = JSON.parse(raw)
      if (typeof draft?.text !== 'string') return
      seen.set(field, raw)
      return confirmed(field, received) ? '' : draft.text as string
    } catch { /* Keep the tab's existing draft when shared storage is unavailable. */ }
  }
  function edit(field: string, text: string) {
    if (current()) save(field, JSON.stringify({ text, edit: crypto.randomUUID() }))
  }
  // A receipt can retire only the edit that was actually sent, even for identical text.
  function sending(field: string, text: string, requestId: string) {
    try {
      const raw = seen.get(field)
      if (!raw || !current() || localStorage.getItem(scope + field) !== raw) return
      const draft = JSON.parse(raw)
      if (draft.text.trim() === text.trim()) save(field, JSON.stringify({ ...draft, sent: requestId }))
    } catch {}
  }
  function retire(field: string, requestId?: string) {
    try {
      if (!current()) return
      const raw = localStorage.getItem(scope + field)
      if (!raw) return
      if (!requestId) localStorage.removeItem(scope + field) // Closed round, never editable again.
      else if (JSON.parse(raw).sent === requestId) save(field, '{"text":""}')
      else return
      seen.delete(field)
    } catch {}
  }
  function preserveAnswer(questionId: string, requestId: string): boolean {
    const field = 'answer:' + questionId
    const raw = seen.get(field)
    if (raw) return JSON.parse(raw).sent !== requestId
    try { return sessionStorage.getItem(fallback + field) === '1' } catch { return false }
  }
  function confirmed(field: string, received: (requestId: string) => boolean) {
    const raw = seen.get(field)
    const sent = raw && JSON.parse(raw).sent
    if (typeof sent !== 'string' || !received(sent)) return false
    retire(field, sent)
    seen.delete(field)
    return true
  }
  return { read, edit, sending, retire, confirmed, preserveAnswer }
}
