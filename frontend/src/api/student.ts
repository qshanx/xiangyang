import { isAxiosError } from 'axios'
import request from './request'
import { requireLearningRef } from '@/modules/learner-course-journey'
import { decodeWrongQuestionSummary } from '@/modules/wrong-question-correction'
import { decodeReflectionOverview, type ReflectionRange } from '@/modules/wrong-question-reflection'

export async function getWrongQuestionSummary() {
  const result = await request.get('/student/wrong-questions/summary')
  return decodeWrongQuestionSummary(result.data ?? result)
}

// ─── Chat Sessions ───
function newChatSessionRequestId() {
  const crypto = globalThis.crypto
  const randomUUID = crypto?.randomUUID
  return typeof randomUUID === 'function' ? randomUUID.call(crypto) : `chat-session-${Date.now()}`
}

export function createChatSession(data: { title?: string; subject: string; grade: string; kbIds?: number[]; initialTextbookQuestion?: string; modelId?: number; learningProjectId?: number; learningProjectVersion?: number }, requestId: string = newChatSessionRequestId()) {
  return request.post('/student/chat-sessions', data, { headers: requestHeaders(requestId) })
}

export function updateChatSession(id: number, data: { title?: string; kbIds?: number[]; learningRequirements?: string | null }) {
  return request.patch(`/student/chat-sessions/${id}`, data)
}

export function deleteChatSession(id: number) {
  return request.delete(`/student/chat-sessions/${id}`)
}

export function clearAllChatSessions() {
  return request.delete('/student/chat-sessions')
}

export function getChatMessages(sessionId: number, page?: { limit?: number; cursor?: string; direction?: 'older'; agentUiVersion?: 1 | 2 }) {
  return request.get(`/student/chat-sessions/${sessionId}/messages`, { params: page })
}

export function getCoachImageAvailability() {
  return request.get('/student/generated-images/availability')
}

export function generateCoachImage(sessionId: number, prompt: string, requestId: string) {
  return request.post(`/student/chat-sessions/${sessionId}/generated-images`, { prompt }, { headers: requestHeaders(requestId) })
}

export function getGeneratedCoachImage(sessionId: number, imageId: string) {
  return request.get<Blob, Blob>(`/student/chat-sessions/${sessionId}/generated-images/${encodeURIComponent(imageId)}`, { responseType: 'blob' })
}

export function getCoachIllustration(reference: string, signal: AbortSignal) {
  return request.get<Blob, Blob>('/student/coach-illustrations/' + encodeURIComponent(reference), { responseType: 'blob', signal })
}

export function getDailyTasks() {
  return request.get('/student/daily-tasks')
}

export function completeDailyTask(taskId: number) {
  return request.patch(`/student/daily-tasks/${taskId}/complete`)
}

