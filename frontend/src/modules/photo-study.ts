import type { WholePageSource, WholePageReview, PhotoPageAgentView } from '../../../backend/src/student/photo-study/photo-agent-contract.ts'
export type { WholePageSource, WholePageReview, PhotoPageAgentView, PhotoAssessment, PhotoReviewDecision, PhotoReviewCommand } from '../../../backend/src/student/photo-study/photo-agent-contract.ts'
export { decodePhotoReviewCard } from '../../../backend/src/student/photo-study/photo-agent-contract.ts'
export { validPhotoChoiceAnswer, validPhotoChoiceOptions } from '../../../backend/src/student/photo-study/photo-choice-options.ts'
// The browser stops waiting independently of the service's 45-second page budget.
export const PHOTO_TRANSCRIPTION_TIMEOUT = {
  timeout: 50_000,
  timeoutErrorMessage: '整页识别等待超时，原图已保留。',
}
export type PhotoMode = 'solve' | 'teacher' | 'collect'
export type Rect = { x: number; y: number; width: number; height: number }
export type Region = { role?: 'stem' | 'material' | 'answer'; pageId: string; rect: Rect }
export type EditableCard = { title: string; type: string; subject: string | null; options: Array<{ label: string; content: string }>; userAnswer: string }
export type PhotoVerification = { complete: boolean; structureConfirmed: boolean; missing: string[]; answerStatus: 'readable' | 'blank' | 'not_provided' | 'unreadable' | 'partial'; source: 'image' | 'user' }
export type CandidateView = { possibleDuplicate?: boolean; revisionNeedsReview?: true; lineage?: { predecessorIds?: string[]; successorIds?: string[] } | null; coachingCompleted?: true; source?: WholePageSource | null; displayRegions?: Region[]; review?: WholePageReview | null; sessionId?: string | null; savedQuestionId?: string | null; verification?: PhotoVerification | null; rawCard?: EditableCard | null; referenceStatus?: 'pending' | 'running' | 'ready' | 'failed' | 'unsolvable' | 'cancelled'; referenceAnswer?: { value: string; source: 'model_reference' | 'provided_reference' } | null; recognitionEvidence?: { complete: boolean; missing: string[]; hasVisualMaterial?: boolean; answerStatus: PhotoVerification['answerStatus']; source: 'image' | 'user' } | null; id: string; revision: number; regions: Region[]; selected: boolean; status: 'located' | 'recognizing' | 'source_ready' | 'ready' | 'failed' | 'needs_review' | 'collected' | 'excluded'; card: EditableCard | null; wrongQuestionId: number | null; error: string | null }
export function canCorrectRecordedPhotoAnswer(candidate: CandidateView, batch: BatchView): boolean {
  return batch.mode === 'collect' && batch.contractVersion === 3 && batch.status === 'draft'
    && candidate.source?.kind === 'whole_page' && candidate.status === 'collected' && !!candidate.savedQuestionId
    && !candidate.wrongQuestionId && !candidate.sessionId && !candidate.coachingCompleted
}
export function photoSourceReady(candidate: CandidateView): boolean {
  const evidence = candidate.recognitionEvidence
  return (candidate.status === 'ready' || candidate.status === 'source_ready') && !!candidate.card?.title.trim() && !!candidate.card.type && evidence?.complete === true && Array.isArray(evidence.missing) && !evidence.missing.length
}
export function photoWholePageStudyReady(candidate: CandidateView, batch: BatchView): boolean {
  const evidence = candidate.recognitionEvidence, source = candidate.source
  const page = source?.kind === 'whole_page' ? batch.pages.find(item => item.id === source.pageId) : undefined
  return batch.mode === 'teacher' && batch.contractVersion === 3 && batch.acquisitionStatus === 'ended'
    && !!page?.agent && page.agent.status !== 'running' && !!page.agent.visibleCandidateIds?.includes(candidate.id)
    && (candidate.status === 'ready' || candidate.status === 'needs_review') && !!candidate.card?.title.trim()
    && evidence?.complete === true && Array.isArray(evidence.missing) && !evidence.missing.length
}
export function photoCandidateOnPage(candidate: CandidateView, pageId: string | null | undefined): boolean {
  return candidate.source?.kind === 'whole_page' ? candidate.source.pageId === pageId : candidate.regions.some(region => region.pageId === pageId)
}
export function photoReferenceReady(candidate: CandidateView): boolean {
  if (candidate.source?.kind === 'whole_page') return candidate.review?.decision === 'collect' && candidate.review.current.verdict === 'wrong' && !!candidate.review.current.correctAnswer.trim() && !!candidate.review.current.analysis.trim()
  // V2 reference readiness guarantees both the answer and explanation on the server.
  return candidate.status === 'ready' || candidate.status === 'source_ready' && candidate.referenceStatus === 'ready' && !!candidate.referenceAnswer?.value.trim()
}
export function photoEntryMode(value: unknown, _notebook: number | null): PhotoMode { return value === 'solve' || value === 'teacher' || value === 'collect' ? value : 'teacher' }
export type PhotoFilter = 'all' | 'needs_review' | 'learned' | 'collected'
export type BatchViewState = { selectedCandidateId?: string | null; pageId?: string | null; filter?: PhotoFilter; scrollTop?: number }
export type BatchView = { transcribeOutcome?: 'ready' | 'failed' | 'uncertain' | 'cancelled' | 'running' | 'unknown'; transcribeCancelled?: boolean; uploadedPageId?: string; viewState?: BatchViewState | null; modelBudget?: { startedAt: string | null; deadlineAt: string | null; paused: boolean; busy: boolean }; name?: string | null; contractVersion?: number; acquisitionStatus?: 'collecting' | 'ended'; decisionRevision?: number; id: string; revision: number; mode: PhotoMode; collectionStyle?: 'batch' | 'manual_single'; targetNotebookId: number | null; status: 'draft' | 'completed' | 'abandoned'; pages: Array<{ id: string; order: number; width: number; height: number; agent?: PhotoPageAgentView | null }>; candidates: CandidateView[] }
export type CollectionResult = { candidateId: string; wrongQuestionId: number | null; error: string | null }
export type CollectionIntent = {
  batchId: string
  expectedBatchRevision: number
  targetNotebookId: number | null
  candidates: Array<{ id: string; expectedRevision: number }>
  requestId: string
}
export type DisplayBounds = { left: number; top: number; width: number; height: number }

