import type {
  LearningEvidence,
  LearningEvidenceFact,
  LearningEvidenceQuery,
  LearningEvidenceRecord,
  LearningEvidenceRecordContext,
} from '../public/v1'
import { fingerprintLearningEvidence } from '../implementation/evidence-payload'
import { validateLearningEvidenceFacts } from '../implementation/validate-learning-evidence'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

export class InMemoryLearningEvidence implements LearningEvidence {
  private readonly records: LearningEvidenceRecord[] = []
  private readonly fingerprints = new Map<string, string>()

  async record(facts: LearningEvidenceFact[], context: LearningEvidenceRecordContext) {
    validateLearningEvidenceFacts(facts)
    const results = facts.map(fact => {
      const existing = this.records.find(record => record.idempotencyKey === fact.idempotencyKey)
      const fingerprint = fingerprintLearningEvidence(fact, context)
      if (existing) {
        return {
          status: this.fingerprints.get(fact.idempotencyKey) === fingerprint
            ? 'duplicate' as const
            : 'conflict' as const,
          idempotencyKey: fact.idempotencyKey,
          evidenceRef: existing.evidenceRef,
        }
      }
      const evidenceRef = `learning-evidence:${this.records.length + 1}`
      this.records.push({
        evidenceRef,
        correlationId: context.correlationId,
        ...(context.causationId ? { causationId: context.causationId } : {}),
        ...fact,
      })
      this.fingerprints.set(fact.idempotencyKey, fingerprint)
      return {
        status: 'recorded' as const,
        idempotencyKey: fact.idempotencyKey,
        evidenceRef,
      }
    })
    return { results }
  }

  async query(query: LearningEvidenceQuery) {
    requireCanonicalNumericLearningRef(query.learnerRef, 'student')
    const limit = query.limit ?? 100
    const cursor = query.cursor
      ? this.records.find(record => (
          record.evidenceRef === query.cursor && record.learnerRef === query.learnerRef
        ))
      : undefined
    if (query.cursor) {
      this.readEvidenceId(query.cursor)
      if (!cursor) throw new Error('learning_evidence_cursor_not_found')
    }
    const matches = this.records
      .filter(record => record.learnerRef === query.learnerRef)
      .filter(record => !query.idempotencyKey || record.idempotencyKey === query.idempotencyKey)
      .filter(record => !query.behaviorTypes || query.behaviorTypes.includes(record.behaviorType))
      .filter(record => !query.sourceRef || record.source.ref === query.sourceRef)
      .filter(record => !cursor || this.compareRecords(record, cursor) > 0)
      .sort((left, right) => this.compareRecords(left, right))
    const records = matches.slice(0, limit)
    return {
      records,
      ...(matches.length > limit && records.length
        ? { nextCursor: records[records.length - 1].evidenceRef }
        : {}),
    }
  }

  private readEvidenceId(evidenceRef: string): number {
    return requireCanonicalNumericLearningRef(evidenceRef, 'learning-evidence')
  }

  private compareRecords(left: LearningEvidenceRecord, right: LearningEvidenceRecord): number {
    const occurredAtOrder = Date.parse(right.occurredAt) - Date.parse(left.occurredAt)
    return occurredAtOrder || (
      this.readEvidenceId(right.evidenceRef) - this.readEvidenceId(left.evidenceRef)
    )
  }
}
