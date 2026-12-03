import request from '@/api/request'

export interface TeachingClassInvitation {
  classId: number
  name: string
  gradeName: string
  teacherName: string
  joined: boolean
}

function unwrap<T>(response: T | { data: T }): T {
  return typeof response === 'object' && response !== null && 'data' in response ? response.data : response
}

export async function getTeachingClassInvite(classId: number) {
  type InviteCode = { code: string }
  return unwrap(await request.get<unknown, InviteCode | { data: InviteCode }>(`/teacher/class-setup/classes/${classId}/invitation`))
}

export async function previewTeachingClassInvite(code: string) {
  return unwrap(await request.post<unknown, TeachingClassInvitation | { data: TeachingClassInvitation }>(
    '/student/teaching-classes/invitation/preview', { code },
  ))
}

export async function joinTeachingClassInvite(code: string, classId: number) {
  return unwrap(await request.post<unknown, TeachingClassInvitation | { data: TeachingClassInvitation }>(
    '/student/teaching-classes/invitation/join', { code, classId },
  ))
}
