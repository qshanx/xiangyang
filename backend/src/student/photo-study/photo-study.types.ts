import type { PhotoPageAgentView, WholePageReview, WholePageSource } from './photo-agent-contract'
export type PhotoMode = 'solve' | 'teacher' | 'collect'
export type CollectionStyle = 'batch' | 'manual_single'
export type Rect = { x: number; y: number; width: number; height: number }
export type Region = { pageId: string; rect: Rect; role?: 'stem' | 'material' | 'answer' }
export type EditableCard = { title: string; type: string; subject: string | null; options: Array<{ label: string; content: string }>; userAnswer: string }
export type CandidateView = { possibleDuplicate?: boolean; revisionNeedsReview?: true; coachingCompleted?: true; source?: WholePageSource | null; review?: WholePageReview | null; sessionId: string | null; savedQuestionId?: string | null; lineage: { predecessorIds?: string[]; successorIds?: string[] } | null; referenceStatus?: 'pending' | 'running' | 'ready' | 'failed' | 'unsolvable' | 'cancelled'; referenceAnswer?: { value: string; source: 'model_reference' }; verification: QuestionVerification | null; rawCard: EditableCard | null; recognitionEvidence: { complete: boolean; missing: string[]; answerStatus: QuestionVerification['answerStatus']; source: 'image' | 'user' } | null; id: string; revision: number; regions: Region[]; selected: boolean; status: 'located' | 'recognizing' | 'source_ready' | 'ready' | 'failed' | 'needs_review' | 'collected' | 'excluded'; card: EditableCard | null; wrongQuestionId: number | null; error: string | null }
export type QuestionVerification = { complete: boolean; structureConfirmed: boolean; missing: string[]; answerStatus: 'readable' | 'blank' | 'not_provided' | 'unreadable' | 'partial'; source: 'image' | 'user' }
export type BatchViewState = { selectedCandidateId?: string | null; pageId?: string | null; filter?: 'all' | 'needs_review' | 'learned' | 'collected'; scrollTop?: number }
export type BatchView = { uploadedPageId?: string; viewState: BatchViewState | null; modelBudget: { startedAt: string | null; deadlineAt: string | null; paused: boolean; busy: boolean }; name: string; contractVersion: number; acquisitionStatus: 'collecting' | 'ended'; decisionRevision: number; id: string; revision: number; mode: PhotoMode; collectionStyle: CollectionStyle; targetNotebookId: number | null; status: 'draft' | 'completed' | 'abandoned'; pages: Array<{ id: string; order: number; width: number; height: number; agent?: PhotoPageAgentView | null }>; candidates: CandidateView[] }
export type CandidatePatch = { regions?: Region[]; selected?: boolean; card?: EditableCard | null }
export type SolveView = { candidateId: string; revision: number; answer: string; explanation: string }
export type CollectionResult = { candidateId: string; wrongQuestionId: number | null; error: string | null }
export type CollectionCommand = {
  expectedBatchRevision: number
  targetNotebookId: number | null
  candidates: Array<{ id: string; expectedRevision: number }>
}

export type StructureCommand = { allowProtectedRevision?: boolean; expectedRevision: number; candidates: Array<{ id: string; expectedRevision: number }>; groups: Array<{ regions: Region[] }> }
