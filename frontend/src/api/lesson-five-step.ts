import request from '@/api/request'
import { decodeLessonFiveStepProgress, type LessonFiveStepProgress } from '@/modules/lesson-five-step'
import { decodeLearningAssessment, type LearningAssessment } from '@/modules/learning-assessment'

export type GuidedLessonPoint = Readonly<{
  knowledgePointId: number
  name: string
  teaching: string
  example: string
  questions: [string, string]
}>

export type GuidedLessonHistory = { knowledgePointId: number; relationIndex: number; message: string; feedback: string; nextPrompt: string; correct: boolean }

export type GuidedLessonProgress = Readonly<{ knowledgePointId: number; name: string; passed: boolean; nextRelationIndex: 0 | 1 }>

export type GuidedLessonTurn = Readonly<{
  correct: boolean
  feedback: string
  nextPrompt: string
  revision: number
  progress: ReadonlyArray<GuidedLessonProgress>
}>

export type LessonQuestionTypeSummary = Readonly<{
  types: ReadonlyArray<Readonly<{ type: string; count: number; exampleStem: string | null; exampleAnalysis: string | null }>>
}>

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
  async guidedRelations(lessonRef: string): Promise<{ knowledgePoints: GuidedLessonPoint[]; revision: number; progress: GuidedLessonProgress[]; history: GuidedLessonHistory[] }> {
    return await unwrap(request.get(`/student/learning-lessons/${encodeURIComponent(lessonRefValue(lessonRef))}/five-step/guided/relations`)) as { knowledgePoints: GuidedLessonPoint[]; revision: number; progress: GuidedLessonProgress[]; history: GuidedLessonHistory[] }
  },
  async guidedTurn(lessonRef: string, input: { knowledgePointId: number; relationIndex: number; message: string; expectedRevision: number }): Promise<GuidedLessonTurn> {
    return await unwrap(request.post(`/student/learning-lessons/${encodeURIComponent(lessonRefValue(lessonRef))}/five-step/guided/turn`, input)) as GuidedLessonTurn
  },
  async questionTypeSummary(lessonRef: string): Promise<LessonQuestionTypeSummary> {
    return await unwrap(request.get(`/student/learning-lessons/${encodeURIComponent(lessonRefValue(lessonRef))}/five-step/question-type-summary`)) as LessonQuestionTypeSummary
  },
  async startLessonPostClass(lessonRef: string): Promise<LearningAssessment> {
    return decodeLearningAssessment(await unwrap(request.post(`/student/learning-lessons/${encodeURIComponent(lessonRefValue(lessonRef))}/five-step/post-class`)))
  },
  async saveReflection(lessonRef: string, input: { stuckPoints: string; errorPatterns: string; nextAction: string }): Promise<unknown> {
    return await unwrap(request.post(`/student/learning-lessons/${encodeURIComponent(lessonRefValue(lessonRef))}/five-step/reflection`, input))
  },
}
