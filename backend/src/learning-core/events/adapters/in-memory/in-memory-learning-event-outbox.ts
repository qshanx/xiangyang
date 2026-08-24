import type { LearningCoreEvent } from '../../public/v1'
import type {
  LearningEventOutbox,
  PendingLearningEvent,
} from '../../implementation/learning-event-outbox'

type StoredEvent = PendingLearningEvent & {
  status: 'pending' | 'published'
  availableAt: Date
  publishedAt?: Date
  lastError?: string
}

export class InMemoryLearningEventOutbox implements LearningEventOutbox {
  private readonly events: StoredEvent[] = []

  async append(event: LearningCoreEvent): Promise<void> {
    if (this.events.some(stored => stored.event.eventId === event.eventId)) return
    this.events.push({
      event,
      attempts: 0,
      status: 'pending',
      availableAt: new Date(0),
    })
  }

  async readPending(now: Date, limit: number): Promise<PendingLearningEvent[]> {
    return this.events
      .filter(stored => stored.status === 'pending' && stored.availableAt <= now)
      .sort((left, right) => (
        left.event.occurredAt.localeCompare(right.event.occurredAt)
        || left.event.eventId.localeCompare(right.event.eventId)
      ))
      .slice(0, limit)
      .map(({ event, attempts }) => ({ event, attempts }))
  }

  async markPublished(eventId: string, publishedAt: Date): Promise<void> {
    const stored = this.events.find(item => item.event.eventId === eventId)
    if (!stored || stored.status !== 'pending') return
    stored.status = 'published'
    stored.publishedAt = publishedAt
    stored.attempts++
    stored.lastError = undefined
  }

  async markFailed(eventId: string, error: string, availableAt: Date): Promise<void> {
    const stored = this.events.find(item => item.event.eventId === eventId)
    if (!stored || stored.status !== 'pending') return
    stored.attempts++
    stored.lastError = error
    stored.availableAt = availableAt
  }
}