export type VocabularyLearningMode = 'mixed' | 'ordered' | 'review'
export type VocabularyLesson = { code: string; title: string; order: number; completed: boolean; locked: boolean; expectedWordCount?: number; publishedWordCount?: number; readyWordCount?: number; pendingTeachingWordCount?: number; contentPending?: boolean }
export type VocabularyScope = { grade: string; edition: string; volume: string; recommended?: boolean; sourceOrder?: { sourceHash: string; totalWordCount: number }; learningModes?: VocabularyLearningMode[]; lessons: VocabularyLesson[] }
export type VocabularyScopeQuery = Pick<VocabularyScope, 'grade' | 'edition' | 'volume'> & { unitCode?: string; roundId?: string; newWordQuota?: number; continuous?: boolean; learningMode?: VocabularyLearningMode }
export const vocabularyApi = {
  targeted: (scope: VocabularyScopeQuery & { direction?: string }) => request.post('/student/vocabulary/targeted-rounds', scope),
  taskInput: (taskId: string, input: { draft?: string; hint?: boolean; diagnostic?: string }) => request.post(`/student/vocabulary/round-tasks/${taskId}/input`, input),
  scopes: () => request.get<VocabularyScope[]>('/student/vocabulary/scopes'),
  timing: () => request.get('/student/vocabulary/timing'),
  plan: (scope: VocabularyScopeQuery) => request.get('/student/vocabulary/plan', { params: scope }),
  startRound: (scope: VocabularyScopeQuery & { recoverRoundId?: string }) => request.post('/student/vocabulary/rounds', scope),
  next: (scope: VocabularyScopeQuery) => request.get('/student/vocabulary/next', { params: scope }),
  advance: (taskId: string) => request.post(`/student/vocabulary/round-tasks/${taskId}/advance`),
  skip: (taskId: string) => request.post(`/student/vocabulary/round-tasks/${taskId}/skip`),
  reveal: (taskId: string, hintUsed = false) => request.post(`/student/vocabulary/round-tasks/${taskId}/reveal`, { hintUsed }),
  answer: (input: { taskId: string; direction: 'english_to_chinese' | 'chinese_to_english' | 'context'; answer: string; isRetry?: boolean; requestId?: string; hintUsed?: boolean }) => request.post('/student/vocabulary/answers', input),
  pause: (scope: VocabularyScopeQuery) => request.post('/student/vocabulary/pause', scope),
  resume: (scope: VocabularyScopeQuery) => request.post('/student/vocabulary/resume', scope),
  audioFeedback: (input: { entryId: string; rating: 'satisfied' | 'unsatisfied'; reason?: string; detail?: string }) => request.post('/student/vocabulary/audio-feedback', input),
}

// ─── Phase26-A: 文件上传 ───
/**
 * 学生端附件上传
 * 支持: png/jpg/jpeg/webp/pdf/doc/docx/txt/xls/xlsx/csv
 * 限制: 10MB
 * 返回: { url, fileName, mimeType, size, type }
 */
export function uploadFile(file: File, signal?: AbortSignal) {
  const formData = new FormData()
  formData.append('file', file)
  return request.post('/student/upload', formData, {
    signal,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  })
}

export async function fetchCoachImage(url: string, signal: AbortSignal): Promise<Blob> {
  if (!/^\/student\/chat-images\/\d{13}-\d{1,12}\.(png|jpeg|webp)$/.test(url)) {
    throw new Error('附件地址无效')
  }
  return await request.get(url, { responseType: 'blob', signal }) as unknown as Blob
}

// ─── Dashboard ───
export function getStudentDashboard() {
  return request.get('/student/dashboard')
}

// ─── Courses ───
export function getStudentCourses(signal?: AbortSignal) {
  return request.get('/student/courses', { signal })
}

export function getStudentCourseDetail(id: number) {
  return request.get(`/student/courses/${id}`)
}

export function getStudentLessonDetail(id: number) {
  return request.get(`/student/lessons/${id}`)
}

export function uploadStudentPaperAssessment(lessonId: number, file: File, requestId: string) {
  const formData = new FormData()
  formData.append('file', file)
  return request.post(`/student/lessons/${lessonId}/paper-assessments`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
      'x-request-id': requestId,
      'x-correlation-id': requestId,
      'idempotency-key': requestId,
    },
  }).then(responseData)
}

export function getStudentPaperAssessment(attemptId: number, signal?: AbortSignal) {
  return request.get(`/student/paper-assessments/${attemptId}`, { signal }).then(responseData)
}

export function reviewStudentPaperAssessmentCandidate(attemptId: number, candidateRef: string, input: { expectedCandidateVersion: number; text: string; answer: string }, requestId: string) {
  return request.patch(`/student/paper-assessments/${attemptId}/candidates/${encodeURIComponent(candidateRef)}/review`, input, { headers: requestHeaders(requestId) }).then(responseData)
}

export function selectStudentPaperAssessmentQuestions(attemptId: number, choices: Array<{ candidateRef: string; suggestionRef: string; answer: string }>, requestId: string) {
  return request.post(`/student/paper-assessments/${attemptId}/reviewed-selection`, { choices }, { headers: requestHeaders(requestId) }).then(responseData)
}

