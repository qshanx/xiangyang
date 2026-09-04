import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent } from './auth-session.ts'
import { decodeLearningCoachTodayAction, type LearningCoachTodayAction } from './learning-coach-action.ts'

/**
 * 今日学习（LearningPlan）前端契约。
 * 所有 HTTP 响应先经严格运行时解码再进入视图；任何 any 直渲都是缺陷。
 */

export type PlanItemSourceType =
  | 'teacher_assignment'
  | 'spaced_retest'
  | 'unmastered_reinforcement'
  | 'course_next_lesson'
  | 'family_agreement'
  | 'student_choice'

/** 后端只给领域目标；Vue 路由只能在页面边缘映射，绝不进入计划快照。 */
export type PlanItemTarget =
  | { kind: 'teacher_task'; taskRef: string }
  | { kind: 'spaced_retest'; taskRef: string; cycleRef: string; lessonRef: string }
  | { kind: 'course_lesson'; lessonRef: string }
  | { kind: 'reinforcement_practice'; lessonRef: string; chapterRef: string; knowledgePointRef: string }

export type PlanItemAction =
  | { kind: 'enter_task'; target: PlanItemTarget }
  | { kind: 'commit_plan_item'; target: PlanItemTarget }

export type TodayPlanItem = {
  itemRef: string
  candidateKey: string
  sourceType: PlanItemSourceType
  title: string
  description: string | null
  scheduledFor: string | null
  priorityTier: number
  priorityReason: string
  role: 'main' | 'optional'
  taskRef?: string
  action: PlanItemAction
}

export type LearningPlanChangeReason =
  | 'initial'
  | 'main_item_completed'
  | 'urgent_teacher_task'
  | 'retest_due'
  | 'family_agreement_confirmed'
  | 'student_commit'

export type LearnerTodayPlan = {
  planRef: string
  localDate: string
  timezone: string
  version: number
  changeReason: LearningPlanChangeReason
  mainItem: TodayPlanItem | null
  optionalItems: TodayPlanItem[]
  /** 反思卡生成的行动是独立事实，不混入 LearningPlan item。 */
  coachAction: LearningCoachTodayAction | null
}

export type FamilyAgreementStatus = 'proposed' | 'confirmed' | 'rejected' | 'invalidated'

export type FamilyAgreementView = {
  agreementRef: string
  itemRef: string
  parentRef: string
  learnerRef: string
  title: string
  description: string | null
  proposedFor: string
  confirmedFor: string | null
  /** 服务端权威时间：提议写入时刻。 */
  proposedAt: string
  /** 状态实际离开 proposed 的服务端时间；proposed 状态为 null。 */
  statusChangedAt: string | null
  /** 仅 confirmed 有值。 */
  confirmedAt: string | null
  status: FamilyAgreementStatus
  stateVersion: number
}

export type GuardianActionCandidate = {
  itemRef: string
  candidateKey: string
  sourceType: PlanItemSourceType
  title: string
  description: string | null
  scheduledFor: string | null
}

export type GuardianFamilyAgreementItem = {
  agreementRef: string
  candidate: { safeTitle: string; type: PlanItemSourceType }
  status: FamilyAgreementStatus
  proposedAt: string
  proposedFor: string
  confirmedAt?: string
  confirmedFor?: string
  statusChangedAt: string | null
  effectiveStatusAt: string
  isRescheduled: boolean
}

export type GuardianFamilyAgreementsPage = {
  asOf: string
  items: GuardianFamilyAgreementItem[]
  nextCursor: string | null
}

/** 续页失败也必须撤销已展示内容，避免撤权后旧数据继续留在屏幕上。 */
export function guardianFamilyAgreementLoadFailedState(): {
  status: 'failed'
  items: GuardianFamilyAgreementItem[]
  nextCursor: null
  loadingMore: false
} {
  return { status: 'failed', items: [], nextCursor: null, loadingMore: false }
}

export type CommitPlanItemResult = {
  taskRef: string
  replayed: boolean
}

export type FamilyAgreementDecision = 'confirm' | 'reschedule' | 'reject'

