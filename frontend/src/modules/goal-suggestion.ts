import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type GoalSuggestionCandidate = {
  lessonRef: string
  lessonTitle: string
  knowledgePointRef: string
  title: string
  reasonCode: 'exact_name' | 'contained_name' | 'bigram_overlap' | 'section_heading'
}

export type GoalSuggestion = {
  contract: 'goal-suggestion.v1'
  action: 'preview_goal'
  candidates: readonly GoalSuggestionCandidate[]
}

export type GoalSuggestionOperation = {
  readonly id: number
  readonly sessionEpoch: number
  readonly signal: AbortSignal
}

const reasonCodes = new Set<GoalSuggestionCandidate['reasonCode']>([
  'exact_name',
  'contained_name',
  'bigram_overlap',
  'section_heading',
])

/** A malformed optional suggestion never changes an otherwise valid tutor answer. */
export function decodeGoalSuggestion(value: unknown): GoalSuggestion | null {
  const payload = recordWithExactKeys(value, ['contract', 'action', 'candidates'])
  if (!payload || payload.contract !== 'goal-suggestion.v1' || payload.action !== 'preview_goal' || !Array.isArray(payload.candidates)
    || payload.candidates.length < 1 || payload.candidates.length > 3) return null

  const pairs = new Set<string>()
  const candidates: GoalSuggestionCandidate[] = []
  for (const value of payload.candidates) {
    const candidate = recordWithExactKeys(value, [
      'lessonRef', 'lessonTitle', 'knowledgePointRef', 'title', 'reasonCode', 'versionFence',
    ])
    if (!candidate || !isCanonicalRef(candidate.lessonRef, 'lesson') || !isCanonicalRef(candidate.knowledgePointRef, 'knowledge-point')
      || typeof candidate.lessonTitle !== 'string' || !candidate.lessonTitle.trim()
      || typeof candidate.title !== 'string' || !candidate.title.trim()
      || typeof candidate.reasonCode !== 'string' || !reasonCodes.has(candidate.reasonCode as GoalSuggestionCandidate['reasonCode'])
      || typeof candidate.versionFence !== 'string' || !/^[a-f0-9]{64}$/.test(candidate.versionFence)) return null
    const pair = `${candidate.lessonRef}|${candidate.knowledgePointRef}`
    if (pairs.has(pair)) return null
    pairs.add(pair)
    // versionFence is a response-integrity fence only; this client never stores or sends it.
    candidates.push({
      lessonRef: candidate.lessonRef,
      lessonTitle: candidate.lessonTitle.trim(),
      knowledgePointRef: candidate.knowledgePointRef,
      title: candidate.title.trim(),
      reasonCode: candidate.reasonCode as GoalSuggestionCandidate['reasonCode'],
    })
  }
  return { contract: 'goal-suggestion.v1', action: 'preview_goal', candidates }
}

/**
 * Owns the abortable, session-bound lifecycle for one assistant-message suggestion.
 * Preview itself remains owned by the existing LearningRound resource.
 */
export function createGoalSuggestionResource() {
  let controller: AbortController | undefined
  let operationId = 0
  const invalidate = () => {
    ++operationId
    controller?.abort()
    controller = undefined
  }
  const unsubscribe = subscribeSessionEpoch(() => invalidate())

  const begin = (): GoalSuggestionOperation => {
    controller?.abort()
    controller = new AbortController()
    return { id: ++operationId, sessionEpoch: captureSessionEpoch(), signal: controller.signal }
  }

  const isCurrent = (operation: GoalSuggestionOperation) => {
    return isActive(operation) && !operation.signal.aborted
  }

  const isActive = (operation: GoalSuggestionOperation) => {
    return operation.id === operationId && operation.signal === controller?.signal
      && isSessionEpochCurrent(operation.sessionEpoch)
  }

  const decodeCurrent = (operation: GoalSuggestionOperation, value: unknown) => {
    return isCurrent(operation) ? decodeGoalSuggestion(value) : null
  }

  const abort = () => controller?.abort()

  const dispose = () => {
    invalidate()
    unsubscribe()
  }

  return { begin, isActive, isCurrent, decodeCurrent, abort, invalidate, dispose }
}

function recordWithExactKeys(value: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const actual = Object.keys(record)
  return actual.length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(record, key)) ? record : null
}

function isCanonicalRef(value: unknown, prefix: 'lesson' | 'knowledge-point'): value is string {
  if (typeof value !== 'string') return false
  const id = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value)?.[1]
  return id !== undefined && Number.isSafeInteger(Number(id))
}
