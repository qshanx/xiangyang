import { ref, shallowReadonly } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent } from './auth-session.ts'

type Session = { id: number; selectedKbIds?: string | null; totalMessages?: number; _count?: { messages?: number }; [key: string]: any }
export const normalizeKbIds = (ids: number[]) => [...new Set(ids.filter(id => Number.isInteger(id) && id > 0))].sort((a, b) => a - b)
export function parseSessionKbIds(value: string | null | undefined): number[] {
  try { const ids = JSON.parse(value || '[]'); return Array.isArray(ids) ? normalizeKbIds(ids) : [] } catch { return [] }
}

/** Owns the choice between an in-place change and a new conversation. */
export function createCoachMaterialSelection(input: {
  context(): { sessionId: number | null; session?: Session; messageCount: number; busy: boolean; payload: Record<string, any> }
  update(id: number, kbIds: number[]): Promise<Session>
  create(scope: string, payload: Record<string, any>): Promise<Session | null>
  confirmNewConversation(): Promise<boolean>
}) {
  const pending = ref(false)
  let disposed = false
  async function select(ids: number[], purpose: 'selection' | 'learning-round' = 'selection') {
    const context = { ...input.context() }
    if (disposed || pending.value || context.busy) return null
    const kbIds = normalizeKbIds(ids)
    const epoch = captureSessionEpoch()
    const current = () => !disposed && isSessionEpochCurrent(epoch) && input.context().sessionId === context.sessionId
    const payload = { ...context.payload, kbIds }
    const needsNew = Math.max(context.messageCount, Number(context.session?.totalMessages || 0), Number(context.session?._count?.messages || 0)) > 0
    if (!context.sessionId && purpose === 'selection') return { kind: 'draft' as const, kbIds }
    if ((!needsNew || purpose === 'selection') && context.sessionId && JSON.stringify(parseSessionKbIds(context.session?.selectedKbIds)) === JSON.stringify(kbIds)) return { kind: 'unchanged' as const, kbIds }
    pending.value = true
    const create = async () => {
      if (!current()) return null
      const session = await input.create(`materials:${context.sessionId}`, payload)
      if (!session || disposed || !isSessionEpochCurrent(epoch) || input.context().sessionId !== session.id) return null
      return { kind: 'created' as const, session, kbIds: parseSessionKbIds(session.selectedKbIds) }
    }
    try {
      if (needsNew || !context.sessionId) {
        if (purpose === 'selection' && !await input.confirmNewConversation()) return null
        if (!current()) return null
        return await create()
      }
      try {
        const session = await input.update(context.sessionId, kbIds)
        if (!current()) return null
        return { kind: 'updated' as const, session, kbIds: parseSessionKbIds(session.selectedKbIds) }
      } catch (error: any) {
        if (!current()) return null
        if (error?.response?.data?.errorCode === 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION') return await create()
        throw error
      }
    } catch (error) {
      if (!current()) return null
      throw error
    } finally { pending.value = false }
  }
  return { pending: shallowReadonly(pending), select, dispose: () => { disposed = true } }
}
