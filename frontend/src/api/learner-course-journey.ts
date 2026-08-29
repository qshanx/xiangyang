import request from './request'
import { requireLearningRef, unwrapLearnerCourseJourneyEnvelope } from '@/modules/learner-course-journey'

export const learnerCourseJourneyApi = {
  async entry(signal?: AbortSignal) {
    return unwrapLearnerCourseJourneyEnvelope(await request.get('/student/learning-entry', { signal }))
  },
  async courses(signal?: AbortSignal) {
    return unwrapLearnerCourseJourneyEnvelope(await request.get('/student/learning-courses', { signal }))
  },
  async course(courseRef: string, signal?: AbortSignal) {
    const canonicalCourseRef = requireLearningRef(courseRef, 'course')
    return unwrapLearnerCourseJourneyEnvelope(await request.get(`/student/learning-courses/${encodeURIComponent(canonicalCourseRef)}`, { signal }))
  },
  async lesson(lessonRef: string, signal?: AbortSignal) {
    const canonicalLessonRef = requireLearningRef(lessonRef, 'lesson')
    return unwrapLearnerCourseJourneyEnvelope(await request.get(`/student/learning-lessons/${encodeURIComponent(canonicalLessonRef)}`, { signal }))
  },
  async complete(lessonRef: string, idempotencyKey: string, signal?: AbortSignal) {
    const canonicalLessonRef = requireLearningRef(lessonRef, 'lesson')
    return unwrapLearnerCourseJourneyEnvelope(await request.post(`/student/learning-lessons/${encodeURIComponent(canonicalLessonRef)}/complete`, { schemaVersion: 1 }, {
      signal,
      headers: { 'Idempotency-Key': idempotencyKey },
    }))
  },
}
