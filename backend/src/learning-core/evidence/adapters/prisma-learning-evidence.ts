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
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import {
  decodeLearningEvidenceSourceVersion,
  encodeLearningEvidenceSourceVersion,
} from '../implementation/learning-evidence-source-version'

type StoredEvidence = {
  id: number
  learnerId: number
  streamSequence?: number | null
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
  $executeRawUnsafe?(query: string, ...values: unknown[]): Promise<unknown>
  learningEvidenceRecord: {
    findUnique(args: unknown): Promise<StoredEvidence | null>
    createMany(args: unknown): Promise<{ count: number }>
    findMany(args: unknown): Promise<StoredEvidence[]>
  }
  learningEvidenceStream?: {
    upsert(args: unknown): Promise<{ learnerId: number; nextSequence: number }>
    findUnique(args: unknown): Promise<{ learnerId: number; nextSequence: number } | null>
    update(args: unknown): Promise<unknown>
  }
  learningEventOutbox: {
    createMany(args: unknown): Promise<{ count: number }>
  }
}

export class PrismaLearningEvidenceAdapter implements LearningEvidence {
  /** Test-double fallback only; production always provides LearningEvidenceStream after expand. */
  private static readonly fallbackSequences = new Map<number, number>()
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
    return this.read(query, false)
  }

  async querySnapshot(query: LearningEvidenceQuery) {
    return this.read(query, true)
  }

  private async read(query: LearningEvidenceQuery, forceSnapshot: boolean) {
    const learnerId = this.readLearnerId(query.learnerRef)
    const snapshotRequested = forceSnapshot || query.occurredFrom !== undefined
      || query.occurredBefore !== undefined
      || query.throughSourceVersion !== undefined
    const occurredFrom = this.readInstant(query.occurredFrom)
    const occurredBefore = this.readInstant(query.occurredBefore)
    if (occurredFrom && occurredBefore && occurredFrom >= occurredBefore) {
      throw new LearningCoreError('invalid_command', 'learning evidence range must be half-open')
    }
    const throughSequence = query.throughSourceVersion
      ? decodeLearningEvidenceSourceVersion(query.throughSourceVersion, learnerId)
      : await this.currentSequence(learnerId)
    const sourceVersion = encodeLearningEvidenceSourceVersion(learnerId, throughSequence)
    const cursorId = query.cursor ? this.readEvidenceId(query.cursor) : undefined
    const cursor = cursorId
      ? await this.store.learningEvidenceRecord.findUnique({ where: { id: cursorId } })
      : undefined
    if (cursorId && (!cursor || cursor.learnerId !== learnerId)) {
      throw new Error('learning_evidence_cursor_not_found')
    }
    if (cursor && (cursor.streamSequence || 0) > throughSequence) {
      throw new LearningCoreError('invalid_command', 'learning evidence cursor is outside source version')
    }
    const limit = query.limit ?? 100
    const rows = await this.store.learningEvidenceRecord.findMany({
      where: {
        learnerId,
        ...(snapshotRequested ? { streamSequence: { lte: throughSequence } } : {}),
        ...(occurredFrom || occurredBefore ? {
          occurredAt: {
            ...(occurredFrom ? { gte: occurredFrom } : {}),
            ...(occurredBefore ? { lt: occurredBefore } : {}),
          },
        } : {}),
        ...(cursorId && cursor ? {
          OR: [
            { occurredAt: { lt: new Date(cursor.occurredAt) } },
            { occurredAt: new Date(cursor.occurredAt), id: { lt: cursorId } },
          ],
        } : {}),
        ...(query.idempotencyKey ? { idempotencyKey: query.idempotencyKey } : {}),
        ...(query.evidenceRefs ? { id: { in: query.evidenceRefs.map(ref => this.readEvidenceId(ref)) } } : {}),
        ...(query.behaviorTypes ? { behaviorType: { in: query.behaviorTypes } } : {}),
        ...(query.sourceRef ? { sourceRef: query.sourceRef } : {}),
      },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })
    const selected = rows.slice(0, limit)
    return {
      records: selected.map(row => this.toRecord(row)),
      ...(snapshotRequested ? { sourceVersion } : {}),
      ...(rows.length > limit && selected.length
        ? { nextCursor: `learning-evidence:${selected[selected.length - 1].id}` }
        : {}),
    }
  }

  async compareSourceVersions(input: { learnerRef: string; candidate: string; reference: string }) {
    const learnerId = this.readLearnerId(input.learnerRef)
    const candidate = decodeLearningEvidenceSourceVersion(input.candidate, learnerId)
    const reference = decodeLearningEvidenceSourceVersion(input.reference, learnerId)
    return candidate === reference ? 'same' : candidate < reference ? 'older' : 'newer'
  }

  private async recordOne(
    fact: LearningEvidenceFact,
    context: LearningEvidenceRecordContext,
  ): Promise<LearningEvidenceRecordResult> {
    const payloadHash = fingerprintLearningEvidence(fact, context)
    const existing = await this.findByIdempotencyKey(fact.idempotencyKey)
    if (existing) return this.toExistingResult(existing, payloadHash)

    const learnerId = this.readLearnerId(fact.learnerRef)
    const streamSequence = await this.lockAndReadNextSequence(learnerId)
    const lockedExisting = await this.findByIdempotencyKey(fact.idempotencyKey)
    if (lockedExisting) return this.toExistingResult(lockedExisting, payloadHash)
    const data = {
      evidenceVersion: 1,
      learnerId,
      streamSequence,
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
    await this.advanceStream(learnerId, streamSequence)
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
    return requireCanonicalNumericLearningRef(learnerRef, 'student')
  }

  private readEvidenceId(evidenceRef: string): number {
    return requireCanonicalNumericLearningRef(evidenceRef, 'learning-evidence')
  }

  private async currentSequence(learnerId: number): Promise<number> {
    const stream = this.store.learningEvidenceStream
      ? await this.store.learningEvidenceStream.findUnique({ where: { learnerId } })
      : null
    return stream ? stream.nextSequence - 1 : PrismaLearningEvidenceAdapter.fallbackSequences.get(learnerId) || 0
  }

  private async lockAndReadNextSequence(learnerId: number): Promise<number> {
    const stream = this.store.learningEvidenceStream
    if (!stream) return (PrismaLearningEvidenceAdapter.fallbackSequences.get(learnerId) || 0) + 1
    await stream.upsert({
      where: { learnerId },
      create: { learnerId, nextSequence: 1 },
      update: {},
    })
    await this.store.$executeRawUnsafe?.(
      'SELECT "next_sequence" FROM "learning_evidence_streams" WHERE "learner_id" = $1 FOR UPDATE',
      learnerId,
    )
    const locked = await stream.findUnique({ where: { learnerId } })
    if (!locked || locked.nextSequence < 1) {
      throw new LearningCoreError('dependency_unavailable', 'learning evidence stream is unavailable')
    }
    return locked.nextSequence
  }

  private async advanceStream(learnerId: number, sequence: number): Promise<void> {
    const stream = this.store.learningEvidenceStream
    if (!stream) {
      PrismaLearningEvidenceAdapter.fallbackSequences.set(learnerId, sequence)
      return
    }
    await stream.update({ where: { learnerId }, data: { nextSequence: sequence + 1 } })
  }

  private readInstant(value: string | undefined): Date | undefined {
    if (value === undefined) return undefined
    const instant = new Date(value)
    if (Number.isNaN(instant.getTime()) || instant.toISOString() !== value) {
      throw new LearningCoreError('invalid_command', 'learning evidence instant must be canonical UTC')
    }
    return instant
  }
}