export function confirmStudentPaperAssessment(attemptId: number, requestId: string) {
  return request.post(`/student/paper-assessments/${attemptId}/reviewed-confirm`, undefined, { headers: requestHeaders(requestId) }).then(responseData)
}

// ─── AI 学习教练轮次（服务端拥有状态、版本与切换确认） ───
export const learningRoundApi = {
  current(lessonRef: string | undefined, signal: AbortSignal) {
    if (lessonRef === undefined) return request.get('/student/learning-rounds/current', { signal })
    const canonicalLessonRef = requireLearningRef(lessonRef, 'lesson')
    return request.get(`/student/learning-lessons/${encodeURIComponent(canonicalLessonRef)}/learning-round`, { signal })
  },
  read(roundId: number, signal: AbortSignal) {
    return request.get(`/student/learning-rounds/${roundId}`, { signal })
  },
  preview(lessonRef: string, knowledgePointRef: string | undefined, signal: AbortSignal) {
    const canonicalLessonRef = requireLearningRef(lessonRef, 'lesson')
    return request.get(`/student/learning-lessons/${encodeURIComponent(canonicalLessonRef)}/learning-round-preview`, {
      signal,
      params: knowledgePointRef === undefined ? {} : { knowledgePointRef: requireLearningRoundRef(knowledgePointRef, 'knowledge-point') },
    })
  },
  async readCompletedTask(taskRef: string, signal: AbortSignal) {
    const path = `/student/learning-tasks/${encodeURIComponent(requireLearningRoundTaskRef(taskRef))}/learning-round`
    try {
      return await request.get(path, { signal })
    } catch (error) {
      // During a rolling deployment an older backend may not have this read route.
      if (isAxiosError(error) && error.response?.status === 404
        && error.response.data?.message === `Cannot GET /api${path}` && error.response.data?.errorCode === undefined) {
        return { view: 'learning_round', round: null }
      }
      throw error
    }
  },
  previewTask(taskRef: string, signal: AbortSignal) {
    return request.get(`/student/learning-tasks/${encodeURIComponent(requireLearningRoundTaskRef(taskRef))}/learning-round-preview`, { signal })
  },
  previewWrongQuestion(wrongQuestionRef: string, knowledgePointRef: string | undefined, signal: AbortSignal) {
    return request.get(`/student/learning-wrong-questions/${encodeURIComponent(requireLearningRoundWrongQuestionRef(wrongQuestionRef))}/learning-round-preview`, {
      signal,
      params: knowledgePointRef === undefined ? {} : { knowledgePointRef: requireLearningRoundRef(knowledgePointRef, 'knowledge-point') },
    })
  },
  start(input: { lessonRef: string; knowledgePointRef?: string; expectedGoalVersion: string; confirmSwitch?: { activeRoundRef: string; expectedRoundVersion: number } }, idempotencyKey: string, signal: AbortSignal) {
    const { confirmSwitch, ...start } = input
    const canonicalLessonRef = requireLearningRef(start.lessonRef, 'lesson')
    return request.post(`/student/learning-lessons/${encodeURIComponent(canonicalLessonRef)}/learning-round`, {
      ...(start.knowledgePointRef === undefined ? {} : { knowledgePointRef: requireLearningRoundRef(start.knowledgePointRef, 'knowledge-point') }),
      expectedGoalVersion: start.expectedGoalVersion,
      ...(confirmSwitch ? {
        confirmSwitch: {
          confirmed: true,
          activeRoundRef: requireLearningRoundRef(confirmSwitch.activeRoundRef, 'learning-round'),
          expectedRoundVersion: confirmSwitch.expectedRoundVersion,
        },
      } : {}),
    }, {
      signal,
      headers: { 'Idempotency-Key': idempotencyKey },
    })
  },
  startTask(input: { taskRef: string; expectedGoalVersion: string; confirmSwitch?: { activeRoundRef: string; expectedRoundVersion: number } }, idempotencyKey: string, signal: AbortSignal) {
    return request.post(`/student/learning-tasks/${encodeURIComponent(requireLearningRoundTaskRef(input.taskRef))}/learning-round`, {
      expectedGoalVersion: input.expectedGoalVersion,
      ...(input.confirmSwitch ? { confirmSwitch: { confirmed: true, activeRoundRef: requireLearningRoundRef(input.confirmSwitch.activeRoundRef, 'learning-round'), expectedRoundVersion: input.confirmSwitch.expectedRoundVersion } } : {}),
    }, { signal, headers: { 'Idempotency-Key': idempotencyKey } })
  },
  startWrongQuestion(input: { wrongQuestionRef: string; knowledgePointRef?: string; expectedGoalVersion: string; confirmSwitch?: { activeRoundRef: string; expectedRoundVersion: number } }, idempotencyKey: string, signal: AbortSignal) {
    return request.post(`/student/learning-wrong-questions/${encodeURIComponent(requireLearningRoundWrongQuestionRef(input.wrongQuestionRef))}/learning-round`, {
      ...(input.knowledgePointRef === undefined ? {} : { knowledgePointRef: requireLearningRoundRef(input.knowledgePointRef, 'knowledge-point') }),
      expectedGoalVersion: input.expectedGoalVersion,
      ...(input.confirmSwitch ? { confirmSwitch: { confirmed: true, activeRoundRef: requireLearningRoundRef(input.confirmSwitch.activeRoundRef, 'learning-round'), expectedRoundVersion: input.confirmSwitch.expectedRoundVersion } } : {}),
    }, { signal, headers: { 'Idempotency-Key': idempotencyKey } })
  },
  pause(roundId: number, expectedRoundVersion: number, idempotencyKey: string, signal: AbortSignal) {
    return request.patch(`/student/learning-rounds/${roundId}/pause`, { expectedRoundVersion }, {
      signal,
      headers: { 'Idempotency-Key': idempotencyKey },
    })
  },
  resume(roundId: number, expectedRoundVersion: number, confirmSwitch: { activeRoundRef: string; expectedRoundVersion: number } | undefined, idempotencyKey: string, signal: AbortSignal) {
    return request.patch(`/student/learning-rounds/${roundId}/resume`, {
      expectedRoundVersion,
      ...(confirmSwitch ? {
        confirmSwitch: {
          confirmed: true,
          activeRoundId: Number(confirmSwitch.activeRoundRef.split(':')[1]),
          expectedRoundVersion: confirmSwitch.expectedRoundVersion,
        },
      } : {}),
    }, {
      signal,
      headers: { 'Idempotency-Key': idempotencyKey },
    })
  },
  submitMicroAssessment(roundId: number, expectedRoundVersion: number, selectionRef: string, answers: readonly string[], idempotencyKey: string, signal: AbortSignal) {
    return request.post(`/student/learning-rounds/${roundId}/micro-assessment`, {
      expectedRoundVersion,
      selectionRef,
      answers: [...answers],
    }, {
      signal,
      headers: {
        'Idempotency-Key': idempotencyKey,
        'X-Request-Id': idempotencyKey,
        'X-Correlation-Id': idempotencyKey,
      },
    })
  },
  submitCorrection(roundId: number, expectedRoundVersion: number, answer: string, idempotencyKey: string, signal: AbortSignal) {
    return request.post(`/student/learning-rounds/${roundId}/correction`, {
      expectedRoundVersion,
      answer,
    }, {
      signal,
      headers: {
        'Idempotency-Key': idempotencyKey,
        'X-Request-Id': idempotencyKey,
        'X-Correlation-Id': idempotencyKey,
      },
    })
  },
  submitVariantPractice(roundId: number, expectedRoundVersion: number, answer: string, idempotencyKey: string, signal: AbortSignal) {
    return request.post(`/student/learning-rounds/${roundId}/variant-practice`, {
      expectedRoundVersion,
      answer,
    }, {
      signal,
      headers: {
        'Idempotency-Key': idempotencyKey,
        'X-Request-Id': idempotencyKey,
        'X-Correlation-Id': idempotencyKey,
      },
    })
  },
  submitTeachback(roundId: number, expectedRoundVersion: number, explanation: string, idempotencyKey: string, signal: AbortSignal) {
    return request.post(`/student/learning-rounds/${roundId}/teachback`, {
      expectedRoundVersion,
      explanation,
    }, {
      signal,
      headers: {
        'Idempotency-Key': idempotencyKey,
        'X-Request-Id': idempotencyKey,
        'X-Correlation-Id': idempotencyKey,
      },
    })
  },
}

