import request from './request'

export type StudentTeachingClass = {
  id: number
  name: string
  gradeName: string
  teacherName: string
}

export type StudentClassTask = {
  taskId: number
  title: string
  status: 'pending' | 'completed' | 'closed'
  scheduledFor: string
  canContinue?: boolean
}

type StudentClassTasksPage = {
  tasks: StudentClassTask[]
  nextBeforeId: number | null
}

export type DepartedClassTask = {
  taskId: number
  learnerName: string
  status: 'pending' | 'closed'
}

type Payload<T> = T | { data: T }

function data<T extends object>(response: Payload<T>): T {
  return 'data' in response ? response.data : response
}

export async function listStudentTeachingClasses() {
  return data(await request.get<unknown, Payload<StudentTeachingClass[]>>('/student/teaching-classes'))
}

export async function leaveTeachingClass(classId: number) {
  const result = data(await request.post<unknown, Payload<{ left: true }>>(`/student/teaching-classes/${classId}/leave`))
  if (result.left !== true) throw new Error('teaching_class_leave_failed')
}

export async function removeTeachingClassMember(classId: number, studentId: number) {
  const result = data(await request.post<unknown, Payload<{ left: true }>>(`/teacher/class-setup/classes/${classId}/students/${studentId}/remove`))
  if (result.left !== true) throw new Error('teaching_class_remove_failed')
}

export async function listStudentClassTasks(beforeId?: number) {
  return data(await request.get<unknown, Payload<StudentClassTasksPage>>('/student/teaching-class-tasks', {
    params: beforeId === undefined ? undefined : { beforeId },
  }))
}

export async function listDepartedClassTasks(publicationId: number, signal: AbortSignal) {
  return data(await request.get<unknown, Payload<{ tasks: DepartedClassTask[] }>>(
    `/teacher/learning-task-publications/${publicationId}/departed-tasks`, { signal },
  ))
}

export async function closeDepartedClassTask(publicationId: number, taskId: number) {
  const result = data(await request.post<unknown, Payload<{ status: 'closed' }>>(
    `/teacher/learning-task-publications/${publicationId}/departed-tasks/${taskId}/close`,
  ))
  if (result.status !== 'closed') throw new Error('teaching_class_task_close_failed')
}
