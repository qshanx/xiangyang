import request from './request'

export function getTeacherTaskWorklist(classId: number, bucket: 'active' | 'needs_action' | 'ended', signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/classes/${classId}/learning-tasks/worklist`, {
    params: { contract: 'v2', bucket, limit: 20 },
    signal,
  })
}

export function getTeacherTaskRecovery(publicationId: number, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/learning-task-publications/${publicationId}/recovery`, { signal })
}
