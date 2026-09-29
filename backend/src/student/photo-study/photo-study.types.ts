export type PhotoMode = 'solve' | 'teacher' | 'collect'
export type CollectionStyle = 'batch' | 'manual_single'
export type Rect = { x: number; y: number; width: number; height: number }
export type Region = { pageId: string; rect: Rect }
export type EditableCard = { title: string; type: string; subject: string | null; options: Array<{ label: string; content: string }>; userAnswer: string }
export type CandidateView = { id: string; revision: number; regions: Region[]; selected: boolean; status: 'located' | 'recognizing' | 'ready' | 'failed' | 'collected'; card: EditableCard | null; wrongQuestionId: number | null; error: string | null }
export type BatchView = { id: string; revision: number; mode: PhotoMode; collectionStyle: CollectionStyle; targetNotebookId: number | null; status: 'draft' | 'completed' | 'abandoned'; pages: Array<{ id: string; order: number; width: number; height: number }>; candidates: CandidateView[] }
export type CandidatePatch = { regions?: Region[]; selected?: boolean; card?: EditableCard | null }
export type SolveView = { candidateId: string; revision: number; answer: string; explanation: string }
export type CollectionResult = { candidateId: string; wrongQuestionId: number | null; error: string | null }
export type CollectionCommand = {
  expectedBatchRevision: number
  targetNotebookId: number
  candidates: Array<{ id: string; expectedRevision: number }>
}