function requireLearningRoundRef(value: unknown, prefix: 'knowledge-point' | 'learning-round'): string {
  if (typeof value !== 'string') throw new Error('learning_round_invalid_ref')
  const id = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value)?.[1]
  if (!id || !Number.isSafeInteger(Number(id))) throw new Error('learning_round_invalid_ref')
  return value
}

function requireLearningRoundWrongQuestionRef(value: unknown): string {
  if (typeof value !== 'string' || !/^wrong-question:[1-9]\d*$/.test(value)) throw new Error('learning_round_invalid_ref')
  return value
}

export function createStudyRecord(data: { courseId: number; lessonId: number; durationMinutes: number }) {
  return request.post('/student/study-records', data)
}

// ─── Study Analysis ───
export function getStudyAnalysis() {
  return request.get('/student/study-analysis')
}

// ─── Wrong Questions ───
export function getWrongQuestions() {
  return request.get('/student/wrong-questions')
}

export async function getWrongQuestionReflection(range: ReflectionRange) {
  const result = await request.get('/student/wrong-questions/reflection', { params: { range } })
  return decodeReflectionOverview(result.data ?? result, range)
}

// ─── Canonical self account ───
export function getStudentAccount(signal?: AbortSignal) {
  return request.get('/student/account', { signal })
}

