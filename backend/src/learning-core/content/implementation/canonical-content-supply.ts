import type { ContentSupplyReady } from '../public/v1'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

const requesterPrefixes = ['student', 'parent', 'teacher', 'admin'] as const

export function isCanonicalContentRequesterRef(value: unknown): value is string {
  return requesterPrefixes.some(prefix => isCanonicalNumericLearningRef(value, prefix))
}

export function stableRetrievalRef(chunkId: unknown, documentId: unknown): string | null {
  const documentRef = `document:${String(documentId)}`
  if (!isCanonicalNumericLearningRef(documentRef, 'document')) return null
  const chunkRef = `chunk:${String(chunkId)}`
  return isCanonicalNumericLearningRef(chunkRef, 'chunk') ? chunkRef : documentRef
}

export function isCanonicalContentSupplyReady(result: ContentSupplyReady): boolean {
  if (!isCanonicalNumericLearningRef(result.contentRef, 'knowledge-base')) return false
  return result.sources.every(source => (
    source.contentRef === result.contentRef
    && isCanonicalRetrievalRef(source.sourceRef)
    && isCanonicalNumericLearningRef(source.documentRef, 'document')
  )) && result.excerpts.every(excerpt => (
    excerpt.contentRef === result.contentRef
    && isCanonicalRetrievalRef(excerpt.excerptRef)
    && isCanonicalNumericLearningRef(excerpt.documentRef, 'document')
  ))
}

function isCanonicalRetrievalRef(value: unknown): value is string {
  return isCanonicalNumericLearningRef(value, 'chunk')
    || isCanonicalNumericLearningRef(value, 'document')
}
