import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type PaperAssessmentCandidate = { text: string; clarity: 'clear' | 'needs_review'; page: number | null }
export type PaperAssessmentPreparation = {
  attemptRef: string
  ocr: { status: 'completed' | 'failed'; candidates: readonly PaperAssessmentCandidate[] }
}

export type StudentPaperAssessmentUploadState =
  | { status: 'ready' }
  | { status: 'uploading' }
  | { status: 'failed'; message: string }
  | { status: 'prepared'; preparation: PaperAssessmentPreparation }

export type StudentPaperAssessmentUploadResource = {
  state: DeepReadonly<Ref<StudentPaperAssessmentUploadState>>
  upload(file: File): void
  reset(): void
  dispose(): void
}

export function createStudentPaperAssessmentUploadResource(
  lessonId: number,
  upload: (lessonId: number, file: File, requestId: string) => Promise<unknown>,
): StudentPaperAssessmentUploadResource {
  const state = ref<StudentPaperAssessmentUploadState>({ status: 'ready' })
  let run = 0

  function start(file: File) {
    if (!isPaperFile(file)) {
      state.value = { status: 'failed', message: '请选择不超过 10MB 的 PDF、JPEG、PNG 或 WebP 文件。' }
      return
    }
    const current = ++run
    const epoch = captureSessionEpoch()
    const requestId = globalThis.crypto?.randomUUID?.() || `paper-assessment-${Date.now()}-${current}`
    state.value = { status: 'uploading' }
    void upload(lessonId, file, requestId).then(value => {
      const preparation = decodePreparation(value)
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = preparation.ocr.status === 'completed'
        ? { status: 'prepared', preparation }
        : { status: 'failed', message: '识别未完成，请重新上传清晰的试卷。' }
    }).catch(() => {
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'failed', message: '上传或识别暂时不可用，请稍后重试。' }
    })
  }

  function invalidate() {
    run += 1
    state.value = { status: 'ready' }
  }

  const unsubscribe = subscribeSessionEpoch(invalidate)
  return { state: readonly(state), upload: start, reset: invalidate, dispose: unsubscribe }
}

function decodePreparation(value: unknown): PaperAssessmentPreparation {
  if (!isRecord(value) || !exactKeys(value, ['attemptRef', 'authorizationScope', 'learnerRef', 'ocr', 'source', 'unitRef'])
    || !/^paper-assessment:[1-9]\d*$/.test(string(value.attemptRef)) || !/^student:[1-9]\d*$/.test(string(value.learnerRef))
    || !/^lesson:[1-9]\d*$/.test(string(value.unitRef)) || value.source !== 'student_self_upload' || value.authorizationScope !== 'self'
    || !isRecord(value.ocr) || !exactKeys(value.ocr, ['candidates', 'confirmationRequired', 'status'])
    || value.ocr.confirmationRequired !== true || (value.ocr.status !== 'completed' && value.ocr.status !== 'failed') || !Array.isArray(value.ocr.candidates)) {
    throw new Error('paper_assessment_invalid_preparation')
  }
  const candidates = value.ocr.candidates.map(decodeCandidate)
  if (value.ocr.status === 'failed' && candidates.length > 0) throw new Error('paper_assessment_invalid_failed_candidates')
  return { attemptRef: string(value.attemptRef), ocr: { status: value.ocr.status, candidates } }
}

function decodeCandidate(value: unknown): PaperAssessmentCandidate {
  if (!isRecord(value) || !onlyKeys(value, ['candidateRef', 'clarity', 'page', 'text'])
    || !hasKeys(value, ['candidateRef', 'clarity', 'text']) || !/^ocr-candidate:[1-9]\d*$/.test(string(value.candidateRef))
    || typeof value.text !== 'string' || value.text.trim().length === 0 || value.text.length > 4000
    || (value.clarity !== 'clear' && value.clarity !== 'needs_review')
    || !(value.page === undefined || (typeof value.page === 'number' && Number.isSafeInteger(value.page) && value.page > 0))
    || !(value.confidence === undefined || (typeof value.confidence === 'number' && value.confidence >= 0 && value.confidence <= 1))) {
    throw new Error('paper_assessment_invalid_candidate')
  }
  return { text: value.text, clarity: value.clarity, page: typeof value.page === 'number' ? value.page : null }
}

function isPaperFile(file: File) {
  return file.size > 0 && file.size <= 10 * 1024 * 1024 && ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)
}

function string(value: unknown): string { return typeof value === 'string' ? value : '' }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function exactKeys(value: Record<string, unknown>, keys: string[]) { return hasKeys(value, keys) && Object.keys(value).length === keys.length }
function hasKeys(value: Record<string, unknown>, keys: string[]) { return keys.every(key => Object.prototype.hasOwnProperty.call(value, key)) }
function onlyKeys(value: Record<string, unknown>, keys: string[]) { return Object.keys(value).every(key => keys.includes(key)) }
