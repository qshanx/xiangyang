import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'
import type { AuthorizedLearningLearnerList, AuthorizedTeachingClassList } from './learning-insight.ts'

export type TeacherWorkspaceClass = { id: number; displayName: string; learnerCount: number }
export type TeacherWorkspaceLearner = { id: number; displayName: string }

type Notice = 'class_changed' | 'roster_unavailable' | 'count_changed' | null
type LoadedState = {
  status: 'ready' | 'partial'
  classes: TeacherWorkspaceClass[]
  selectedClass: TeacherWorkspaceClass
  learners: TeacherWorkspaceLearner[]
  notice: Notice
}

export type TeacherWorkspaceContextState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'empty' }
  | LoadedState

export type TeacherWorkspaceContextLoaders = {
  loadAuthorizedClasses(signal: AbortSignal): Promise<AuthorizedTeachingClassList>
  loadAuthorizedLearners(signal: AbortSignal): Promise<AuthorizedLearningLearnerList>
}

const refId = (value: string, prefix: 'class' | 'student') => {
  const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value)
  const id = match ? Number(match[1]) : NaN
  return Number.isSafeInteger(id) ? id : null
}

function routeId(value: unknown): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

function isNoAuthorizedClassError(error: unknown) {
  return typeof error === 'object'
    && error !== null
    && 'response' in error
    && (error as { response?: { status?: unknown } }).response?.status === 403
}

export function createTeacherWorkspaceContextResource(loaders: TeacherWorkspaceContextLoaders) {
  const state = ref<TeacherWorkspaceContextState>({ status: 'loading' })
  let controller: AbortController | undefined
  let run = 0
  let classes: TeacherWorkspaceClass[] = []
  let learners: Array<{ id: number; displayName: string; classIds: number[] }> | null = null
  let selectedClassId: number | null = null
  let query = ''

  const clear = () => {
    ++run
    controller?.abort()
    classes = []
    learners = null
    selectedClassId = null
    query = ''
    state.value = { status: 'failed' }
  }

  const publish = (requestedClassId: unknown, preserveSelection = false) => {
    if (classes.length === 0) { state.value = { status: 'empty' }; return }
    const requested = routeId(requestedClassId)
    const chosen = preserveSelection
      ? classes.find(item => item.id === selectedClassId) ?? classes[0]
      : classes.find(item => item.id === requested) ?? classes[0]
    selectedClassId = chosen.id
    const allRoster = learners === null ? [] : learners.filter(learner => learner.classIds.includes(chosen.id))
    const roster = allRoster
      .filter(learner => !query || learner.displayName.toLocaleLowerCase('zh-Hans-CN').includes(query))
      .map(({ id, displayName }) => ({ id, displayName }))
    const selectionChanged = (requestedClassId !== undefined && requested === null) || (requested !== null && requested !== chosen.id)
    const notice: Notice = learners === null
      ? 'roster_unavailable'
      : selectionChanged
        ? 'class_changed'
        : allRoster.length !== chosen.learnerCount
          ? 'count_changed'
          : null
    state.value = {
      status: learners === null || allRoster.length !== chosen.learnerCount ? 'partial' : 'ready',
      classes: [...classes],
      selectedClass: chosen,
      learners: roster,
      notice,
    }
  }

  const refresh = (requestedClassId?: unknown) => {
    controller?.abort()
    const current = ++run
    const epoch = captureSessionEpoch()
    const currentController = new AbortController()
    controller = currentController
    classes = []
    learners = null
    selectedClassId = null
    query = ''
    state.value = { status: 'loading' }
    void Promise.allSettled([
      Promise.resolve().then(() => loaders.loadAuthorizedClasses(currentController.signal)),
      Promise.resolve().then(() => loaders.loadAuthorizedLearners(currentController.signal)),
    ]).then(([classResult, learnerResult]) => {
      if (current !== run || currentController.signal.aborted || !isSessionEpochCurrent(epoch)) return
      if (classResult.status !== 'fulfilled') {
        if (isNoAuthorizedClassError(classResult.reason)) {
          classes = []
          learners = null
          selectedClassId = null
          query = ''
          state.value = { status: 'empty' }
          return
        }
        clear()
        return
      }
      const classIds = new Set<number>()
      classes = classResult.value.classes.flatMap(item => {
        const id = refId(item.classRef, 'class')
        if (
          id === null
          || classIds.has(id)
          || !item.displayName.trim()
          || !Number.isSafeInteger(item.learnerCount)
          || item.learnerCount < 0
          || (item.accessScope.role !== 'head_teacher' && item.accessScope.role !== 'subject')
          || (item.accessScope.role === 'head_teacher' && item.accessScope.coverage !== 'class_summary')
          || (item.accessScope.role === 'subject' && (item.accessScope.coverage !== 'subject_summary' || item.accessScope.subjectRefs.length === 0))
        ) return []
        classIds.add(id)
        return [{ id, displayName: item.displayName, learnerCount: item.learnerCount }]
      })
      if (classes.length !== classResult.value.classes.length) { clear(); return }
      if (learnerResult.status === 'fulfilled') {
        const learnerIds = new Set<number>()
        const decoded = learnerResult.value.learners.flatMap(item => {
          const id = refId(item.learnerRef, 'student')
          const classIdsForLearner = item.assignments.map(assignment => refId(assignment.classRef, 'class'))
          if (id === null || learnerIds.has(id) || !item.displayName.trim() || classIdsForLearner.some(classId => classId === null) || new Set(classIdsForLearner).size !== classIdsForLearner.length) return []
          learnerIds.add(id)
          return [{ id, displayName: item.displayName, classIds: classIdsForLearner as number[] }]
        })
        if (decoded.length !== learnerResult.value.learners.length) { clear(); return }
        learners = decoded
      }
      publish(requestedClassId)
    }).catch(() => { if (current === run && !currentController.signal.aborted && isSessionEpochCurrent(epoch)) clear() })
  }

  const selectClass = (requestedClassId: unknown) => {
    if (state.value.status === 'loading' || state.value.status === 'failed' || state.value.status === 'empty') return
    publish(requestedClassId)
  }

  const setRosterQuery = (value: string) => {
    query = value.trim().toLocaleLowerCase('zh-Hans-CN')
    publish(String(selectedClassId), true)
  }

  const unsubscribe = subscribeSessionEpoch(clear)
  return {
    state: readonly(state) as DeepReadonly<Ref<TeacherWorkspaceContextState>>,
    refresh,
    selectClass,
    setRosterQuery,
    invalidate: clear,
    dispose: () => { clear(); unsubscribe() },
  }
}