export type LearningPlanHttpAdapter = {
  readTodayPlan(): Promise<LearnerTodayPlan>
  commitPlanItem(itemRef: string, idempotencyKey: string): Promise<CommitPlanItemResult>
  selectPlanCandidate(candidateKey: string, idempotencyKey: string): Promise<void>
  listFamilyAgreements(): Promise<FamilyAgreementView[]>
  respondFamilyAgreement(
    agreementRef: string,
    decision: FamilyAgreementDecision,
    idempotencyKey: string,
    scheduledFor?: string,
  ): Promise<FamilyAgreementView>
  listActionCandidates(childId: number): Promise<GuardianActionCandidate[]>
  listGuardianFamilyAgreements(childId: number, cursor?: string): Promise<GuardianFamilyAgreementsPage>
  proposeFamilyAgreement(
    childId: number,
    input: { itemRef: string; proposedFor: string },
    idempotencyKey: string,
  ): Promise<FamilyAgreementView>
}

type Http = {
  get(path: string): Promise<unknown>
  post(path: string, body: unknown, headers: Record<string, string>): Promise<unknown>
  patch(path: string, body: unknown, headers: Record<string, string>): Promise<unknown>
}

export function createLearningPlanHttpAdapter(http: Http): LearningPlanHttpAdapter {
  return {
    async readTodayPlan() {
      return decodeLearnerTodayPlan(unwrap(await http.get('/student/today-learning')))
    },
    async commitPlanItem(itemRef, idempotencyKey) {
      const itemId = parseRefId(itemRef, 'plan-item')
      const body = unwrap(await http.post(
        `/student/today-learning/items/${itemId}/commit`,
        {},
        { 'Idempotency-Key': idempotencyKey },
      ))
      if (!isRecord(body) || !isCanonicalRef(body.taskRef, 'daily-task')) {
        throw new Error('learning_plan_invalid_response')
      }
      return { taskRef: body.taskRef, replayed: body.replayed === true }
    },
    async selectPlanCandidate(candidateKey, idempotencyKey) {
      if (!candidateKey.trim()) throw new Error('learning_plan_invalid_request')
      const body = unwrap(await http.post('/student/today-learning/choices', { candidateKey }, { 'Idempotency-Key': idempotencyKey }))
      if (!isRecord(body) || !isCanonicalRef(body.choiceRef, 'student-choice')) {
        throw new Error('learning_plan_invalid_response')
      }
    },
    async listFamilyAgreements() {
      const body = unwrap(await http.get('/student/family-agreements'))
      if (!isRecord(body) || !Array.isArray(body.agreements)) {
        throw new Error('learning_plan_invalid_response')
      }
      return body.agreements.map(decodeFamilyAgreement)
    },
    async respondFamilyAgreement(agreementRef, decision, idempotencyKey, scheduledFor) {
      const agreementId = parseRefId(agreementRef, 'family-agreement')
      const payload: Record<string, unknown> = { decision }
      if (decision === 'reschedule') {
        if (!scheduledFor || !isIsoInstant(scheduledFor)) {
          throw new Error('learning_plan_invalid_request')
        }
        payload.scheduledFor = scheduledFor
      }
      return decodeFamilyAgreement(unwrap(await http.patch(
        `/student/family-agreements/${agreementId}`,
        payload,
        { 'Idempotency-Key': idempotencyKey },
      )))
    },
    async listActionCandidates(childId) {
      if (!Number.isSafeInteger(childId) || childId <= 0) {
        throw new Error('learning_plan_invalid_request')
      }
      const body = unwrap(await http.get(`/parent/children/${childId}/action-candidates`))
      if (!isRecord(body) || !Array.isArray(body.candidates)) {
        throw new Error('learning_plan_invalid_response')
      }
      return body.candidates.map(decodeGuardianActionCandidate)
    },
    async listGuardianFamilyAgreements(childId, cursor) {
      if (!Number.isSafeInteger(childId) || childId <= 0 || (cursor !== undefined && !cursor.trim())) {
        throw new Error('learning_plan_invalid_request')
      }
      const suffix = cursor === undefined ? '' : `?cursor=${encodeURIComponent(cursor)}`
      return decodeGuardianFamilyAgreementsPage(unwrap(await http.get(
        `/parent/children/${childId}/family-agreements${suffix}`,
      )))
    },
    async proposeFamilyAgreement(childId, input, idempotencyKey) {
      if (!Number.isSafeInteger(childId) || childId <= 0
        || !input.itemRef.trim() || !isIsoInstant(input.proposedFor)) {
        throw new Error('learning_plan_invalid_request')
      }
      return decodeFamilyAgreement(unwrap(await http.post(
        `/parent/children/${childId}/family-agreements`,
        { itemRef: input.itemRef, proposedFor: input.proposedFor },
        { 'Idempotency-Key': idempotencyKey },
      )))
    },
  }
}

