import { readonly, ref, type DeepReadonly, type Ref } from 'vue'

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

export type PlanItemAction =
  | { kind: 'enter_task'; route: string }
  | { kind: 'commit_and_start'; route: string }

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

export type CommitPlanItemResult = {
  taskRef: string
  replayed: boolean
}

export type FamilyAgreementDecision = 'confirm' | 'reschedule' | 'reject'

export type LearningPlanHttpAdapter = {
  readTodayPlan(): Promise<LearnerTodayPlan>
  commitPlanItem(itemRef: string, idempotencyKey: string): Promise<CommitPlanItemResult>
  listFamilyAgreements(): Promise<FamilyAgreementView[]>
  respondFamilyAgreement(
    agreementRef: string,
    decision: FamilyAgreementDecision,
    idempotencyKey: string,
    scheduledFor?: string,
  ): Promise<FamilyAgreementView>
  listActionCandidates(childId: number): Promise<GuardianActionCandidate[]>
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

/**
 * 计划项启动决策：已有正式任务的候选项直接进入任务，不重复 commit；
 * 普通候选先幂等 commit 物化任务，再进入学习路由。
 */
export async function resolvePlanItemStart(
  item: TodayPlanItem,
  commit: (itemRef: string) => Promise<CommitPlanItemResult>,
): Promise<{ route: string; taskRef: string }> {
  if (item.taskRef) {
    return { route: item.action.route, taskRef: item.taskRef }
  }
  const outcome = await commit(item.itemRef)
  return { route: item.action.route, taskRef: outcome.taskRef }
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
    state.value = { status: 'loading' }
    try {
      void loadPlan()
        .then(plan => {
          if (currentRun !== loadRun) return
          state.value = { status: 'loaded', plan }
        })
        .catch(() => {
          if (currentRun !== loadRun) return
          state.value = { status: 'failed' }
        })
    } catch {
      if (currentRun !== loadRun) return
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
    state.value = { status: 'loading' }
    try {
      void loadAgreements()
        .then(agreements => {
          if (currentRun !== loadRun) return
          state.value = { status: 'loaded', agreements }
        })
        .catch(() => {
          if (currentRun !== loadRun) return
          state.value = { status: 'failed' }
        })
    } catch {
      if (currentRun !== loadRun) return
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
  ) {
    throw new Error('learning_plan_invalid_response')
  }
  return {
    planRef: value.planRef,
    localDate: value.localDate,
    timezone: value.timezone,
    version: value.version,
    changeReason: value.changeReason,
    mainItem: value.mainItem === null ? null : decodeTodayPlanItem(value.mainItem),
    optionalItems: value.optionalItems.map(decodeTodayPlanItem),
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCanonicalRef(value: unknown, prefix: string): value is string {
  return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value)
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
    && (value.kind === 'enter_task' || value.kind === 'commit_and_start')
    && typeof value.route === 'string'
    && value.route.startsWith('/student/')
}
