import type {
  LearningCoreEvent,
  LearningCoreEventType,
  LearningEventReplayQuery,
  LearningEventReplayResult,
  LearningEventSubscriber,
  LearningEvents,
} from '../../public/v1'
import type { LearningEventPublisher } from '../../implementation/learning-event-outbox'
import { InProcessLearningEvents } from '../in-process/in-process-learning-events'
import { PrismaLearningEventOutbox } from '../prisma/prisma-learning-event-outbox'

/** Runtime bridge: local delivery stays lightweight while replay always reads committed Outbox rows. */
export class PersistedLearningEvents implements LearningEvents, LearningEventPublisher {
  constructor(private readonly live: InProcessLearningEvents, private readonly outbox: PrismaLearningEventOutbox) {}
  subscribe<T extends LearningCoreEventType>(eventType: T, subscriber: LearningEventSubscriber<T>) { return this.live.subscribe(eventType, subscriber) }
  publish(event: LearningCoreEvent) { return this.live.publish(event) }
  replay(query: LearningEventReplayQuery): Promise<LearningEventReplayResult> { return this.outbox.replay(query) }
}
