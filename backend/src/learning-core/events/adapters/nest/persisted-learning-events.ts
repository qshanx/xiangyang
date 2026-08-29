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
import type { LearningEventOutbox } from '../../implementation/learning-event-outbox'

type PersistedOutbox = LearningEventOutbox & {
  replay(query: LearningEventReplayQuery): Promise<LearningEventReplayResult>
}

/** Runtime bridge: local delivery stays lightweight while replay always reads committed Outbox rows. */
export class PersistedLearningEvents implements LearningEvents, LearningEventPublisher {
  private readonly restoreFailures = new Set<LearningCoreEventType>()
  constructor(private readonly live: InProcessLearningEvents, private readonly outbox: PersistedOutbox) {}
  subscribe<T extends LearningCoreEventType>(eventType: T, subscriber: LearningEventSubscriber<T>) {
    const stop = this.live.subscribe(eventType, subscriber)
    // A first subscriber makes previously parked events immediately eligible;
    // the pump supplies the actual dispatch clock.
    void this.restoreParked(eventType).catch(error => this.rememberRestoreFailure(eventType, error))
    return stop
  }
  publish(event: LearningCoreEvent) { return this.live.publish(event) }
  hasSubscribers(eventType: LearningCoreEventType) { return this.live.hasSubscribers(eventType) }
  replay(query: LearningEventReplayQuery): Promise<LearningEventReplayResult> { return this.outbox.replay(query) }
  /** The outbox pump retries failures; a restore failure deliberately reaches its caller. */
  async retryParkedRestores() {
    for (const type of [...this.restoreFailures]) await this.restoreParked(type)
  }
  private async restoreParked(eventType: LearningCoreEventType) {
    await this.outbox.restoreNoSubscriberEvents(eventType, new Date(0))
    this.restoreFailures.delete(eventType)
  }
  private rememberRestoreFailure(eventType: LearningCoreEventType, error: unknown) {
    this.restoreFailures.add(eventType)
    process.emitWarning(`learning_event_outbox_restore_failed:${eventType}:${error instanceof Error ? error.message : String(error)}`)
  }
}
