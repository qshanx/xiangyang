import type { LearningEvidenceFact } from '../../../evidence/public/v1'

type LearningEvidenceRecordedPayloadFor<T extends LearningEvidenceFact> = {
  evidenceRef: string
  learnerRef: T['learnerRef']
  behaviorType: T['behaviorType']
  source: T['source']
  contentRefs: T['contentRefs']
  knowledgePointRefs: T['knowledgePointRefs']
  result: T['result']
}

export type LearningEvidenceRecordedPayload = LearningEvidenceFact extends infer T
  ? T extends LearningEvidenceFact
    ? LearningEvidenceRecordedPayloadFor<T>
    : never
  : never

export type LearningEvidenceRecordedEvent = {
  eventId: string
  eventType: 'learning-evidence.recorded.v1'
  aggregateRef: string
  stateVersion: number
  correlationId: string
  causationId?: string
  occurredAt: string
  payload: LearningEvidenceRecordedPayload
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
