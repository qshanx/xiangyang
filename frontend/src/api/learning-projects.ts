import request from './request'
export type LearningProject = { id: number; name: string; kbIds: number[]; requirements: string; version: number }
export const learningProjectsApi = {
  list: () => request.get<LearningProject[]>('/student/learning-projects'),
  create: (name: string, key: string) => request.post('/student/learning-projects', { name }, { headers: { 'idempotency-key': key } }),
  update: (project: LearningProject) => request.patch(`/student/learning-projects/${project.id}`, { name: project.name, kbIds: project.kbIds, requirements: project.requirements, version: project.version }),
}
