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

/** #23 activation only carries immutable references required by LearningUnit. */
export type TeacherTaskTargetCompletedEvent = {
  eventId: string
  eventType: 'teacher-task-target.completed.v1'
  aggregateRef: string
  stateVersion: number
  correlationId: string
  causationId?: string
  occurredAt: string
  payload: {
    schemaVersion: 1
    teacherTaskTargetRef: string
    dailyTaskRef: string
    publicationRef: string
    knowledgePointTargets: Array<{
      knowledgePointRef: string
      lessonRef: string
      bindingRef: string
      bindingVersion: number
      documentVersionRef: string
      resolutionRef: string
      contentHash: string
    }>
  }
}

export type TeacherTaskFollowUpLifecycleEvent = {
  eventId: string
  eventType: 'teacher-task-follow-up.lifecycle.v1'
  aggregateRef: string
  stateVersion: number
  correlationId: string
  causationId?: string
  occurredAt: string
  payload: {
    schemaVersion: 1
    teacherTaskTargetRef: string
    knowledgePointRef: string
    attemptRef: string
    cycleRef: string
    attemptNumber: number
    transition:
      | 'attempt_started'
      | 'step_changed'
      | 'dependency_exhausted'
      | 'dependency_retry_resumed'
      | 'attempt_finished'
    step: 'awaiting_assessment' | 'awaiting_teachback' | 'awaiting_retest' | 'finished'
    verdict:
      | 'pending'
      | 'in_progress'
      | 'needs_reinforcement'
      | 'verified_effective'
      | 'incomplete_follow_up'
      | 'temporarily_unavailable'
    safeErrorCode?: 'question_supply_unavailable' | 'model_unavailable'
  }
}

/**
 * Safe, range-addressable task input change for class teaching-review refresh.
 * The task owner emits it in the same transaction as the state transition;
 * learner identity, task text, feedback and evidence stay out of the payload.
 */
export type TeachingReviewInputChangedEvent = {
  eventId: string
  eventType: 'teaching-review-input.changed.v1'
  aggregateRef: string
  stateVersion: number
  correlationId: string
  causationId?: string
  occurredAt: string
  payload: {
    schemaVersion: 1
    eventRef: string
    classRef: string
    changedAt: string
    changeKind: 'task_completed'
    affectedAt: [string]
  }
}

/** A generated summary is safe to park until a real consumer is installed. */
export type PeriodicLearningSummaryGeneratedEvent = {
  eventId: string
  eventType: 'periodic-learning-summary.generated.v1'
  aggregateRef: string
  stateVersion: number
  correlationId: string
  causationId?: string
  occurredAt: string
  payload: {
    schemaVersion: 1
    summaryRef: string
    learnerRef: string
    type: 'stage' | 'week' | 'month'
    periodStart: string
    periodEnd: string
    timezone: string
    sourceVersion: string
    revision: number
    status: 'completed' | 'insufficient_data'
  }
}

/** Immutable class-review completion with its dispatch-time teacher recipients. */
export type ClassTeachingReviewGeneratedEvent = {
  eventId: string
  eventType: 'class-teaching-review.generated.v1'
  aggregateRef: string
  stateVersion: number
  correlationId: string
  causationId?: string
  occurredAt: string
  payload: {
    schemaVersion: 1
    reviewRef: string
    classRef: string
    type: 'week' | 'month'
    localStart: string
    localEnd: string
    timezone: string
    revision: number
    changeKind: 'generated' | 'revised'
    recipientTeacherRefs: Array<`teacher:${number}`>
  }
}

export type LearningCoreEvent =
  | LearningEvidenceRecordedEvent
  | TeacherTaskTargetCompletedEvent
  | TeacherTaskFollowUpLifecycleEvent
  | TeachingReviewInputChangedEvent
  | PeriodicLearningSummaryGeneratedEvent
  | ClassTeachingReviewGeneratedEvent
export type LearningCoreEventType = LearningCoreEvent['eventType']
export type LearningCoreEventOf<T extends LearningCoreEventType> = Extract<
  LearningCoreEvent,
  { eventType: T }
>
export type LearningEventSubscriber<T extends LearningCoreEventType> = (
  event: LearningCoreEventOf<T>,
) => void | Promise<void>

export type LearningEventReplayQuery = {
  eventType: 'teacher-task-follow-up.lifecycle.v1'
  aggregateRef: string
  afterCursor?: string
  throughStateVersion?: number
  limit: number
}

export type LearningEventReplayResult = {
  items: TeacherTaskFollowUpLifecycleEvent[]
  nextCursor: string | null
  completeThroughStateVersion: number
  gap?: { expectedStateVersion: number; observedStateVersion: number }
}

export interface LearningEvents {
  subscribe<T extends LearningCoreEventType>(
    eventType: T,
    subscriber: LearningEventSubscriber<T>,
  ): () => void
  replay(query: LearningEventReplayQuery): Promise<LearningEventReplayResult>
}
