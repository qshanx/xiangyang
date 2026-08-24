import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { TeachbackHandler } from '../src/learning-core/implementation/teachback-handler'
import type { ExplainReasoningCommand } from '../src/learning-core/public/v1'
import type { TeachbackEvaluator } from '../src/learning-core/implementation/ports'

test('a passed Feynman teachback creates initial mastery and schedules spaced retest', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([{
    idempotencyKey: 'micro-1',
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: 'micro-assessment:41-1' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-24T08:00:00.000Z',
    result: { status: 'completed', score: 100, correct: true },
  }], { requestId: 'request-micro', correlationId: 'cycle-1' })
  const evaluator: TeachbackEvaluator = {
    evaluate: async () => ({
      conceptCorrect: true,
      evidenceUsed: true,
      logicalSteps: true,
      followUpHandled: true,
      feedback: '概念、依据和步骤都讲清楚了。',
    }),
  }
  const handler = new TeachbackHandler(evaluator, evidence)
  const command: ExplainReasoningCommand = {
    type: 'explain_reasoning',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-teachback',
      idempotencyKey: 'teachback-1',
      correlationId: 'cycle-1',
      causationId: 'micro-1',
      occurredAt: '2026-08-24T09:00:00.000Z',
    },
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-1',
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    explanation: '我先把一个未知数用另一个未知数表示，再代入第二个方程消元。',
  }

  const outcome = await handler.execute(command)
  const facts = await evidence.query({
    learnerRef: 'student:8',
    behaviorTypes: ['teachback_submitted'],
  })

  assert.deepEqual(outcome, {
    unitId: 'lesson:41',
    correlationId: 'cycle-1',
    stateVersion: 2,
    state: 'completed',
    teachback: {
      passed: true,
      score: 100,
      dimensions: {
        conceptCorrect: true,
        evidenceUsed: true,
        logicalSteps: true,
        followUpHandled: true,
      },
      feedback: '概念、依据和步骤都讲清楚了。',
    },
    mastery: 'initial_mastery',
    retest: {
      earliestAt: '2026-08-27T09:00:00.000Z',
      latestAt: '2026-08-31T09:00:00.000Z',
    },
    evidenceRefs: ['learning-evidence:2'],
    nextAction: 'spaced_retest',
  })
  assert.equal(facts.records.length, 1)
  assert.equal(facts.records[0].behaviorType, 'teachback_submitted')
  if (facts.records[0].behaviorType !== 'teachback_submitted') assert.fail('expected teachback evidence')
  assert.equal(facts.records[0].result.status, 'completed')
  assert.equal(facts.records[0].result.correct, true)
  assert.equal(facts.records[0].result.score, 100)
})
