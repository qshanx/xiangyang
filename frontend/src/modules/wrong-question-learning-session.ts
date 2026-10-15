import { questionSessionAdapter, type SessionTarget, type SessionSnapshot, type LearningPhase, type LearningAction } from './wrong-question-session-adapters.ts'
import { captureSessionEpoch, isSessionEpochCurrent } from './auth-session.ts'
export { questionLearningSteps } from './wrong-question-session-adapters.ts'
export type { LearningPhase, LearningAction } from './wrong-question-session-adapters.ts'

type Pending = { requestId: string; message: string; stage: LearningPhase; imageId?: number }
export type LearningIntent = { path: string; body: any; stream: boolean; preserveComposer?: boolean; submittedAnswer?: { questionId: string; requestId: string; fromComposer?: true } }

/** Durable local intent and wire protocol are owned here, not by the two layouts. */
export function createQuestionLearningSession(target: SessionTarget, storage: Storage = sessionStorage, uuid = () => crypto.randomUUID()) {
  const adapter = questionSessionAdapter(target)
  let draftSession: string | null = null
  try { if (target.kind === 'wrong-question') draftSession = storage.getItem('wrong-question-draft-session') } catch {}
  if (target.kind === 'wrong-question' && !draftSession) { draftSession = uuid(); try { storage.setItem('wrong-question-draft-session', draftSession) } catch {} }
  const key = target.kind === 'wrong-question' ? `wrong-question-draft:${draftSession}:${target.id}` : `photo-coach-draft:${target.id}`
  const drafts: Partial<Record<LearningPhase, string>> = {}
  let snapshot: SessionSnapshot | undefined, pending: Pending | null = null, disposed = false, generation = 0
  const read = (suffix = '') => { try { return JSON.parse(storage.getItem(key + suffix) || 'null') } catch { return null } }
  Object.assign(drafts, read() || {})
  if (target.kind === 'wrong-question') pending = read(':pending')
  const write = (suffix: string, value: unknown) => { if (value === null) storage.removeItem(key + suffix); else storage.setItem(key + suffix, JSON.stringify(value)) }
  function remember(phase: LearningPhase, text: string) { if (disposed) return; drafts[phase] = text; try { write('', drafts) } catch {} }
  function keepPending(value: Pending | null) { if (disposed) return; pending = value; try { write(':pending', value) } catch {} }
  function accept<T extends SessionSnapshot>(value: T): T | undefined {
    adapter.validate(value)
    if (snapshot && adapter.revision(value) < adapter.revision(snapshot)) return undefined
    snapshot = value
    return value
  }
  function command(action: LearningAction, message: string, options: { stage?: LearningPhase; targetStage?: LearningPhase; requestId?: string; imageId?: number; questionId?: string } = {}) {
    const stage = options.stage || (snapshot ? adapter.phase(snapshot) : 'guide')
    const requestId = options.requestId || (action === 'send' && pending?.stage === stage && pending.message === message ? pending.requestId : uuid())
    return adapter.command(action, { ...options, stage, requestId, message }, snapshot)
  }
  async function persistIntent(intent: LearningIntent) {
    const ticket = capture(), fields: Record<string, unknown> = {}
    const multipart = intent.body instanceof FormData
    if (multipart) for (const [name, value] of intent.body.entries()) fields[name] = typeof value === 'string' ? value : { name: value.name, type: value.type, data: await new Promise<string>((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(value)
    }) }
    if (!current(ticket)) return false
    write(':pending', { ...intent, body: multipart ? fields : intent.body, multipart })
    return true
  }
  function restoreIntent(): LearningIntent | null {
    const value = read(':pending')
    if (!value || !['/action', '/image', '/reflection'].includes(value.path)) return null
    if (value.multipart) {
      const form = new FormData()
      for (const [name, item] of Object.entries(value.body) as Array<[string, any]>) {
        if (typeof item === 'string') form.set(name, item)
        else { const bytes = Uint8Array.from(atob(item.data.split(',')[1]), char => char.charCodeAt(0)); form.set(name, new File([bytes], item.name, { type: item.type })) }
      }
      value.body = form
    }
    return { path: value.path, body: value.body, stream: value.stream === true, ...(value.preserveComposer === true ? { preserveComposer: true } : {}), ...(typeof value.submittedAnswer?.questionId === 'string' && typeof value.submittedAnswer.requestId === 'string' ? { submittedAnswer: { questionId: value.submittedAnswer.questionId, requestId: value.submittedAnswer.requestId, ...(value.submittedAnswer.fromComposer === true ? { fromComposer: true } : {}) } } : {}) }
  }
  function capture() { return { epoch: captureSessionEpoch(), generation } }
  function current(ticket: ReturnType<typeof capture>) { return !disposed && ticket.generation === generation && isSessionEpochCurrent(ticket.epoch) }
  const operations = new Set<AbortController>()
  function stop() { generation++; for (const operation of operations) operation.abort(); operations.clear() }
  /** A response/progress callback only runs while its conversation identity is current. */
  async function perform<T, P = never>(task: (signal: AbortSignal, publish: (progress: P) => void) => Promise<T>, hooks: {
    complete: (value: T) => void | Promise<void>; progress?: (value: P) => void
    failed?: (error: any) => void | Promise<void>; settled?: () => void | Promise<void>; replace?: boolean
  }) {
    if (disposed) return false
    if (hooks.replace) stop()
    const ticket = capture(), controller = new AbortController()
    operations.add(controller)
    try {
      const value = await task(controller.signal, progress => { if (current(ticket) && !controller.signal.aborted) hooks.progress?.(progress) })
      if (!current(ticket) || controller.signal.aborted) return false
      await hooks.complete(value)
      return true
    } catch (error) {
      if (current(ticket) && !controller.signal.aborted) await hooks.failed?.(error)
      return false
    } finally {
      operations.delete(controller)
      if (current(ticket) && !controller.signal.aborted) await hooks.settled?.()
    }
  }
  function clear() { stop(); if (target.kind === 'wrong-question') { try { storage.removeItem('wrong-question-draft-session') } catch {} } snapshot = undefined; pending = null; for (const phase of Object.keys(drafts)) delete drafts[phase as LearningPhase]; for (const suffix of ['', ':pending', ':cards']) { try { storage.removeItem(key + suffix) } catch {} } }
  return {
    key, accept, command, perform, capture, current, stop,
    begin: () => { stop(); return capture() },
    draft: (phase: LearningPhase, fallback = '') => drafts[phase] ?? fallback, remember,
    pending: () => pending, keepPending,
    entryMessage: (phase: LearningPhase) => snapshot ? adapter.entryMessage(phase, snapshot) : '',
    persistIntent, restoreIntent, clearIntent: () => write(':pending', null),
    readCards: () => read(':cards') || {}, saveCards: (cards: Record<string, string>) => { try { write(':cards', cards) } catch {} },
    clear, dispose() { stop(); disposed = true },
  }
}
