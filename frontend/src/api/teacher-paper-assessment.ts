import request from './request'

type ReviewedChoice = { candidateRef: string; suggestionRef: string; answer: string }

function headers(requestId: string) {
  return { 'Idempotency-Key': requestId, 'X-Request-Id': requestId, 'X-Correlation-Id': requestId }
}

export function uploadTeacherPaperAssessment(input: { classId: number; studentId: number; lessonId: number; file: File }, requestId: string) {
  const formData = new FormData()
  formData.append('file', input.file)
  formData.append('classId', String(input.classId))
  return request.post(`/teacher/students/${input.studentId}/lessons/${input.lessonId}/paper-assessments`, formData, {
    headers: { ...headers(requestId), 'Content-Type': 'multipart/form-data' },
  })
}

export function getTeacherPaperAssessment(attemptId: number, signal?: AbortSignal) {
  return request.get(`/teacher/paper-assessments/${attemptId}`, { signal })
}

export function reviewTeacherPaperCandidate(attemptId: number, candidateRef: string, input: { expectedCandidateVersion: number; text: string; answer: string }, requestId: string) {
  return request.patch(`/teacher/paper-assessments/${attemptId}/candidates/${encodeURIComponent(candidateRef)}/review`, input, { headers: headers(requestId) })
}

export function selectTeacherPaperQuestions(attemptId: number, choices: ReviewedChoice[], requestId: string) {
  return request.post(`/teacher/paper-assessments/${attemptId}/reviewed-selection`, { choices }, { headers: headers(requestId) })
}

export function confirmTeacherPaperAssessment(attemptId: number, requestId: string) {
  return request.post(`/teacher/paper-assessments/${attemptId}/reviewed-confirm`, undefined, { headers: headers(requestId) })
}
