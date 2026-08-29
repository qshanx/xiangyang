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
import {
  decodeLearningEvidenceSourceVersion,
  encodeLearningEvidenceSourceVersion,
} from '../implementation/learning-evidence-source-version'

export class InMemoryLearningEvidence implements LearningEvidence {
  private readonly records: LearningEvidenceRecord[] = []
  private readonly fingerprints = new Map<string, string>()
  private readonly streamSequences = new Map<string, number>()
  private readonly learnerSequences = new Map<number, number>()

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
      const learnerId = requireCanonicalNumericLearningRef(fact.learnerRef, 'student')
      const streamSequence = (this.learnerSequences.get(learnerId) || 0) + 1
      this.records.push({
        evidenceRef,
        correlationId: context.correlationId,
        ...(context.causationId ? { causationId: context.causationId } : {}),
        ...fact,
      })
      this.learnerSequences.set(learnerId, streamSequence)
      this.streamSequences.set(evidenceRef, streamSequence)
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
    return this.read(query, false)
  }

  async querySnapshot(query: LearningEvidenceQuery) {
    return this.read(query, true)
  }

  private async read(query: LearningEvidenceQuery, forceSnapshot: boolean) {
    const learnerId = requireCanonicalNumericLearningRef(query.learnerRef, 'student')
    const snapshotRequested = forceSnapshot || query.occurredFrom !== undefined
      || query.occurredBefore !== undefined
      || query.throughSourceVersion !== undefined
    const throughSequence = query.throughSourceVersion
      ? decodeLearningEvidenceSourceVersion(query.throughSourceVersion, learnerId)
      : this.learnerSequences.get(learnerId) || 0
    const sourceVersion = encodeLearningEvidenceSourceVersion(learnerId, throughSequence)
    const occurredFrom = this.readInstant(query.occurredFrom)
    const occurredBefore = this.readInstant(query.occurredBefore)
    if (occurredFrom !== undefined && occurredBefore !== undefined && occurredFrom >= occurredBefore) {
      throw new Error('learning_evidence_invalid_range')
    }
    const limit = query.limit ?? 100
    const cursor = query.cursor
      ? this.records.find(record => (
          record.evidenceRef === query.cursor && record.learnerRef === query.learnerRef
        ))
      : undefined
    if (query.cursor) {
      this.readEvidenceId(query.cursor)
      if (!cursor) throw new Error('learning_evidence_cursor_not_found')
      if ((this.streamSequences.get(cursor.evidenceRef) || 0) > throughSequence) {
        throw new Error('learning_evidence_cursor_outside_snapshot')
      }
    }
    const matches = this.records
      .filter(record => record.learnerRef === query.learnerRef)
      .filter(record => !query.idempotencyKey || record.idempotencyKey === query.idempotencyKey)
      .filter(record => !query.evidenceRefs || query.evidenceRefs.includes(record.evidenceRef))
      .filter(record => !query.behaviorTypes || query.behaviorTypes.includes(record.behaviorType))
      .filter(record => !query.sourceRef || record.source.ref === query.sourceRef)
      .filter(record => this.readInstant(record.occurredAt)! >= (occurredFrom ?? Number.NEGATIVE_INFINITY))
      .filter(record => this.readInstant(record.occurredAt)! < (occurredBefore ?? Number.POSITIVE_INFINITY))
      .filter(record => (this.streamSequences.get(record.evidenceRef) || 0) <= throughSequence)
      .filter(record => !cursor || this.compareRecords(record, cursor) > 0)
      .sort((left, right) => this.compareRecords(left, right))
    const records = matches.slice(0, limit)
    return {
      records,
      ...(snapshotRequested ? { sourceVersion } : {}),
      ...(matches.length > limit && records.length
        ? { nextCursor: records[records.length - 1].evidenceRef }
        : {}),
    }
  }

  async compareSourceVersions(input: { learnerRef: string; candidate: string; reference: string }) {
    const learnerId = requireCanonicalNumericLearningRef(input.learnerRef, 'student')
    const candidate = decodeLearningEvidenceSourceVersion(input.candidate, learnerId)
    const reference = decodeLearningEvidenceSourceVersion(input.reference, learnerId)
    return candidate === reference ? 'same' : candidate < reference ? 'older' : 'newer'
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

  private readInstant(value: string | undefined): number | undefined {
    if (value === undefined) return undefined
    const parsed = Date.parse(value)
    if (!Number.isFinite(parsed)) throw new Error('learning_evidence_invalid_instant')
    return parsed
  }
}
