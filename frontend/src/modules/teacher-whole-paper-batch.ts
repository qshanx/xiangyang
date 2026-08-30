import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session'

export type WholePaperBatchItem = { itemRef: string; learnerRef: string; phase: string; uploaded: boolean }
export type WholePaperBatch = { batchRef: string; stateVersion: number; total: number; phaseCounts: Record<string, number>; items: readonly WholePaperBatchItem[]; expired: boolean }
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
    || value.items.length !== value.total || !value.items.every(item)) throw new Error('teacher_whole_paper_batch_invalid')
  return { batchRef: value.batchRef as string, stateVersion: value.stateVersion as number, total: value.total as number, phaseCounts: value.phaseCounts as Record<string, number>, items: value.items as WholePaperBatchItem[], expired: value.expired }
}
function item(value: unknown): value is WholePaperBatchItem { return record(value) && exact(value, ['itemRef', 'learnerRef', 'phase', 'uploaded']) && /^paper-assessment-batch-item:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value.itemRef)) && /^student:[1-9]\d*$/.test(String(value.learnerRef)) && typeof value.phase === 'string' && typeof value.uploaded === 'boolean' }
function paper(file: File) { return file.size > 0 && file.size <= 10 * 1024 * 1024 && ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type) }
function count(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function positive(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function exact(value: Record<string, unknown>, keys: string[]) { const actual = Object.keys(value).sort(); const expected = [...keys].sort(); return actual.length === expected.length && actual.every((key, index) => key === expected[index]) }
