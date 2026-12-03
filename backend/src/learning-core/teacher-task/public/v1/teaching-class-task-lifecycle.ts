import type { LearningAccessContext } from '../../../access/public/v1'

export const TEACHING_CLASS_TASK_LIFECYCLE = Symbol('TEACHING_CLASS_TASK_LIFECYCLE')

export type StudentTeachingTask = {
  taskId: number
  title: string
  status: 'pending' | 'completed' | 'closed'
  scheduledFor: Date
  canContinue: boolean
}

export interface TeachingClassTaskLifecycle {
  listDepartedTasks(teacherId: number, publicationId: number, context: LearningAccessContext): Promise<{
    tasks: Array<{ taskId: number; learnerName: string; status: 'pending' | 'closed' }>
  }>
  closeDepartedTask(teacherId: number, publicationId: number, taskId: number, context: LearningAccessContext): Promise<{ status: 'closed' }>
  listStudentTasks(studentId: number, beforeId?: number): Promise<{
    tasks: StudentTeachingTask[]
    nextBeforeId: number | null
  }>
}
