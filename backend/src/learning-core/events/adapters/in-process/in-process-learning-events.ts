import type {
  LearningCoreEvent,
  LearningCoreEventType,
  LearningEventSubscriber,
  LearningEvents,
  LearningEventReplayQuery,
  LearningEventReplayResult,
} from '../../public/v1'
import type { LearningEventPublisher } from '../../implementation/learning-event-outbox'
import { LearningCoreError } from '../../../public/v1/errors'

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

  hasSubscribers(eventType: LearningCoreEventType): boolean {
    return Boolean(this.subscribers.get(eventType)?.size)
  }

  async replay(_query: LearningEventReplayQuery): Promise<LearningEventReplayResult> {
    // In-process delivery intentionally has no durable event log. The production
    // replay reader is injected with the persisted outbox by the #23 runtime.
    throw new LearningCoreError('dependency_unavailable', '学习事件回放存储暂时不可用')
  }
}
