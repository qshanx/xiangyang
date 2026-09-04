import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type TeacherAssignableScope = {
  bindingRef: string
  courseRef: string
  lessonRef: string
  courseTitle: string
  lessonTitle: string
  documentTitle: string
  knowledgePoints: readonly { knowledgePointRef: string; displayName: string }[]
}

export type TeacherTaskComposerInput = {
  bindingRef: string
  knowledgePointRef: string
  title: string
  description?: string
  taskType: 'practice' | 'review' | 'lesson' | 'daily'
  reason: string
  estimatedMinutes: number
  completionCriteria: string
  nextStep: string
  scheduledFor: string
  dueAt?: string
  learnerIds?: number[]
  questionPreviewRef?: string
}

export type TeacherTaskComposerScopeState =
  | { status: 'idle' | 'loading' }
  | { status: 'failed' | 'empty' }
  | { status: 'ready'; scopes: readonly TeacherAssignableScope[] }

export type TeacherTaskComposerSubmitState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'succeeded'; publicationRef: string; replayed: boolean }
  | { status: 'failed' }

type ScopePage = { items: TeacherAssignableScope[]; nextCursor?: string }
type Publication = { publicationRef: string; classRef: string; replayed: boolean }

export function createTeacherTaskComposerResource(api: {
  listScopes(classId: number, cursor: string | undefined, signal: AbortSignal): Promise<unknown>
  publish(classId: number, input: TeacherTaskComposerInput, idempotencyKey: string, signal: AbortSignal): Promise<unknown>
}) {
  const scopeState = ref<TeacherTaskComposerScopeState>({ status: 'idle' })
  const submitState = ref<TeacherTaskComposerSubmitState>({ status: 'idle' })
  let loadRun = 0
  let submitRun = 0
  let loadController: AbortController | undefined
  let submitController: AbortController | undefined
  let lastFingerprint = ''
  let idempotencyKey = ''

  const endSession = () => {
    ++loadRun; ++submitRun
    loadController?.abort(); submitController?.abort()
    loadController = undefined; submitController = undefined
    scopeState.value = { status: 'idle' }
    submitState.value = { status: 'idle' }
    lastFingerprint = ''; idempotencyKey = ''
  }

  const beginSession = () => { endSession() }

  const refreshScopes = (classId: number) => {
    if (!safeId(classId)) { scopeState.value = { status: 'failed' }; return }
    loadController?.abort()
    const current = ++loadRun
    const epoch = captureSessionEpoch()
    const controller = new AbortController()
    loadController = controller
    scopeState.value = { status: 'loading' }
    void loadAllScopes(api, classId, controller.signal).then(scopes => {
      if (current === loadRun && !controller.signal.aborted && isSessionEpochCurrent(epoch)) {
        scopeState.value = scopes.length ? { status: 'ready', scopes } : { status: 'empty' }
      }
    }).catch(() => {
      if (current === loadRun && !controller.signal.aborted && isSessionEpochCurrent(epoch)) scopeState.value = { status: 'failed' }
    })
  }

  const submit = (classId: number, input: TeacherTaskComposerInput, onSucceeded: () => void) => {
    const command = normalizeInput(input)
    if (!safeId(classId) || !command) { submitState.value = { status: 'failed' }; return }
    const fingerprint = JSON.stringify({ classId, ...command })
    if (fingerprint !== lastFingerprint) {
      lastFingerprint = fingerprint
      idempotencyKey = newIdempotencyKey()
    }
    submitController?.abort()
    const current = ++submitRun
    const epoch = captureSessionEpoch()
    const controller = new AbortController()
    submitController = controller
    submitState.value = { status: 'submitting' }
    void api.publish(classId, command, idempotencyKey, controller.signal).then(value => {
      const result = decodePublication(value, classId)
      if (current !== submitRun || controller.signal.aborted || !isSessionEpochCurrent(epoch)) return
      submitState.value = { status: 'succeeded', publicationRef: result.publicationRef, replayed: result.replayed }
      onSucceeded()
    }).catch(() => {
      if (current === submitRun && !controller.signal.aborted && isSessionEpochCurrent(epoch)) submitState.value = { status: 'failed' }
    })
  }

  const resetSubmission = () => { ++submitRun; submitController?.abort(); submitState.value = { status: 'idle' } }
  const unsubscribe = subscribeSessionEpoch(endSession)
  return {
    scopeState: readonly(scopeState) as DeepReadonly<Ref<TeacherTaskComposerScopeState>>,
    submitState: readonly(submitState) as DeepReadonly<Ref<TeacherTaskComposerSubmitState>>,
    refreshScopes,
    submit,
    resetSubmission,
    beginSession,
    endSession,
    invalidate: endSession,
    dispose: () => { endSession(); unsubscribe() },
  }
}

