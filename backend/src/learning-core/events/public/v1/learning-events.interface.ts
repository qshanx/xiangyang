import type {
  LearningEvidenceBehaviorType,
  LearningEvidenceFact,
} from '../../../evidence/public/v1'

export type LearningEvidenceRecordedEvent = {
  eventId: string
  eventType: 'learning-evidence.recorded.v1'
  aggregateRef: string
  stateVersion: number
  correlationId: string
  causationId?: string
  occurredAt: string
  payload: {
    evidenceRef: string
    learnerRef: string
    behaviorType: LearningEvidenceBehaviorType
    source: LearningEvidenceFact['source']
    contentRefs: string[]
    knowledgePointRefs: string[]
    result: LearningEvidenceFact['result']
  }
}

export type LearningCoreEvent = LearningEvidenceRecordedEvent
export type LearningCoreEventType = LearningCoreEvent['eventType']
export type LearningCoreEventOf<T extends LearningCoreEventType> = Extract<
  LearningCoreEvent,
  { eventType: T }
>
export type LearningEventSubscriber<T extends LearningCoreEventType> = (
  event: LearningCoreEventOf<T>,
) => void | Promise<void>

export interface LearningEvents {
  subscribe<T extends LearningCoreEventType>(
    eventType: T,
    subscriber: LearningEventSubscriber<T>,
  ): () => void
}
