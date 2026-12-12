import request from './request'
import { createLearningMaterialsHttpAdapter } from '@/modules/learning-materials'

export const learningMaterialsHttpAdapter = createLearningMaterialsHttpAdapter({
  list: signal => request.get<unknown, { data: unknown }>('/student/learning-materials', { signal }).then(result => result.data),
  outline: (contentRef, signal) => request.get<unknown, { data: unknown }>('/student/learning-materials/outline', { params: { contentRef }, signal }).then(result => result.data),
  availability: (documentRef, signal) => request.get<unknown, { data: unknown }>('/student/learning-sources/availability', { params: { documentRef }, signal }).then(result => result.data),
  preview: (documentRef, chunkRef, revisionRef, signal, documentVersionId) => request.get<unknown, { data: unknown }>('/student/learning-sources/preview', { params: { documentRef, ...(chunkRef === undefined ? {} : { chunkRef }), ...(documentVersionId === undefined ? {} : { documentVersionId }), revisionRef }, signal }).then(result => result.data),
  file: (documentRef, revisionRef, signal, documentVersionId) => request.get<Blob, Blob>('/student/learning-sources/file', { params: { documentRef, ...(documentVersionId === undefined ? {} : { documentVersionId }), revisionRef }, responseType: 'blob', signal }),
  page: (documentRef, revisionRef, page, documentVersionId, signal) => request.get<Blob, Blob>(
    `/student/sources/${documentRef.slice('document:'.length)}/pages/${page}`,
    { params: { fileHash: revisionRef.slice('sha256:'.length), documentVersionId }, responseType: 'blob', signal },
  ),
  fileUrl: (documentRef, revisionRef, signal, documentVersionId) => request.get<unknown, { data: unknown }>(`/student/sources/${documentRef.slice('document:'.length)}/access-url`, { params: { fileHash: revisionRef.slice('sha256:'.length), ...(documentVersionId === undefined ? {} : { documentVersionId }) }, signal }).then(result => result.data),
})
