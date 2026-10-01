import request from './request'
import { unwrapPhotoResponse, type BatchView, type CandidateView, type CollectionIntent, type CollectionResult, type EditableCard, type PhotoMode, type Region } from '@/modules/photo-study'
import type { WrongQuestionNotebook } from '@/modules/wrong-question-notebooks'

const key = () => crypto.randomUUID()
const base = '/student/photo-study'
const data = async <T>(promise: Promise<unknown>): Promise<T> => unwrapPhotoResponse<T>(await promise)
export const photoStudyApi = {
  create: (mode: PhotoMode, targetNotebookId: number | null, collectionStyle?: 'manual_single') => data<BatchView>(request.post(`${base}/batches`, { mode, targetNotebookId, collectionStyle, requestId: key() })),
  draft: () => data<BatchView | null>(request.get(`${base}/draft`)),
  drafts: (offset: number) => data<{ items: BatchView[]; nextOffset: number | null }>(request.get(`${base}/drafts`, { params: { offset } })),
  batch: (id: string) => data<BatchView>(request.get(`${base}/batches/${id}`)),
  target: (batch: BatchView, targetNotebookId: number | null) => data<BatchView>(request.patch(`${base}/batches/${batch.id}`, { targetNotebookId, expectedRevision: batch.revision, requestId: key() })),
  page: (batchId: string, file: File) => { const form = new FormData(); form.append('file', file); form.append('requestId', key()); return data<BatchView>(request.post(`${base}/batches/${batchId}/pages`, form, { headers: { 'Content-Type': undefined } })) },
  image: (pageId: string) => request.get<never, Blob>(`${base}/pages/${pageId}/image`, { responseType: 'blob' }),
  locate: (pageId: string, revision: number) => data<BatchView>(request.post(`${base}/pages/${pageId}/locate`, { expectedBatchRevision: revision })),
  addCandidate: (batch: BatchView, regions: Region[], requestId: string = key()) => data<BatchView>(request.post(`${base}/batches/${batch.id}/candidates`, { regions, expectedRevision: batch.revision, requestId })),
  patchCandidate: (batchId: string, candidate: CandidateView, patch: { regions?: Region[]; selected?: boolean; card?: EditableCard | null }, requestId: string) => data<BatchView>(request.patch(`${base}/batches/${batchId}/candidates/${candidate.id}`, { expectedRevision: candidate.revision, requestId, patch })),
  conversation: (candidate: CandidateView) => data<{ wrongQuestionId: number }>(request.post(`${base}/candidates/${candidate.id}/conversation`, { expectedRevision: candidate.revision })),
  teacher: (candidateId: string) => data<{ sessionId: string }>(request.post(`${base}/candidates/${candidateId}/teacher`, { requestId: key() })),
  recognize: (candidate: CandidateView) => data<CandidateView>(request.post(`${base}/candidates/${candidate.id}/recognize`, { expectedRevision: candidate.revision })),
  solve: (candidate: CandidateView) => data<{ candidateId: string; revision: number; answer: string; explanation: string }>(request.post(`${base}/candidates/${candidate.id}/solve`, { expectedRevision: candidate.revision, requestId: key() })),
  collect: (intent: CollectionIntent) => data<CollectionResult[]>(request.post(`${base}/batches/${intent.batchId}/collect`, {
    expectedBatchRevision: intent.expectedBatchRevision,
    targetNotebookId: intent.targetNotebookId,
    candidates: intent.candidates,
    requestId: intent.requestId,
  })),
  complete: (batchId: string, expectedRevision: number, requestId: string) => data<BatchView>(request.post(`${base}/batches/${batchId}/complete`, { expectedRevision, requestId })),
  notebooks: () => data<WrongQuestionNotebook[]>(request.get('/student/wrong-question-notebooks')),
  createNotebook: (name: string) => data<WrongQuestionNotebook>(request.post('/student/wrong-question-notebooks', { name })),
}
