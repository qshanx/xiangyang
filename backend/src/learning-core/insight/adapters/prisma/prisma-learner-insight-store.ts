import { Prisma } from '@prisma/client'
import type {
  ApplyLearnerInsightResult,
  LearnerInsightState,
  LearnerInsightStore,
  ReplaceLearnerInsightResult,
} from '../../implementation/learner-insight-store'
import { requireCanonicalNumericLearningRef } from '../../../implementation/require-command-learning-ref'

type StoredInsightSnapshot = {
  learnerId: number
  sourceVersion: number
  asOf?: Date | string | null
  correlationId?: string | null
  state: unknown
}

type StoredProcessedEvent = {
  eventId: string
  learnerId: number
}

type InsightStore = {
  $transaction?<T>(work: (transaction: InsightStore) => Promise<T>): Promise<T>
  $queryRaw?(query: unknown): Promise<unknown[]>
  learnerInsightSnapshot: {
    findUnique(args: unknown): Promise<StoredInsightSnapshot | null>
    upsert(args: unknown): Promise<StoredInsightSnapshot>
  }
  learnerInsightProcessedEvent: {
    createMany(args: unknown): Promise<{ count: number }>
    findUnique(args: unknown): Promise<StoredProcessedEvent | null>
    deleteMany(args: unknown): Promise<{ count: number }>
  }
}

export class PrismaLearnerInsightStore implements LearnerInsightStore {
  constructor(
    private readonly store: InsightStore,
    private readonly transactionBound = false,
  ) {}

  async read(learnerRef: string): Promise<LearnerInsightState | undefined> {
    const learnerId = this.readLearnerId(learnerRef)
    const row = await this.store.learnerInsightSnapshot.findUnique({ where: { learnerId } })
    if (!row) return undefined
    const state = row.state as LearnerInsightState
    if (state.learnerRef !== learnerRef || state.sourceVersion !== row.sourceVersion) {
      throw new Error('invalid_learner_insight_snapshot')
    }
    return structuredClone(state)
  }

  async apply(
    eventId: string,
    learnerRef: string,
    update: (current: LearnerInsightState | undefined) => LearnerInsightState,
  ): Promise<ApplyLearnerInsightResult> {
    if (!this.transactionBound) {
      return this.inTransaction(transaction => transaction.apply(eventId, learnerRef, update))
    }
    const learnerId = this.readLearnerId(learnerRef)
    await this.lockLearner(learnerId)
    const current = await this.read(learnerRef)
    if (!current) await this.write(learnerId, this.emptyState(learnerRef))
    const inserted = await this.store.learnerInsightProcessedEvent.createMany({
      data: [{ eventId, learnerId }],
      skipDuplicates: true,
    })
    if (inserted.count === 0) {
      const receipt = await this.store.learnerInsightProcessedEvent.findUnique({
        where: { eventId },
      })
      if (!receipt || receipt.learnerId !== learnerId) {
        throw new Error('learner_insight_event_ownership_conflict')
      }
      if (!current) throw new Error('learner_insight_receipt_without_snapshot')
      return { status: 'duplicate', state: current }
    }
    const next = update(current)
    this.validateState(next, learnerRef)
    await this.write(learnerId, next)
    return { status: 'applied', state: structuredClone(next) }
  }

  async replace(
    learnerRef: string,
    state: LearnerInsightState,
    processedEventIds: string[],
    expectedSourceVersion: number,
  ): Promise<ReplaceLearnerInsightResult> {
    if (!this.transactionBound) {
      return this.inTransaction(transaction => (
        transaction.replace(learnerRef, state, processedEventIds, expectedSourceVersion)
      ))
    }
    const learnerId = this.readLearnerId(learnerRef)
    this.validateState(state, learnerRef)
    await this.lockLearner(learnerId)
    const current = await this.read(learnerRef)
    if ((current?.sourceVersion || 0) !== expectedSourceVersion) {
      return {
        status: 'conflict',
        state: current || structuredClone(state),
      }
    }
    await this.store.learnerInsightProcessedEvent.deleteMany({ where: { learnerId } })
    await this.write(learnerId, state)
    const eventIds = [...new Set(processedEventIds)]
    if (eventIds.length) {
      const inserted = await this.store.learnerInsightProcessedEvent.createMany({
        data: eventIds.map(eventId => ({ eventId, learnerId })),
        skipDuplicates: true,
      })
      if (inserted.count !== eventIds.length) {
        throw new Error('learner_insight_rebuild_receipt_conflict')
      }
    }
    return { status: 'replaced', state: structuredClone(state) }
  }

  private async inTransaction<T>(
    work: (transaction: PrismaLearnerInsightStore) => Promise<T>,
  ): Promise<T> {
    if (!this.store.$transaction) throw new Error('learner_insight_requires_transaction')
    return this.store.$transaction(transaction => (
      work(new PrismaLearnerInsightStore(transaction, true))
    ))
  }

  private async lockLearner(learnerId: number) {
    if (!this.store.$queryRaw) throw new Error('learner_insight_requires_learner_lock')
    await this.store.$queryRaw(
      Prisma.sql`SELECT 1 AS "locked" FROM (SELECT pg_advisory_xact_lock(20260824::integer, ${learnerId}::integer)) AS "learner_lock"`,
    )
  }

  private emptyState(learnerRef: string): LearnerInsightState {
    return {
      learnerRef,
      sourceVersion: 0,
      recentEvidence: [],
      activity: {
        tutorAnswers: 0,
        assessmentSubmissions: 0,
        corrections: 0,
        teachbacks: 0,
        completedTasks: 0,
      },
      knowledgePoints: [],
    }
  }

  private write(learnerId: number, state: LearnerInsightState) {
    const data = {
      learnerId,
      sourceVersion: state.sourceVersion,
      asOf: state.asOf ? new Date(state.asOf) : null,
      correlationId: state.correlationId || null,
      state,
    }
    return this.store.learnerInsightSnapshot.upsert({
      where: { learnerId },
      create: data,
      update: data,
    })
  }

  private validateState(state: LearnerInsightState, learnerRef: string) {
    if (state.learnerRef !== learnerRef || !Number.isInteger(state.sourceVersion)) {
      throw new Error('invalid_learner_insight_state')
    }
  }

  private readLearnerId(learnerRef: string): number {
    return requireCanonicalNumericLearningRef(learnerRef, 'student')
  }
}
