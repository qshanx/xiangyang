import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type LearningInsightStage =
  | 'insufficient_data'
  | 'needs_reinforcement'
  | 'awaiting_teachback'
  | 'initial_mastery'
  | 'stable_mastery'

export type LearningInsightProjection = {
  learnerRef: string
  status: 'insufficient_data' | 'observed'
  freshness: 'current' | 'updating'
  masteryStatus?: 'current' | 'rebuild_required' | 'insufficient_data'
  knowledgePoints: Array<{
    stage: LearningInsightStage
    masteryIndex?: number | null
    masteryBand?: MasteryBand
    evidenceSummary?: MasteryEvidenceSummary
  }>
}

export type MasteryBand = 'insufficient_data' | 'needs_foundation' | 'needs_consolidation' | 'initial_mastery' | 'stable_mastery'
export type MasteryEvidenceSummary = {
  hasCurrentAssessment: boolean
  hasPassedTeachback: boolean
  hasStableRetest: boolean
}

export type AuthorizedLearningLearner = {
  learnerRef: string
  displayName: string
  assignments: Array<{ classRef: string; className: string }>
}

export type AuthorizedLearningLearnerList = {
  learners: AuthorizedLearningLearner[]
  auditRef: string
}

export type AuthorizedTeachingClass = {
  classRef: string
  displayName: string
  learnerCount: number
  accessScope: AuthorizedTeachingClassAccessScope
}

export type AuthorizedTeachingClassAccessScope =
  | { role: 'head_teacher'; coverage: 'class_summary' }
  | { role: 'subject'; coverage: 'subject_summary'; subjectRefs: string[] }

export type AuthorizedTeachingClassList = {
  classes: AuthorizedTeachingClass[]
  auditRef: string
}

export type LearningAccessMode = 'shared_self' | 'guardian_binding'

export type BoundLearningLearner = {
  learnerRef: string
  displayName: string
  accessMode: LearningAccessMode
}

export type BoundLearningLearnerList = {
  learners: BoundLearningLearner[]
  auditRef: string
}

export type BoundLearnerPresentation =
  | {
      kind: 'shared_self'
      canSelectLearner: false
      learnerRef: string
    }
  | {
      kind: 'guardian_binding'
      canSelectLearner: boolean
      learnerRef: null
    }

export type TeacherWorklistAttention =
  | 'needs_reinforcement'
  | 'awaiting_teachback'
  | 'insufficient_data'
  | 'none'

export type TeacherWorklist = {
  classRef: string
  className: string
  learners: Array<{
    learnerRef: string
    displayName: string
    attention: TeacherWorklistAttention
    freshness: 'current' | 'updating'
    asOf: string | null
    stages: {
      needsReinforcement: number
      awaitingTeachback: number
      initialMastery: number
      stableMastery: number
    }
  }>
}

export type GuardianWrongQuestionSummary =
  | { child: { displayName: string }; generatedAt: string; freshness: 'current'; subjects: Array<{ subject: string; totalWrong: number; pendingCorrection: number; corrected: number; unclassifiedWrong: number; updatedAt: string; knowledgePoints: Array<{ name: string; totalWrong: number; pendingCorrection: number; corrected: number; updatedAt: string }> }> }
  | { freshness: 'unavailable'; subjects: [] }

export type AuthorizedLearningLearnerListViewState =
  | { status: 'loading' }
  | { status: 'loaded'; result: AuthorizedLearningLearnerList }
  | { status: 'failed' }

export type AuthorizedLearningLearnerListResource = {
  state: DeepReadonly<Ref<AuthorizedLearningLearnerListViewState>>
  refresh(): void
}

export type AuthorizedTeachingClassListViewState =
  | { status: 'loading' }
  | { status: 'loaded'; result: AuthorizedTeachingClassList }
  | { status: 'empty' }
  | { status: 'failed' }

export type AuthorizedTeachingClassListResource = {
  state: DeepReadonly<Ref<AuthorizedTeachingClassListViewState>>
  refresh(): void
}

export type BoundLearningLearnerListViewState =
  | { status: 'loading' }
  | { status: 'loaded'; result: BoundLearningLearnerList }
  | { status: 'failed' }

export type BoundLearningLearnerListResource = {
  state: DeepReadonly<Ref<BoundLearningLearnerListViewState>>
  refresh(): void
}

export type TeacherWorklistViewState =
  | { status: 'loading' }
  | { status: 'loaded'; result: TeacherWorklist }
  | { status: 'failed' }

