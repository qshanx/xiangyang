import request from '@/api/request'
import { decodeLearningAssessment, type LearningAssessment } from '@/modules/learning-assessment'

export const learningAssessmentApi = {
  async createPreClass(input: { lessonId: number; knowledgePointId: number }): Promise<LearningAssessment> {
    return decodeLearningAssessment(unwrapApiResponse(await request.post('/student/learning-assessments/pre-class', input)))
  },
  async createPostClass(input: { learningRoundId: number }): Promise<LearningAssessment> {
    return decodeLearningAssessment(unwrapApiResponse(await request.post('/student/learning-assessments/post-class', input)))
  },
  async read(assessmentRef: string): Promise<LearningAssessment> {
    return decodeLearningAssessment(unwrapApiResponse(await request.get(`/student/learning-assessments/${encodeURIComponent(assessmentRef)}`)))
  },
  async saveDraft(assessmentRef: string, answers: ReadonlyArray<{ questionRef: string; answer: string }>): Promise<LearningAssessment> {
    return decodeLearningAssessment(unwrapApiResponse(await request.patch(`/student/learning-assessments/${encodeURIComponent(assessmentRef)}/answers`, { answers })))
  },
  async submit(assessmentRef: string, answers: ReadonlyArray<{ questionRef: string; answer: string }>) {
    return decodeLearningAssessmentResult(unwrapApiResponse(await request.post(`/student/learning-assessments/${encodeURIComponent(assessmentRef)}/submit`, { answers })))
  },
  async rubricReview(assessmentRef: string) {
    return decodeLearningAssessmentResult(unwrapApiResponse(await request.post(`/student/learning-assessments/${encodeURIComponent(assessmentRef)}/rubric-review`)))
  },
}

function unwrapApiResponse(value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value)
    && typeof (value as Record<string, unknown>).code === 'number'
    && Object.prototype.hasOwnProperty.call(value, 'data')) return (value as Record<string, unknown>).data
  return value
}

type LearningAssessmentResult = Readonly<{
  assessmentRef: string
  state: 'completed'
  objectiveScore: string
  writtenReviewRequired: boolean
  items: ReadonlyArray<Readonly<{ questionRef: string; status: 'correct' | 'incorrect' | 'pending_rubric_review'; correctAnswer?: string }>>
}>

function decodeLearningAssessmentResult(value: unknown): LearningAssessmentResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('learning_assessment_result_invalid')
  const row = value as Record<string, unknown>
  if (typeof row.assessmentRef !== 'string' || row.state !== 'completed' || typeof row.objectiveScore !== 'string'
    || typeof row.writtenReviewRequired !== 'boolean' || !Array.isArray(row.items)) throw new Error('learning_assessment_result_invalid')
  const items = row.items.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('learning_assessment_result_item_invalid')
    const result = item as Record<string, unknown>
    if (typeof result.questionRef !== 'string' || !['correct', 'incorrect', 'pending_rubric_review'].includes(String(result.status))
      || (result.correctAnswer !== undefined && typeof result.correctAnswer !== 'string')) throw new Error('learning_assessment_result_item_invalid')
    return Object.freeze({ questionRef: result.questionRef, status: result.status as 'correct' | 'incorrect' | 'pending_rubric_review', ...(typeof result.correctAnswer === 'string' ? { correctAnswer: result.correctAnswer } : {}) })
  })
  return Object.freeze({ assessmentRef: row.assessmentRef, state: 'completed', objectiveScore: row.objectiveScore, writtenReviewRequired: row.writtenReviewRequired, items: Object.freeze(items) })
}
