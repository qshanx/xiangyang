import type {
  LearningCoreEvent,
  LearningCoreEventType,
  LearningEventSubscriber,
  LearningEvents,
} from '../../public/v1'
import type { LearningEventPublisher } from '../../implementation/learning-event-outbox'

export class InProcessLearningEvents implements LearningEvents, LearningEventPublisher {
  private readonly subscribers = new Map<LearningCoreEventType, Set<LearningEventSubscriber<any>>>()

  subscribe<T extends LearningCoreEventType>(
    eventType: T,
    subscriber: LearningEventSubscriber<T>,
  ): () => void {
    const subscribers = this.subscribers.get(eventType) || new Set()
    subscribers.add(subscriber)
    this.subscribers.set(eventType, subscribers)
    return () => subscribers.delete(subscriber)
  }

  async publish(event: LearningCoreEvent): Promise<void> {
    const subscribers = this.subscribers.get(event.eventType)
    if (!subscribers?.size) {
      throw new Error(`no_subscriber_for_${event.eventType}`)
    }
    for (const subscriber of subscribers) await subscriber(event)
  }
}
