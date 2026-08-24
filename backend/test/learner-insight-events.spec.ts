import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InProcessLearningEvents } from '../src/learning-core/events/adapters/in-process/in-process-learning-events'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { LearningEvidenceInsightSubscriber } from '../src/learning-core/insight/adapters/nest/learning-evidence-insight-subscriber'
import { InMemoryLearnerInsightStore } from '../src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'

test('the insight subscriber consumes committed learning evidence and can detach cleanly', async () => {
  const events = new InProcessLearningEvents()
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    new InMemoryLearningEvidence(),
  )
  const subscriber = new LearningEvidenceInsightSubscriber(events, insight)
  subscriber.onModuleInit()

  await events.publish(recordedEvent('learning-evidence-recorded:1'))
  subscriber.onModuleDestroy()

  assert.equal(
    (await insight.snapshot({ learnerRef: 'student:8' })).sourceVersion,
    1,
  )
  await assert.rejects(
    () => events.publish(recordedEvent('learning-evidence-recorded:2')),
    /no_subscriber_for_learning-evidence\.recorded\.v1/,
  )
})

function recordedEvent(eventId: string) {
  const evidenceId = eventId.slice('learning-evidence-recorded:'.length)
  return {
    eventId,
    eventType: 'learning-evidence.recorded.v1' as const,
    aggregateRef: `learning-evidence:${evidenceId}`,
    stateVersion: 1,
    correlationId: 'cycle-insight-subscriber-1',
    occurredAt: '2026-08-24T16:00:00.000Z',
    payload: {
      evidenceRef: `learning-evidence:${evidenceId}`,
      learnerRef: 'student:8',
      behaviorType: 'practice_submitted' as const,
      source: { type: 'practice' as const, ref: 'micro-assessment:41-1' },
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      result: {
        status: 'completed' as const,
        stateVersion: 1,
        score: 67,
        correct: false,
      },
    },
  }
}
