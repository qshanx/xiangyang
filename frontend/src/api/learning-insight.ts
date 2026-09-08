import request from './request'
import { createLearningInsightHttpAdapter } from '@/modules/learning-insight'

export const learningInsightHttpAdapter = createLearningInsightHttpAdapter(
  (path, options) => request.get<unknown, { data: unknown }>(path, { signal: options?.signal }),
)

/** Privacy-safe five-step lesson learning progress (teacher view, issue #530). */
export function getStudentLessonFiveStep(studentId: number, lessonRef: string, signal?: AbortSignal) {
  return request.get(`/teacher/students/${studentId}/learning-lessons/${encodeURIComponent(lessonRef)}/five-step`, { signal })
}
