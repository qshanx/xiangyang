import type { BatchView, CandidateView, EditableCard, Region } from './photo-study'

export type CandidateIntent = { id: string; patch: { regions?: Region[]; selected?: boolean; card?: EditableCard | null } }

export function createPhotoSaveQueue(
  save: (batchId: string, candidate: CandidateView, patch: CandidateIntent['patch']) => Promise<BatchView>,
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
        const next = await save(acknowledged.id, candidate, intent.patch)
        if (run !== generation) return
        acknowledged = next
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
    load(view: BatchView) { generation++; acknowledged = view; pending.splice(0); saving = false; error = ''; onError(''); publish(); onState() },
    enqueue(id: string, patch: CandidateIntent['patch']) { if (!acknowledged) return; pending.push({ id, patch }); publish(); void drain() },
    retry() { error = ''; onError(''); void drain() },
    discard() { generation++; acknowledged = null; pending.splice(0); saving = false; error = ''; onError(''); onView(null); onState() },
  }
}
