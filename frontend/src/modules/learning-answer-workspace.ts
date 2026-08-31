export type LearningAnswerWorkspaceKind = 'micro_assessment' | 'correction' | 'variant_practice' | 'spaced_retest'
export type TargetedPracticeWorkspaceKind = 'targeted_practice'
export type LearningAnswerWorkspaceLocator =
  | { workspaceKind: LearningAnswerWorkspaceKind; ownerRef: string }
  | { workspaceKind: TargetedPracticeWorkspaceKind; ownerRef: string }

export type LearningAnswerWorkspace = {
  locator: { workspaceKind: LearningAnswerWorkspaceKind; ownerRef: string }
  workspaceKind: LearningAnswerWorkspaceKind
  ownerVersion: number
  questions: ReadonlyArray<
    | { ordinal: number; inputKind: 'single_choice' | 'boolean'; prompt: string; options: ReadonlyArray<{ optionRef: string; label: string; content: string }> }
    | { ordinal: number; inputKind: 'multiple_choice'; prompt: string; options: ReadonlyArray<{ optionRef: string; label: string; content: string }>; minSelections: number; maxSelections: number }
    | { ordinal: number; inputKind: 'fill_blank'; prompt: string; blanks: ReadonlyArray<{ blankRef: string; label: string; maxLength: number }> }
  >
}

export type TargetedPracticeWorkspace = {
  locator: { workspaceKind: TargetedPracticeWorkspaceKind; ownerRef: string }
  selectionRef: string
  sourceRevision: string
  stage: 'first_five' | 'awaiting_recheck' | 'last_three' | 'completion_recovery' | 'completed'
  questions: ReadonlyArray<{ questionRef: string; type: string; stem: string; options: ReadonlyArray<{ label: string; content: string }> }>
}

export type LearningAnswerWorkspaceAnswer =
  | { ordinal: number; inputKind: 'single_choice' | 'boolean'; optionRef: string }
  | { ordinal: number; inputKind: 'multiple_choice'; optionRefs: string[] }
  | { ordinal: number; inputKind: 'fill_blank'; values: Array<{ blankRef: string; value: string }> }

export type LearningRoundAssessmentFeedback = {
  total: number
  correct: number
  score: number
  nextAction: 'reteach' | 'correction' | 'explain_reasoning'
}

export const LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH = 2000

/** Route params are navigation input only; each workspace accepts only its own canonical owner identity. */
export function decodeLearningAnswerWorkspaceLocator(value: unknown): LearningAnswerWorkspaceLocator | null {
  const locator = record(value)
  if (!locator || !exact(locator, ['workspaceKind', 'ownerRef'])) return null
  if (locator.workspaceKind === 'targeted_practice' && ref(locator.ownerRef, 'daily-task')) {
    return { workspaceKind: locator.workspaceKind, ownerRef: locator.ownerRef }
  }
  if (!isWorkspaceKind(locator.workspaceKind) || !ref(locator.ownerRef, 'learning-round')) return null
  return { workspaceKind: locator.workspaceKind, ownerRef: locator.ownerRef }
}

/** Canonical routes fail closed; only the retired lesson-practice route may read its compatibility query. */
export function resolveLearningAnswerWorkspaceLocator(input: { routeName: unknown; params: unknown; query: unknown }): LearningAnswerWorkspaceLocator | null {
  if (input.routeName === 'StudentLearningAnswerWorkspace') return decodeLearningAnswerWorkspaceLocator(input.params)
  if (input.routeName !== 'StudentLessonPractice') return null
  const query = record(input.query)
  if (!query || !isWorkspaceKind(query.workspaceKind) || !ref(query.roundRef, 'learning-round')) return null
  return { workspaceKind: query.workspaceKind, ownerRef: query.roundRef }
}

