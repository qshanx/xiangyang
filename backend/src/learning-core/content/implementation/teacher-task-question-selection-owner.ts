import type { ReviewedQuestionPresentation } from '../public/v1/question-supply.interface'

/**
 * 教师任务发布前的内部选题能力。题库负责冻结题目和判分依据；任务模块只保存
 * 收据引用，不能自行从题库拼接题目。
 */
export const TEACHER_TASK_QUESTION_SELECTION_OWNER = Symbol('TEACHER_TASK_QUESTION_SELECTION_OWNER')

export type TeacherTaskQuestionSelectionRequest = {
  anchorLearnerRef: string
  lessonRef: string
  knowledgePointRef: string
  count: number
  selectionBusinessKey: string
  /** An authorized import receipt can pin the exact reviewed questions and order. */
  questionRefs?: string[]
}

export type TeacherTaskQuestionSelection = {
  status: 'ready'
  selectionRef: string
  items: ReviewedQuestionPresentation[]
  gradingSnapshot: Array<{ questionRef: string; correctAnswer: string }>
}

export type TeacherTaskQuestionSelectionResult = TeacherTaskQuestionSelection | {
  status: 'insufficient'
  required: number
  available: number
}

export interface TeacherTaskQuestionSelectionOwner {
  selectForTeacherTask(request: TeacherTaskQuestionSelectionRequest): Promise<TeacherTaskQuestionSelectionResult>
}
