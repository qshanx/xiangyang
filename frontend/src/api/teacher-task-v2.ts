import request from './request'

export type TeacherTaskV2CreateInput = {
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

export type TeacherTaskQuestionPreviewInput = {
  bindingRef: string
  knowledgePointRef: string
  importBatchRef: string
  learnerIds?: number[]
}

export type TeacherTaskQuestionSet = {
  importBatchRef: string
  questionSetRef: string
  title: string
  kind: string
  questionCount: number
  createdAt: string
}

export function getTeacherAssignableLearningScopes(classId: number, cursor?: string, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/classes/${classId}/assignable-learning-scopes`, {
    params: { limit: 100, ...(cursor !== undefined ? { cursor } : {}) }, signal,
  }).then(response => response.data)
}

export function createTeacherTaskV2(classId: number, body: TeacherTaskV2CreateInput, idempotencyKey: string, signal?: AbortSignal) {
  return request.post<unknown, { data: unknown }>(`/teacher/classes/${classId}/learning-tasks`, body, {
    headers: { 'Idempotency-Key': idempotencyKey, 'X-Request-Id': idempotencyKey, 'X-Correlation-Id': idempotencyKey }, signal,
  }).then(response => response.data)
}

export function previewTeacherTaskQuestions(classId: number, body: TeacherTaskQuestionPreviewInput, idempotencyKey: string, signal?: AbortSignal) {
  return request.post<unknown, { data: unknown }>(`/teacher/classes/${classId}/learning-task-question-previews`, body, {
    headers: { 'Idempotency-Key': idempotencyKey, 'X-Request-Id': idempotencyKey, 'X-Correlation-Id': idempotencyKey }, signal,
  }).then(response => response.data)
}

export function getTeacherTaskQuestionSets(classId: number, input: { bindingRef: string; knowledgePointRef: string }, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/classes/${classId}/question-import-batches`, { params: input, signal }).then(response => response.data)
}

export function getTeacherTaskWorklist(classId: number, bucket: 'active' | 'needs_action' | 'ended', signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/classes/${classId}/learning-tasks/worklist`, {
    params: { contract: 'v2', bucket, limit: 20 },
    signal,
  })
}

export function getTeacherTaskRecovery(publicationId: number, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/learning-task-publications/${publicationId}/recovery`, { signal })
}
