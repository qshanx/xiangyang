import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type ParentGuardianRelation = {
  displayName: string
  relationshipLabel?: 'father' | 'mother' | 'guardian' | 'other'
}

export type ParentGuardianRelationManagement =
  | { mode: 'shared_self' }
  | { mode: 'guardian_binding'; relations: ParentGuardianRelation[] }

export type ParentGuardianRelationState =
  | { status: 'loading' }
  | { status: 'loaded'; management: ParentGuardianRelationManagement }
  | { status: 'failed' }

const keys = (value: object) => Object.keys(value).sort().join(',')
const isRelationRef = (value: unknown): value is string => typeof value === 'string' && /^guardian-relation:[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value.slice(18)))
const isLabel = (value: unknown): value is ParentGuardianRelation['relationshipLabel'] => value === 'father' || value === 'mother' || value === 'guardian' || value === 'other'

/** Drops audit refs and exposes only the display-safe relationship summary. */
export function decodeParentGuardianRelationManagement(value: unknown): ParentGuardianRelationManagement | null {
  const body = (value as { data?: unknown } | null)?.data ?? value
  if (!body || typeof body !== 'object') return null
  const management = body as Record<string, unknown>
  if (management.mode === 'shared_self' && keys(management) === 'auditRef,mode' && typeof management.auditRef === 'string' && management.auditRef.trim()) return { mode: 'shared_self' }
  if (management.mode !== 'guardian_binding' || keys(management) !== 'auditRef,mode,relations' || typeof management.auditRef !== 'string' || !management.auditRef.trim() || !Array.isArray(management.relations)) return null
  const relations: ParentGuardianRelation[] = []
  for (const item of management.relations) {
    if (!item || typeof item !== 'object') return null
    const relation = item as Record<string, unknown>
    const hasLabel = Object.prototype.hasOwnProperty.call(relation, 'relationshipLabel')
    const relationshipLabel = isLabel(relation.relationshipLabel) ? relation.relationshipLabel : undefined
    if (keys(relation) !== (hasLabel ? 'displayName,relationRef,relationshipLabel' : 'displayName,relationRef') || !isRelationRef(relation.relationRef) || typeof relation.displayName !== 'string' || !relation.displayName.trim() || (hasLabel && !relationshipLabel)) return null
    relations.push({ displayName: relation.displayName, ...(hasLabel ? { relationshipLabel } : {}) })
  }
  return { mode: 'guardian_binding', relations }
}

export function createParentGuardianRelationResource(load: (signal: AbortSignal) => Promise<unknown>) {
  const state = ref<ParentGuardianRelationState>({ status: 'loading' })
  let controller: AbortController | undefined
  let run = 0
  const clear = () => {
    ++run
    controller?.abort()
    state.value = { status: 'failed' }
  }
  const refresh = () => {
    controller?.abort()
    const current = ++run
    const epoch = captureSessionEpoch()
    controller = new AbortController()
    state.value = { status: 'loading' }
    void load(controller.signal).then(value => {
      const management = decodeParentGuardianRelationManagement(value)
      if (current !== run || controller?.signal.aborted || !isSessionEpochCurrent(epoch)) return
      state.value = management ? { status: 'loaded', management } : { status: 'failed' }
    }).catch(() => {
      if (current === run && !controller?.signal.aborted && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' }
    })
  }
  const unsubscribe = subscribeSessionEpoch(clear)
  return {
    state: readonly(state) as DeepReadonly<Ref<ParentGuardianRelationState>>,
    refresh,
    dispose: () => { ++run; controller?.abort(); unsubscribe() },
  }
}
