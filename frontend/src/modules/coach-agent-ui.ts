import { maskSceneDeclarations, decodeCoachAgentUi, type CoachAgentUi, type CoachUiPresentation, type CoachUiSubmission, type CoachUiAnswer } from '../../../backend/src/learning-core/public/v1/coach-agent-ui.ts'
import { subscribeSessionEpoch } from './auth-session.ts'

export { declineGraphics, declinesCoachGraphics, onlyTable, prefersPlain, COACH_COMPONENT_VERSION, COACH_SCENE_VERSION, maskSceneDeclarations, coachComponentLifetime, decodeCoachAgentUi, decodeCoachUiSubmission, coachUiAnswerText, validateCoachUiSubmission, coachUiAnswerableBlocks, coachUiSubmissionAnswers } from '../../../backend/src/learning-core/public/v1/coach-agent-ui.ts'
export type { CoachAgentUi, CoachUiBlock, CoachUiPresentation, CoachUiSubmission, CoachUiReceipt, CoachUiAnswer } from '../../../backend/src/learning-core/public/v1/coach-agent-ui.ts'
export type { CoachCheckKind, CoachPresentationCheck } from '../../../backend/src/learning-core/public/v1/coach-agent-ui.ts'
export type CoachAgentPart = { kind: 'text'; text: string; key: string } | { kind: 'ui'; presentation: CoachUiPresentation; key: string }

/** Offsets refer to the original assistant text, before Markdown rendering. */
export function coachAgentParts(content: string, value: unknown): CoachAgentPart[] {
  const ui = decodeCoachAgentUi(value)
  if (!ui) return [{ kind: 'text', text: content, key: 'text:0' }]
  const parts: CoachAgentPart[] = []
  const display = maskSceneDeclarations(content, ui.presentations.map(p => p.afterTextOffset))
  let offset = 0
  for (const presentation of [...ui.presentations].sort((a, b) => a.afterTextOffset - b.afterTextOffset)) {
    const end = Math.min(content.length, presentation.afterTextOffset)
    if (end > offset) parts.push({ kind: 'text', text: display.slice(offset, end), key: `text:${offset}` })
    parts.push({ kind: 'ui', presentation, key: `ui:${presentation.id}:${presentation.version}` })
    offset = end
  }
  if (offset < content.length) parts.push({ kind: 'text', text: display.slice(offset), key: `text:${offset}` })
  return parts
}

/** A practice receipt confirms a submission, while the linked assistant reply supplies its feedback. */
export function hasCoachPractice(value: unknown, submission?: CoachUiSubmission) {
  return !!decodeCoachAgentUi(value)?.presentations.some(card => {
    if (submission && (card.id !== submission.presentationId || card.version !== submission.version
      || !card.submissions.some(receipt => receipt.requestId === submission.requestId))) return false
    return card.blocks.some(block => (block.type === 'choice' || block.type === 'fill_blank') && block.purpose === 'practice'
      && (!submission || (submission.version === 1 ? submission.blockId === block.id : submission.answers.some(answer => answer.blockId === block.id))))
  })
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
export type CoachAgentGroupDraft = { answers: Record<string, CoachAgentDraft>; requestId?: string }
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
export function writeCoachAgentDraft(storage: Pick<Storage, 'setItem' | 'removeItem'>, key: string | null, value: CoachAgentDraft | CoachAgentGroupDraft | null): boolean {
  if (!key) return false
  try { if (value) storage.setItem(key, JSON.stringify(value)); else storage.removeItem(key); return true } catch { return false }
}
export function readCoachAgentGroupDraft(storage: Pick<Storage, 'getItem'>, key: string | null): CoachAgentGroupDraft {
  if (!key) return { answers: {} }
  try {
    const value = JSON.parse(storage.getItem(key) || '{}')
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(name => !['answers', 'requestId'].includes(name))
      || (value.requestId !== undefined && (typeof value.requestId !== 'string' || value.requestId.length > 100))
      || !value.answers || typeof value.answers !== 'object' || Array.isArray(value.answers) || Object.keys(value.answers).length > 8) return { answers: {} }
    const answers: Record<string, CoachAgentDraft> = Object.create(null)
    for (const [id, answer] of Object.entries(value.answers)) {
      if (['__proto__', 'constructor', 'prototype'].includes(id)) return { answers: {} }
      const decoded = readCoachAgentDraft({ getItem: () => JSON.stringify(answer) }, 'answer')
      if (JSON.stringify(decoded) !== JSON.stringify(answer)) return { answers: {} }
      answers[id] = decoded
    }
    return { answers, ...(value.requestId ? { requestId: value.requestId } : {}) }
  } catch { return { answers: {} } }
}
function draftAnswer(blockId: string, draft: CoachAgentDraft, preserveNotes = false): CoachUiAnswer {
  return { blockId, ...(draft.optionId ? { optionId: draft.optionId } : {}), ...(draft.values ? { values: { ...draft.values } } : {}),
    ...(preserveNotes && draft.notes !== undefined ? { notes: draft.notes } : draft.notes?.trim() ? { notes: draft.notes.trim() } : {}) }
}
export function coachAgentSubmission(presentation: CoachUiPresentation, blockId: string, draft: CoachAgentDraft): CoachUiSubmission {
  return { presentationId: presentation.id, version: 1, requestId: draft.requestId || crypto.randomUUID(), ...draftAnswer(blockId, draft) }
}
export function coachAgentGroupSubmission(presentation: CoachUiPresentation, draft: CoachAgentGroupDraft): CoachUiSubmission {
  return { presentationId: presentation.id, version: 2, requestId: draft.requestId || crypto.randomUUID(),
    answers: presentation.blocks.filter(block => block.type === 'choice' || block.type === 'fill_blank').map(block => draftAnswer(block.id, draft.answers[block.id] || {}, true)) }
}
subscribeSessionEpoch(() => {
  try { for (const key of Object.keys(sessionStorage)) if (key.startsWith(draftPrefix)) sessionStorage.removeItem(key) } catch { /* Storage may be unavailable. */ }
})
