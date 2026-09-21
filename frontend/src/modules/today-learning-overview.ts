import type { VocabularyScope } from '../api/student'

export type VocabularyOverviewScope = Pick<VocabularyScope, 'grade' | 'edition' | 'volume'> & {
  dueCount: number
  unfinishedCount: number
  pausedCount: number
}

export const vocabularyScopeKey = (scope: Pick<VocabularyScope, 'grade' | 'edition' | 'volume'>) => JSON.stringify([scope.grade, scope.edition, scope.volume])

export function decodeVocabularyOverview(value: unknown): VocabularyOverviewScope[] {
  const body = value as { scopes?: unknown }
  if (!body || !Array.isArray(body.scopes)) throw new Error('invalid_vocabulary_overview')
  return body.scopes.map((scope: unknown) => {
    if (!scope || typeof scope !== 'object') throw new Error('invalid_vocabulary_scope')
    const row = scope as Record<string, unknown>
    for (const key of ['grade', 'edition', 'volume']) {
      if (typeof row[key] !== 'string' || !(row[key] as string).trim()) throw new Error('invalid_vocabulary_scope')
    }
    for (const key of ['dueCount', 'unfinishedCount', 'pausedCount']) {
      if (!Number.isSafeInteger(row[key]) || (row[key] as number) < 0) throw new Error('invalid_vocabulary_count')
    }
    return { grade: row.grade as string, edition: row.edition as string, volume: row.volume as string,
      dueCount: row.dueCount as number, unfinishedCount: row.unfinishedCount as number, pausedCount: row.pausedCount as number }
  })
}
