import type { LearningCoreEvent, LearningCoreEventType } from '../../public/v1'
import type {
  LearningEventOutbox,
  PendingLearningEvent,
} from '../../implementation/learning-event-outbox'

type StoredEvent = PendingLearningEvent & {
  status: 'pending' | 'published' | 'parked_no_subscriber'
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
        left.availableAt.getTime() - right.availableAt.getTime()
        || left.event.occurredAt.localeCompare(right.event.occurredAt)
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

  async parkNoSubscriber(eventId: string, parkedAt: Date): Promise<void> {
    const stored = this.events.find(item => item.event.eventId === eventId)
    if (!stored || stored.status !== 'pending') return
    stored.status = 'parked_no_subscriber'
    stored.availableAt = parkedAt
    stored.lastError = undefined
  }

  async restoreNoSubscriberEvents(eventType: LearningCoreEventType, availableAt: Date): Promise<void> {
    for (const stored of this.events) {
      if (stored.status !== 'parked_no_subscriber' || stored.event.eventType !== eventType) continue
      stored.status = 'pending'
      stored.availableAt = availableAt
    }
  }
}
