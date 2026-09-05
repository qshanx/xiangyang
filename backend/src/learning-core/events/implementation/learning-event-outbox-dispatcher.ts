import type {
  LearningEventOutbox,
  LearningEventPublisher,
} from './learning-event-outbox'
import { parksWithoutSubscriber } from './learning-event-outbox'

export type DispatchPendingLearningEvents = {
  now: Date
  limit: number
}

export type LearningEventDispatchResult = {
  selected: number
  published: number
  failed: number
}

export class LearningEventOutboxDispatcher {
  constructor(
    private readonly outbox: LearningEventOutbox,
    private readonly publisher: LearningEventPublisher,
    private readonly retryDelayMs = 5_000,
  ) {}

  async dispatchPending(input: DispatchPendingLearningEvents): Promise<LearningEventDispatchResult> {
    const pending = await this.outbox.readPending(input.now, input.limit)
    let published = 0
    let failed = 0
    for (const item of pending) {
      if (parksWithoutSubscriber(item.event.eventType) && !this.publisher.hasSubscribers(item.event.eventType)) {
        await this.outbox.parkNoSubscriber(item.event.eventId, input.now)
        continue
      }
      try {
        await this.publisher.publish(item.event)
        await this.outbox.markPublished(item.event.eventId, input.now)
        published++
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        const retryDelayMs = Math.min(300_000, this.retryDelayMs * 2 ** Math.min(item.attempts, 16))
        await this.outbox.markFailed(
          item.event.eventId,
          message,
          new Date(input.now.getTime() + retryDelayMs),
        )
        failed++
      }
    }
    return { selected: pending.length, published, failed }
  }
}
