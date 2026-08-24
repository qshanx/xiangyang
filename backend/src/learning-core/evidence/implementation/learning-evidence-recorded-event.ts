import type {
  LearningCoreEvent,
  LearningEvidenceRecordedPayload,
} from '../../events/public/v1'
import type {
  LearningEvidenceFact,
  LearningEvidenceRecordContext,
} from '../public/v1'

export function learningEvidenceRecordedEvent(
  evidenceId: number,
  fact: LearningEvidenceFact,
  context: LearningEvidenceRecordContext,
): LearningCoreEvent {
  const evidenceRef = `learning-evidence:${evidenceId}`
  return {
    eventId: `learning-evidence-recorded:${evidenceId}`,
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: evidenceRef,
    stateVersion: fact.result.stateVersion || 1,
    correlationId: context.correlationId,
    ...(context.causationId ? { causationId: context.causationId } : {}),
    occurredAt: fact.occurredAt,
    payload: {
      evidenceRef,
      learnerRef: fact.learnerRef,
      behaviorType: fact.behaviorType,
      source: fact.source,
      contentRefs: fact.contentRefs,
      knowledgePointRefs: fact.knowledgePointRefs,
      result: fact.result,
    } as LearningEvidenceRecordedPayload,
  }
}