export function updateStudentDisplayName(input: { schemaVersion: 1; displayName: string; expectedAccountStateVersion: string }, idempotencyKey: string, signal: AbortSignal) {
  return request.patch('/student/account', input, { signal, headers: { 'Idempotency-Key': idempotencyKey } })
}

export function changeStudentAccountPassword(input: { schemaVersion: 1; oldPassword: string; newPassword: string }, signal: AbortSignal) {
  return request.post('/student/account/password', input, { signal })
}

export function updateStudentAvatarPreset(input: { schemaVersion: 1; avatarPreset: string; expectedAccountStateVersion: string }) {
  const idempotencyKey = globalThis.crypto?.randomUUID?.() || `student-avatar-${Date.now()}`
  return request.patch('/student/account/avatar', input, { headers: { 'Idempotency-Key': idempotencyKey } })
}

export function getPeriodicSummaryNotifications() {
  return request.get('/student/periodic-summary-notifications').then(responseData)
}

export function markPeriodicSummaryNotificationRead(notificationRef: string) {
  return request.post(`/student/periodic-summary-notifications/${notificationRef}/read`)
}

export function getStudentAttentionCenter(input: { tab: 'requires_response' | 'unread' | 'resolved'; source?: 'family_agreements' | 'collaboration' | 'periodic_reports' | 'parent_support'; cursor?: string; limit?: number }, signal?: AbortSignal) {
  return request.get('/student/attention-center', { params: input, signal }).then(responseData)
}

function responseData(response: any) {
  return response.data
}

function requestHeaders(requestId: string) {
  return {
    'x-request-id': requestId,
    'x-correlation-id': requestId,
    'idempotency-key': requestId,
  }
}

function requireLearningRoundTaskRef(value: unknown): string {
  if (typeof value !== 'string' || !/^daily-task:[1-9]\d*$/.test(value)) throw new Error('learning_round_invalid_task_ref')
  return value
}
