import type {
  LearningEvidence,
  LearningEvidenceFact,
  LearningEvidenceQuery,
  LearningEvidenceRecord,
  LearningEvidenceRecordContext,
} from '../public/v1'
import { fingerprintLearningEvidence } from '../implementation/evidence-payload'
import { validateLearningEvidenceFacts } from '../implementation/validate-learning-evidence'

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
    const limit = query.limit ?? 100
    const records = this.records
      .filter(record => record.learnerRef === query.learnerRef)
      .filter(record => !query.idempotencyKey || record.idempotencyKey === query.idempotencyKey)
      .filter(record => !query.behaviorTypes || query.behaviorTypes.includes(record.behaviorType))
      .filter(record => !query.sourceRef || record.source.ref === query.sourceRef)
      .slice(0, limit)
    return { records }
  }
}
