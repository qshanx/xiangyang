import request from './request'

export type TeacherQuestionScope = { classId: number; courseId: number; bindingId: string }

export function getTeacherQuestionScopes(classId: number, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/classes/${classId}/assignable-learning-scopes`, {
    params: { limit: 100 }, signal,
  }).then(response => response.data)
}

export function listTeacherQuestions(scope: TeacherQuestionScope, state: 'draft' | 'published' | 'retired' | undefined, cursor?: string, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>('/teacher/questions', {
    params: { classId: scope.classId, courseId: scope.courseId, bindingId: scope.bindingId, ...(state === undefined ? {} : { state }), ...(cursor === undefined ? {} : { cursor }), limit: 20 }, signal,
  }).then(response => response.data)
}

export function readTeacherQuestion(questionId: number, scope: TeacherQuestionScope, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/questions/${questionId}`, {
    params: { classId: scope.classId, courseId: scope.courseId, bindingId: scope.bindingId }, signal,
  }).then(response => response.data)
}

export type FillBlankQuestionDraft = {
  type: 'fill_blank'
  title: string
  content: { format: 'plain-text' }
  analysis: string
  correctAnswer: string
  difficulty: 1 | 2 | 3
  sourceLabel: string
}

export function createTeacherQuestionDraft(scope: TeacherQuestionScope, draft: FillBlankQuestionDraft, idempotencyKey: string, signal?: AbortSignal) {
  return request.post<unknown, { data: unknown }>('/teacher/questions', { ...scope, draft }, {
    headers: commandHeaders(idempotencyKey), signal,
  }).then(response => response.data)
}

export function reviseTeacherQuestionDraft(questionId: number, scope: TeacherQuestionScope, expectedContentVersion: number, draft: FillBlankQuestionDraft, idempotencyKey: string, signal?: AbortSignal) {
  return request.patch<unknown, { data: unknown }>(`/teacher/questions/${questionId}`, { ...scope, expectedContentVersion, draft }, {
    headers: commandHeaders(idempotencyKey), signal,
  }).then(response => response.data)
}

export function publishTeacherQuestionDraft(questionId: number, scope: TeacherQuestionScope, expectedContentVersion: number, idempotencyKey: string, signal?: AbortSignal) {
  return request.post<unknown, { data: unknown }>(`/teacher/questions/${questionId}/publish`, { ...scope, expectedContentVersion }, {
    headers: commandHeaders(idempotencyKey), signal,
  }).then(response => response.data)
}

export function bindTeacherPublishedQuestion(questionId: number, scope: TeacherQuestionScope & { lessonId: number }, primaryKnowledgePointId: number, expectedPlacementVersion: number, idempotencyKey: string, signal?: AbortSignal) {
  return request.post<unknown, { data: unknown }>(`/teacher/questions/${questionId}/bind`, {
    classId: scope.classId,
    courseId: scope.courseId,
    bindingId: scope.bindingId,
    lessonId: scope.lessonId,
    primaryKnowledgePointId,
    expectedPlacementVersion,
  }, { headers: commandHeaders(idempotencyKey), signal }).then(response => response.data)
}

export function copyTeacherQuestionAsDraft(questionId: number, scope: TeacherQuestionScope, idempotencyKey: string, signal?: AbortSignal) {
  return request.post<unknown, { data: unknown }>(`/teacher/questions/${questionId}/copy`, scope, {
    headers: commandHeaders(idempotencyKey), signal,
  }).then(response => response.data)
}

export function retireTeacherPublishedQuestion(questionId: number, scope: TeacherQuestionScope, expectedContentVersion: number, reason: string, idempotencyKey: string, signal?: AbortSignal) {
  return request.post<unknown, { data: unknown }>(`/teacher/questions/${questionId}/retire`, {
    ...scope, expectedContentVersion, reason,
  }, { headers: commandHeaders(idempotencyKey), signal }).then(response => response.data)
}

function commandHeaders(idempotencyKey: string) {
  return { 'Idempotency-Key': idempotencyKey, 'X-Request-Id': idempotencyKey, 'X-Correlation-Id': idempotencyKey }
}
