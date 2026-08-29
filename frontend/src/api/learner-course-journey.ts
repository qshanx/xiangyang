import request from './request'
import { requireLearningRef, unwrapLearnerCourseJourneyEnvelope, type LearningLesson } from '@/modules/learner-course-journey'

export type LearningCourseBrowseQuery = Readonly<{
  limit?: number
  cursor?: string
  status?: 'not_started' | 'in_progress' | 'completed'
  subjectRef?: string
  keyword?: string
}>

export const learnerCourseJourneyApi = {
  async entry(signal?: AbortSignal) {
    return unwrapLearnerCourseJourneyEnvelope(await request.get('/student/learning-entry', { signal }))
  },
  async courses(query: LearningCourseBrowseQuery = {}, signal?: AbortSignal) {
    const params = normalizeBrowseQuery(query)
    return unwrapLearnerCourseJourneyEnvelope(await request.get('/student/learning-courses', { params, signal }))
  },
  async course(courseRef: string, signal?: AbortSignal) {
    const canonicalCourseRef = requireLearningRef(courseRef, 'course')
    return unwrapLearnerCourseJourneyEnvelope(await request.get(`/student/learning-courses/${encodeURIComponent(canonicalCourseRef)}`, { signal }))
  },
  async lesson(lessonRef: string, signal?: AbortSignal) {
    const canonicalLessonRef = requireLearningRef(lessonRef, 'lesson')
    return unwrapLearnerCourseJourneyEnvelope(await request.get(`/student/learning-lessons/${encodeURIComponent(canonicalLessonRef)}`, { signal }))
  },
  async complete(lesson: Pick<LearningLesson, 'lessonRef' | 'lessonSourceVersion' | 'progressVersion'>, idempotencyKey: string, signal?: AbortSignal) {
    const canonicalLessonRef = requireLearningRef(lesson.lessonRef, 'lesson')
    if (!isVersion(lesson.lessonSourceVersion) || !isVersion(lesson.progressVersion)) throw new Error('learning_lesson_version_invalid')
    return unwrapLearnerCourseJourneyEnvelope(await request.post(`/student/learning-lessons/${encodeURIComponent(canonicalLessonRef)}/complete`, {
      schemaVersion: 1,
      expectedLessonSourceVersion: lesson.lessonSourceVersion,
      expectedProgressVersion: lesson.progressVersion,
    }, {
      signal,
      headers: { 'Idempotency-Key': idempotencyKey },
    }))
  },
}

function isVersion(value: unknown): value is string { return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) }

function normalizeBrowseQuery(query: LearningCourseBrowseQuery): Record<string, string | number> {
  const limit = query.limit ?? 20
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new Error('learning_course_browse_query_invalid')
  const params: Record<string, string | number> = { limit }
  if (query.cursor !== undefined) {
    if (typeof query.cursor !== 'string' || query.cursor.length < 1 || query.cursor.length > 4096) throw new Error('learning_course_browse_query_invalid')
    params.cursor = query.cursor
  }
  if (query.status !== undefined) {
    if (!['not_started', 'in_progress', 'completed'].includes(query.status)) throw new Error('learning_course_browse_query_invalid')
    params.status = query.status
  }
  if (query.subjectRef !== undefined) params.subjectRef = requireLearningRef(query.subjectRef, 'subject')
  if (query.keyword !== undefined) {
    const keyword = query.keyword.trim()
    if (keyword.length < 1 || keyword.length > 50) throw new Error('learning_course_browse_query_invalid')
    params.keyword = keyword
  }
  return params
}
