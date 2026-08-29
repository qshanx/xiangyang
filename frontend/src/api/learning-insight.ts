import request from './request'
import { createLearningInsightHttpAdapter } from '@/modules/learning-insight'

export const learningInsightHttpAdapter = createLearningInsightHttpAdapter(
  (path, options) => request.get<unknown, { data: unknown }>(path, { signal: options?.signal }),
)
