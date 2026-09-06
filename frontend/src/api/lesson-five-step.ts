import request from '@/api/request'
import { decodeLessonFiveStepProgress, type LessonFiveStepProgress } from '@/modules/lesson-five-step'

async function unwrap(value: unknown): Promise<unknown> {
  const resolved = await value
  if (resolved && typeof resolved === 'object' && !Array.isArray(resolved)
    && typeof (resolved as Record<string, unknown>).code === 'number'
    && Object.prototype.hasOwnProperty.call(resolved, 'data')) return (resolved as Record<string, unknown>).data
  return resolved
}

function lessonRefValue(lessonRef: string): string {
  if (!/^lesson:[1-9]\d*$/.test(lessonRef)) throw new Error('lesson_ref_invalid')
  return lessonRef
}

export const lessonFiveStepApi = {
  async read(lessonRef: string): Promise<LessonFiveStepProgress> {
    return decodeLessonFiveStepProgress(await unwrap(request.get(`/student/learning-lessons/${encodeURIComponent(lessonRefValue(lessonRef))}/five-step`)))
  },
  async enter(lessonRef: string, step: number, expectedRevision: number): Promise<LessonFiveStepProgress> {
    return decodeLessonFiveStepProgress(await unwrap(request.post(
      `/student/learning-lessons/${encodeURIComponent(lessonRefValue(lessonRef))}/five-step/steps/${step}/enter`,
      { expectedRevision },
    )))
  },
  async complete(lessonRef: string, step: number, expectedRevision: number): Promise<LessonFiveStepProgress> {
    return decodeLessonFiveStepProgress(await unwrap(request.post(
      `/student/learning-lessons/${encodeURIComponent(lessonRefValue(lessonRef))}/five-step/steps/${step}/complete`,
      { expectedRevision },
    )))
  },
  async markPreClassNotApplicable(lessonRef: string, expectedRevision: number): Promise<LessonFiveStepProgress> {
    return decodeLessonFiveStepProgress(await unwrap(request.post(
      `/student/learning-lessons/${encodeURIComponent(lessonRefValue(lessonRef))}/five-step/pre-class/not-applicable`,
      { expectedRevision },
    )))
  },
}