export type TeacherWorklistResource = {
  state: DeepReadonly<Ref<TeacherWorklistViewState>>
  refresh(): void
}

export type LearningInsightAudience =
  | { role: 'student' }
  | { role: 'parent'; learnerId: number }
  | { role: 'teacher'; learnerId: number }

export type LearningInsightRequestOptions = { signal?: AbortSignal }

export type LearningInsightHttpAdapter = {
  read(audience: LearningInsightAudience, options?: LearningInsightRequestOptions): Promise<LearningInsightProjection>
  listAuthorizedLearners(options?: LearningInsightRequestOptions): Promise<AuthorizedLearningLearnerList>
  listAuthorizedClasses(options?: LearningInsightRequestOptions): Promise<AuthorizedTeachingClassList>
  listBoundLearners(): Promise<BoundLearningLearnerList>
  readTeacherWorklist(classId: number): Promise<TeacherWorklist>
  readGuardianWrongQuestionSummary(childId: number, expectedDisplayName: string): Promise<GuardianWrongQuestionSummary>
}

export type LearningInsightSummary = {
  state: 'insufficient_data' | 'observed'
  title: string
  description: string
  freshnessLabel: '画像更新中' | null
  masteryStatus?: 'current' | 'rebuild_required' | 'insufficient_data'
  evidenceNote?: string | null
  groups: Array<{
    stage: LearningInsightStage
    label: string
    count: number
  }>
}

export function describeBoundLearnerPresentation(
  learners: readonly BoundLearningLearner[],
): BoundLearnerPresentation {
  if (learners.length === 1 && learners[0].accessMode === 'shared_self') {
    return {
      kind: 'shared_self',
      canSelectLearner: false,
      learnerRef: learners[0].learnerRef,
    }
  }
  return {
    kind: 'guardian_binding',
    canSelectLearner: learners.length > 1,
    learnerRef: null,
  }
}

export type LearningInsightViewState =
  | { status: 'loading' }
  | { status: 'loaded'; summary: LearningInsightSummary }
  | { status: 'failed' }

export type LearningInsightPageResource = {
  state: DeepReadonly<Ref<LearningInsightViewState>>
  refresh(): void
  load<TPage>(loadPage: () => Promise<TPage>): Promise<TPage>
}

const visibleStages = [
  { stage: 'needs_reinforcement', label: '需要强化' },
  { stage: 'awaiting_teachback', label: '等待思路阐述' },
  { stage: 'initial_mastery', label: '初步掌握' },
  { stage: 'stable_mastery', label: '稳定掌握' },
  { stage: 'insufficient_data', label: '证据积累中' },
] as const
const learningInsightStages = new Set<LearningInsightStage>(visibleStages.map(item => item.stage))

export function createLearningInsightHttpAdapter(
  request: (path: string, options?: LearningInsightRequestOptions) => Promise<{ data: unknown }>,
): LearningInsightHttpAdapter {
  return {
    async read(audience, options) {
      const path = audience.role === 'student'
        ? '/student/learning-insight'
        : audience.role === 'parent'
          ? `/parent/children/${audience.learnerId}/learning-insight`
          : `/teacher/students/${audience.learnerId}/learning-insight`
      const projection = decodeLearningInsightProjection((await request(path, options)).data)
      if (
        audience.role !== 'student'
        && projection.learnerRef !== `student:${audience.learnerId}`
      ) {
        throw new Error('learning_insight_learner_mismatch')
      }
      return projection
    },
    async listAuthorizedLearners(options) {
      return decodeAuthorizedLearningLearnerList(
        (await request('/teacher/learning-students', options)).data,
      )
    },
    async listAuthorizedClasses(options) {
      return decodeAuthorizedTeachingClassList(
        (await request('/teacher/authorized-classes', options)).data,
      )
    },
    async listBoundLearners() {
      return decodeBoundLearningLearnerList(
        (await request('/parent/learning-children')).data,
      )
    },
    async readTeacherWorklist(classId) {
      if (!Number.isSafeInteger(classId) || classId <= 0) {
        throw new Error('learning_insight_invalid_request')
      }
      return decodeTeacherWorklist(
        (await request(`/teacher/classes/${classId}/learning-worklist`)).data,
        classId,
      )
    },
    async readGuardianWrongQuestionSummary(childId, expectedDisplayName) {
      if (!Number.isSafeInteger(childId) || childId <= 0 || !expectedDisplayName.trim()) throw new Error('wrong_summary_invalid_request')
      const result = decodeGuardianWrongQuestionSummary((await request(`/parent/children/${childId}/wrong-question-summary`)).data)
      if (result.freshness === 'current' && result.child.displayName !== expectedDisplayName.trim()) throw new Error('wrong_summary_child_mismatch')
      return result
    },
  }
}