export function photoCollectionIntent(view: BatchView, ids: string[], previous: CollectionIntent | null): CollectionIntent | null {
  const candidates = ids.map(id => view.candidates.find(item => item.id === id)).filter((item): item is CandidateView => !!item).map(item => ({ id: item.id, expectedRevision: item.revision }))
  if (!ids.length || candidates.length !== ids.length) return null
  // Successful items disappear from the button's ready selection, but remain in the replay manifest.
  const remaining = previous?.candidates.filter(item => view.candidates.find(candidate => candidate.id === item.id)?.status !== 'collected')
  const sameSelection = previous?.batchId === view.id && previous.targetNotebookId === view.targetNotebookId
    && remaining?.length === candidates.length && remaining.every((item, index) => item.id === candidates[index].id && item.expectedRevision === candidates[index].expectedRevision)
  return sameSelection ? previous : { batchId: view.id, expectedBatchRevision: view.revision, targetNotebookId: view.targetNotebookId, candidates, requestId: crypto.randomUUID() }
}

export function nextPhotoStep(mode: PhotoMode, count: number): 'manual-region' | 'select-one' | 'review-many' | 'solve' | 'teacher' {
  if (count < 1) return 'manual-region'
  if (mode === 'collect') return 'review-many'
  if (count > 1) return 'select-one'
  return mode
}

export function displayedImageBounds(imageWidth: number, imageHeight: number, boxWidth: number, boxHeight: number): DisplayBounds {
  const scale = Math.min(boxWidth / imageWidth, boxHeight / imageHeight)
  const width = imageWidth * scale, height = imageHeight * scale
  return { left: (boxWidth - width) / 2, top: (boxHeight - height) / 2, width, height }
}

export function naturalRectToDisplay(rect: Rect, bounds: DisplayBounds, imageWidth: number, imageHeight: number): Rect {
  return { x: bounds.left + rect.x * bounds.width / imageWidth, y: bounds.top + rect.y * bounds.height / imageHeight,
    width: rect.width * bounds.width / imageWidth, height: rect.height * bounds.height / imageHeight }
}

export function displayRectToNatural(rect: Rect, bounds: DisplayBounds, imageWidth: number, imageHeight: number): Rect {
  const x = Math.max(0, Math.min(imageWidth - 1, Math.round((rect.x - bounds.left) * imageWidth / bounds.width)))
  const y = Math.max(0, Math.min(imageHeight - 1, Math.round((rect.y - bounds.top) * imageHeight / bounds.height)))
  const right = Math.max(x + 1, Math.min(imageWidth, Math.round((rect.x + rect.width - bounds.left) * imageWidth / bounds.width)))
  const bottom = Math.max(y + 1, Math.min(imageHeight, Math.round((rect.y + rect.height - bounds.top) * imageHeight / bounds.height)))
  return { x, y, width: right - x, height: bottom - y }
}

export function photoError(error: unknown): string {
  const value = error as { response?: { data?: { message?: string | string[] } } }
  const message = value?.response?.data?.message
  return Array.isArray(message) ? message.join('；') : message || (error instanceof Error ? error.message : '') || '操作未确认，请检查网络后重试。'
}

export function unwrapPhotoResponse<T>(value: unknown): T {
  if (value && typeof value === 'object' && 'data' in value) return (value as { data: T }).data
  return value as T
}
