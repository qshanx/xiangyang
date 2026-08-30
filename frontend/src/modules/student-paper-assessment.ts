import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import {
  confirmStudentPaperAssessment,
  getStudentPaperAssessment,
  reviewStudentPaperAssessmentCandidate,
  selectStudentPaperAssessmentQuestions,
} from '@/api/student'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type PaperAssessmentSuggestion = { suggestionRef: string; sourceLabel: string; type: string; stem: string; options: Array<{ label: string; content: string }> }
export type PaperAssessmentCandidate = { candidateRef: string; text: string; clarity: 'clear' | 'needs_review'; page: number | null; answer: string; suggestions: PaperAssessmentSuggestion[] }
export type PaperAssessmentView = { attemptRef: string; attemptId: number; candidateVersion: number; state: 'ocr_pending' | 'review_required' | 'ocr_failed' | 'confirmed'; recovery: 'pending' | 'processing' | 'failed' | null; candidates: PaperAssessmentCandidate[] }
export type PaperAssessmentState = { status: 'loading' } | { status: 'failed' } | { status: 'loaded'; view: PaperAssessmentView }
export type ReviewedChoice = { candidateRef: string; suggestionRef: string; answer: string }

export type StudentPaperAssessmentResource = {
  state: DeepReadonly<Ref<PaperAssessmentState>>
  refresh(): void
  review(candidate: Pick<PaperAssessmentCandidate, 'candidateRef'>, text: string, answer: string): Promise<void>
  select(choices: ReviewedChoice[]): Promise<void>
  confirm(): Promise<void>
  dispose(): void
}

export function createStudentPaperAssessmentResource(attemptId: number): StudentPaperAssessmentResource {
  const state = ref<PaperAssessmentState>({ status: 'loading' })
  let run = 0
  let controller: AbortController | undefined

  function refresh() {
    const current = ++run
    const epoch = captureSessionEpoch()
    controller?.abort()
    controller = new AbortController()
    state.value = { status: 'loading' }
    void getStudentPaperAssessment(attemptId, controller.signal).then(value => {
      const view = decodeView(value, attemptId)
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'loaded', view }
    }).catch(() => {
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'failed' }
    })
  }

  async function review(candidate: Pick<PaperAssessmentCandidate, 'candidateRef'>, text: string, answer: string) {
    const view = requireView()
    const requestId = requestKey('review')
    await reviewStudentPaperAssessmentCandidate(attemptId, candidate.candidateRef, {
      expectedCandidateVersion: view.candidateVersion, text, answer,
    }, requestId)
    refresh()
  }

  async function select(choices: ReviewedChoice[]) {
    if (choices.length !== 3 || new Set(choices.map(choice => choice.candidateRef)).size !== 3) throw new Error('paper_assessment_selection_invalid')
    requireView()
    await selectStudentPaperAssessmentQuestions(attemptId, choices, requestKey('selection'))
    refresh()
  }

  async function confirm() {
    requireView()
    await confirmStudentPaperAssessment(attemptId, requestKey('confirm'))
    refresh()
  }

  function requireView() {
    if (state.value.status !== 'loaded' || state.value.view.state !== 'review_required' || state.value.view.recovery) throw new Error('paper_assessment_not_reviewable')
    return state.value.view
  }

  function invalidate() {
    run += 1
    controller?.abort()
    controller = undefined
    state.value = { status: 'failed' }
  }

  const unsubscribe = subscribeSessionEpoch(invalidate)
  return { state: readonly(state), refresh, review, select, confirm, dispose: () => { invalidate(); unsubscribe() } }
}

function decodeView(value: unknown, attemptId: number): PaperAssessmentView {
  if (!record(value) || !keys(value, ['view', 'attemptRef', 'unitRef', 'candidateVersion', 'state', 'candidates'], ['recovery'])
    || value.view !== 'paper_assessment' || value.attemptRef !== `paper-assessment:${attemptId}` || !lessonRef(value.unitRef)
    || !positive(value.candidateVersion) || !['ocr_pending', 'review_required', 'ocr_failed', 'confirmed'].includes(value.state as string) || !Array.isArray(value.candidates)) throw new Error('paper_assessment_invalid_view')
  const candidates = value.candidates.map(decodeCandidate)
  if (new Set(candidates.map(candidate => candidate.candidateRef)).size !== candidates.length) throw new Error('paper_assessment_invalid_view')
  const recovery = decodeRecovery(value.recovery)
  return { attemptRef: value.attemptRef, attemptId, candidateVersion: value.candidateVersion, state: value.state as PaperAssessmentView['state'], recovery, candidates }
}

