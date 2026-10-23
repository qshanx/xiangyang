import { decodeCoachAgentUi, type CoachAgentUi, type CoachUiPresentation, type CoachUiSubmission } from '../../../backend/src/learning-core/public/v1/coach-agent-ui.ts'
import { subscribeSessionEpoch } from './auth-session.ts'

export { decodeCoachAgentUi, decodeCoachUiSubmission, coachUiAnswerText, validateCoachUiSubmission } from '../../../backend/src/learning-core/public/v1/coach-agent-ui.ts'
export type { CoachAgentUi, CoachUiBlock, CoachUiPresentation, CoachUiSubmission, CoachUiReceipt } from '../../../backend/src/learning-core/public/v1/coach-agent-ui.ts'
export type CoachAgentPart = { kind: 'text'; text: string; key: string } | { kind: 'ui'; presentation: CoachUiPresentation; key: string }

/** Offsets refer to the original assistant text, before Markdown rendering. */
export function coachAgentParts(content: string, value: unknown): CoachAgentPart[] {
  const ui = decodeCoachAgentUi(value)
  if (!ui) return [{ kind: 'text', text: content, key: 'text:0' }]
  const parts: CoachAgentPart[] = []
  let offset = 0
  for (const presentation of [...ui.presentations].sort((a, b) => a.afterTextOffset - b.afterTextOffset)) {
    const end = Math.min(content.length, presentation.afterTextOffset)
    if (end > offset) parts.push({ kind: 'text', text: content.slice(offset, end), key: `text:${offset}` })
    parts.push({ kind: 'ui', presentation, key: `ui:${presentation.id}:${presentation.version}` })
    offset = end
  }
  if (offset < content.length) parts.push({ kind: 'text', text: content.slice(offset), key: `text:${offset}` })
  return parts
}

export function applyCoachAgentUpdates(messages: Array<Record<string, any>>, updates: unknown) {
  if (!Array.isArray(updates)) return
  for (const update of updates) {
    if (!update || !['string', 'number'].includes(typeof update.messageId)) continue
    const ui = decodeCoachAgentUi(update.agentUi)
    if (!ui) continue
    const pending = messages.filter(item => item.role === 'assistant' && !item.id
      && decodeCoachAgentUi(item.agentUi)?.presentations.some(card => ui.presentations.some(saved => saved.id === card.id && saved.version === card.version)))
    const message = messages.find(item => item.role === 'assistant' && String(item.id) === String(update.messageId)) || (pending.length === 1 ? pending[0] : undefined)
    if (message) { message.id = update.messageId; message.agentUi = ui }
  }
}

export type CoachAgentDraft = { optionId?: string; values?: Record<string, string>; notes?: string; requestId?: string }
const draftPrefix = 'coach-agent-draft:'
/** Local identity only partitions drafts; authorization remains on the server. */
export function coachAgentDraftActor(): string | null {
  try {
    const token = localStorage.getItem('xy-token') || localStorage.getItem('token') || sessionStorage.getItem('xy-token') || ''
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return Number.isSafeInteger(payload.sub) && payload.sub > 0 ? `${payload.sub}:${payload.activeRole || ''}` : null
  } catch { return null }
}
export function coachAgentDraftKey(actor: string | null, conversation: string, presentation: CoachUiPresentation, blockId: string): string | null {
  return actor && conversation ? draftPrefix + JSON.stringify([actor, conversation, presentation.id, blockId, presentation.version]) : null
}
export function readCoachAgentDraft(storage: Pick<Storage, 'getItem'>, key: string | null): CoachAgentDraft {
  if (!key) return {}
  try {
    const draft = JSON.parse(storage.getItem(key) || '{}')
    if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return {}
    if (Object.keys(draft).some(key => !['optionId', 'values', 'notes', 'requestId'].includes(key))) return {}
    if (['optionId', 'notes', 'requestId'].some(key => draft[key] !== undefined && (typeof draft[key] !== 'string' || draft[key].length > 2000))) return {}
    if (draft.values && (typeof draft.values !== 'object' || Array.isArray(draft.values) || Object.keys(draft.values).some(key => ['__proto__', 'prototype', 'constructor'].includes(key) || typeof draft.values[key] !== 'string' || draft.values[key].length > 2000))) return {}
    return draft
  } catch { return {} }
}
export function writeCoachAgentDraft(storage: Pick<Storage, 'setItem' | 'removeItem'>, key: string | null, value: CoachAgentDraft | null): boolean {
  if (!key) return false
  try { if (value) storage.setItem(key, JSON.stringify(value)); else storage.removeItem(key); return true } catch { return false }
}
export function coachAgentSubmission(presentation: CoachUiPresentation, blockId: string, draft: CoachAgentDraft): CoachUiSubmission {
  return { presentationId: presentation.id, blockId, version: presentation.version, requestId: draft.requestId || crypto.randomUUID(),
    ...(draft.optionId ? { optionId: draft.optionId } : {}), ...(draft.values ? { values: { ...draft.values } } : {}), ...(draft.notes?.trim() ? { notes: draft.notes.trim() } : {}) }
}
subscribeSessionEpoch(() => {
  try { for (const key of Object.keys(sessionStorage)) if (key.startsWith(draftPrefix)) sessionStorage.removeItem(key) } catch { /* Storage may be unavailable. */ }
})
