import type { LearningCoreEvent } from '../../public/v1'
import type {
  LearningEventOutbox,
  PendingLearningEvent,
} from '../../implementation/learning-event-outbox'
import { learningEventOutboxData } from '../../implementation/learning-event-outbox'

type StoredOutboxEvent = {
  eventId: string
  eventType: LearningCoreEvent['eventType']
  aggregateRef: string
  stateVersion: number
  correlationId: string
  causationId?: string | null
  occurredAt: Date | string
  payload: LearningCoreEvent['payload']
  attempts: number
}

type OutboxStore = {
  learningEventOutbox: {
    createMany(args: unknown): Promise<{ count: number }>
    findMany(args: unknown): Promise<StoredOutboxEvent[]>
    updateMany(args: unknown): Promise<{ count: number }>
  }
}

export class PrismaLearningEventOutbox implements LearningEventOutbox {
  constructor(private readonly store: OutboxStore) {}

  async append(event: LearningCoreEvent): Promise<void> {
    await this.store.learningEventOutbox.createMany({
      data: [learningEventOutboxData(event)],
      skipDuplicates: true,
    })
  }

  async readPending(now: Date, limit: number): Promise<PendingLearningEvent[]> {
    const rows = await this.store.learningEventOutbox.findMany({
      where: { status: 'pending', availableAt: { lte: now } },
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      take: limit,
    })
    return rows.map(row => ({ event: this.toEvent(row), attempts: row.attempts }))
  }

  async markPublished(eventId: string, publishedAt: Date): Promise<void> {
    await this.store.learningEventOutbox.updateMany({
      where: { eventId, status: 'pending' },
      data: {
        status: 'published',
        attempts: { increment: 1 },
        publishedAt,
        lastError: null,
      },
    })
  }

  async markFailed(eventId: string, error: string, availableAt: Date): Promise<void> {
    await this.store.learningEventOutbox.updateMany({
      where: { eventId, status: 'pending' },
      data: {
        attempts: { increment: 1 },
        availableAt,
        lastError: error.slice(0, 1000),
      },
    })
  }

  private toEvent(row: StoredOutboxEvent): LearningCoreEvent {
    return {
      eventId: row.eventId,
      eventType: row.eventType,
      aggregateRef: row.aggregateRef,
      stateVersion: row.stateVersion,
      correlationId: row.correlationId,
      ...(row.causationId ? { causationId: row.causationId } : {}),
      occurredAt: new Date(row.occurredAt).toISOString(),
      payload: row.payload,
    }
  }
}