/** 学生侧约定可执行动作：仅 proposed 可回应；invalidated 必须等家长重选。 */
export function agreementActions(agreement: FamilyAgreementView): FamilyAgreementDecision[] {
  return agreement.status === 'proposed' ? ['confirm', 'reschedule', 'reject'] : []
}

export function parseRefId(ref: string, prefix: 'plan-item' | 'family-agreement'): number {
  const matched = new RegExp(`^${prefix}:(\\d+)$`).exec(ref)
  const id = Number(matched?.[1])
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('learning_plan_invalid_request')
  return id
}

/* ─── 视图资源：加载/成功/失败三态 + 重试 ─── */

export type TodayPlanViewState =
  | { status: 'loading' }
  | { status: 'loaded'; plan: LearnerTodayPlan }
  | { status: 'failed' }

export type TodayPlanResource = {
  state: DeepReadonly<Ref<TodayPlanViewState>>
  refresh(): void
}

export function createTodayPlanResource(
  loadPlan: () => Promise<LearnerTodayPlan>,
): TodayPlanResource {
  const state = ref<TodayPlanViewState>({ status: 'loading' })
  let loadRun = 0

  function refresh() {
    const currentRun = ++loadRun
    const sessionEpoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    try {
      void loadPlan()
        .then(plan => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'loaded', plan }
        })
        .catch(() => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'failed' }
        })
    } catch {
      if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
      state.value = { status: 'failed' }
    }
  }

  return { state: readonly(state), refresh }
}

export type FamilyAgreementsViewState =
  | { status: 'loading' }
  | { status: 'loaded'; agreements: FamilyAgreementView[] }
  | { status: 'failed' }

export type FamilyAgreementsResource = {
  state: DeepReadonly<Ref<FamilyAgreementsViewState>>
  refresh(): void
}

export function createFamilyAgreementsResource(
  loadAgreements: () => Promise<FamilyAgreementView[]>,
): FamilyAgreementsResource {
  const state = ref<FamilyAgreementsViewState>({ status: 'loading' })
  let loadRun = 0

  function refresh() {
    const currentRun = ++loadRun
    const sessionEpoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    try {
      void loadAgreements()
        .then(agreements => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'loaded', agreements }
        })
        .catch(() => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'failed' }
        })
    } catch {
      if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
      state.value = { status: 'failed' }
    }
  }

  return { state: readonly(state), refresh }
}

/* ─── 运行时解码 ─── */

function unwrap(response: unknown): unknown {
  // TransformInterceptor 把所有响应包在 { data } 里；request 拦截器已取过一层 body。
  if (isRecord(response) && 'data' in response) return response.data
  return response
}

function decodeLearnerTodayPlan(value: unknown): LearnerTodayPlan {
  if (
    !isRecord(value)
    || !isCanonicalRef(value.planRef, 'learning-plan')
    || !isLocalDate(value.localDate)
    || typeof value.timezone !== 'string'
    || !value.timezone.trim()
    || !isPositiveInt(value.version)
    || !isChangeReason(value.changeReason)
    || !Array.isArray(value.optionalItems)
    || !('coachAction' in value)
  ) {
    throw new Error('learning_plan_invalid_response')
  }
  const mainItem = value.mainItem === null ? null : decodeTodayPlanItem(value.mainItem)
  const optionalItems = value.optionalItems.map(decodeTodayPlanItem)
  const coachAction = value.coachAction === null ? null : decodeLearningCoachTodayAction(value.coachAction)
  if ((mainItem !== null && mainItem.role !== 'main')
    || optionalItems.some(item => item.role !== 'optional')) {
    throw new Error('learning_plan_invalid_response')
  }
  return {
    planRef: value.planRef,
    localDate: value.localDate,
    timezone: value.timezone,
    version: value.version,
    changeReason: value.changeReason,
    mainItem,
    optionalItems,
    coachAction,
  }
}

