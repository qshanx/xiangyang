import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type LearningRoundTarget = {
  contract: 'goal-contract.v1'
  source: 'self_lesson'
  lessonRef: string
  courseRef: string
  lessonTitle: string
  knowledgePointRef: string
  knowledgePointTitle: string
  contentRefs: string[]
  completionPath: ['explanation', 'micro_assessment', 'teachback', 'spaced_retest']
}

export type LearningRound = {
  roundRef: string
  target: LearningRoundTarget
  goalVersion: string
  roundVersion: number
  state: 'active' | 'paused' | 'completed'
  phase: 'explanation'
  primaryAction: { code: 'pause_learning' | 'resume_learning' }
  recoveryAction: { code: 'return_to_lesson'; lessonRef: string }
  correlationId: string
}

export type LearningRoundPreview = {
  target: LearningRoundTarget
  goalVersion: string
  recommendedKnowledgePointRef: string
  knowledgePointCandidates: Array<{ knowledgePointRef: string; title: string }>
  primaryAction: { code: 'start_learning' }
  recoveryAction: { code: 'return_to_lesson'; lessonRef: string }
}

export type LearningRoundConfirmSwitch = {
  activeRoundRef: string
  expectedRoundVersion: number
}

export type LearningRoundRecoveryAction = { code: 'return_to_lesson'; lessonRef: string }

export type LearningRoundSwitchConfirmation = {
  view: 'learning_round_switch_confirmation'
  activeRound: LearningRound
  action: { code: 'confirm_switch' } & LearningRoundConfirmSwitch
}

export type LearningRoundStartInput = {
  lessonId: number
  knowledgePointId?: number
  expectedGoalVersion: string
  confirmSwitch?: LearningRoundConfirmSwitch
}