/** Task-bound reinforcement is a separate safe projection, not a round workspace. */
export function decodeTargetedPracticeWorkspace(value: unknown): TargetedPracticeWorkspace {
  const root = record(unwrap(value))
  if (!root || !exact(root, ['view', 'taskRef', 'selectionRef', 'sourceRevision', 'stage', 'questions'])
    || root.view !== 'task_bound_targeted_practice' || !ref(root.taskRef, 'daily-task')
    || !opaque(root.selectionRef, 'question-selection') || !targetedPracticeRevision(root.sourceRevision)
    || !isTargetedPracticeStage(root.stage) || !Array.isArray(root.questions)) throw invalid()
  const expectedCount = root.stage === 'first_five' ? 5 : root.stage === 'last_three' ? 3 : 0
  if (root.questions.length !== expectedCount) throw invalid()
  const questions = root.questions.map(decodeTargetedPracticeQuestion)
  if (new Set(questions.map(question => question.questionRef)).size !== questions.length) throw invalid()
  return {
    locator: { workspaceKind: 'targeted_practice', ownerRef: root.taskRef },
    selectionRef: root.selectionRef,
    sourceRevision: root.sourceRevision,
    stage: root.stage,
    questions,
  }
}

export function targetedPracticeAnswers(workspace: TargetedPracticeWorkspace, values: Readonly<Record<string, string>>): Array<{ questionRef: string; answer: string }> {
  if (workspace.stage !== 'first_five' && workspace.stage !== 'last_three') return []
  return workspace.questions.map(question => {
    const answer = values[question.questionRef]
    if (!isTargetedChoiceType(question.type) || typeof answer !== 'string' || !question.options.some(option => option.label === answer)) throw invalid()
    return { questionRef: question.questionRef, answer }
  })
}

export function targetedPracticeSubmissionKey(workspace: Pick<TargetedPracticeWorkspace, 'locator' | 'sourceRevision'>): string {
  return `targeted-practice-v1:${stableSubmissionDigest(`${workspace.locator.ownerRef}\u0000${workspace.sourceRevision}`)}`
}

export function decodeLearningAnswerWorkspace(value: unknown): LearningAnswerWorkspace {
  const root = record(unwrap(value))
  if (!root || !exact(root, ['schemaVersion', 'locator', 'workspaceKind', 'workspaceState', 'ownerVersion', 'title', 'progress', 'questions', 'primaryAction', 'secondaryAction'])
    || root.schemaVersion !== 1 || !isWorkspaceKind(root.workspaceKind) || root.workspaceState !== 'answering'
    || root.primaryAction === null || !record(root.primaryAction)) throw invalid()
  const locator = record(root.locator)
  const version = record(root.ownerVersion)
  const progress = record(root.progress)
  if (!locator || !exact(locator, ['workspaceKind', 'ownerRef']) || locator.workspaceKind !== root.workspaceKind || !isWorkspaceKind(locator.workspaceKind) || !ref(locator.ownerRef, 'learning-round')
    || !version || !exact(version, ['kind', 'roundStateVersion']) || version.kind !== 'learning_round' || !positive(version.roundStateVersion)
    || !safeText(root.title, 240) || !progress || !exact(progress, ['current', 'total']) || !positive(progress.current) || !positive(progress.total)
    || !record(root.secondaryAction) || !exact(root.secondaryAction as Record<string, unknown>, ['type']) || (root.secondaryAction as Record<string, unknown>).type !== 'return_to_learn'
    || !Array.isArray(root.questions) || root.questions.length < 1 || root.questions.length > 60) throw invalid()
  const questions = root.questions.map((value, index) => decodeQuestion(value, index + 1))
  if (new Set(questions.map(question => question.ordinal)).size !== questions.length
    || progress.total !== questions.length
    || progress.current > progress.total) throw invalid()
  const workspaceKind = locator.workspaceKind as LearningAnswerWorkspace['workspaceKind']
  if ((root.primaryAction as Record<string, unknown>).type !== (workspaceKind === 'micro_assessment' ? 'submit_micro_assessment' : workspaceKind === 'correction' ? 'submit_correction' : workspaceKind === 'variant_practice' ? 'submit_variant_practice' : 'submit_spaced_retest')) throw invalid()
  return { locator: { workspaceKind, ownerRef: locator.ownerRef }, workspaceKind, ownerVersion: version.roundStateVersion as number, questions }
}

