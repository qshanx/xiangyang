export const LEARNING_PROJECTS = Symbol('LEARNING_PROJECTS')
export type LearningProject = { id: number; name: string; kbIds: number[]; requirements: string; version: number }
export interface LearningProjects {
  list(userId: number): Promise<LearningProject[]>
  create(userId: number, name: string, requestKey: string): Promise<LearningProject>
  update(userId: number, id: number, input: { name: string; kbIds: number[]; requirements: string; version: number }): Promise<LearningProject>
  resolve(userId: number, id: number, version: number, selectedKbIds?: number[]): Promise<LearningProject>
}
