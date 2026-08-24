import { createHash } from 'crypto'
import type {
  LearningEvidenceFact,
  LearningEvidenceRecordContext,
} from '../public/v1'

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => [key, stableValue(entry)]),
  )
}

export function fingerprintLearningEvidence(
  fact: LearningEvidenceFact,
  context: LearningEvidenceRecordContext,
): string {
  const payload = JSON.stringify(stableValue({
    fact,
    correlationId: context.correlationId,
    causationId: context.causationId || null,
  }))
  return createHash('sha256').update(payload).digest('hex')
}