/** Only the server may grade a round. The browser receives a deliberately narrow next-step summary. */
export function decodeLearningRoundAssessmentFeedback(value: unknown): LearningRoundAssessmentFeedback {
  const root = record(unwrap(value))
  if (!root || !exact(root, ['accepted', 'assessmentFeedback']) || root.accepted !== true) throw invalid()
  const feedback = record(root.assessmentFeedback)
  if (!feedback || !exact(feedback, ['total', 'correct', 'score', 'nextAction'])
    || !positive(feedback.total)
    || typeof feedback.correct !== 'number' || !Number.isSafeInteger(feedback.correct) || feedback.correct < 0 || feedback.correct > feedback.total
    || typeof feedback.score !== 'number' || !Number.isSafeInteger(feedback.score) || feedback.score < 0 || feedback.score > 100
    || !['reteach', 'correction', 'explain_reasoning'].includes(String(feedback.nextAction))) throw invalid()
  return {
    total: feedback.total,
    correct: feedback.correct,
    score: feedback.score,
    nextAction: feedback.nextAction as LearningRoundAssessmentFeedback['nextAction'],
  }
}

export function workspaceAnswers(workspace: LearningAnswerWorkspace, values: Readonly<Record<number, string | readonly string[]>>): LearningAnswerWorkspaceAnswer[] {
  return workspace.questions.map(question => {
    const value = values[question.ordinal]
    if (question.inputKind === 'fill_blank') {
      if (typeof value !== 'string' || !value.trim() || Array.from(value).length > question.blanks[0].maxLength) throw invalid()
      return { ordinal: question.ordinal, inputKind: 'fill_blank', values: [{ blankRef: question.blanks[0].blankRef, value }] }
    }
    const refs = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
    if (!refs.length || new Set(refs).size !== refs.length || refs.some(ref => !question.options.some(option => option.optionRef === ref))) throw invalid()
    if (question.inputKind === 'multiple_choice') {
      if (refs.length < question.minSelections || refs.length > question.maxSelections) throw invalid()
      return { ordinal: question.ordinal, inputKind: 'multiple_choice', optionRefs: [...refs] }
    }
    if (refs.length !== 1) throw invalid()
    return { ordinal: question.ordinal, inputKind: question.inputKind, optionRef: refs[0] }
  })
}

/** A round version is scoped by the concrete owner action; correction and variant must not collide with micro submission receipts. */
export function workspaceSubmissionKey(workspace: Pick<LearningAnswerWorkspace, 'workspaceKind' | 'locator' | 'ownerVersion'>): string {
  return `lesson-practice-${workspace.workspaceKind}-${workspace.locator.ownerRef}-${workspace.ownerVersion}`
}

function decodeQuestion(value: unknown, ordinal: number): LearningAnswerWorkspace['questions'][number] {
  const question = record(value)
  if (!question || question.ordinal !== ordinal || typeof question.prompt !== 'string' || !question.prompt.trim() || question.required !== true || typeof question.inputKind !== 'string') throw invalid()
  if (question.inputKind === 'fill_blank') {
    if (!exact(question, ['ordinal', 'inputKind', 'prompt', 'blanks', 'required']) || !safeText(question.prompt, 4000) || !Array.isArray(question.blanks) || question.blanks.length !== 1) throw invalid()
    const blank = record(question.blanks[0])
    if (!blank || !exact(blank, ['blankRef', 'label', 'maxLength']) || !opaque(blank.blankRef, 'answer-blank') || !safeText(blank.label, 120) || !positive(blank.maxLength) || blank.maxLength > LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH) throw invalid()
    return { ordinal, inputKind: 'fill_blank', prompt: question.prompt, blanks: [{ blankRef: blank.blankRef, label: blank.label, maxLength: blank.maxLength as number }] }
  }
  const options = decodeOptions(question.options)
  if (question.inputKind === 'multiple_choice') {
    if (!exact(question, ['ordinal', 'inputKind', 'prompt', 'options', 'required', 'minSelections', 'maxSelections']) || !safeText(question.prompt, 4000) || !positive(question.minSelections) || !positive(question.maxSelections) || (question.minSelections as number) > (question.maxSelections as number) || (question.maxSelections as number) > options.length) throw invalid()
    return { ordinal, inputKind: 'multiple_choice', prompt: question.prompt, options, minSelections: question.minSelections as number, maxSelections: question.maxSelections as number }
  }
  if ((question.inputKind !== 'single_choice' && question.inputKind !== 'boolean') || !exact(question, ['ordinal', 'inputKind', 'prompt', 'options', 'required']) || !safeText(question.prompt, 4000) || (question.inputKind === 'boolean' && options.length !== 2)) throw invalid()
  return { ordinal, inputKind: question.inputKind, prompt: question.prompt, options }
}

