import type {
  LearningEvidence,
  LearningEvidenceFact,
  LearningEvidenceQuery,
  LearningEvidenceRecord,
  LearningEvidenceRecordContext,
  LearningEvidenceRecordResult,
} from '../public/v1'
import { fingerprintLearningEvidence } from '../implementation/evidence-payload'
import { validateLearningEvidenceFacts } from '../implementation/validate-learning-evidence'
import { learningEvidenceRecordedEvent } from '../implementation/learning-evidence-recorded-event'
import { learningEventOutboxData } from '../../events/implementation/learning-event-outbox'
import { LearningCoreError } from '../../public/v1'

type StoredEvidence = {
  id: number
  learnerId: number
  behaviorType: LearningEvidenceFact['behaviorType']
  sourceType: LearningEvidenceFact['source']['type']
  sourceRef: string
  contentRefs: string[]
  knowledgePointRefs: string[]
  occurredAt: Date | string
  result: LearningEvidenceFact['result']
  evidence?: LearningEvidenceFact['evidence'] | null
  requestId: string
  correlationId: string
  causationId?: string | null
  idempotencyKey: string
  payloadHash: string
}

type EvidenceStore = {
  $transaction?<T>(work: (transaction: EvidenceStore) => Promise<T>): Promise<T>
  learningEvidenceRecord: {
    findUnique(args: unknown): Promise<StoredEvidence | null>
    createMany(args: unknown): Promise<{ count: number }>
    findMany(args: unknown): Promise<StoredEvidence[]>
  }
  learningEventOutbox: {
    createMany(args: unknown): Promise<{ count: number }>
  }
}

export class PrismaLearningEvidenceAdapter implements LearningEvidence {
  constructor(
    private readonly store: EvidenceStore,
    private readonly transactionBound = false,
  ) {}

  inTransaction(transaction: unknown) {
    return new PrismaLearningEvidenceAdapter(transaction as EvidenceStore, true)
  }

  async record(facts: LearningEvidenceFact[], context: LearningEvidenceRecordContext) {
    validateLearningEvidenceFacts(facts)
    if (!this.transactionBound) {
      if (!this.store.$transaction) {
        throw new LearningCoreError(
          'dependency_unavailable',
          'learning evidence requires a transaction-capable store',
        )
      }
      return this.store.$transaction(async transaction => {
        const receipt = await new PrismaLearningEvidenceAdapter(transaction, true)
          .record(facts, context)
        if (receipt.results.some(result => result.status === 'conflict')) {
          throw new LearningCoreError(
            'idempotency_conflict',
            'learning evidence batch contains an idempotency conflict',
          )
        }
        return receipt
      })
    }
    const results: LearningEvidenceRecordResult[] = []
    for (const fact of facts) results.push(await this.recordOne(fact, context))
    return { results }
  }

  async query(query: LearningEvidenceQuery) {
    const learnerId = this.readLearnerId(query.learnerRef)
    const cursorId = query.cursor ? this.readEvidenceId(query.cursor) : undefined
    const cursor = cursorId
      ? await this.store.learningEvidenceRecord.findUnique({ where: { id: cursorId } })
      : undefined
    if (cursorId && (!cursor || cursor.learnerId !== learnerId)) {
      throw new Error('learning_evidence_cursor_not_found')
    }
    const limit = query.limit ?? 100
    const rows = await this.store.learningEvidenceRecord.findMany({
      where: {
        learnerId,
        ...(cursorId && cursor ? {
          OR: [
            { occurredAt: { lt: new Date(cursor.occurredAt) } },
            { occurredAt: new Date(cursor.occurredAt), id: { lt: cursorId } },
          ],
        } : {}),
        ...(query.idempotencyKey ? { idempotencyKey: query.idempotencyKey } : {}),
        ...(query.behaviorTypes ? { behaviorType: { in: query.behaviorTypes } } : {}),
        ...(query.sourceRef ? { sourceRef: query.sourceRef } : {}),
      },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })
    const selected = rows.slice(0, limit)
    return {
      records: selected.map(row => this.toRecord(row)),
      ...(rows.length > limit && selected.length
        ? { nextCursor: `learning-evidence:${selected[selected.length - 1].id}` }
        : {}),
    }
  }

