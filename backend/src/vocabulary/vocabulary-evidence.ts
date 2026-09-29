export const VOCABULARY_DIRECTIONS = ['english_to_chinese', 'chinese_to_english', 'context'] as const
export type VocabularyDirection = typeof VOCABULARY_DIRECTIONS[number]
export type VocabularyOutcome = 'independent' | 'assisted' | 'incorrect' | 'revealed' | 'unknown'
export type VocabularyEvidence = { schemaVersion: 1; taskId: string; contentVersion: string; hintLevel: number; answerExposed: boolean; retryOf: number | null; options?: string[]; correctAnswer: string; submittedAnswer: string; errorType: 'choice_mismatch' | 'spelling_mismatch' | 'meaning_mismatch' | 'revealed' | null }
export type MapEntry = { id: string; wordId: string; word: string; meaning: string; unitCode: string; unitTitle: string; availableDirections?: VocabularyDirection[] }
export type MapAttempt = { id: number; wordId: string; direction: string; verdict: string; isRetry: boolean; evidence: Partial<VocabularyEvidence> | null; createdAt: Date; errorCount?: number }
function outcome(row: MapAttempt): VocabularyOutcome {
  if (row.verdict === 'revealed') return 'revealed'
  if (row.verdict === 'incorrect' || row.verdict === 'partial') return 'incorrect'
  if (row.verdict !== 'correct' || row.evidence?.hintLevel == null || row.evidence?.answerExposed == null) return 'unknown'
  return row.evidence.hintLevel > 0 || row.evidence.answerExposed ? 'assisted' : 'independent'
}
/** Public projection shared by real evidence and explicitly isolated demonstration evidence. */
export function projectVocabulary(entries: MapEntry[], attempts: MapAttempt[]) {
  const latest = new Map<string, MapAttempt>(), errors = new Map<string, number>()
  for (const row of attempts) {
    if (row.isRetry) continue
    const key = `${row.wordId}:${row.direction}`, previous = latest.get(key)
    if (!previous || +new Date(row.createdAt) > +new Date(previous.createdAt) || (+new Date(row.createdAt) === +new Date(previous.createdAt) && row.id > previous.id)) latest.set(key, row)
    errors.set(row.wordId, (errors.get(row.wordId) || 0) + (row.errorCount ?? (['incorrect', 'partial'].includes(row.verdict) ? 1 : 0)))
  }
  const words = entries.map(entry => {
    const directions: Partial<Record<VocabularyDirection, VocabularyOutcome>> = {}
    for (const direction of VOCABULARY_DIRECTIONS) { const row = latest.get(`${entry.wordId}:${direction}`); if (row) directions[direction] = outcome(row) }
    const values = Object.values(directions)
    return { ...entry, directions, errors: errors.get(entry.wordId) || 0, score: values.length ? Math.round(values.filter(value => value === 'independent').length / values.length * 100) : null }
  })
  const groups = new Map<string, typeof words>()
  for (const word of words) groups.set(word.unitCode, [...(groups.get(word.unitCode) || []), word])
  const units = [...groups].map(([unitCode, items]) => {
    const values = items.flatMap(item => Object.values(item.directions)), independent = values.filter(value => value === 'independent').length
    const directions = VOCABULARY_DIRECTIONS.map(direction => { const results = items.map(item => item.directions[direction]).filter(Boolean); return { direction, available: items.filter(item => (item.availableDirections || ['english_to_chinese', 'chinese_to_english']).includes(direction)).length, practiced: results.length, independent: results.filter(value => value === 'independent').length, assisted: results.filter(value => value === 'assisted').length, incorrect: results.filter(value => value === 'incorrect').length, revealed: results.filter(value => value === 'revealed').length, unknown: results.filter(value => value === 'unknown').length } })
    return { unitCode, unitTitle: items[0].unitTitle, wordCount: items.length, practicedWords: items.filter(item => item.score !== null).length, score: values.length ? Math.round(independent / values.length * 100) : null, directions }
  })
  return { units, words }
}

/** A deterministic differing span, with 1-based character position; no inferred cognitive cause. */
export function spellingDifference(expected: string, actual: string) {
  let start = 0, endExpected = expected.length, endActual = actual.length
  while (start < Math.min(expected.length, actual.length) && expected[start] === actual[start]) start++
  while (endExpected > start && endActual > start && expected[endExpected - 1] === actual[endActual - 1]) { endExpected--; endActual-- }
  return { ruleVersion: 'spelling-span-v1', position: start + 1, expected: expected.slice(start, endExpected), actual: actual.slice(start, endActual) }
}
