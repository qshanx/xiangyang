import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'
import {
  confirmTeacherPaperAssessment,
  getTeacherPaperAssessment,
  reviewTeacherPaperCandidate,
  selectTeacherPaperQuestions,
} from '@/api/teacher-paper-assessment'

export type TeacherPaperSuggestion = { suggestionRef: string; sourceLabel: string; stem: string }
export type TeacherPaperCandidate = { candidateRef: string; text: string; answer: string; suggestions: TeacherPaperSuggestion[] }
export type TeacherPaperView = { candidateVersion: number; state: 'ocr_pending' | 'review_required' | 'ocr_failed' | 'confirmed'; candidates: TeacherPaperCandidate[] }
export type TeacherPaperState = { status: 'loading' } | { status: 'failed' } | { status: 'loaded'; view: TeacherPaperView }

export function createTeacherPaperAssessmentResource(attemptId: number) {
  const state = ref<TeacherPaperState>({ status: 'loading' })
  let generation = 0
  let controller: AbortController | undefined
  const refresh = () => {
    const current = ++generation
    const epoch = captureSessionEpoch()
    controller?.abort()
    controller = new AbortController()
    state.value = { status: 'loading' }
    void getTeacherPaperAssessment(attemptId, controller.signal).then(value => {
      if (current !== generation || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'loaded', view: decode(value, attemptId) }
    }).catch(() => { if (current === generation && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' } })
  }
  const view = () => {
    if (state.value.status !== 'loaded' || state.value.view.state !== 'review_required') throw new Error('teacher_paper_not_reviewable')
    return state.value.view
  }
  const review = async (candidateRef: string, text: string, answer: string) => {
    const current = view()
    await reviewTeacherPaperCandidate(attemptId, candidateRef, { expectedCandidateVersion: current.candidateVersion, text, answer }, key('review'))
    refresh()
  }
  const select = async (choices: Array<{ candidateRef: string; suggestionRef: string; answer: string }>) => {
    if (choices.length !== 3 || new Set(choices.map(item => item.candidateRef)).size !== 3) throw new Error('teacher_paper_selection_invalid')
    view()
    await selectTeacherPaperQuestions(attemptId, choices, key('selection'))
    refresh()
  }
  const confirm = async () => { view(); await confirmTeacherPaperAssessment(attemptId, key('confirm')); refresh() }
  const clear = () => { generation += 1; controller?.abort(); controller = undefined; state.value = { status: 'failed' } }
  const unsubscribe = subscribeSessionEpoch(clear)
  return { state: readonly(state) as DeepReadonly<Ref<TeacherPaperState>>, refresh, review, select, confirm, dispose: () => { clear(); unsubscribe() } }
}

function decode(value: unknown, attemptId: number): TeacherPaperView {
  if (!record(value) || value.view !== 'paper_assessment' || value.attemptRef !== `paper-assessment:${attemptId}`
    || !positive(value.candidateVersion) || !['ocr_pending', 'review_required', 'ocr_failed', 'confirmed'].includes(String(value.state)) || !Array.isArray(value.candidates)) throw new Error('teacher_paper_invalid_view')
  const candidates = value.candidates.map(candidate => {
    if (!record(candidate) || !/^ocr-candidate:[1-9]\d*$/.test(String(candidate.candidateRef)) || !text(candidate.text)
      || !(candidate.answer === undefined || text(candidate.answer)) || !Array.isArray(candidate.suggestions)) throw new Error('teacher_paper_invalid_candidate')
    const suggestions = candidate.suggestions.map(item => {
      if (!record(item) || !/^paper-question-suggestion:[a-f0-9]{40}$/.test(String(item.suggestionRef)) || !text(item.sourceLabel) || !text(item.stem)) throw new Error('teacher_paper_invalid_suggestion')
      return { suggestionRef: String(item.suggestionRef), sourceLabel: item.sourceLabel, stem: item.stem }
    })
    return { candidateRef: String(candidate.candidateRef), text: candidate.text, answer: typeof candidate.answer === 'string' ? candidate.answer : '', suggestions }
  })
  if (new Set(candidates.map(item => item.candidateRef)).size !== candidates.length) throw new Error('teacher_paper_duplicate_candidate')
  return { candidateVersion: value.candidateVersion, state: value.state as TeacherPaperView['state'], candidates }
}
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function positive(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function text(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 && Array.from(value).length <= 4000 }
function key(action: string) { return globalThis.crypto?.randomUUID?.() || `teacher-paper-${action}-${Date.now()}` }
