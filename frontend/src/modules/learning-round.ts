import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type LearningRoundKnowledgePointTarget = {
  contract: 'goal-contract.v1'
  kind: 'knowledge_point'
  source: 'self_lesson' | 'teacher_task' | 'spaced_retest_task' | 'wrong_question'
  lessonRef: string
  courseRef: string
  lessonTitle: string
  knowledgePointRef: string
  knowledgePointTitle: string
  contentRefs: string[]
  completionPath: readonly ('explanation' | 'correction' | 'variant_practice' | 'micro_assessment' | 'teachback' | 'spaced_retest')[]
}
export type LearningRoundCorrectionOnlyTarget = {
  contract: 'goal-contract.v1'
  kind: 'wrong_question_correction'
  source: 'wrong_question'
  wrongQuestionRef: string
  title: string
  completionPath: ['correction']
}
export type LearningRoundTarget = LearningRoundKnowledgePointTarget | LearningRoundCorrectionOnlyTarget

export type LearningRound = {
  roundRef: string
  target: LearningRoundTarget
  goalVersion: string
  roundVersion: number
  state: 'active' | 'paused' | 'completed'
  phase: 'explanation' | 'micro_assessment' | 'correction' | 'variant_practice' | 'teachback' | 'spaced_retest_reteach' | 'completed'
  microAssessment?: LearningRoundMicroAssessment
  correction?: LearningRoundCorrectionQuestion
  variantPractice?: LearningRoundVariantPracticeQuestion
  primaryAction: { code: LearningRoundPrimaryActionCode }
  recoveryAction: LearningRoundRecoveryAction
  correlationId: string
}

export type LearningRoundPrimaryActionCode =
  | 'pause_learning'
  | 'resume_learning'
  | 'continue_explanation'
  | 'submit_micro_assessment'
  | 'submit_correction'
  | 'submit_variant_practice'
  | 'explain_reasoning'
  | 'view_spaced_retest'

export type LearningRoundMicroAssessment = {
  selectionRef: string
  questions: ReadonlyArray<{
    ordinal: number
    type: string
    stem: string
    options: ReadonlyArray<{ label: string; content: string }>
  }>
}

/** Safe current-question projection. The round keeps the wrong-question identity private. */
export type LearningRoundCorrectionQuestion = {
  ordinal: number
  type: string
  stem: string
  options: ReadonlyArray<{ label: string; content: string }>
}

/** Safe fixed-variant projection. The round keeps the variant question identity private. */
export type LearningRoundVariantPracticeQuestion = {
  type: string
  title: string
  difficulty: number
  options: ReadonlyArray<{ label: string; content: string }>
}

export type LearningRoundPreview = {
  target: LearningRoundTarget
  goalVersion: string
  entryAssessment: LearningRoundEntryAssessment
  recommendedKnowledgePointRef?: string
  knowledgePointCandidates: Array<{ knowledgePointRef: string; title: string }>
  primaryAction: { code: 'start_learning' }
  recoveryAction: LearningRoundRecoveryAction
}

/** The server alone decides whether a prior lesson can be reviewed before this round. */
export type LearningRoundEntryAssessment =
  | { kind: 'first_learning' }
  | { kind: 'previous_learning_review_unavailable' }
  | { kind: 'previous_learning_review_available'; previousLessonRef: string; previousKnowledgePointRef: string; prompt: '是否要进行昨日内容小测？' }

export type LearningRoundConfirmSwitch = {
  activeRoundRef: string
  expectedRoundVersion: number
}

export type LearningRoundRecoveryAction = { code: 'return_to_lesson'; lessonRef: string } | { code: 'return_to_wrong_book' }

export type LearningRoundStartMicroAssessmentAction = {
  contract: 'coach-action.v1'
  code: 'start_micro_assessment'
  roundRef: string
  expectedRoundVersion: number
  phase: 'explanation'
}

export type LearningRoundSwitchConfirmation = {
  view: 'learning_round_switch_confirmation'
  activeRound: LearningRound
  action: { code: 'confirm_switch' } & LearningRoundConfirmSwitch
}

export type LearningRoundStartInput = {
  lessonRef: string
  knowledgePointRef?: string
  expectedGoalVersion: string
  confirmSwitch?: LearningRoundConfirmSwitch
}
export type LearningRoundTaskStartInput = Omit<LearningRoundStartInput, 'lessonRef' | 'knowledgePointRef'> & { taskRef: string }
export type LearningRoundWrongQuestionStartInput = Omit<LearningRoundStartInput, 'lessonRef'> & { wrongQuestionRef: string }

