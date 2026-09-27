import type { BatchView, CandidateView, EditableCard, Region } from './photo-study'

export type CandidateIntent = {
  id: string
  patch: { regions?: Region[]; selected?: boolean; card?: EditableCard | null }
  requestId: string
  expectedRevision: number
}

export function createPhotoSaveQueue(
  save: (batchId: string, candidate: CandidateView, intent: CandidateIntent) => Promise<BatchView>,
  onView: (view: BatchView | null) => void,
  onError: (message: string) => void,
  onState: () => void = () => {},
) {
  let acknowledged: BatchView | null = null
  let saving = false
  let error = ''
  let generation = 0
  const pending: CandidateIntent[] = []
  const publish = () => {
    if (!acknowledged) { onView(null); return }
    onView(pending.reduce((view, intent) => {
      const next = structuredClone(view)
      const candidate = next.candidates.find(item => item.id === intent.id)
      if (candidate) Object.assign(candidate, intent.patch)
      return next
    }, acknowledged))
  }
  const load = (view: BatchView) => { generation++; acknowledged = view; pending.splice(0); saving = false; error = ''; onError(''); publish(); onState() }
  async function drain() {
    if (saving || !acknowledged || error) return
    saving = true
    onState()
    const run = generation
    while (pending.length && !error && run === generation) {
      const intent = pending[0]
      const candidate = acknowledged.candidates.find(item => item.id === intent.id)
      if (!candidate) { error = '题目已经变化，请查看服务端最新版本。'; onError(error); break }
      try {
        const next = await save(acknowledged.id, { ...candidate, revision: intent.expectedRevision }, intent)
        if (run !== generation) return
        if (next.revision >= acknowledged.revision) acknowledged = next
        pending.shift()
        publish()
      } catch (cause) {
        if (run !== generation) return
        error = cause instanceof Error ? cause.message : String(cause)
        onError(error)
      }
    }
    if (run === generation) { saving = false; onState() }
  }
  return {
    pending,
    get saving() { return saving },
    get error() { return error },
    get hasUnsaved() { return saving || !!pending.length || !!error },
    /** Replaces local work only after an explicit discard, batch change, or first load. */
    load,
    /** A same-batch server response must not erase queued edits or invalidate its retry identity. */
    reconcile(view: BatchView) {
      if (!acknowledged || acknowledged.id !== view.id) { load(view); return }
      if (view.revision >= acknowledged.revision) acknowledged = view
      publish()
      onState()
    },
    enqueue(id: string, patch: CandidateIntent['patch']) {
      const candidate = acknowledged?.candidates.find(item => item.id === id)
      if (!candidate) return
      const previous = [...pending].reverse().find(intent => intent.id === id)
      // Each earlier edit advances this candidate once, including a commit whose response was lost.
      const expectedRevision = previous ? previous.expectedRevision + 1 : candidate.revision
      pending.push({ id, patch: JSON.parse(JSON.stringify(patch)), requestId: crypto.randomUUID(), expectedRevision })
      publish()
      void drain()
    },
    retry() { error = ''; onError(''); void drain() },
    discard() { generation++; acknowledged = null; pending.splice(0); saving = false; error = ''; onError(''); onView(null); onState() },
  }
}