export function createGuardianWrongQuestionSummaryResource(load: () => Promise<GuardianWrongQuestionSummary>) {
  const state = ref<
    | { status: 'loading' }
    | { status: 'failed' }
    | { status: 'loaded'; result: GuardianWrongQuestionSummary }
  >({ status: 'loading' })
  let run = 0
  function refresh() {
    const current = ++run
    const epoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    void load().then(result => {
      if (current === run && isSessionEpochCurrent(epoch)) state.value = { status: 'loaded', result }
    }).catch(() => {
      if (current === run && isSessionEpochCurrent(epoch)) state.value = { status: 'failed' }
    })
  }
  function invalidate() { run += 1; state.value = { status: 'failed' } }
  const dispose = subscribeSessionEpoch(invalidate)
  return { state: readonly(state), refresh, invalidate, dispose }
}

export function createAuthorizedLearningLearnerListResource(
  loadLearners: () => Promise<AuthorizedLearningLearnerList>,
): AuthorizedLearningLearnerListResource {
  const state = ref<AuthorizedLearningLearnerListViewState>({ status: 'loading' })
  let loadRun = 0

  function refresh() {
    const currentRun = ++loadRun
    const sessionEpoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    try {
      void loadLearners()
        .then(result => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'loaded', result }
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

export function createAuthorizedTeachingClassListResource(
  loadClasses: () => Promise<AuthorizedTeachingClassList>,
): AuthorizedTeachingClassListResource {
  const state = ref<AuthorizedTeachingClassListViewState>({ status: 'loading' })
  let loadRun = 0

  function refresh() {
    const currentRun = ++loadRun
    const sessionEpoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    try {
      void loadClasses()
        .then(result => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'loaded', result }
        })
        .catch(error => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = typeof error === 'object'
            && error !== null
            && 'response' in error
            && (error as { response?: { status?: unknown } }).response?.status === 403
            ? { status: 'empty' }
            : { status: 'failed' }
        })
    } catch {
      if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
      state.value = { status: 'failed' }
    }
  }

  return { state: readonly(state), refresh }
}