export type LearningRoundApi = {
  current(signal: AbortSignal): Promise<unknown>
  read?(roundId: number, signal: AbortSignal): Promise<unknown>
  preview(lessonId: number, knowledgePointId: number | undefined, signal: AbortSignal): Promise<unknown>
  start(input: LearningRoundStartInput, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
  pause(roundId: number, expectedRoundVersion: number, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
  resume(roundId: number, expectedRoundVersion: number, confirmSwitch: LearningRoundConfirmSwitch | undefined, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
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

  const loadCurrent = () => perform(
    signal => api.current(signal),
    value => {
      const current = decodeCurrent(value)
      state.value = { ...state.value, status: 'ready', round: current, confirmation: null, recoveryAction: null }
    },
  )
  const loadPreview = (lessonId: number, knowledgePointId?: number) => perform(
    signal => api.preview(lessonId, knowledgePointId, signal),
    value => {
      state.value = { ...state.value, status: 'ready', preview: decodePreview(value), confirmation: null, recoveryAction: null }
    },
  )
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
  const dismissConfirmation = () => {
    if (!state.value.confirmation) return
    state.value = { ...state.value, confirmation: null }
  }
  const unsubscribe = subscribeSessionEpoch(() => {
    ++run
    controller?.abort()
    commandKeys.clear()
    state.value = { status: 'idle', round: null, preview: null, confirmation: null, recoveryAction: null }
  })

  return {
    state: readonly(state) as DeepReadonly<Ref<State>>,
    loadCurrent,
    load,
    loadPreview,
    start,
    pause,
    resume,
    dismissConfirmation,
    dispose: () => { ++run; controller?.abort(); commandKeys.clear(); unsubscribe() },
  }
}

function unwrap(value: any): any {
  return value?.data ?? value
}

function decodeCurrent(value: unknown): LearningRound | null {
  const payload = unwrap(value)
  if (!payload || payload.view !== 'learning_round' || !(payload.round === null || typeof payload.round === 'object')) {
    throw new Error('learning_round_invalid_response')
  }
  return payload.round === null ? null : decodeRound(payload.round)
}

function decodePreview(value: unknown): LearningRoundPreview {
  const payload = unwrap(value)
  if (!payload || payload.view !== 'learning_round_preview') throw new Error('learning_round_invalid_response')
  const target = decodeTarget(payload.target)
  if (!isRef(payload.recommendedKnowledgePointRef, 'knowledge-point')
    || !isHash(payload.goalVersion)
    || payload.primaryAction?.code !== 'start_learning'
    || payload.recoveryAction?.code !== 'return_to_lesson'
    || payload.recoveryAction.lessonRef !== target.lessonRef
    || !Array.isArray(payload.knowledgePointCandidates)) throw new Error('learning_round_invalid_response')
  const candidates = payload.knowledgePointCandidates.flatMap((item: any) => (
    isRef(item?.knowledgePointRef, 'knowledge-point') && isText(item.title)
      ? [{ knowledgePointRef: item.knowledgePointRef, title: item.title }]
      : []
  ))
  if (candidates.length !== payload.knowledgePointCandidates.length
    || new Set(candidates.map((candidate: { knowledgePointRef: string }) => candidate.knowledgePointRef)).size !== candidates.length
    || !candidates.some((candidate: { knowledgePointRef: string }) => candidate.knowledgePointRef === payload.recommendedKnowledgePointRef)
    || !candidates.some((candidate: { knowledgePointRef: string }) => candidate.knowledgePointRef === target.knowledgePointRef)) {
    throw new Error('learning_round_invalid_response')
  }
  return {
    target,
    goalVersion: payload.goalVersion,
    recommendedKnowledgePointRef: payload.recommendedKnowledgePointRef,
    knowledgePointCandidates: candidates,
    primaryAction: { code: 'start_learning' },
    recoveryAction: { code: 'return_to_lesson', lessonRef: target.lessonRef },
  }
}

function decodeSwitchConfirmation(value: unknown): LearningRoundSwitchConfirmation | null {
  const payload = unwrap(value)
  if (payload?.view !== 'learning_round_switch_confirmation') return null
  const activeRound = decodeRound(payload.activeRound)
  if (payload.action?.code !== 'confirm_switch'
    || payload.action.activeRoundRef !== activeRound.roundRef
    || !Number.isSafeInteger(payload.action.expectedRoundVersion)
    || payload.action.expectedRoundVersion < 1
    || payload.action.expectedRoundVersion !== activeRound.roundVersion) {
    throw new Error('learning_round_invalid_response')
  }
  return {
    view: 'learning_round_switch_confirmation',
    activeRound,
    action: { code: 'confirm_switch', activeRoundRef: activeRound.roundRef, expectedRoundVersion: activeRound.roundVersion },
  }
}

function decodeRound(value: unknown): LearningRound {
  const payload = unwrap(value)
  const target = decodeTarget(payload?.target)
  const expectedAction = payload?.state === 'active'
    ? 'pause_learning'
    : payload?.state === 'paused'
      ? 'resume_learning'
      : null
  if (!isRef(payload?.roundRef, 'learning-round') || !isHash(payload.goalVersion)
    || !Number.isSafeInteger(payload.roundVersion) || payload.roundVersion < 1
    || expectedAction === null
    || payload.phase !== 'explanation'
    || payload.primaryAction?.code !== expectedAction
    || payload.recoveryAction?.code !== 'return_to_lesson' || payload.recoveryAction.lessonRef !== target.lessonRef
    || !isText(payload.correlationId)) throw new Error('learning_round_invalid_response')
  return {
    roundRef: payload.roundRef, target, goalVersion: payload.goalVersion, roundVersion: payload.roundVersion,
    state: payload.state, phase: 'explanation', primaryAction: { code: payload.primaryAction.code },
    recoveryAction: { code: 'return_to_lesson', lessonRef: target.lessonRef }, correlationId: payload.correlationId,
  }
}

function decodeTarget(value: any): LearningRoundTarget {
  if (!value || value.contract !== 'goal-contract.v1' || value.source !== 'self_lesson'
    || !isRef(value.lessonRef, 'lesson') || !isRef(value.courseRef, 'course')
    || !isText(value.lessonTitle) || !isRef(value.knowledgePointRef, 'knowledge-point') || !isText(value.knowledgePointTitle)
    || !Array.isArray(value.contentRefs) || value.contentRefs.length === 0 || !value.contentRefs.every((ref: unknown) => isRef(ref, 'knowledge-base'))
    || new Set(value.contentRefs).size !== value.contentRefs.length
    || JSON.stringify(value.completionPath) !== JSON.stringify(['explanation', 'micro_assessment', 'teachback', 'spaced_retest'])) {
    throw new Error('learning_round_invalid_response')
  }
  return {
    contract: 'goal-contract.v1', source: 'self_lesson', lessonRef: value.lessonRef, courseRef: value.courseRef,
    lessonTitle: value.lessonTitle, knowledgePointRef: value.knowledgePointRef, knowledgePointTitle: value.knowledgePointTitle,
    contentRefs: [...value.contentRefs], completionPath: ['explanation', 'micro_assessment', 'teachback', 'spaced_retest'],
  }
}

function isFeatureDisabled(error: any): boolean {
  const payload = error?.response?.data
  return error?.response?.status === 404 && (payload?.errorCode === 'feature_disabled'
    || payload?.code === 'feature_disabled' || payload?.data?.code === 'feature_disabled')
}

function decodeErrorRecoveryAction(error: any): LearningRoundRecoveryAction | null {
  const payload = error?.response?.data
  const code = typeof payload?.errorCode === 'string' ? payload.errorCode : payload?.code
  const action = payload?.details?.recoveryAction
  if (!['not_found', 'forbidden', 'invalid_state'].includes(code)
    || action?.code !== 'return_to_lesson'
    || !isRef(action.lessonRef, 'lesson')) return null
  return { code: 'return_to_lesson', lessonRef: action.lessonRef }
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
