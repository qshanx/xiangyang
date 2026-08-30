import { LearningCoreError } from '../../public/v1/errors'

export function decodeQuestionAuthoringRow(row: { authoringState: string | null; contentVersion: number | null; placementVersion: number | null; chapterId: number | null; knowledgePointId: number | null }) {
  if (row.authoringState === null && row.contentVersion === null && row.placementVersion === null) return { kind: 'legacy' as const }
  if (!['draft', 'published_unbound', 'published_ready', 'retired'].includes(String(row.authoringState)) || !Number.isSafeInteger(row.contentVersion) || row.contentVersion < 1 || !Number.isSafeInteger(row.placementVersion) || row.placementVersion < 0) invalid()
  const placed = row.chapterId !== null || row.knowledgePointId !== null
  if ((row.authoringState === 'draft' || row.authoringState === 'published_unbound') && placed) invalid()
  if (row.authoringState === 'published_ready' && (row.chapterId === null || row.knowledgePointId === null)) invalid()
  return { kind: 'authoring' as const, state: row.authoringState, contentVersion: row.contentVersion, placementVersion: row.placementVersion }
}
function invalid(): never { throw new LearningCoreError('invalid_state', '题目作者状态损坏') }