export function createBoundLearningLearnerListResource(
  loadLearners: () => Promise<BoundLearningLearnerList>,
): BoundLearningLearnerListResource {
  const state = ref<BoundLearningLearnerListViewState>({ status: 'loading' })
  let loadRun = 0

  function refresh() {
    const currentRun = ++loadRun
    const sessionEpoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    try {
      void loadLearners()
        .then(result => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'loaded', result }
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

export function createLearningInsightPageResource(
  loadInsight: () => Promise<LearningInsightProjection>,
): LearningInsightPageResource {
  const state = ref<LearningInsightViewState>({ status: 'loading' })
  let loadRun = 0

  function refresh() {
    const currentRun = ++loadRun
    const sessionEpoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    try {
      void loadInsight()
        .then(projection => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'loaded', summary: summarizeLearningInsight(projection) }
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

  return {
    state: readonly(state),
    refresh,
    load<TPage>(loadPage: () => Promise<TPage>): Promise<TPage> {
      refresh()
      return loadPage()
    },
  }
}

export function createTeacherWorklistResource(
  loadWorklist: () => Promise<TeacherWorklist>,
): TeacherWorklistResource {
  const state = ref<TeacherWorklistViewState>({ status: 'loading' })
  let loadRun = 0

  function refresh() {
    const currentRun = ++loadRun
    const sessionEpoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    try {
      void loadWorklist()
        .then(result => {
          if (currentRun !== loadRun || !isSessionEpochCurrent(sessionEpoch)) return
          state.value = { status: 'loaded', result }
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

function decodeLearningInsightProjection(value: unknown): LearningInsightProjection {
  if (
    !isRecord(value)
    || !isCanonicalRef(value.learnerRef, 'student')
    || (value.status !== 'insufficient_data' && value.status !== 'observed')
    || (value.freshness !== 'current' && value.freshness !== 'updating')
    || !Array.isArray(value.knowledgePoints)
  ) {
    throw new Error('learning_insight_invalid_response')
  }
  const masteryStatus = value.masteryStatus
  if (masteryStatus !== undefined && !isMasteryStatus(masteryStatus)) {
    throw new Error('learning_insight_invalid_response')
  }
  const knowledgePoints = value.knowledgePoints.map(item => {
    if (
      !isRecord(item)
      || typeof item.stage !== 'string'
      || !learningInsightStages.has(item.stage as LearningInsightStage)
    ) {
      throw new Error('learning_insight_invalid_response')
    }
    const rawMasteryIndex = item.masteryIndex
    const masteryBand = item.masteryBand
    const evidenceSummary = item.evidenceSummary
    if (
      (rawMasteryIndex !== undefined && rawMasteryIndex !== null && (typeof rawMasteryIndex !== 'number' || !Number.isSafeInteger(rawMasteryIndex) || rawMasteryIndex < 0 || rawMasteryIndex > 100))
      || (masteryBand !== undefined && !isMasteryBand(masteryBand))
      || (evidenceSummary !== undefined && !isMasteryEvidenceSummary(evidenceSummary))
    ) {
      throw new Error('learning_insight_invalid_response')
    }
    const masteryIndex = rawMasteryIndex === undefined || rawMasteryIndex === null
      ? rawMasteryIndex
      : rawMasteryIndex as number
    return {
      stage: item.stage as LearningInsightStage,
      ...(masteryIndex === undefined ? {} : { masteryIndex }),
      ...(masteryBand === undefined ? {} : { masteryBand }),
      ...(evidenceSummary === undefined ? {} : { evidenceSummary }),
    }
  })
  return {
    learnerRef: value.learnerRef,
    status: value.status,
    freshness: value.freshness,
    ...(masteryStatus === undefined ? {} : { masteryStatus }),
    knowledgePoints,
  }
}

function decodeAuthorizedLearningLearnerList(value: unknown): AuthorizedLearningLearnerList {
  if (
    !isRecord(value)
    || !Array.isArray(value.learners)
    || typeof value.auditRef !== 'string'
    || !value.auditRef.trim()
  ) {
    throw new Error('learning_insight_invalid_response')
  }
  const learners = value.learners.map(learner => {
    if (
      !isRecord(learner)
      || !isCanonicalRef(learner.learnerRef, 'student')
      || typeof learner.displayName !== 'string'
      || !learner.displayName.trim()
      || !Array.isArray(learner.assignments)
      || learner.assignments.length === 0
    ) {
      throw new Error('learning_insight_invalid_response')
    }
    const assignments = learner.assignments.map(assignment => {
      if (
        !isRecord(assignment)
        || !isCanonicalRef(assignment.classRef, 'class')
        || typeof assignment.className !== 'string'
        || !assignment.className.trim()
      ) {
        throw new Error('learning_insight_invalid_response')
      }
      return {
        classRef: assignment.classRef,
        className: assignment.className.trim(),
      }
    })
    return {
      learnerRef: learner.learnerRef,
      displayName: learner.displayName.trim(),
      assignments,
    }
  })
  return { learners, auditRef: value.auditRef }
}

function decodeAuthorizedTeachingClassList(value: unknown): AuthorizedTeachingClassList {
  if (
    !isRecord(value)
    || !Array.isArray(value.classes)
    || typeof value.auditRef !== 'string'
    || !value.auditRef.trim()
  ) {
    throw new Error('learning_insight_invalid_response')
  }
  const classes = value.classes.map(item => {
    if (
      !isRecord(item)
      || !isCanonicalRef(item.classRef, 'class')
      || typeof item.displayName !== 'string'
      || !item.displayName.trim()
      || !isCount(item.learnerCount)
      || !isRecord(item.accessScope)
    ) {
      throw new Error('learning_insight_invalid_response')
    }
    const accessScope = item.accessScope.role === 'head_teacher' && item.accessScope.coverage === 'class_summary'
      ? { role: 'head_teacher' as const, coverage: 'class_summary' as const }
      : item.accessScope.role === 'subject'
        && item.accessScope.coverage === 'subject_summary'
        && Array.isArray(item.accessScope.subjectRefs)
        && item.accessScope.subjectRefs.length > 0
        && item.accessScope.subjectRefs.every(subjectRef => typeof subjectRef === 'string' && isCanonicalRef(subjectRef, 'subject'))
          ? { role: 'subject' as const, coverage: 'subject_summary' as const, subjectRefs: [...new Set(item.accessScope.subjectRefs)].sort() }
          : null
    if (!accessScope) throw new Error('learning_insight_invalid_response')
    return {
      classRef: item.classRef,
      displayName: item.displayName.trim(),
      learnerCount: item.learnerCount,
      accessScope,
    }
  })
  return { classes, auditRef: value.auditRef }
}

function decodeBoundLearningLearnerList(value: unknown): BoundLearningLearnerList {
  if (
    !isRecord(value)
    || !Array.isArray(value.learners)
    || typeof value.auditRef !== 'string'
    || !value.auditRef.trim()
  ) {
    throw new Error('learning_insight_invalid_response')
  }
  const learners = value.learners.map(learner => {
    if (
      !isRecord(learner)
      || !isCanonicalRef(learner.learnerRef, 'student')
      || typeof learner.displayName !== 'string'
      || !learner.displayName.trim()
      || !isLearningAccessMode(learner.accessMode)
    ) {
      throw new Error('learning_insight_invalid_response')
    }
    return {
      learnerRef: learner.learnerRef,
      displayName: learner.displayName.trim(),
      accessMode: learner.accessMode,
    }
  })
  if (learners.some(learner => learner.accessMode === 'shared_self') && learners.length !== 1) {
    throw new Error('learning_insight_invalid_response')
  }
  return { learners, auditRef: value.auditRef }
}

function decodeTeacherWorklist(value: unknown, classId: number): TeacherWorklist {
  if (
    !isRecord(value)
    || value.view !== 'teacher_worklist'
    || value.scope !== 'instructor_summary'
    || value.classRef !== `class:${classId}`
    || typeof value.className !== 'string'
    || !value.className.trim()
    || typeof value.accessAuditRef !== 'string'
    || !value.accessAuditRef.trim()
    || !Array.isArray(value.learners)
  ) {
    throw new Error('learning_insight_invalid_response')
  }
  const learners = value.learners.map(learner => {
    if (
      !isRecord(learner)
      || !isCanonicalRef(learner.learnerRef, 'student')
      || typeof learner.displayName !== 'string'
      || !learner.displayName.trim()
      || !isTeacherWorklistAttention(learner.attention)
      || !isProjectionFreshness(learner.freshness)
      || (learner.asOf !== null && !isCanonicalUtcInstant(learner.asOf))
      || !isRecord(learner.stages)
      || !isCount(learner.stages.needsReinforcement)
      || !isCount(learner.stages.awaitingTeachback)
      || !isCount(learner.stages.initialMastery)
      || !isCount(learner.stages.stableMastery)
    ) {
      throw new Error('learning_insight_invalid_response')
    }
    return {
      learnerRef: learner.learnerRef,
      displayName: learner.displayName.trim(),
      attention: learner.attention,
      freshness: learner.freshness,
      asOf: learner.asOf,
      stages: {
        needsReinforcement: learner.stages.needsReinforcement,
        awaitingTeachback: learner.stages.awaitingTeachback,
        initialMastery: learner.stages.initialMastery,
        stableMastery: learner.stages.stableMastery,
      },
    }
  })
  return {
    classRef: value.classRef,
    className: value.className.trim(),
    learners,
  }
}

function decodeGuardianWrongQuestionSummary(value: unknown): GuardianWrongQuestionSummary {
  if (isExactRecord(value, ['freshness', 'subjects']) && value.freshness === 'unavailable' && Array.isArray(value.subjects) && value.subjects.length === 0) return { freshness: 'unavailable', subjects: [] }
  if (!isExactRecord(value, ['child', 'generatedAt', 'freshness', 'subjects']) || value.freshness !== 'current' || !isExactRecord(value.child, ['displayName']) || typeof value.child.displayName !== 'string' || !value.child.displayName.trim() || !isCanonicalUtcInstant(value.generatedAt) || !Array.isArray(value.subjects)) throw new Error('wrong_summary_invalid_response')
  const subjects = value.subjects.map(subject => {
    if (!isExactRecord(subject, ['subject', 'totalWrong', 'pendingCorrection', 'corrected', 'unclassifiedWrong', 'updatedAt', 'knowledgePoints']) || typeof subject.subject !== 'string' || !subject.subject.trim() || !isCount(subject.totalWrong) || !isCount(subject.pendingCorrection) || !isCount(subject.corrected) || !isCount(subject.unclassifiedWrong) || subject.totalWrong !== subject.pendingCorrection + subject.corrected || subject.unclassifiedWrong > subject.totalWrong || !isCanonicalUtcInstant(subject.updatedAt) || !Array.isArray(subject.knowledgePoints)) throw new Error('wrong_summary_invalid_response')
    const knowledgePoints = subject.knowledgePoints.map(point => {
      if (!isExactRecord(point, ['name', 'totalWrong', 'pendingCorrection', 'corrected', 'updatedAt']) || typeof point.name !== 'string' || !point.name.trim() || !isCount(point.totalWrong) || !isCount(point.pendingCorrection) || !isCount(point.corrected) || point.totalWrong !== point.pendingCorrection + point.corrected || !isCanonicalUtcInstant(point.updatedAt)) throw new Error('wrong_summary_invalid_response')
      return { name: point.name.trim(), totalWrong: point.totalWrong, pendingCorrection: point.pendingCorrection, corrected: point.corrected, updatedAt: point.updatedAt }
    })
    return { subject: subject.subject.trim(), totalWrong: subject.totalWrong, pendingCorrection: subject.pendingCorrection, corrected: subject.corrected, unclassifiedWrong: subject.unclassifiedWrong, updatedAt: subject.updatedAt, knowledgePoints }
  })
  return { child: { displayName: value.child.displayName.trim() }, generatedAt: value.generatedAt, freshness: 'current', subjects }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isExactRecord(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return isRecord(value) && Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key))
}

function isCanonicalRef(value: unknown, prefix: 'student' | 'class' | 'subject'): value is string {
  return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value)
}

function isTeacherWorklistAttention(value: unknown): value is TeacherWorklistAttention {
  return value === 'needs_reinforcement'
    || value === 'awaiting_teachback'
    || value === 'insufficient_data'
    || value === 'none'
}

function isLearningAccessMode(value: unknown): value is LearningAccessMode {
  return value === 'shared_self' || value === 'guardian_binding'
}

function isProjectionFreshness(value: unknown): value is 'current' | 'updating' {
  return value === 'current' || value === 'updating'
}

function isMasteryStatus(value: unknown): value is NonNullable<LearningInsightProjection['masteryStatus']> {
  return value === 'current' || value === 'rebuild_required' || value === 'insufficient_data'
}

function isMasteryBand(value: unknown): value is MasteryBand {
  return value === 'insufficient_data' || value === 'needs_foundation' || value === 'needs_consolidation'
    || value === 'initial_mastery' || value === 'stable_mastery'
}

function isMasteryEvidenceSummary(value: unknown): value is MasteryEvidenceSummary {
  return isExactRecord(value, ['hasCurrentAssessment', 'hasPassedTeachback', 'hasStableRetest'])
    && typeof value.hasCurrentAssessment === 'boolean'
    && typeof value.hasPassedTeachback === 'boolean'
    && typeof value.hasStableRetest === 'boolean'
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isCanonicalUtcInstant(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
}

export function summarizeLearningInsight(
  projection: LearningInsightProjection,
): LearningInsightSummary {
  const freshnessLabel = projection.freshness === 'updating' ? '画像更新中' : null
  const masteryStatus = projection.masteryStatus
    || (projection.status === 'insufficient_data' ? 'insufficient_data' : 'current')
  const hasMasteryDiagnostic = projection.masteryStatus !== undefined
    || projection.knowledgePoints.some(item => item.masteryIndex !== undefined)

  if (projection.status === 'insufficient_data') {
    return {
      state: 'insufficient_data',
      title: '学习画像正在积累',
      description: '完成微测、订正或思路阐述后，这里会显示有证据的学习状态',
      freshnessLabel,
      ...(hasMasteryDiagnostic ? { masteryStatus, evidenceNote: null } : {}),
      groups: [],
    }
  }

  if (masteryStatus === 'rebuild_required') {
    return {
      state: 'observed',
      title: '学习画像正在更新',
      description: '学习记录已有更新，正在按最新作答、讲解和复测事实重新计算掌握情况。',
      freshnessLabel: '画像更新中',
      masteryStatus,
      evidenceNote: null,
      groups: [],
    }
  }

  return {
    state: 'observed',
    title: '学习画像',
    description: '依据已记录的作答、订正和思路阐述更新',
    freshnessLabel,
    ...(hasMasteryDiagnostic ? {
      masteryStatus,
      evidenceNote: projection.knowledgePoints.some(item => item.masteryIndex !== undefined)
        ? '掌握判断仅依据作答、讲解和延迟复测；聊天内容不会直接计分。'
        : null,
    } : {}),
    groups: visibleStages.flatMap(({ stage, label }) => {
      const count = projection.knowledgePoints.filter(item => item.stage === stage).length
      return count > 0 ? [{ stage, label, count }] : []
    }),
  }
}