  private async recordOne(
    fact: LearningEvidenceFact,
    context: LearningEvidenceRecordContext,
  ): Promise<LearningEvidenceRecordResult> {
    const payloadHash = fingerprintLearningEvidence(fact, context)
    const existing = await this.findByIdempotencyKey(fact.idempotencyKey)
    if (existing) return this.toExistingResult(existing, payloadHash)

    const data = {
      evidenceVersion: 1,
      learnerId: this.readLearnerId(fact.learnerRef),
      behaviorType: fact.behaviorType,
      sourceType: fact.source.type,
      sourceRef: fact.source.ref,
      contentRefs: fact.contentRefs,
      knowledgePointRefs: fact.knowledgePointRefs,
      result: fact.result,
      evidence: fact.evidence || undefined,
      requestId: context.requestId,
      correlationId: context.correlationId,
      causationId: context.causationId || undefined,
      idempotencyKey: fact.idempotencyKey,
      payloadHash,
      occurredAt: new Date(fact.occurredAt),
    }
    const inserted = await this.store.learningEvidenceRecord.createMany({
      data: [data],
      skipDuplicates: true,
    })
    const row = await this.findByIdempotencyKey(fact.idempotencyKey)
    if (!row) throw new Error('learning_evidence_insert_not_visible')
    if (inserted.count === 0) return this.toExistingResult(row, payloadHash)
    const event = learningEvidenceRecordedEvent(row.id, fact, context)
    const outbox = await this.store.learningEventOutbox.createMany({
      data: [learningEventOutboxData(event)],
      skipDuplicates: true,
    })
    if (outbox.count !== 1) throw new Error('learning_event_outbox_insert_failed')
    return {
      status: 'recorded',
      idempotencyKey: fact.idempotencyKey,
      evidenceRef: `learning-evidence:${row.id}`,
    }
  }

  private findByIdempotencyKey(idempotencyKey: string) {
    return this.store.learningEvidenceRecord.findUnique({ where: { idempotencyKey } })
  }

  private toExistingResult(row: StoredEvidence, payloadHash: string): LearningEvidenceRecordResult {
    return {
      status: row.payloadHash === payloadHash ? 'duplicate' : 'conflict',
      idempotencyKey: row.idempotencyKey,
      evidenceRef: `learning-evidence:${row.id}`,
    }
  }

  private toRecord(row: StoredEvidence): LearningEvidenceRecord {
    const fact = {
      idempotencyKey: row.idempotencyKey,
      learnerRef: `student:${row.learnerId}`,
      behaviorType: row.behaviorType,
      source: { type: row.sourceType, ref: row.sourceRef },
      contentRefs: row.contentRefs,
      knowledgePointRefs: row.knowledgePointRefs,
      occurredAt: new Date(row.occurredAt).toISOString(),
      result: row.result,
      ...(row.evidence ? { evidence: row.evidence } : {}),
    } as LearningEvidenceFact
    validateLearningEvidenceFacts([fact])
    return {
      evidenceRef: `learning-evidence:${row.id}`,
      correlationId: row.correlationId,
      ...(row.causationId ? { causationId: row.causationId } : {}),
      ...fact,
    }
  }

  private readLearnerId(learnerRef: string): number {
    const value = Number(learnerRef.slice('student:'.length))
    if (!learnerRef.startsWith('student:') || !Number.isInteger(value) || value <= 0) {
      throw new Error('invalid_learning_evidence_learner_ref')
    }
    return value
  }

  private readEvidenceId(evidenceRef: string): number {
    const value = Number(evidenceRef.slice('learning-evidence:'.length))
    if (!evidenceRef.startsWith('learning-evidence:') || !Number.isInteger(value) || value <= 0) {
      throw new Error('invalid_learning_evidence_cursor')
    }
    return value
  }
}
