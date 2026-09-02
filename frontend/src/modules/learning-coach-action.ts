export type LearningCoachTodayAction = {
  actionRef: string
  title: string
  description: string
  status: 'needs_execution'
  scheduledForLocalDate: string
  missedStreak: number
  reminder: '需要执行行动计划' | null
}

export type LearningCoachActionHttpAdapter = {
  submitReflection(
    roundRef: string,
    answers: { learned: string; uncertain: string },
    idempotencyKey: string,
  ): Promise<{ reflectionRef: string; action: LearningCoachTodayAction }>
  completeAction(actionRef: string, idempotencyKey: string): Promise<{
    actionRef: string
    status: 'completed'
    completedAt: string
  }>
}

type Http = {
  post(path: string, body: unknown, headers: Record<string, string>): Promise<unknown>
  patch(path: string, body: unknown, headers: Record<string, string>): Promise<unknown>
}

/** 反思与行动只能提交服务端签发的 round/action 引用，页面不推导执行状态。 */
export function createLearningCoachActionHttpAdapter(http: Http): LearningCoachActionHttpAdapter {
  return {
    async submitReflection(roundRef, answers, idempotencyKey) {
      const roundId = parseRefId(roundRef, 'learning-round')
      if (!validAnswer(answers.learned) || !validAnswer(answers.uncertain) || !validIdempotencyKey(idempotencyKey)) {
        throw new Error('learning_coach_action_invalid_request')
      }
      const body = unwrap(await http.post(
        `/student/learning-rounds/${roundId}/reflection`,
        { learned: answers.learned.trim(), uncertain: answers.uncertain.trim() },
        { 'Idempotency-Key': idempotencyKey },
      ))
      if (!isRecord(body) || !isRecord(body.reflection) || !exactKeys(body.reflection, ['reflectionRef', 'status'])
        || !isRef(body.reflection.reflectionRef, 'reflection-card') || body.reflection.status !== 'completed'
        || !('action' in body)) throw new Error('learning_coach_action_invalid_response')
      return { reflectionRef: body.reflection.reflectionRef, action: decodeLearningCoachTodayAction(body.action) }
    },
    async completeAction(actionRef, idempotencyKey) {
      const actionId = parseRefId(actionRef, 'action-card')
      if (!validIdempotencyKey(idempotencyKey)) throw new Error('learning_coach_action_invalid_request')
      const body = unwrap(await http.patch(
        `/student/coach-actions/${actionId}/complete`, {}, { 'Idempotency-Key': idempotencyKey },
      ))
      if (!isRecord(body) || !exactKeys(body, ['actionRef', 'status', 'completedAt'])
        || body.actionRef !== actionRef || body.status !== 'completed' || !isIsoInstant(body.completedAt)) {
        throw new Error('learning_coach_action_invalid_response')
      }
      return { actionRef: body.actionRef, status: 'completed', completedAt: body.completedAt }
    },
  }
}

export function decodeLearningCoachTodayAction(value: unknown): LearningCoachTodayAction {
  const missedStreak = isRecord(value) ? value.missedStreak : undefined
  if (!isRecord(value) || !exactKeys(value, ['actionRef', 'title', 'description', 'status', 'scheduledForLocalDate', 'missedStreak', 'reminder'])
    || !isRef(value.actionRef, 'action-card') || !isText(value.title) || !isText(value.description)
    || value.status !== 'needs_execution' || !isLocalDate(value.scheduledForLocalDate)
    || !isNonNegativeSafeInteger(missedStreak)
    || !(value.reminder === null || value.reminder === '需要执行行动计划')
    || (value.reminder === '需要执行行动计划' && missedStreak < 3)) {
    throw new Error('learning_coach_action_invalid_response')
  }
  return {
    actionRef: value.actionRef,
    title: value.title,
    description: value.description,
    status: 'needs_execution',
    scheduledForLocalDate: value.scheduledForLocalDate,
    missedStreak,
    reminder: value.reminder,
  }
}

function parseRefId(ref: string, prefix: 'learning-round' | 'action-card'): number {
  const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(ref)
  const id = Number(match?.[1])
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('learning_coach_action_invalid_request')
  return id
}

function validAnswer(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 12000
}

function validIdempotencyKey(value: string): boolean {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 100
}

function unwrap(value: unknown): unknown {
  return isRecord(value) && 'data' in value ? value.data : value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value)
  return actual.length === keys.length && actual.every(key => keys.includes(key))
}

function isRef(value: unknown, prefix: string): value is string {
  return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value)
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 12000
}

function isLocalDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value)
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isIsoInstant(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value
}