function decodeTodayPlanItem(value: unknown): TodayPlanItem {
  if (
    !isRecord(value)
    || !isCanonicalRef(value.itemRef, 'plan-item')
    || typeof value.candidateKey !== 'string'
    || !value.candidateKey.trim()
    || !isSourceType(value.sourceType)
    || typeof value.title !== 'string'
    || !value.title.trim()
    || !(value.description === null || typeof value.description === 'string')
    || !(value.scheduledFor === null || isIsoInstant(value.scheduledFor))
    || !isPositiveInt(value.priorityTier)
    || typeof value.priorityReason !== 'string'
    || (value.role !== 'main' && value.role !== 'optional')
    || !(value.taskRef === undefined || isCanonicalRef(value.taskRef, 'daily-task'))
    || !isAction(value.action)
  ) {
    throw new Error('learning_plan_invalid_response')
  }
  return {
    itemRef: value.itemRef,
    candidateKey: value.candidateKey,
    sourceType: value.sourceType,
    title: value.title,
    description: value.description,
    scheduledFor: value.scheduledFor,
    priorityTier: value.priorityTier,
    priorityReason: value.priorityReason,
    role: value.role,
    ...(value.taskRef === undefined ? {} : { taskRef: value.taskRef }),
    action: value.action,
  }
}

function decodeFamilyAgreement(value: unknown): FamilyAgreementView {
  if (
    !isRecord(value)
    || !isCanonicalRef(value.agreementRef, 'family-agreement')
    || typeof value.itemRef !== 'string'
    || !value.itemRef.trim()
    || !isCanonicalRef(value.parentRef, 'parent')
    || !isCanonicalRef(value.learnerRef, 'student')
    || typeof value.title !== 'string'
    || !value.title.trim()
    || !(value.description === null || typeof value.description === 'string')
    || !isIsoInstant(value.proposedFor)
    || !(value.confirmedFor === null || isIsoInstant(value.confirmedFor))
    || !isIsoInstant(value.proposedAt)
    || !(value.statusChangedAt === null || isIsoInstant(value.statusChangedAt))
    || !(value.confirmedAt === null || isIsoInstant(value.confirmedAt))
    || !isAgreementStatus(value.status)
    || !isPositiveInt(value.stateVersion)
  ) {
    throw new Error('learning_plan_invalid_response')
  }
  return {
    agreementRef: value.agreementRef,
    itemRef: value.itemRef,
    parentRef: value.parentRef,
    learnerRef: value.learnerRef,
    title: value.title,
    description: value.description,
    proposedFor: value.proposedFor,
    confirmedFor: value.confirmedFor,
    proposedAt: value.proposedAt,
    statusChangedAt: value.statusChangedAt,
    confirmedAt: value.confirmedAt,
    status: value.status,
    stateVersion: value.stateVersion,
  }
}

function decodeGuardianActionCandidate(value: unknown): GuardianActionCandidate {
  if (
    !isRecord(value)
    || typeof value.itemRef !== 'string'
    || !value.itemRef.trim()
    || typeof value.candidateKey !== 'string'
    || !value.candidateKey.trim()
    || !isSourceType(value.sourceType)
    || typeof value.title !== 'string'
    || !value.title.trim()
    || !(value.description === null || typeof value.description === 'string')
    || !(value.scheduledFor === null || isIsoInstant(value.scheduledFor))
  ) {
    throw new Error('learning_plan_invalid_response')
  }
  return {
    itemRef: value.itemRef,
    candidateKey: value.candidateKey,
    sourceType: value.sourceType,
    title: value.title,
    description: value.description,
    scheduledFor: value.scheduledFor,
  }
}

function decodeGuardianFamilyAgreementsPage(value: unknown): GuardianFamilyAgreementsPage {
  if (!isRecord(value) || !isIsoInstant(value.asOf) || !Array.isArray(value.items)
    || !(value.nextCursor === null || (typeof value.nextCursor === 'string' && value.nextCursor.trim()))) {
    throw new Error('learning_plan_invalid_response')
  }
  return { asOf: value.asOf, items: value.items.map(decodeGuardianFamilyAgreement), nextCursor: value.nextCursor }
}

