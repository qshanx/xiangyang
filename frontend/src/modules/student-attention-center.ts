import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session'

export type AttentionTab = 'requires_response' | 'unread' | 'resolved'
export type AttentionItem = { source: 'family_agreement' | 'collaboration_reminder' | 'periodic_summary' | 'parent_support'; itemRef: string; occurredAt: string; status: AttentionTab; title: string }
export type AttentionPage = { items: AttentionItem[]; nextCursor: string | null; count: number; partial: boolean }
export type AttentionCenter = { sources: Record<'familyAgreements' | 'collaboration' | 'periodicReports' | 'parentSupport', AttentionPage> }
export type AttentionState = { status: 'loading' } | { status: 'failed' } | { status: 'loaded'; data: AttentionCenter }

export type AttentionSource = 'family_agreements' | 'collaboration' | 'periodic_reports' | 'parent_support'
export function createStudentAttentionCenterResource(api: (input: { tab: AttentionTab; source?: AttentionSource; cursor?: string; limit?: number }, signal: AbortSignal) => Promise<unknown>) {
  const state = ref<AttentionState>({ status: 'loading' })
  let run = 0
  let controller: AbortController | undefined
  function refresh(tab: AttentionTab) {
    controller?.abort(); controller = new AbortController()
    const current = ++run; const epoch = captureSessionEpoch(); state.value = { status: 'loading' }
    void api({ tab }, controller.signal).then(raw => {
      const data = decode(raw)
      if (current === run && isSessionEpochCurrent(epoch)) state.value = { status: 'loaded', data }
    }).catch(() => { if (current === run && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' } })
  }
  function loadMore(tab: AttentionTab, source: AttentionSource, cursor: string) {
    if (state.value.status !== 'loaded') return
    controller?.abort(); controller = new AbortController()
    const current = ++run; const epoch = captureSessionEpoch(); const prior = state.value.data
    void api({ tab, source, cursor, limit: 20 }, controller.signal).then(raw => {
      const next = decode(raw)
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      const key = ({ family_agreements: 'familyAgreements', collaboration: 'collaboration', periodic_reports: 'periodicReports', parent_support: 'parentSupport' } as const)[source]
      state.value = { status: 'loaded', data: { sources: { ...prior.sources, [key]: { ...next.sources[key], items: [...prior.sources[key].items, ...next.sources[key].items] } } } }
    }).catch(() => { if (current === run && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' } })
  }
  function dispose() { controller?.abort(); run += 1; unsubscribe() }
  const unsubscribe = subscribeSessionEpoch(() => { controller?.abort(); run += 1; state.value = { status: 'failed' } })
  return { state: readonly(state) as DeepReadonly<Ref<AttentionState>>, refresh, loadMore, dispose }
}

function decode(value: unknown): AttentionCenter {
  if (!record(value) || !exact(value, ['accessAuditRef', 'learnerRef', 'scope', 'sources', 'tab', 'view']) || value.view !== 'learner_attention_center' || value.scope !== 'learner_full' || !record(value.sources)) throw new Error('attention_center_invalid')
  const keys = ['familyAgreements', 'collaboration', 'periodicReports', 'parentSupport'] as const
  const sources = value.sources
  if (!exact(sources, [...keys])) throw new Error('attention_center_sources_invalid')
  return { sources: Object.fromEntries(keys.map(key => [key, page(sources[key])])) as AttentionCenter['sources'] }
}
function page(value: unknown): AttentionPage {
  if (!record(value) || !exact(value, ['count', 'items', 'nextCursor', 'partial']) || !Array.isArray(value.items) || typeof value.count !== 'number' || !Number.isSafeInteger(value.count) || value.count < 0 || typeof value.partial !== 'boolean' || !(value.nextCursor === null || typeof value.nextCursor === 'string')) throw new Error('attention_page_invalid')
  return { items: value.items.map(decodeItem), count: value.count as number, partial: value.partial, nextCursor: value.nextCursor }
}
function decodeItem(value: unknown): AttentionItem {
  if (!record(value) || !exact(value, ['itemRef', 'occurredAt', 'source', 'status', 'title']) || !['family_agreement', 'collaboration_reminder', 'periodic_summary', 'parent_support'].includes(value.source as string) || !['requires_response', 'unread', 'resolved'].includes(value.status as string) || typeof value.itemRef !== 'string' || typeof value.title !== 'string' || !utc(value.occurredAt)) throw new Error('attention_item_invalid')
  return value as AttentionItem
}
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function exact(value: Record<string, unknown>, keys: string[]) { const actual = Object.keys(value).sort(); return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index]) }
function utc(value: unknown) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value }