async function loadAllScopes(api: { listScopes(classId: number, cursor: string | undefined, signal: AbortSignal): Promise<unknown> }, classId: number, signal: AbortSignal) {
  const scopes: TeacherAssignableScope[] = []
  const seen = new Set<string>()
  let cursor: string | undefined
  for (let pageCount = 0; pageCount < 100; pageCount++) {
    const page = decodeScopePage(await api.listScopes(classId, cursor, signal))
    if (scopes.length + page.items.length > 10_000) throw new Error('teacher_task_scope_limit')
    scopes.push(...page.items)
    if (!page.nextCursor) return scopes
    if (seen.has(page.nextCursor)) throw new Error('teacher_task_scope_cursor_loop')
    seen.add(page.nextCursor)
    cursor = page.nextCursor
  }
  throw new Error('teacher_task_scope_page_limit')
}

function normalizeInput(value: TeacherTaskComposerInput): TeacherTaskComposerInput | null {
  const title = text(value.title, 200); const reason = text(value.reason, 500)
  const completionCriteria = text(value.completionCriteria, 500); const nextStep = text(value.nextStep, 500)
  const description = value.description === undefined ? undefined : text(value.description, 2000)
  const dueAt = value.dueAt === undefined ? undefined : utc(value.dueAt) ? value.dueAt : null
  const learnerIds = value.learnerIds === undefined ? undefined : [...new Set(value.learnerIds)].sort((left, right) => left - right)
  if (!bindingRef(value.bindingRef) || !knowledgePointRef(value.knowledgePointRef) || !title || !reason || !completionCriteria || !nextStep
    || !taskType(value.taskType) || !safeMinutes(value.estimatedMinutes) || !utc(value.scheduledFor) || dueAt === null
    || (description === null) || (learnerIds !== undefined && (!learnerIds.length || learnerIds.length > 200 || learnerIds.some(id => !safeId(id))))
    || (value.questionPreviewRef !== undefined && !questionPreviewRef(value.questionPreviewRef))) return null
  return {
    bindingRef: value.bindingRef, knowledgePointRef: value.knowledgePointRef, title,
    ...(description !== undefined ? { description } : {}), taskType: value.taskType, reason,
    estimatedMinutes: value.estimatedMinutes, completionCriteria, nextStep, scheduledFor: value.scheduledFor,
    ...(dueAt !== undefined ? { dueAt } : {}), ...(learnerIds !== undefined ? { learnerIds } : {}),
    ...(value.questionPreviewRef !== undefined ? { questionPreviewRef: value.questionPreviewRef } : {}),
  }
}

function decodeScopePage(value: unknown): ScopePage {
  if (!record(value) || !keys(value, ['items'], ['nextCursor']) || !Array.isArray(value.items)
    || (value.nextCursor !== undefined && !text(value.nextCursor, 1200))) throw new Error('teacher_assignable_scope_page_invalid')
  const items = value.items.map(decodeScope)
  if (new Set(items.map(item => item.bindingRef)).size !== items.length) throw new Error('teacher_assignable_scope_duplicate')
  return { items, ...(value.nextCursor !== undefined ? { nextCursor: value.nextCursor as string } : {}) }
}

