import request from './request'
import { installPhotoTiming, photoTraceHeaders } from '@/modules/photo-study-timing'
installPhotoTiming(request)
import { PHOTO_TRANSCRIPTION_TIMEOUT, unwrapPhotoResponse, type BatchView, type BatchViewState, type CandidateView, type CollectionIntent, type CollectionResult, type EditableCard, type PhotoMode, type PhotoVerification, type Region, type PhotoReviewCommand } from '@/modules/photo-study'
import type { WrongQuestionNotebook } from '@/modules/wrong-question-notebooks'

import { decodePhotoSavedList, type PhotoSavedQuestion, type PhotoSavedResult, type PhotoSaveCommand, type PhotoEditAnswerCommand, type PhotoRecordCommand, type PhotoCompleteSelectionCommand } from '../../../backend/src/student/photo-study/photo-agent-contract'
export type { PhotoSavedQuestion } from '../../../backend/src/student/photo-study/photo-agent-contract'

const key = () => crypto.randomUUID()
const base = '/student/photo-study'
const data = async <T>(promise: Promise<unknown>): Promise<T> => unwrapPhotoResponse<T>(await promise)
export const photoStudyApi = {
  create: (mode: PhotoMode, targetNotebookId: number | null, collectionStyle?: 'manual_single', requestId: string = key(), incremental = false) => data<BatchView>(request.post(`${base}/batches`, { mode, targetNotebookId, collectionStyle, requestId, ...(incremental ? { incremental: true } : {}) })),
  intention: (batch: BatchView, mode: PhotoMode) => data<BatchView>(request.post(`${base}/batches/${batch.id}/intention`, { mode, expectedRevision: batch.revision, requestId: key() })),
  acquisition: (batch: BatchView, action: 'end' | 'resume') => data<BatchView>(request.post(`${base}/batches/${batch.id}/acquisition`, { action, expectedRevision: batch.revision, requestId: key() })),
  reorder: (batch: BatchView, pageIds: string[]) => data<BatchView>(request.post(`${base}/batches/${batch.id}/pages/reorder`, { pageIds, expectedRevision: batch.revision, requestId: key() })),
  sources: (offset: number) => data<{ items: BatchView[]; nextOffset: number | null }>(request.get(`${base}/batches`, { params: { offset } })),
  presentation: (batch: BatchView, patch: { name?: string; candidateIds?: string[]; viewState?: BatchViewState }) => data<BatchView>(request.post(`${base}/batches/${batch.id}/presentation`, { ...patch, expectedRevision: batch.revision, requestId: key() })),
  draft: () => data<BatchView | null>(request.get(`${base}/draft`)),
  drafts: (offset: number) => data<{ items: BatchView[]; nextOffset: number | null }>(request.get(`${base}/drafts`, { params: { offset } })),
  batch: (id: string) => data<BatchView>(request.get(`${base}/batches/${id}`)),
  target: (batch: BatchView, targetNotebookId: number | null) => data<BatchView>(request.patch(`${base}/batches/${batch.id}`, { targetNotebookId, expectedRevision: batch.revision, requestId: key() })),
  page: (batchId: string, file: File, requestId: string = key(), traceId: string = requestId) => { const form = new FormData(); form.append('file', file); form.append('requestId', requestId); return data<BatchView>(request.post(`${base}/batches/${batchId}/pages`, form, { headers: { 'Content-Type': undefined, ...photoTraceHeaders(traceId) } })) },
  image: (pageId: string, traceId: string = crypto.randomUUID()) => request.get<never, Blob>(`${base}/pages/${pageId}/image`, { responseType: 'blob', headers: photoTraceHeaders(traceId) }),
  transcribe: (pageId: string, revision: number, requestId: string, traceId: string = crypto.randomUUID()) => data<BatchView>(request.post(`${base}/pages/${pageId}/transcribe`, { expectedBatchRevision: revision, requestId }, { ...PHOTO_TRANSCRIPTION_TIMEOUT, headers: photoTraceHeaders(traceId) })),
  reselectPage: (pageId: string, batch: BatchView, requestId: string) => data<BatchView>(request.post(`${base}/pages/${pageId}/reselect`, { expectedBatchRevision: batch.revision, requestId })),
  transcriptionOutcome: (pageId: string, requestId: string) => data<{ status: 'ready' | 'failed' | 'uncertain' | 'cancelled' | 'running' | null }>(request.get(`${base}/pages/${encodeURIComponent(pageId)}/transcribe/${encodeURIComponent(requestId)}/outcome`)),
  cancelTranscribe: (pageId: string, revision: number, requestId: string) => data<BatchView>(request.post(`${base}/pages/${pageId}/transcribe/cancel`, { expectedBatchRevision: revision, requestId })),
  review: (candidateId: string, command: PhotoReviewCommand) => data<BatchView>(request.post(`${base}/candidates/${candidateId}/review`, command)),
  editCandidateAnswer: (candidate: Pick<CandidateView, 'id' | 'revision'>, batch: Pick<BatchView, 'revision'>, answer: string, requestId: string, confirmProtectedRevision = false) => data<BatchView>(request.post(`${base}/candidates/${candidate.id}/edit-answer`, {
    expectedRevision: candidate.revision, expectedBatchRevision: batch.revision, requestId, answer,
    ...(confirmProtectedRevision ? { confirmProtectedRevision: true } : {}),
  } satisfies PhotoEditAnswerCommand)),
  recordCandidate: (candidate: Pick<CandidateView, 'id' | 'revision'>, batch: Pick<BatchView, 'revision'>, requestId: string, confirmCorrectedSource = false) => data<PhotoSavedResult>(request.post(`${base}/candidates/${candidate.id}/record`, {
    expectedRevision: candidate.revision, expectedBatchRevision: batch.revision, requestId,
    ...(confirmCorrectedSource ? { confirmCorrectedSource: true } : {}),
  } satisfies PhotoRecordCommand)),
  saveFavorite: (candidate: CandidateView, batch: BatchView, requestId: string) => data<PhotoSavedResult>(request.post(`${base}/candidates/${candidate.id}/save-to-book`, { expectedRevision: candidate.revision, expectedBatchRevision: batch.revision, requestId } satisfies PhotoSaveCommand)),
  favorites: async () => { const value = await data<unknown>(request.get(`${base}/saved-questions`)); const items = decodePhotoSavedList(value); if (!items) throw new Error('收藏题响应无效'); return items },
  locate: (pageId: string, revision: number, mobileSolve = false) => data<BatchView>(request.post(`${base}/pages/${pageId}/locate`, { expectedBatchRevision: revision, ...(mobileSolve ? { mobileSolve: true } : {}) })),
  addCandidate: (batch: BatchView, regions: Region[], requestId: string = key()) => data<BatchView>(request.post(`${base}/batches/${batch.id}/candidates`, { regions, expectedRevision: batch.revision, requestId })),
  patchCandidate: (batchId: string, candidate: CandidateView, patch: { regions?: Region[]; selected?: boolean; card?: EditableCard | null }, requestId: string) => data<BatchView>(request.patch(`${base}/batches/${batchId}/candidates/${candidate.id}`, { expectedRevision: candidate.revision, requestId, patch })),
  conversation: (candidate: CandidateView) => data<{ wrongQuestionId: number }>(request.post(`${base}/candidates/${candidate.id}/conversation`, { expectedRevision: candidate.revision })),
  structure: (batch: BatchView, candidates: CandidateView[], groups: Array<{ regions: Region[] }>, requestId: string, allowProtectedRevision = false) => data<BatchView>(request.post(`${base}/batches/${batch.id}/structure`, { expectedRevision: batch.revision, requestId, allowProtectedRevision, candidates: candidates.map(item => ({ id: item.id, expectedRevision: item.revision })), groups })),
  verify: (batch: BatchView, candidate: CandidateView, verification: PhotoVerification, requestId: string) => data<BatchView>(request.post(`${base}/candidates/${candidate.id}/verify`, { expectedRevision: candidate.revision, expectedBatchRevision: batch.revision, requestId, verification })),
  teacher: (candidateId: string, confirmation?: { requestId: string; expectedRevision: number; expectedBatchRevision: number; useRecognizedSource?: true }) => data<{ sessionId: string; wrongQuestionId: number | null }>(request.post(`${base}/candidates/${candidateId}/teacher`, { requestId: key(), ...confirmation })),
  recognize: (candidate: CandidateView, mobileSolve = false) => data<CandidateView>(request.post(`${base}/candidates/${candidate.id}/recognize`, { expectedRevision: candidate.revision, ...(mobileSolve ? { mobileSolve: true } : {}) })),
  solve: (candidate: CandidateView) => data<{ candidateId: string; revision: number; answer: string; explanation: string }>(request.post(`${base}/candidates/${candidate.id}/solve`, { expectedRevision: candidate.revision, requestId: key() })),
  collect: (intent: CollectionIntent) => data<CollectionResult[]>(request.post(`${base}/batches/${intent.batchId}/collect`, {
    expectedBatchRevision: intent.expectedBatchRevision,
    targetNotebookId: intent.targetNotebookId,
    candidates: intent.candidates,
    requestId: intent.requestId,
  })),
  complete: (batchId: string, expectedRevision: number, requestId: string) => data<BatchView>(request.post(`${base}/batches/${batchId}/complete`, { expectedRevision, requestId })),
  completeSelection: (batchId: string, expectedRevision: number, requestId: string, discardRemaining = false) => data<BatchView>(request.post(`${base}/batches/${batchId}/complete-selection`, { expectedRevision, requestId, ...(discardRemaining ? { discardRemaining: true } : {}) } satisfies PhotoCompleteSelectionCommand)),
  notebooks: () => data<WrongQuestionNotebook[]>(request.get('/student/wrong-question-notebooks')),
  createNotebook: (name: string) => data<WrongQuestionNotebook>(request.post('/student/wrong-question-notebooks', { name })),
}