function decodeGuardianFamilyAgreement(value: unknown): GuardianFamilyAgreementItem {
  const allowed = ['agreementRef', 'candidate', 'status', 'proposedAt', 'proposedFor', 'confirmedAt', 'confirmedFor', 'statusChangedAt', 'effectiveStatusAt', 'isRescheduled']
  if (!isRecord(value) || Object.keys(value).some(key => !allowed.includes(key))
    || !isCanonicalRef(value.agreementRef, 'family-agreement') || !isRecord(value.candidate)
    || Object.keys(value.candidate).some(key => key !== 'safeTitle' && key !== 'type')
    || typeof value.candidate.safeTitle !== 'string' || !value.candidate.safeTitle.trim()
    || !isSourceType(value.candidate.type) || !isAgreementStatus(value.status)
    || !isIsoInstant(value.proposedAt) || !isIsoInstant(value.proposedFor)
    || !(value.confirmedAt === undefined || isIsoInstant(value.confirmedAt))
    || !(value.confirmedFor === undefined || isIsoInstant(value.confirmedFor))
    || !(value.statusChangedAt === null || isIsoInstant(value.statusChangedAt))
    || !isIsoInstant(value.effectiveStatusAt) || typeof value.isRescheduled !== 'boolean'
    || (value.status === 'confirmed' && (!isIsoInstant(value.confirmedAt) || !isIsoInstant(value.confirmedFor)
      || !isIsoInstant(value.statusChangedAt)
      || value.isRescheduled !== (value.confirmedFor !== value.proposedFor)))
    || (value.status === 'proposed' && (value.confirmedAt !== undefined || value.confirmedFor !== undefined
      || value.statusChangedAt !== null || value.isRescheduled || value.effectiveStatusAt !== value.proposedAt))
    || ((value.status === 'rejected' || value.status === 'invalidated')
      && (value.confirmedAt !== undefined || value.confirmedFor !== undefined
        || !isIsoInstant(value.statusChangedAt) || value.isRescheduled
        || value.effectiveStatusAt !== value.statusChangedAt))) {
    throw new Error('learning_plan_invalid_response')
  }
  return {
    agreementRef: value.agreementRef,
    candidate: { safeTitle: value.candidate.safeTitle, type: value.candidate.type },
    status: value.status,
    proposedAt: value.proposedAt,
    proposedFor: value.proposedFor,
    ...(value.confirmedAt === undefined ? {} : { confirmedAt: value.confirmedAt }),
    ...(value.confirmedFor === undefined ? {} : { confirmedFor: value.confirmedFor }),
    statusChangedAt: value.statusChangedAt,
    effectiveStatusAt: value.effectiveStatusAt,
    isRescheduled: value.isRescheduled,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCanonicalRef(value: unknown, prefix: string): value is string {
  if (typeof value !== 'string' || !new RegExp(`^${prefix}:[1-9]\\d*$`).test(value)) return false
  const numeric = Number(value.slice(prefix.length + 1))
  return Number.isSafeInteger(numeric) && numeric > 0
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function isLocalDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isIsoInstant(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
}

function isSourceType(value: unknown): value is PlanItemSourceType {
  return value === 'teacher_assignment'
    || value === 'spaced_retest'
    || value === 'unmastered_reinforcement'
    || value === 'course_next_lesson'
    || value === 'family_agreement'
    || value === 'student_choice'
}

function isChangeReason(value: unknown): value is LearningPlanChangeReason {
  return value === 'initial'
    || value === 'main_item_completed'
    || value === 'urgent_teacher_task'
    || value === 'retest_due'
    || value === 'family_agreement_confirmed'
    || value === 'student_commit'
}

function isAgreementStatus(value: unknown): value is FamilyAgreementStatus {
  return value === 'proposed'
    || value === 'confirmed'
    || value === 'rejected'
    || value === 'invalidated'
}

function isAction(value: unknown): value is PlanItemAction {
  return isRecord(value)
    && (value.kind === 'enter_task' || value.kind === 'commit_plan_item')
    && Object.keys(value).length === 2
    && isPlanItemTarget(value.target)
}

function isPlanItemTarget(value: unknown): value is PlanItemTarget {
  if (!isRecord(value) || typeof value.kind !== 'string') return false
  if (value.kind === 'teacher_task') {
    return Object.keys(value).length === 2 && isCanonicalRef(value.taskRef, 'daily-task')
  }
  if (value.kind === 'spaced_retest') {
    return Object.keys(value).length === 4
      && isCanonicalRef(value.taskRef, 'daily-task')
      && isCanonicalRef(value.cycleRef, 'learning-evidence')
      && isCanonicalRef(value.lessonRef, 'lesson')
  }
  if (value.kind === 'course_lesson') {
    return Object.keys(value).length === 2 && isCanonicalRef(value.lessonRef, 'lesson')
  }
  return value.kind === 'reinforcement_practice'
    && Object.keys(value).length === 4
    && isCanonicalRef(value.lessonRef, 'lesson')
    && isCanonicalRef(value.chapterRef, 'chapter')
    && isCanonicalRef(value.knowledgePointRef, 'knowledge-point')
}