function decodeRecovery(value: unknown): PaperAssessmentView['recovery'] {
  if (value === undefined) return null
  if (!record(value) || !keys(value, ['state'], ['retryAt']) || !['pending', 'processing', 'failed'].includes(value.state as string)
    || !(value.retryAt === undefined || utcInstant(value.retryAt))) throw new Error('paper_assessment_invalid_recovery')
  return value.state as Exclude<PaperAssessmentView['recovery'], null>
}

function decodeCandidate(value: unknown): PaperAssessmentCandidate {
  if (!record(value) || !keys(value, ['candidateRef', 'text', 'clarity', 'suggestions'], ['page', 'options', 'answer']) || !candidateRef(value.candidateRef)
    || !text(value.text) || (value.clarity !== 'clear' && value.clarity !== 'needs_review') || !(value.page === undefined || positive(value.page))
    || !(value.answer === undefined || boundedText(value.answer)) || !Array.isArray(value.suggestions)) throw new Error('paper_assessment_invalid_candidate')
  if (value.options !== undefined && !options(value.options)) throw new Error('paper_assessment_invalid_candidate')
  const suggestions = value.suggestions.map(decodeSuggestion)
  if (new Set(suggestions.map(suggestion => suggestion.suggestionRef)).size !== suggestions.length) throw new Error('paper_assessment_invalid_candidate')
  return { candidateRef: value.candidateRef, text: value.text, clarity: value.clarity, page: typeof value.page === 'number' ? value.page : null, answer: typeof value.answer === 'string' ? value.answer : '', suggestions }
}

function decodeSuggestion(value: unknown): PaperAssessmentSuggestion {
  if (!record(value) || !keys(value, ['suggestionRef', 'sourceLabel', 'type', 'stem', 'options'])) throw new Error('paper_assessment_invalid_suggestion')
  const suggestionRef = value.suggestionRef
  const sourceLabel = value.sourceLabel
  const type = value.type
  const stem = value.stem
  const suggestionOptions = value.options
  if (typeof suggestionRef !== 'string' || !/^paper-question-suggestion:[a-f0-9]{40}$/.test(suggestionRef) || !text(sourceLabel) || !text(type) || !text(stem) || !options(suggestionOptions)) throw new Error('paper_assessment_invalid_suggestion')
  return { suggestionRef, sourceLabel, type, stem, options: suggestionOptions.map(option => ({ label: option.label, content: option.content })) }
}

function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function keys(value: Record<string, unknown>, required: string[], optional: string[] = []) { const actual = Object.keys(value); return required.every(key => actual.includes(key)) && actual.every(key => required.includes(key) || optional.includes(key)) }
function text(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 && Array.from(value).length <= 4000 }
function boundedText(value: unknown): value is string { return text(value) }
function string(value: unknown): string { return typeof value === 'string' ? value : '' }
function positive(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function lessonRef(value: unknown): value is string { return typeof value === 'string' && /^lesson:[1-9]\d*$/.test(value) }
function candidateRef(value: unknown): value is string { return typeof value === 'string' && /^ocr-candidate:[1-9]\d*$/.test(value) }
function options(value: unknown): value is Array<{ label: string; content: string }> { return Array.isArray(value) && value.length >= 2 && value.length <= 8 && value.every(option => record(option) && keys(option, ['label', 'content']) && typeof option.label === 'string' && option.label.trim().length > 0 && option.label.length <= 10 && text(option.content)) }
function utcInstant(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && !Number.isNaN(Date.parse(value)) }
function requestKey(action: string) { return globalThis.crypto?.randomUUID?.() || `paper-${action}-${Date.now()}-${Math.random().toString(36).slice(2)}` }
