import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session'

const phases = ['awaiting_grant', 'grant_issued', 'asset_bound', 'attempt_linked', 'abandon_pending', 'abandoned', 'expiry_pending', 'expired'] as const
const childStates = ['created', 'recognizing', 'recognition_failed', 'review_required', 'grading', 'ready_to_confirm', 'publishing', 'confirmed', 'abandoned', 'expired'] as const
const nextActions = ['wait', 'retry', 'review', 'confirm', 'completed'] as const
type Phase = typeof phases[number]
export type WholePaperBatchItem = { itemRef: string; learnerRef: string; phase: Phase; uploaded: boolean; child?: { attemptRef: string; state: typeof childStates[number]; nextAction: typeof nextActions[number] } }
export type WholePaperBatch = { batchRef: string; stateVersion: number; total: number; phaseCounts: Record<Phase, number>; items: readonly WholePaperBatchItem[]; expired: boolean }
export type WholePaperBatchState =
  | { status: 'ready' }
  | { status: 'working' }
  | { status: 'loaded'; batch: WholePaperBatch }
  | { status: 'failed'; message: string }

export function createTeacherWholePaperBatchResource(api: {
  create(input: { classRef: string; bindingRef: string; courseRef: string; learnerRefs: string[] }, key: string): Promise<unknown>
  read(batchRef: string, signal?: AbortSignal): Promise<unknown>
  upload(batchRef: string, itemRef: string, file: File, key: string): Promise<unknown>
}) {
  const state = ref<WholePaperBatchState>({ status: 'ready' })
  let run = 0
  let controller: AbortController | undefined
  const reset = () => { run += 1; controller?.abort(); state.value = { status: 'ready' } }
  const unsubscribe = subscribeSessionEpoch(reset)
  const key = () => globalThis.crypto?.randomUUID?.() || `whole-paper-${Date.now()}-${run}`
  const settle = (current: number, epoch: number, value: unknown) => {
    const batch = decode(value)
    if (current === run && isSessionEpochCurrent(epoch)) state.value = { status: 'loaded', batch }
  }
  const fail = (current: number, epoch: number, message: string) => { if (current === run && isSessionEpochCurrent(epoch)) state.value = { status: 'failed', message } }

  function create(input: { classRef: string; bindingRef: string; courseRef: string; learnerRefs: string[] }) {
    const current = ++run; const epoch = captureSessionEpoch(); state.value = { status: 'working' }
    void api.create(input, key()).then(value => settle(current, epoch, value)).catch(() => fail(current, epoch, '创建批次暂时不可用，请检查授权范围后重试。'))
  }
  function refresh(batchRef: string) {
    controller?.abort(); const current = ++run; const epoch = captureSessionEpoch(); const next = new AbortController(); controller = next; state.value = { status: 'working' }
    void api.read(batchRef, next.signal).then(value => { if (!next.signal.aborted) settle(current, epoch, value) }).catch(() => { if (!next.signal.aborted) fail(current, epoch, '批次进度暂时无法读取。') })
  }
  function upload(batchRef: string, itemRef: string, file: File) {
    if (!paper(file)) { state.value = { status: 'failed', message: '请选择不超过 10MB 的 PDF、JPEG、PNG 或 WebP 文件。' }; return }
    const current = ++run; const epoch = captureSessionEpoch(); state.value = { status: 'working' }
    void api.upload(batchRef, itemRef, file, key()).then(value => settle(current, epoch, value)).catch(() => fail(current, epoch, '上传试卷暂时不可用，请稍后重试。'))
  }
  return { state: readonly(state) as DeepReadonly<Ref<WholePaperBatchState>>, create, refresh, upload, reset, dispose: () => { reset(); unsubscribe() } }
}

function decode(value: unknown): WholePaperBatch {
  if (!record(value) || !exact(value, ['batchRef', 'expired', 'items', 'phaseCounts', 'stateVersion', 'total'])
    || !/^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value.batchRef))
    || !positive(value.stateVersion) || !count(value.total) || typeof value.expired !== 'boolean' || !record(value.phaseCounts) || !Array.isArray(value.items)
    || value.items.length !== value.total || !value.items.every(candidate => { try { decodeItem(candidate); return true } catch { return false } }) || !phaseCounts(value.phaseCounts, value.total)) throw new Error('teacher_whole_paper_batch_invalid')
  return { batchRef: value.batchRef as string, stateVersion: value.stateVersion as number, total: value.total as number, phaseCounts: value.phaseCounts as Record<Phase, number>, items: value.items.map(decodeItem), expired: value.expired }
}
function decodeItem(value: unknown): WholePaperBatchItem {
  if (!record(value) || !exact(value, value.child === undefined ? ['itemRef', 'learnerRef', 'phase', 'uploaded'] : ['itemRef', 'learnerRef', 'phase', 'uploaded', 'child'])
    || !/^paper-assessment-batch-item:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value.itemRef))
    || !/^student:[1-9]\d*$/.test(String(value.learnerRef)) || !phases.includes(value.phase as Phase) || typeof value.uploaded !== 'boolean') throw new Error('teacher_whole_paper_batch_invalid')
  return { itemRef: value.itemRef as string, learnerRef: value.learnerRef as string, phase: value.phase as Phase, uploaded: value.uploaded, ...(value.child ? { child: decodeChild(value.child) } : {}) }
}
function decodeChild(value: unknown): NonNullable<WholePaperBatchItem['child']> {
  if (!record(value) || !exact(value, ['attemptRef', 'state', 'nextAction']) || !/^reviewed-whole-paper:[0-9a-f-]{36}$/i.test(String(value.attemptRef)) || !childStates.includes(value.state as never) || !nextActions.includes(value.nextAction as never)) throw new Error('teacher_whole_paper_batch_invalid')
  return { attemptRef: value.attemptRef as string, state: value.state as never, nextAction: value.nextAction as never }
}
function phaseCounts(value: Record<string, unknown>, total: number): value is Record<Phase, number> { return exact(value, [...phases]) && phases.every(phase => count(value[phase])) && phases.reduce((sum, phase) => sum + Number(value[phase]), 0) === total }
function paper(file: File) { return file.size > 0 && file.size <= 10 * 1024 * 1024 && ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type) }
function count(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function positive(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function exact(value: Record<string, unknown>, keys: string[]) { const actual = Object.keys(value).sort(); const expected = [...keys].sort(); return actual.length === expected.length && actual.every((key, index) => key === expected[index]) }
