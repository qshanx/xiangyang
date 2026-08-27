import request from './request'
import { createLearningPlanHttpAdapter } from '@/modules/learning-plan'

export const learningPlanHttpAdapter = createLearningPlanHttpAdapter({
  get: path => request.get(path) as Promise<unknown>,
  post: (path, body, headers) => request.post(path, body, { headers }) as Promise<unknown>,
  patch: (path, body, headers) => request.patch(path, body, { headers }) as Promise<unknown>,
})

export function newIdempotencyKey(prefix: string): string {
  const uuid = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`
  return `${prefix}-${uuid}`
}
