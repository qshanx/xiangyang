export type CatalogClip = {
  id: string; title: string; lessonTitle: string; knowledgePointName: string | null
  physicalPages: readonly number[]; optional: boolean; durationMs: number; gateMs: number
  video: string; captions: string; poster: string
  cues: readonly { startMs: number; endMs: number; text: string; translation: string }[]
  checkpoint: { id: string; prompt: string; options: readonly { id: string; text: string }[]; correctOptionId: string; hint: string; explanation: string }
}
export type AnimationCatalog = { catalogVersion: string; sourcePdfSha256: string; clips: readonly CatalogClip[] }
export type AnimationPosition = { positionMs: number; passed: boolean; attempts: number }
export type AnimationProgress = { revision: number; currentClipId: string | null; clips: Record<string, AnimationPosition> }
export type AnimationCommand = {
  commandId: string; catalogVersion: string; clipId: string; expectedRevision: number
} & ({ kind: 'progress'; positionMs: number } | { kind: 'checkpoint'; optionId: string })
export type AnimationWriteResult = { progress: AnimationProgress; correct?: boolean; feedback?: string }
export type AnimationLesson = {
  catalogVersion: string; lessonRef: string
  clips: Array<Omit<CatalogClip,'checkpoint'> & {knowledgePointId: number | null; checkpoint: Pick<CatalogClip['checkpoint'],'id'|'prompt'|'options'>}>
  source: { documentId: number; documentVersionId: number; fileHash: string; physicalPages: number[] }
  progress: AnimationProgress
}
