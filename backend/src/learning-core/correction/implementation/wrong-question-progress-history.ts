/** Private, text-free history stored with the coach's existing optimistic update.
 * A page navigation is not learning evidence. Old states start coverage now,
 * never at their upload date. This does not change student progression rules.
 */
export type ProgressStage = 'not_started' | 'guide' | 'explain' | 'practice' | 'review' | 'complete' | 'unknown'
export type PracticeResult = 'passed' | 'needs_review' | 'unverified'
export type PracticeBasis = 'variant_passed' | 'variant_failed' | 'dialogue_passed' | 'dialogue_needs_review'
export type ProgressEvent = { at: string; stage: ProgressStage; activity: boolean; completed: boolean; practicePassed: boolean; practiceResult?: PracticeResult; practiceBasis?: PracticeBasis }
export type ProgressHistory = { version: 1; since: string; events: ProgressEvent[] }

const object = (value: any): any => value && typeof value === 'object' && !Array.isArray(value) ? value : {}
const userCount = (state: any) => Array.isArray(state.messages) ? state.messages.filter((m: any) => m.role === 'user').length : 0
const responseCount = (state: any) => (state.dialoguePractice?.rounds || []).reduce((n: number, r: any) => n + (r.responses?.length || 0), 0)

export function progressHistory(value: any): ProgressHistory | null {
  const history = object(value).reportProgress
  const stages = ['not_started', 'guide', 'explain', 'practice', 'review', 'complete', 'unknown']
  if (!history || history.version !== 1 || !Number.isFinite(Date.parse(history.since)) || !Array.isArray(history.events) || !history.events.length) return null
  let previous = Date.parse(history.since)
  for (const e of history.events) {
    const time = Date.parse(e.at)
    if (!Number.isFinite(time) || time < previous || !stages.includes(e.stage) || typeof e.activity !== 'boolean' || typeof e.completed !== 'boolean' || typeof e.practicePassed !== 'boolean') return null
    if (e.practiceResult !== undefined && !['passed', 'needs_review', 'unverified'].includes(e.practiceResult)) return null
    if (e.practiceBasis !== undefined && !['variant_passed', 'variant_failed', 'dialogue_passed', 'dialogue_needs_review'].includes(e.practiceBasis)) return null
    previous = time
  }
  return history
}

export function observedProgress(value: any, passed?: boolean): Omit<ProgressEvent, 'at' | 'activity'> {
  const state = object(value)
  const history = progressHistory(state)
  const last = history?.events.at(-1)
  const practicePassed = passed ?? (state.dialoguePractice
    ? state.dialoguePractice.endReason === 'passed'
    : last?.practicePassed === true)
  // A finished flow stays finished when a learner opens it again for review.
  const completed = last?.completed === true || (practicePassed && typeof state.reflection === 'string' && !!state.reflection.trim())
  const stage: ProgressStage = completed ? 'complete' : practicePassed ? 'review'
    : state.dialoguePractice?.rounds?.length || passed === false ? 'practice'
    : (state.evaluations || []).some((e: any) => e.phaseBefore === 'explain' && e.verdict !== 'manual') ? 'explain'
    : state.learningMap?.content || userCount(state) ? 'guide' : 'not_started'
  return { stage, completed, practicePassed }
}

export function withProgressHistory(previousValue: any, nextValue: any, options: { created?: boolean; passed?: boolean; now?: Date } = {}) {
  const previous = object(previousValue), next = object(nextValue)
  const at = (options.now || new Date()).toISOString()
  const existing = progressHistory(previous)
  const observed = observedProgress({ ...next, reportProgress: existing || undefined }, options.passed)
  // Keep the latest assessed result across navigation/reflection. Merely opening
  // a practice (or an old false flag) cannot establish failure or mastery.
  const last = existing?.events.at(-1)
  const dialogueAssessed = responseCount(next) > responseCount(previous)
  const practiceResult: PracticeResult = options.passed !== undefined ? (options.passed ? 'passed' : 'needs_review')
    : dialogueAssessed && next.dialoguePractice?.endReason === 'passed' ? 'passed'
    : dialogueAssessed && next.dialoguePractice?.endReason === 'needs_review' ? 'needs_review'
    : last?.practiceResult ?? (last?.practicePassed ? 'passed' : 'unverified')
  const practiceBasis: PracticeBasis | undefined = options.passed !== undefined ? (options.passed ? 'variant_passed' : 'variant_failed')
    : dialogueAssessed && next.dialoguePractice?.endReason === 'passed' ? 'dialogue_passed'
    : dialogueAssessed && next.dialoguePractice?.endReason === 'needs_review' ? 'dialogue_needs_review'
    : last?.practiceBasis
  const activity = !options.created && (options.passed !== undefined
    || userCount(next) > userCount(previous)
    || responseCount(next) > responseCount(previous)
    || next.learningMap?.content !== previous.learningMap?.content
    || next.reflection !== previous.reflection
    || (next.evaluations?.length || 0) > (previous.evaluations?.length || 0)
    || (next.dialoguePractice?.rounds?.length || 0) > (previous.dialoguePractice?.rounds?.length || 0))
  const history: ProgressHistory = existing
    ? { ...existing, events: [...existing.events] }
    : { version: 1, since: at, events: [{ at, ...observedProgress(previous), activity: false }] }
  if (options.created) history.events = [{ at, stage: 'not_started', completed: false, practicePassed: false, practiceResult: 'unverified', activity: false }]
  else if (activity) history.events.push({ at, ...observed, practiceResult, ...(practiceBasis ? { practiceBasis } : {}), activity: true })
  return { ...next, reportProgress: history }
}
