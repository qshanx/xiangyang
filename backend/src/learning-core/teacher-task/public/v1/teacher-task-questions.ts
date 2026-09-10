import type { LearningAccessContext } from '../../../access/public/v1'
export const TEACHER_TASK_QUESTIONS = Symbol('TEACHER_TASK_QUESTIONS')
export type TeacherTaskQuestionQuery = {
  actor: { actorId: `teacher:${number}`; role: 'teacher' }
  classRef: string
  bindingRef: string
  knowledgePointRef: string
  context: LearningAccessContext
}
export type TeacherTaskQuestionPreviewCommand = TeacherTaskQuestionQuery & {
  importBatchRef: string
  learnerIds?: number[]
  context: LearningAccessContext & { idempotencyKey: string }
}
/** Authorizes the teacher's content and learners before exposing reviewed answers. */
export interface TeacherTaskQuestions {
  list(input: TeacherTaskQuestionQuery): Promise<{ items: Array<{
    importBatchRef: string; questionSetRef: string; title: string; kind: string; questionCount: number; createdAt: string
  }> }>
  preview(input: TeacherTaskQuestionPreviewCommand): Promise<{
    questionPreviewRef: string
    replayed: boolean
    questions: Array<{ type: string; stem: string; options: Array<{ label: string; content: string }>; correctAnswer: string }>
  }>
}