function decodeScope(value: unknown): TeacherAssignableScope {
  const optional = ['outlineTitle', 'outlineVersionRef', 'sectionTitle', 'sectionVersionRef']
  const required = ['bindingRef', 'bindingVersion', 'contentRef', 'contentTitle', 'courseRef', 'courseTitle', 'documentRef', 'documentTitle', 'documentVersionGeneration', 'documentVersionRef', 'grade', 'knowledgePoints', 'lessonRef', 'lessonTitle', 'subject', 'textbook']
  if (!record(value) || !keys(value, required, optional) || !bindingRef(value.bindingRef) || !safeId(value.bindingVersion)
    || !canonical(value.contentRef, 'knowledge-base') || !text(value.contentTitle, 200) || !canonical(value.courseRef, 'course') || !text(value.courseTitle, 200)
    || !canonical(value.documentRef, 'document') || !text(value.documentTitle, 500) || !versionRef(value.documentVersionRef) || !safeId(value.documentVersionGeneration)
    || !canonical(value.lessonRef, 'lesson') || !text(value.lessonTitle, 200) || !text(value.subject, 120)
    || !(value.grade === null || text(value.grade, 120)) || !(value.textbook === null || text(value.textbook, 200))
    || !Array.isArray(value.knowledgePoints) || !value.knowledgePoints.length || value.knowledgePoints.length > 200) throw new Error('teacher_assignable_scope_invalid')
  const knowledgePoints = value.knowledgePoints.map(point => {
    if (!record(point) || !keys(point, ['displayName', 'knowledgePointRef']) || !knowledgePointRef(point.knowledgePointRef) || !text(point.displayName, 200)) throw new Error('teacher_assignable_scope_point_invalid')
    return { knowledgePointRef: point.knowledgePointRef as string, displayName: point.displayName as string }
  })
  if (new Set(knowledgePoints.map(point => point.knowledgePointRef)).size !== knowledgePoints.length) throw new Error('teacher_assignable_scope_point_duplicate')
  return { bindingRef: value.bindingRef as string, courseRef: value.courseRef as string, lessonRef: value.lessonRef as string, courseTitle: value.courseTitle as string, lessonTitle: value.lessonTitle as string, documentTitle: value.documentTitle as string, knowledgePoints }
}

function decodePublication(value: unknown, classId: number): Publication {
  if (!record(value) || !keys(value, ['classRef', 'correlationId', 'createdAt', 'dueAt', 'guidance', 'learnerCount', 'publicationRef', 'replayed', 'scheduledFor', 'stateVersion', 'taskType', 'title'])
    || !publicationRef(value.publicationRef) || value.classRef !== `class:${classId}` || !text(value.title, 200)
    || !taskType(value.taskType) || !guidance(value.guidance) || !utc(value.scheduledFor) || !(value.dueAt === null || utc(value.dueAt))
    || !safeId(value.learnerCount) || !text(value.correlationId, 160) || !safeId(value.stateVersion) || !utc(value.createdAt) || typeof value.replayed !== 'boolean') {
    throw new Error('teacher_task_publication_invalid')
  }
  return { publicationRef: value.publicationRef as string, classRef: value.classRef as string, replayed: value.replayed }
}

function guidance(value: unknown) { return record(value) && keys(value, ['completionCriteria', 'estimatedMinutes', 'nextStep', 'reason']) && text(value.reason, 500) && safeMinutes(value.estimatedMinutes) && text(value.completionCriteria, 500) && text(value.nextStep, 500) }
function newIdempotencyKey() { return globalThis.crypto?.randomUUID?.() || `teacher-task-${Date.now()}-${Math.random().toString(36).slice(2)}` }
function taskType(value: unknown): value is TeacherTaskComposerInput['taskType'] { return value === 'practice' || value === 'review' || value === 'lesson' || value === 'daily' }
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function keys(value: Record<string, unknown>, required: string[], optional: string[] = []) { const actual = Object.keys(value).sort(); const allowed = new Set([...required, ...optional]); return required.every(key => Object.prototype.hasOwnProperty.call(value, key)) && actual.every(key => allowed.has(key)) }
function text(value: unknown, maximum: number): string | null { return typeof value === 'string' && value.trim().length > 0 && value.length <= maximum ? value.trim() : null }
function safeId(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function safeMinutes(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 240 }
function utc(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value }
function canonical(value: unknown, prefix: string) { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
function bindingRef(value: unknown): value is string { return typeof value === 'string' && /^course-content-binding:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value) }
function knowledgePointRef(value: unknown): value is string { return canonical(value, 'knowledge-point') }
function versionRef(value: unknown) { return typeof value === 'string' && /^document-version:[1-9]\d*:[1-9]\d*$/.test(value) }
function publicationRef(value: unknown): value is string { return canonical(value, 'teacher-task-publication') }
function questionPreviewRef(value: unknown): value is string { return typeof value === 'string' && /^teacher-task-question-preview:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value) }
