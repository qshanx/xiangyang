import type { LearningCoreEvent, LearningCoreEventType } from '../public/v1'

export type PendingLearningEvent = {
  event: LearningCoreEvent
  attempts: number
}

export interface LearningEventPublisher {
  publish(event: LearningCoreEvent): Promise<void>
  hasSubscribers(eventType: LearningCoreEventType): boolean
}

export interface LearningEventOutbox {
  append(event: LearningCoreEvent): Promise<void>
  readPending(now: Date, limit: number): Promise<PendingLearningEvent[]>
  markPublished(eventId: string, publishedAt: Date): Promise<void>
  markFailed(eventId: string, error: string, availableAt: Date): Promise<void>
  parkNoSubscriber(eventId: string, parkedAt: Date): Promise<void>
  restoreNoSubscriberEvents(eventType: LearningCoreEventType, availableAt: Date): Promise<void>
}

export function parksWithoutSubscriber(eventType: LearningCoreEventType): boolean {
  return eventType === 'periodic-learning-summary.generated.v1'
    || eventType === 'class-teaching-review.generated.v1'
    || eventType === 'teaching-review-input.changed.v1'
}

export function learningEventOutboxData(event: LearningCoreEvent) {
  return {
    eventId: event.eventId,
    eventType: event.eventType,
    aggregateRef: event.aggregateRef,
    stateVersion: event.stateVersion,
    correlationId: event.correlationId,
    causationId: event.causationId,
    occurredAt: new Date(event.occurredAt),
    payload: event.payload,
  }
}
