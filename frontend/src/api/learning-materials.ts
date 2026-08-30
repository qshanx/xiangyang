import request from './request'
import { createLearningMaterialsHttpAdapter } from '@/modules/learning-materials'

export const learningMaterialsHttpAdapter = createLearningMaterialsHttpAdapter({
  list: signal => request.get<unknown, { data: unknown }>('/student/learning-materials', { signal }).then(result => result.data),
  outline: (contentRef, signal) => request.get<unknown, { data: unknown }>('/student/learning-materials/outline', { params: { contentRef }, signal }).then(result => result.data),
  availability: (documentRef, signal) => request.get<unknown, { data: unknown }>('/student/learning-sources/availability', { params: { documentRef }, signal }).then(result => result.data),
  preview: (documentRef, chunkRef, revisionRef, signal) => request.get<unknown, { data: unknown }>('/student/learning-sources/preview', { params: { documentRef, ...(chunkRef === undefined ? {} : { chunkRef }), revisionRef }, signal }).then(result => result.data),
  file: (documentRef, revisionRef, signal) => request.get<Blob, Blob>('/student/learning-sources/file', { params: { documentRef, revisionRef }, responseType: 'blob', signal }),
})
