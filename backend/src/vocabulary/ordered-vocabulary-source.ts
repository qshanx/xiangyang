import { createHash } from 'node:crypto'

type OrderedVocabularySource = { scope: { grade: string; edition: string; volume: string }; units: readonly { unitCode: string; unitTitle: string; entries: readonly { word: string; sourceEntryKey: string; position: number; bookOrder: number; physicalPage: number; printedPage: number }[] }[] }

// V1: fixed property order, source array order, exact strings; JSON.stringify UTF-8,
// without a BOM or final newline. Provenance metadata is checked separately.
export function canonicalOrderedVocabulary(source: OrderedVocabularySource) {
  return JSON.stringify({
    schemaVersion: 1,
    scope: { grade: source.scope.grade, edition: source.scope.edition, volume: source.scope.volume },
    units: source.units.map(unit => ({
      unitCode: unit.unitCode,
      unitTitle: unit.unitTitle,
      entries: unit.entries.map(entry => ({
        word: entry.word,
        sourceEntryKey: entry.sourceEntryKey,
        position: entry.position,
        bookOrder: entry.bookOrder,
        physicalPage: entry.physicalPage,
        printedPage: entry.printedPage,
      })),
    })),
  })
}

// Existing persisted IDs are retained only for these exact V1 sequences. Their
// historical production recipe is unknown; this map does not reproduce it.
const LEGACY_SOURCE_HASHES: Readonly<Record<string, string>> = {
  fcf2a2145b0434a0403f7573c6a626aa76b170b4d97ad0676590d60a4642d3b3: '19af6fe9189e859eca13be1c57ffa427f1dbc5ac51995e366a492524c45c6513',
  c2930aef35878fe12c81a00fd5bbe8e98b78390601b76b6176cc5161a8ed0efd: 'cb405eb65ec7a8defed7a90a62e26dcbb44552422c3b06fdf2affc4d91a096db',
}

export function orderedVocabularySourceHash(source: OrderedVocabularySource) {
  const digest = createHash('sha256').update(canonicalOrderedVocabulary(source), 'utf8').digest('hex')
  return LEGACY_SOURCE_HASHES[digest] ?? digest
}
