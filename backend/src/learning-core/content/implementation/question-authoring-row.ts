import { LearningCoreError } from '../../public/v1/errors'

const AUTHORING_STATES = ['draft', 'published_unbound', 'published_ready', 'retired'] as const
type QuestionAuthoringState = typeof AUTHORING_STATES[number]

export function decodeQuestionAuthoringRow(row: { authoringState: string | null; contentVersion: number | null; placementVersion: number | null; chapterId: number | null; knowledgePointId: number | null }): { kind: 'legacy' } | { kind: 'authoring'; state: QuestionAuthoringState; contentVersion: number; placementVersion: number } {
  if (row.authoringState === null && row.contentVersion === null && row.placementVersion === null) return { kind: 'legacy' as const }
  const state = row.authoringState
  const contentVersion = row.contentVersion
  const placementVersion = row.placementVersion
  if (!isQuestionAuthoringState(state) || typeof contentVersion !== 'number' || !Number.isSafeInteger(contentVersion) || contentVersion < 1 || typeof placementVersion !== 'number' || !Number.isSafeInteger(placementVersion) || placementVersion < 0) invalid()
  const placed = row.chapterId !== null || row.knowledgePointId !== null
  if ((state === 'draft' || state === 'published_unbound') && placed) invalid()
  if (state === 'published_ready' && (row.chapterId === null || row.knowledgePointId === null)) invalid()
  return { kind: 'authoring', state, contentVersion, placementVersion }
}
function isQuestionAuthoringState(value: unknown): value is QuestionAuthoringState { return typeof value === 'string' && AUTHORING_STATES.includes(value as QuestionAuthoringState) }
function invalid(): never { throw new LearningCoreError('invalid_state', '题目作者状态损坏') }