function decodeTargetedPracticeQuestion(value: unknown): TargetedPracticeWorkspace['questions'][number] {
  const question = record(value)
  if (!question || !exact(question, ['questionRef', 'type', 'stem', 'options'])
    || !ref(question.questionRef, 'question') || !safeText(question.type, 80)
    || !safeText(question.stem, 4000) || !Array.isArray(question.options)) throw invalid()
  const options = question.options.map(value => {
    const option = record(value)
    if (!option || !exact(option, ['label', 'content']) || !safeText(option.label, 40) || !safeText(option.content, 1000)) throw invalid()
    return { label: option.label, content: option.content }
  })
  if (new Set(options.map(option => option.label)).size !== options.length
    || (isTargetedOptionType(question.type) && options.length < 2)
    || (question.type === 'fill_blank' && options.length !== 0)) throw invalid()
  return { questionRef: question.questionRef, type: question.type, stem: question.stem, options }
}

function decodeOptions(value: unknown) {
  if (!Array.isArray(value) || value.length < 2) throw invalid()
  const options = value.map(value => {
    const option = record(value)
    if (!option || !exact(option, ['optionRef', 'label', 'content']) || !opaque(option.optionRef, 'answer-option') || !safeText(option.label, 40) || !safeText(option.content, 1000)) throw invalid()
    return { optionRef: option.optionRef, label: option.label, content: option.content }
  })
  if (new Set(options.map(option => option.optionRef)).size !== options.length) throw invalid()
  return options
}

function unwrap(value: unknown) { return record(value)?.data ?? value }
function record(value: unknown): Record<string, unknown> | null { return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null }
function exact(value: Record<string, unknown>, keys: readonly string[]) { const actual = Object.keys(value).sort(); return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index]) }
function positive(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function safeText(value: unknown, maxLength: number): value is string { return typeof value === 'string' && value.trim().length > 0 && Array.from(value).length <= maxLength }
function isWorkspaceKind(value: unknown): value is LearningAnswerWorkspaceKind { return value === 'micro_assessment' || value === 'correction' || value === 'variant_practice' || value === 'spaced_retest' }
function isTargetedPracticeStage(value: unknown): value is TargetedPracticeWorkspace['stage'] { return value === 'first_five' || value === 'awaiting_recheck' || value === 'last_three' || value === 'completion_recovery' || value === 'completed' }
export function isTargetedChoiceType(value: string): boolean { return value === 'choice' || value === 'single_choice' || value === 'true_false' }
function isTargetedOptionType(value: string): boolean { return isTargetedChoiceType(value) || value === 'multiple_choice' }
function targetedPracticeRevision(value: unknown): value is string { return typeof value === 'string' && /^targeted-practice\.v1:[a-f0-9]{64}$/.test(value) }
function stableSubmissionDigest(value: string) {
  let hash = 0xcbf29ce484222325n
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash ^ BigInt(value.charCodeAt(index))) * 0x100000001b3n & 0xffffffffffffffffn
  }
  return hash.toString(16).padStart(16, '0')
}
function ref(value: unknown, prefix: string): value is string { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
function opaque(value: unknown, prefix: string): value is string { return typeof value === 'string' && new RegExp(`^${prefix}:[a-f0-9]{40}$`).test(value) }
function invalid(): never { throw new Error('learning_answer_workspace_invalid_response') }