export type LearningRoundApi = {
  current(lessonRef: string | undefined, signal: AbortSignal): Promise<unknown>
  read?(roundId: number, signal: AbortSignal): Promise<unknown>
  preview(lessonRef: string, knowledgePointRef: string | undefined, signal: AbortSignal): Promise<unknown>
  readCompletedTask(taskRef: string, signal: AbortSignal): Promise<unknown>
  previewTask?(taskRef: string, signal: AbortSignal): Promise<unknown>
  previewWrongQuestion?(wrongQuestionRef: string, knowledgePointRef: string | undefined, signal: AbortSignal): Promise<unknown>
  start(input: LearningRoundStartInput, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
  startTask?(input: LearningRoundTaskStartInput, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
  startWrongQuestion?(input: LearningRoundWrongQuestionStartInput, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
  pause(roundId: number, expectedRoundVersion: number, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
  resume(roundId: number, expectedRoundVersion: number, confirmSwitch: LearningRoundConfirmSwitch | undefined, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
  submitMicroAssessment(roundId: number, expectedRoundVersion: number, selectionRef: string, answers: readonly string[], idempotencyKey: string, signal: AbortSignal): Promise<unknown>
  submitCorrection(roundId: number, expectedRoundVersion: number, answer: string, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
  submitVariantPractice(roundId: number, expectedRoundVersion: number, answer: string, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
  submitTeachback(roundId: number, expectedRoundVersion: number, explanation: string, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
}

type State = {
  status: 'idle' | 'loading' | 'ready' | 'disabled' | 'failed'
  round: LearningRound | null
  preview: LearningRoundPreview | null
  confirmation: LearningRoundSwitchConfirmation | null
  recoveryAction: LearningRoundRecoveryAction | null
}

/**
 * 页面只调度服务端权威 command/read；它不推导目标或持久化任何轮次状态。
 * 每次请求均替换前一次并与 auth session epoch 绑定，旧响应绝不会回填 UI。
 */
export function createLearningRoundResource(api: LearningRoundApi) {
  const state = ref<State>({ status: 'idle', round: null, preview: null, confirmation: null, recoveryAction: null })
  const commandKeys = new Map<string, string>()
  let controller: AbortController | undefined
  let run = 0
  let generatedKey = 0
  let currentLessonRef: string | undefined

  const perform = async <T>(request: (signal: AbortSignal) => Promise<unknown>, apply: (value: T) => void) => {
    controller?.abort()
    controller = new AbortController()
    const current = ++run
    const epoch = captureSessionEpoch()
    state.value = { ...state.value, status: 'loading' }
    try {
      const result = await request(controller.signal)
      if (current !== run || !isSessionEpochCurrent(epoch)) return undefined
      apply(result as T)
      return result as T
    } catch (error) {
      if (current !== run || !isSessionEpochCurrent(epoch)) return undefined
      state.value = {
        status: isFeatureDisabled(error) ? 'disabled' : 'failed',
        round: null,
        preview: null,
        confirmation: null,
        recoveryAction: isFeatureDisabled(error) ? null : decodeErrorRecoveryAction(error),
      }
      return undefined
    }
  }

  const command = <T>(fingerprint: string, request: (idempotencyKey: string, signal: AbortSignal) => Promise<unknown>, apply: (value: T) => void) => {
    const idempotencyKey = commandKeys.get(fingerprint) || newIdempotencyKey(++generatedKey)
    commandKeys.set(fingerprint, idempotencyKey)
    return perform<T>(signal => request(idempotencyKey, signal), apply).then(result => {
      // Unknown outcomes retain the same durable key for an exact server replay.
      if (result !== undefined) commandKeys.delete(fingerprint)
      return result
    })
  }

  const clearOtherCommandKeys = (prefix: string, fingerprint: string) => {
    for (const key of commandKeys.keys()) if (key.startsWith(prefix) && key !== fingerprint) commandKeys.delete(key)
  }

  const loadCurrent = (lessonRef?: string) => {
    currentLessonRef = lessonRef
    return perform(
      signal => api.current(lessonRef, signal),
      value => {
        const current = decodeCurrent(value)
        state.value = { ...state.value, status: 'ready', round: current, confirmation: null, recoveryAction: null }
      },
    )
  }
  const loadPreview = (lessonRef: string, knowledgePointRef?: string) => perform(
    signal => api.preview(lessonRef, knowledgePointRef, signal),
    value => {
      state.value = { ...state.value, status: 'ready', preview: decodePreview(value), confirmation: null, recoveryAction: null }
    },
  )
  const loadCompletedTask = (taskRef: string) => perform(
    signal => api.readCompletedTask(taskRef, signal),
    value => {
      const round = decodeCurrent(value)
      if (round && (round.state !== 'completed' || round.phase !== 'completed'
        || round.target.kind !== 'knowledge_point' || round.target.source !== 'teacher_task')) {
        throw new Error('learning_round_invalid_response')
      }
      state.value = { status: 'ready', round, preview: null, confirmation: null, recoveryAction: null }
    },
  )
  const loadTaskPreview = (taskRef: string) => {
    if (!api.previewTask) return Promise.resolve(undefined)
    return perform(signal => api.previewTask!(taskRef, signal), value => {
      state.value = { ...state.value, status: 'ready', preview: decodePreview(value), confirmation: null, recoveryAction: null }
    })
  }
  const loadWrongQuestionPreview = (wrongQuestionRef: string, knowledgePointRef?: string) => {
    if (!api.previewWrongQuestion) return Promise.resolve(undefined)
    return perform(signal => api.previewWrongQuestion!(wrongQuestionRef, knowledgePointRef, signal), value => {
      state.value = { ...state.value, status: 'ready', preview: decodePreview(value), confirmation: null, recoveryAction: null }
    })
  }
  const load = (roundId: number) => {
    if (!api.read) return Promise.resolve(undefined)
    return perform(
      signal => api.read!(roundId, signal),
      value => { state.value = { ...state.value, status: 'ready', round: decodeCurrent(value), confirmation: null, recoveryAction: null } },
    )
  }
  const applyCommandResult = (value: unknown, retainedPreview: LearningRoundPreview | null) => {
    const confirmation = decodeSwitchConfirmation(value)
    if (confirmation) {
      state.value = { status: 'ready', round: confirmation.activeRound, preview: retainedPreview, confirmation, recoveryAction: null }
      return
    }
    state.value = { status: 'ready', round: decodeRound(value), preview: null, confirmation: null, recoveryAction: null }
  }
  const start = (input: LearningRoundStartInput) => {
    const fingerprint = `start:${stableJson(input)}`
    clearOtherCommandKeys('start:', fingerprint)
    return command(fingerprint,
      (idempotencyKey, signal) => api.start(input, idempotencyKey, signal),
      value => applyCommandResult(value, state.value.preview),
    )
  }
  const startTask = (input: LearningRoundTaskStartInput) => {
    if (!api.startTask) return Promise.resolve(undefined)
    const fingerprint = `start-task:${stableJson(input)}`
    clearOtherCommandKeys('start-task:', fingerprint)
    return command(fingerprint, (idempotencyKey, signal) => api.startTask!(input, idempotencyKey, signal),
      value => applyCommandResult(value, state.value.preview))
  }
  const startWrongQuestion = (input: LearningRoundWrongQuestionStartInput) => {
    if (!api.startWrongQuestion) return Promise.resolve(undefined)
    const fingerprint = `start-wrong-question:${stableJson(input)}`
    clearOtherCommandKeys('start-wrong-question:', fingerprint)
    return command(fingerprint, (idempotencyKey, signal) => api.startWrongQuestion!(input, idempotencyKey, signal),
      value => applyCommandResult(value, state.value.preview))
  }
  const pause = (roundId: number, expectedRoundVersion: number) => {
    const fingerprint = `pause:${roundId}:${expectedRoundVersion}`
    clearOtherCommandKeys('pause:', fingerprint)
    return command(fingerprint,
      (idempotencyKey, signal) => api.pause(roundId, expectedRoundVersion, idempotencyKey, signal),
      value => { state.value = { status: 'ready', round: decodeRound(value), preview: null, confirmation: null, recoveryAction: null } },
    )
  }
  const resume = (roundId: number, expectedRoundVersion: number, confirmSwitch?: LearningRoundConfirmSwitch) => {
    const fingerprint = `resume:${roundId}:${expectedRoundVersion}:${stableJson(confirmSwitch || null)}`
    clearOtherCommandKeys('resume:', fingerprint)
    return command(fingerprint,
      (idempotencyKey, signal) => api.resume(roundId, expectedRoundVersion, confirmSwitch, idempotencyKey, signal),
      value => applyCommandResult(value, state.value.preview),
    )
  }
  const submitMicroAssessment = (roundId: number, expectedRoundVersion: number, selectionRef: string, answers: readonly string[]) => {
    const fingerprint = `micro:${roundId}:${expectedRoundVersion}:${selectionRef}:${stableJson(answers)}`
    clearOtherCommandKeys(`micro:${roundId}:`, fingerprint)
    return command(fingerprint,
      (idempotencyKey, signal) => api.submitMicroAssessment(roundId, expectedRoundVersion, selectionRef, answers, idempotencyKey, signal),
      value => requireCommandResult(value),
    ).then(result => result === undefined ? undefined : loadCurrent(currentLessonRef))
  }
  const submitCorrection = (roundId: number, expectedRoundVersion: number, answer: string) => {
    const fingerprint = `correction:${roundId}:${expectedRoundVersion}:${stableJson(answer)}`
    clearOtherCommandKeys(`correction:${roundId}:`, fingerprint)
    return command(fingerprint,
      (idempotencyKey, signal) => api.submitCorrection(roundId, expectedRoundVersion, answer, idempotencyKey, signal),
      value => requireCommandResult(value),
    ).then(result => result === undefined ? undefined : loadCurrent(currentLessonRef))
  }
  const submitVariantPractice = (roundId: number, expectedRoundVersion: number, answer: string) => {
    const fingerprint = `variant-practice:${roundId}:${expectedRoundVersion}:${stableJson(answer)}`
    clearOtherCommandKeys(`variant-practice:${roundId}:`, fingerprint)
    return command(fingerprint,
      (idempotencyKey, signal) => api.submitVariantPractice(roundId, expectedRoundVersion, answer, idempotencyKey, signal),
      value => requireCommandResult(value),
    ).then(result => result === undefined ? undefined : loadCurrent(currentLessonRef))
  }
  const submitTeachback = (roundId: number, expectedRoundVersion: number, explanation: string) => {
    const fingerprint = `teachback:${roundId}:${expectedRoundVersion}:${stableJson(explanation)}`
    clearOtherCommandKeys(`teachback:${roundId}:`, fingerprint)
    return command(fingerprint,
      (idempotencyKey, signal) => api.submitTeachback(roundId, expectedRoundVersion, explanation, idempotencyKey, signal),
      value => requireCommandResult(value),
    ).then(result => result === undefined ? undefined : loadCurrent(currentLessonRef))
  }
  const dismissConfirmation = () => {
    if (!state.value.confirmation) return
    state.value = { ...state.value, confirmation: null }
  }
  const reset = () => {
    ++run
    controller?.abort()
    commandKeys.clear()
    currentLessonRef = undefined
    state.value = { status: 'idle', round: null, preview: null, confirmation: null, recoveryAction: null }
  }
  const unsubscribe = subscribeSessionEpoch(() => {
    reset()
  })

  return {
    state: readonly(state) as DeepReadonly<Ref<State>>,
    loadCurrent,
    load,
    loadPreview,
    loadCompletedTask,
    loadTaskPreview,
    loadWrongQuestionPreview,
    start,
    startTask,
    startWrongQuestion,
    pause,
    resume,
    submitMicroAssessment,
    submitCorrection,
    submitVariantPractice,
    submitTeachback,
    dismissConfirmation,
    reset,
    dispose: () => { reset(); unsubscribe() },
  }
}

/** The page may unlock the fixed assessment only after this server policy proposal. */
export function decodeLearningRoundStartMicroAssessmentAction(value: unknown): LearningRoundStartMicroAssessmentAction | null {
  const payload = asRecord(unwrap(value))
  if (!payload || !exactKeys(payload, ['contract', 'code', 'roundRef', 'expectedRoundVersion', 'phase'])
    || payload.contract !== 'coach-action.v1' || payload.code !== 'start_micro_assessment'
    || !isRef(payload.roundRef, 'learning-round') || typeof payload.expectedRoundVersion !== 'number'
    || !Number.isSafeInteger(payload.expectedRoundVersion) || payload.expectedRoundVersion < 1
    || payload.phase !== 'explanation') return null
  return {
    contract: 'coach-action.v1',
    code: 'start_micro_assessment',
    roundRef: payload.roundRef,
    expectedRoundVersion: payload.expectedRoundVersion,
    phase: 'explanation',
  }
}

function unwrap(value: unknown): unknown {
  return isRecord(value) && 'data' in value ? value.data : value
}

function decodeCurrent(value: unknown): LearningRound | null {
  const payload = asRecord(unwrap(value))
  if (!payload || payload.view !== 'learning_round' || !(payload.round === null || isRecord(payload.round))) {
    throw new Error('learning_round_invalid_response')
  }
  return payload.round === null ? null : decodeRound(payload.round)
}

function decodePreview(value: unknown): LearningRoundPreview {
  const payload = asRecord(unwrap(value))
  if (!payload || payload.view !== 'learning_round_preview') throw new Error('learning_round_invalid_response')
  const target = decodeTarget(payload.target)
  const entryAssessment = decodeEntryAssessment(payload.entryAssessment)
  const primaryAction = asRecord(payload.primaryAction)
  const recoveryAction = asRecord(payload.recoveryAction)
  if (!isHash(payload.goalVersion)
    || primaryAction?.code !== 'start_learning'
    || !Array.isArray(payload.knowledgePointCandidates)) throw new Error('learning_round_invalid_response')
  const candidates = payload.knowledgePointCandidates.flatMap(item => {
    const candidate = asRecord(item)
    return isRef(candidate?.knowledgePointRef, 'knowledge-point') && isText(candidate.title)
      ? [{ knowledgePointRef: candidate.knowledgePointRef, title: candidate.title }]
      : []
  })
  const isKnowledgeTarget = target.kind === 'knowledge_point'
  if (candidates.length !== payload.knowledgePointCandidates.length
    || new Set(candidates.map((candidate: { knowledgePointRef: string }) => candidate.knowledgePointRef)).size !== candidates.length
    || (isKnowledgeTarget && (!isRef(payload.recommendedKnowledgePointRef, 'knowledge-point')
      || !candidates.some((candidate: { knowledgePointRef: string }) => candidate.knowledgePointRef === payload.recommendedKnowledgePointRef)
      || !candidates.some((candidate: { knowledgePointRef: string }) => candidate.knowledgePointRef === target.knowledgePointRef)))
    || (!isKnowledgeTarget && (payload.recommendedKnowledgePointRef !== undefined || candidates.length !== 0))) {
    throw new Error('learning_round_invalid_response')
  }
  const decodedRecovery = decodeRecoveryAction(recoveryAction, target)
  return {
    target,
    goalVersion: payload.goalVersion,
    entryAssessment,
    ...(isKnowledgeTarget ? { recommendedKnowledgePointRef: payload.recommendedKnowledgePointRef as string } : {}),
    knowledgePointCandidates: candidates,
    primaryAction: { code: 'start_learning' },
    recoveryAction: decodedRecovery,
  }
}

function decodeEntryAssessment(value: unknown): LearningRoundEntryAssessment {
  const assessment = asRecord(value)
  if (assessment && exactKeys(assessment, ['kind']) && assessment.kind === 'first_learning') {
    return { kind: 'first_learning' }
  }
  if (assessment && exactKeys(assessment, ['kind']) && assessment.kind === 'previous_learning_review_unavailable') {
    return { kind: 'previous_learning_review_unavailable' }
  }
  if (assessment
    && exactKeys(assessment, ['kind', 'previousLessonRef', 'previousKnowledgePointRef', 'prompt'])
    && assessment.kind === 'previous_learning_review_available'
    && isRef(assessment.previousLessonRef, 'lesson')
    && isRef(assessment.previousKnowledgePointRef, 'knowledge-point')
    && assessment.prompt === '是否要进行昨日内容小测？') {
    return {
      kind: 'previous_learning_review_available',
      previousLessonRef: assessment.previousLessonRef,
      previousKnowledgePointRef: assessment.previousKnowledgePointRef,
      prompt: '是否要进行昨日内容小测？',
    }
  }
  throw new Error('learning_round_invalid_response')
}

function decodeSwitchConfirmation(value: unknown): LearningRoundSwitchConfirmation | null {
  const payload = asRecord(unwrap(value))
  if (payload?.view !== 'learning_round_switch_confirmation') return null
  const activeRound = decodeRound(payload.activeRound)
  const action = asRecord(payload.action)
  if (action?.code !== 'confirm_switch'
    || action.activeRoundRef !== activeRound.roundRef
    || typeof action.expectedRoundVersion !== 'number' || !Number.isSafeInteger(action.expectedRoundVersion)
    || action.expectedRoundVersion < 1
    || action.expectedRoundVersion !== activeRound.roundVersion) {
    throw new Error('learning_round_invalid_response')
  }
  return {
    view: 'learning_round_switch_confirmation',
    activeRound,
    action: { code: 'confirm_switch', activeRoundRef: activeRound.roundRef, expectedRoundVersion: activeRound.roundVersion },
  }
}

function decodeRound(value: unknown): LearningRound {
  const payload = asRecord(unwrap(value))
  if (!payload) throw new Error('learning_round_invalid_response')
  const target = decodeTarget(payload.target)
  const state = payload.state
  const phase = payload.phase
  const primaryAction = asRecord(payload.primaryAction)
  const recoveryAction = asRecord(payload.recoveryAction)
  if (!isRoundState(state) || !isRoundPhase(phase)) throw new Error('learning_round_invalid_response')
  const expectedAction = expectedPrimaryAction(state, phase)
  const microAssessment = payload.microAssessment === undefined
    ? undefined
    : decodeMicroAssessment(payload.microAssessment)
  const correction = payload.correction === undefined ? undefined : decodeCorrection(payload.correction)
  const variantPractice = payload.variantPractice === undefined ? undefined : decodeVariantPractice(payload.variantPractice)
  if (!isRef(payload.roundRef, 'learning-round') || !isHash(payload.goalVersion)
    || typeof payload.roundVersion !== 'number' || !Number.isSafeInteger(payload.roundVersion) || payload.roundVersion < 1
    || expectedAction === null || primaryAction?.code !== expectedAction
    || (expectedAction === 'submit_micro_assessment' && !microAssessment)
    || (expectedAction === 'submit_correction' && !correction)
    || (expectedAction === 'submit_variant_practice' && !variantPractice)
    || !isValidRecoveryAction(recoveryAction, target)
    || !isText(payload.correlationId)) throw new Error('learning_round_invalid_response')
  return {
    roundRef: payload.roundRef, target, goalVersion: payload.goalVersion, roundVersion: payload.roundVersion,
    state, phase, ...(microAssessment ? { microAssessment } : {}), ...(correction ? { correction } : {}),
    ...(variantPractice ? { variantPractice } : {}), primaryAction: { code: expectedAction },
    recoveryAction: decodeRecoveryAction(recoveryAction, target), correlationId: payload.correlationId,
  }
}

function decodeTarget(value: unknown): LearningRoundTarget {
  const target = asRecord(value)
  if (target && exactKeys(target, ['contract', 'kind', 'source', 'wrongQuestionRef', 'title', 'completionPath'])
    && target.contract === 'goal-contract.v1' && target.kind === 'wrong_question_correction'
    && target.source === 'wrong_question' && isRef(target.wrongQuestionRef, 'wrong-question')
    && isText(target.title) && JSON.stringify(target.completionPath) === JSON.stringify(['correction'])) {
    return { contract: 'goal-contract.v1', kind: 'wrong_question_correction', source: 'wrong_question', wrongQuestionRef: target.wrongQuestionRef, title: target.title, completionPath: ['correction'] }
  }
  if (!target || !exactKeys(target, ['contract', 'kind', 'source', 'lessonRef', 'courseRef', 'lessonTitle', 'knowledgePointRef', 'knowledgePointTitle', 'contentRefs', 'completionPath'])
    || target.kind !== 'knowledge_point'
    || target.contract !== 'goal-contract.v1' || !isLearningRoundSource(target.source)
    || !isRef(target.lessonRef, 'lesson') || !isRef(target.courseRef, 'course')
    || !isText(target.lessonTitle) || !isRef(target.knowledgePointRef, 'knowledge-point') || !isText(target.knowledgePointTitle)
    || !Array.isArray(target.contentRefs) || target.contentRefs.length === 0 || !target.contentRefs.every(ref => isRef(ref, 'knowledge-base'))
    || new Set(target.contentRefs).size !== target.contentRefs.length
    || !isCompletionPath(target.completionPath)) {
    throw new Error('learning_round_invalid_response')
  }
  return {
    contract: 'goal-contract.v1', kind: 'knowledge_point', source: target.source, lessonRef: target.lessonRef, courseRef: target.courseRef,
    lessonTitle: target.lessonTitle, knowledgePointRef: target.knowledgePointRef, knowledgePointTitle: target.knowledgePointTitle,
    contentRefs: [...target.contentRefs], completionPath: [...target.completionPath] as LearningRoundKnowledgePointTarget['completionPath'],
  }
}

function decodeMicroAssessment(value: unknown): LearningRoundMicroAssessment {
  const assessment = asRecord(value)
  const teacherTaskSelection = typeof assessment?.selectionRef === 'string' && /^question-selection:[a-f0-9]{40}$/.test(assessment.selectionRef)
  const expectedQuestionCount = teacherTaskSelection ? 5 : 3
  if (!assessment || !isSelectionRef(assessment.selectionRef) || !Array.isArray(assessment.questions) || assessment.questions.length !== expectedQuestionCount) {
    throw new Error('learning_round_invalid_response')
  }
  const questions = assessment.questions.map((value, index) => {
    const question = asRecord(value)
    if (!question || !exactKeys(question, ['ordinal', 'type', 'stem', 'options'])
      || question.ordinal !== index + 1 || !isSupportedRoundQuestionType(question.type) || !isText(question.stem)
      || !Array.isArray(question.options) || (question.type !== 'fill_blank' && question.options.length === 0)) throw new Error('learning_round_invalid_response')
    const options = question.options.map(value => {
      const option = asRecord(value)
      if (!option || !exactKeys(option, ['label', 'content']) || !isText(option.label) || !isText(option.content)) {
        throw new Error('learning_round_invalid_response')
      }
      return { label: option.label, content: option.content }
    })
    if (new Set(options.map(option => option.label)).size !== options.length) throw new Error('learning_round_invalid_response')
    return { ordinal: question.ordinal, type: question.type, stem: question.stem, options }
  })
  return { selectionRef: assessment.selectionRef, questions }
}

function decodeCorrection(value: unknown): LearningRoundCorrectionQuestion {
  const question = asRecord(value)
  if (!question || !exactKeys(question, ['ordinal', 'type', 'stem', 'options'])
    || typeof question.ordinal !== 'number' || !Number.isSafeInteger(question.ordinal) || question.ordinal < 1
    || !isSupportedRoundQuestionType(question.type) || !isText(question.stem)) throw new Error('learning_round_invalid_response')
  return {
    ordinal: question.ordinal,
    type: question.type,
    stem: question.stem,
    options: decodeQuestionOptions(question.options, question.type),
  }
}

function decodeVariantPractice(value: unknown): LearningRoundVariantPracticeQuestion {
  const question = asRecord(value)
  if (!question || !exactKeys(question, ['type', 'title', 'difficulty', 'options'])
    || !isSupportedRoundQuestionType(question.type) || !isText(question.title)
    || typeof question.difficulty !== 'number' || !Number.isSafeInteger(question.difficulty) || question.difficulty < 1) {
    throw new Error('learning_round_invalid_response')
  }
  return {
    type: question.type,
    title: question.title,
    difficulty: question.difficulty,
    options: decodeQuestionOptions(question.options, question.type),
  }
}

function decodeQuestionOptions(value: unknown, type: string): ReadonlyArray<{ label: string; content: string }> {
  if (!Array.isArray(value) || (type !== 'fill_blank' && value.length === 0)) throw new Error('learning_round_invalid_response')
  const options = value.map(value => {
    const option = asRecord(value)
    if (!option || !exactKeys(option, ['label', 'content']) || !isText(option.label) || !isText(option.content)) {
      throw new Error('learning_round_invalid_response')
    }
    return { label: option.label, content: option.content }
  })
  if (new Set(options.map(option => option.label)).size !== options.length) throw new Error('learning_round_invalid_response')
  return options
}

function isSupportedRoundQuestionType(value: unknown): value is 'choice' | 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank' {
  return value === 'choice' || value === 'single_choice' || value === 'multiple_choice' || value === 'true_false' || value === 'fill_blank'
}

function requireCommandResult(value: unknown): void {
  if (!asRecord(unwrap(value))) throw new Error('learning_round_invalid_response')
}

function expectedPrimaryAction(state: unknown, phase: unknown): LearningRoundPrimaryActionCode | null {
  if (state === 'paused') return 'resume_learning'
  if (state === 'completed' || phase === 'completed') return 'view_spaced_retest'
  if (state !== 'active') return null
  if (phase === 'micro_assessment') return 'submit_micro_assessment'
  if (phase === 'correction') return 'submit_correction'
  if (phase === 'variant_practice') return 'submit_variant_practice'
  if (phase === 'teachback') return 'explain_reasoning'
  return phase === 'explanation' || phase === 'spaced_retest_reteach' ? 'continue_explanation' : null
}

function isValidRecoveryAction(value: Record<string, unknown> | null, target: LearningRoundTarget): boolean {
  return value?.code === 'return_to_wrong_book'
    ? target.source === 'wrong_question' && exactKeys(value, ['code'])
    : value?.code === 'return_to_lesson'
      && target.kind === 'knowledge_point' && value.lessonRef === target.lessonRef && exactKeys(value, ['code', 'lessonRef'])
}

function decodeRecoveryAction(value: Record<string, unknown> | null, target: LearningRoundTarget): LearningRoundRecoveryAction {
  if (!isValidRecoveryAction(value, target)) throw new Error('learning_round_invalid_response')
  return value!.code === 'return_to_wrong_book'
    ? { code: 'return_to_wrong_book' }
    : { code: 'return_to_lesson', lessonRef: target.kind === 'knowledge_point' ? target.lessonRef : '' }
}

function isFeatureDisabled(error: unknown): boolean {
  const payload = responsePayload(error)
  const response = asRecord(asRecord(error)?.response)
  const data = asRecord(payload?.data)
  return response?.status === 404 && (payload?.errorCode === 'feature_disabled'
    || payload?.code === 'feature_disabled' || data?.code === 'feature_disabled')
}

function decodeErrorRecoveryAction(error: unknown): LearningRoundRecoveryAction | null {
  const payload = responsePayload(error)
  const code = typeof payload?.errorCode === 'string'
    ? payload.errorCode
    : typeof payload?.code === 'string' ? payload.code : null
  const action = asRecord(asRecord(payload?.details)?.recoveryAction)
  if (code === null || !['not_found', 'forbidden', 'invalid_state'].includes(code)) return null
  if (action?.code === 'return_to_wrong_book' && exactKeys(action, ['code'])) return { code: 'return_to_wrong_book' }
  if (action?.code === 'return_to_lesson' && isRef(action.lessonRef, 'lesson') && exactKeys(action, ['code', 'lessonRef'])) {
    return { code: 'return_to_lesson', lessonRef: action.lessonRef }
  }
  return null
}

function newIdempotencyKey(sequence: number): string {
  return globalThis.crypto?.randomUUID?.() || `learning-round-${Date.now()}-${sequence}`
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`)
    return `{${entries.join(',')}}`
  }
  return JSON.stringify(value)
}

function isRef(value: unknown, prefix: string): value is string {
  if (typeof value !== 'string' || !new RegExp(`^${prefix}:[1-9]\\d*$`).test(value)) return false
  const id = Number(value.slice(prefix.length + 1))
  return Number.isSafeInteger(id) && id > 0
}

function isHash(value: unknown): value is string { return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) }
function isText(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }
function isSelectionRef(value: unknown): value is string { return typeof value === 'string' && /^(learning-round-selection:[a-f0-9]{40}|question-selection:[a-f0-9]{40}|spaced-retest:daily-task:[1-9][0-9]*:[a-f0-9]{64})$/.test(value) }
function isRoundState(value: unknown): value is LearningRound['state'] { return value === 'active' || value === 'paused' || value === 'completed' }
function isRoundPhase(value: unknown): value is LearningRound['phase'] {
  return value === 'explanation' || value === 'micro_assessment' || value === 'correction'
    || value === 'variant_practice' || value === 'teachback' || value === 'spaced_retest_reteach' || value === 'completed'
}
function isLearningRoundSource(value: unknown): value is LearningRoundKnowledgePointTarget['source'] {
  return value === 'self_lesson' || value === 'teacher_task' || value === 'spaced_retest_task' || value === 'wrong_question'
}
function isCompletionPath(value: unknown): value is LearningRoundKnowledgePointTarget['completionPath'] {
  if (!Array.isArray(value) || value.length === 0 || !value.every(step => ['explanation', 'correction', 'variant_practice', 'micro_assessment', 'teachback', 'spaced_retest'].includes(String(step)))) return false
  return true
}
function asRecord(value: unknown): Record<string, unknown> | null { return isRecord(value) ? value : null }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort()
  return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index])
}
function responsePayload(error: unknown): Record<string, unknown> | null {
  const root = asRecord(error)
  const response = asRecord(root?.response)
  return asRecord(response?.data)
}
