import request from './request'
import { createLearningCoachActionHttpAdapter } from '@/modules/learning-coach-action'

export const learningCoachActionHttpAdapter = createLearningCoachActionHttpAdapter({
  post: (path, body, headers) => request.post(path, body, { headers }) as Promise<unknown>,
  patch: (path, body, headers) => request.patch(path, body, { headers }) as Promise<unknown>,
})
