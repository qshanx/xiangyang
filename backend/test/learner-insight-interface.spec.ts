import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { InMemoryLearnerInsightStore } from '../src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'
import type { LearningEvidenceRecordedEvent } from '../src/learning-core/events/public/v1'
import type { LearningEvidenceFact } from '../src/learning-core/evidence/public/v1'

test('TEST-INSIGHT-001: one imperfect assessment creates one evidence-backed insight', async () => {
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    new InMemoryLearningEvidence(),
  )
  const event = assessmentEvent({
    eventId: 'learning-evidence-recorded:1',
    evidenceRef: 'learning-evidence:1',
    occurredAt: '2026-08-24T08:00:00.000Z',
    score: 67,
    correct: false,
  })

  const first = await insight.consume(event)
  const duplicate = await insight.consume(event)
  const snapshot = await insight.snapshot({ learnerRef: 'student:8' })

  assert.equal(first.status, 'applied')
  assert.equal(duplicate.status, 'duplicate')
  assert.deepEqual(snapshot, {
    insightRef: 'learner-insight:student:8',
    learnerRef: 'student:8',
    status: 'observed',
    sourceVersion: 1,
    evidenceCount: 1,
    asOf: '2026-08-24T08:00:00.000Z',
    correlationId: 'cycle-insight-1',
    recentEvidenceRefs: ['learning-evidence:1'],
    activity: {
      tutorAnswers: 0,
      assessmentSubmissions: 1,
      corrections: 0,
      teachbacks: 0,
      completedTasks: 0,
    },
    knowledgePoints: [{
      knowledgePointRef: 'knowledge-point:12',
      stage: 'needs_reinforcement',
      evidenceCount: 1,
      assessmentSubmissions: 1,
      perfectAssessments: 0,
      corrections: 0,
      resolvedCorrections: 0,
      teachbacks: 0,
      passedTeachbacks: 0,
      lastObservedAt: '2026-08-24T08:00:00.000Z',
    }],
  })
})

test('a passed teachback forms initial mastery and an older event cannot regress it', async () => {
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    new InMemoryLearningEvidence(),
  )
  await insight.consume(assessmentEvent({
    eventId: 'learning-evidence-recorded:2',
    evidenceRef: 'learning-evidence:2',
    occurredAt: '2026-08-24T10:00:00.000Z',
    score: 100,
    correct: true,
  }))
  await insight.consume(teachbackEvent({
    eventId: 'learning-evidence-recorded:3',
    evidenceRef: 'learning-evidence:3',
    occurredAt: '2026-08-24T11:00:00.000Z',
    passed: true,
  }))
  await insight.consume(assessmentEvent({
    eventId: 'learning-evidence-recorded:1',
    evidenceRef: 'learning-evidence:1',
    occurredAt: '2026-08-24T09:00:00.000Z',
    score: 67,
    correct: false,
  }))

  const snapshot = await insight.snapshot({ learnerRef: 'student:8' })

  assert.equal(snapshot.sourceVersion, 3)
  assert.equal(snapshot.asOf, '2026-08-24T11:00:00.000Z')
  assert.equal(snapshot.correlationId, 'cycle-insight-1')
  assert.deepEqual(snapshot.recentEvidenceRefs, [
    'learning-evidence:1',
    'learning-evidence:2',
    'learning-evidence:3',
  ])
  assert.deepEqual(snapshot.activity, {
    tutorAnswers: 0,
    assessmentSubmissions: 2,
    corrections: 0,
    teachbacks: 1,
    completedTasks: 0,
  })
  assert.deepEqual(snapshot.knowledgePoints[0], {
    knowledgePointRef: 'knowledge-point:12',
    stage: 'initial_mastery',
    evidenceCount: 3,
    assessmentSubmissions: 2,
    perfectAssessments: 1,
    corrections: 0,
    resolvedCorrections: 0,
    teachbacks: 1,
    passedTeachbacks: 1,
    lastObservedAt: '2026-08-24T11:00:00.000Z',
  })
})

test('a passed spaced retest promotes initial mastery to stable mastery', async () => {
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    new InMemoryLearningEvidence(),
  )
  await insight.consume(teachbackEvent({
    eventId: 'learning-evidence-recorded:20',
    evidenceRef: 'learning-evidence:20',
    occurredAt: '2026-08-24T11:00:00.000Z',
    passed: true,
  }))
  await insight.consume(retestEvent({
    eventId: 'learning-evidence-recorded:21',
    evidenceRef: 'learning-evidence:21',
    occurredAt: '2026-08-27T11:00:00.000Z',
    passed: true,
  }))

  const snapshot = await insight.snapshot({ learnerRef: 'student:8' })

  assert.equal(snapshot.activity.assessmentSubmissions, 1)
  assert.equal(snapshot.knowledgePoints[0].stage, 'stable_mastery')
  assert.equal(snapshot.knowledgePoints[0].assessmentSubmissions, 1)
  assert.equal(snapshot.knowledgePoints[0].perfectAssessments, 1)
})

test('a failed spaced retest returns initial mastery to reinforcement', async () => {
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    new InMemoryLearningEvidence(),
  )
  await insight.consume(teachbackEvent({
    eventId: 'learning-evidence-recorded:22',
    evidenceRef: 'learning-evidence:22',
    occurredAt: '2026-08-24T11:00:00.000Z',
    passed: true,
  }))
  await insight.consume(retestEvent({
    eventId: 'learning-evidence-recorded:23',
    evidenceRef: 'learning-evidence:23',
    occurredAt: '2026-08-27T11:00:00.000Z',
    passed: false,
  }))

  const snapshot = await insight.snapshot({ learnerRef: 'student:8' })

  assert.equal(snapshot.knowledgePoints[0].stage, 'needs_reinforcement')
})

test('evidence ids are ordered numerically when two facts share one timestamp', async () => {
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    new InMemoryLearningEvidence(),
  )
  await insight.consume(assessmentEvent({
    eventId: 'learning-evidence-recorded:9',
    evidenceRef: 'learning-evidence:9',
    occurredAt: '2026-08-24T11:30:00.000Z',
    score: 67,
    correct: false,
  }))
  await insight.consume(assessmentEvent({
    eventId: 'learning-evidence-recorded:10',
    evidenceRef: 'learning-evidence:10',
    occurredAt: '2026-08-24T11:30:00.000Z',
    score: 100,
    correct: true,
  }))

  const snapshot = await insight.snapshot({ learnerRef: 'student:8' })

  assert.equal(snapshot.knowledgePoints[0].stage, 'awaiting_teachback')
  assert.deepEqual(snapshot.recentEvidenceRefs, [
    'learning-evidence:9',
    'learning-evidence:10',
  ])
})

test('insight stage order compares normalized instants across timezone offsets', async () => {
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    new InMemoryLearningEvidence(),
  )
  await insight.consume(assessmentEvent({
    eventId: 'learning-evidence-recorded:11',
    evidenceRef: 'learning-evidence:11',
    occurredAt: '2026-08-24T10:00:00.000+08:00',
    score: 67,
    correct: false,
  }))
  await insight.consume(assessmentEvent({
    eventId: 'learning-evidence-recorded:12',
    evidenceRef: 'learning-evidence:12',
    occurredAt: '2026-08-24T03:00:00.000Z',
    score: 100,
    correct: true,
  }))

  const snapshot = await insight.snapshot({ learnerRef: 'student:8' })

  assert.equal(snapshot.asOf, '2026-08-24T03:00:00.000Z')
  assert.equal(snapshot.knowledgePoints[0].stage, 'awaiting_teachback')
})

test('a perfect variant practice remains reinforcement instead of claiming assessment readiness', async () => {
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    new InMemoryLearningEvidence(),
  )

  await insight.consume(assessmentEvent({
    eventId: 'learning-evidence-recorded:4',
    evidenceRef: 'learning-evidence:4',
    occurredAt: '2026-08-24T12:00:00.000Z',
    score: 100,
    correct: true,
    sourceRef: 'variant-practice:41-1',
  }))

  const snapshot = await insight.snapshot({ learnerRef: 'student:8' })

  assert.equal(snapshot.knowledgePoints[0].stage, 'needs_reinforcement')
  assert.equal(snapshot.knowledgePoints[0].perfectAssessments, 1)
})

test('a resolved correction contributes evidence without claiming mastery', async () => {
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    new InMemoryLearningEvidence(),
  )
  await insight.consume(assessmentEvent({
    eventId: 'learning-evidence-recorded:5',
    evidenceRef: 'learning-evidence:5',
    occurredAt: '2026-08-24T13:00:00.000Z',
    score: 67,
    correct: false,
  }))
  await insight.consume(correctionEvent({
    eventId: 'learning-evidence-recorded:6',
    evidenceRef: 'learning-evidence:6',
    occurredAt: '2026-08-24T14:00:00.000Z',
    resolved: true,
  }))

  const snapshot = await insight.snapshot({ learnerRef: 'student:8' })

  assert.equal(snapshot.activity.corrections, 1)
  assert.deepEqual(snapshot.knowledgePoints[0], {
    knowledgePointRef: 'knowledge-point:12',
    stage: 'needs_reinforcement',
    evidenceCount: 2,
    assessmentSubmissions: 1,
    perfectAssessments: 0,
    corrections: 1,
    resolvedCorrections: 1,
    teachbacks: 0,
    passedTeachbacks: 0,
    lastObservedAt: '2026-08-24T14:00:00.000Z',
  })
})

test('the same insight can be rebuilt from every paginated learning evidence record', async () => {
  const older = assessmentEvent({
    eventId: 'learning-evidence-recorded:1',
    evidenceRef: 'learning-evidence:1',
    occurredAt: '2026-08-24T09:00:00.000Z',
    score: 67,
    correct: false,
  })
  const perfect = assessmentEvent({
    eventId: 'learning-evidence-recorded:2',
    evidenceRef: 'learning-evidence:2',
    occurredAt: '2026-08-24T10:00:00.000Z',
    score: 100,
    correct: true,
  })
  const teachback = teachbackEvent({
    eventId: 'learning-evidence-recorded:3',
    evidenceRef: 'learning-evidence:3',
    occurredAt: '2026-08-24T11:00:00.000Z',
    passed: true,
  })
  const evidence = new InMemoryLearningEvidence()
  await evidence.record(
    [older, perfect, teachback].map(eventFact),
    { requestId: 'request-rebuild', correlationId: 'cycle-insight-1' },
  )
  const online = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    evidence,
  )
  await online.consume(perfect)
  await online.consume(teachback)
  await online.consume(older)
  const expected = await online.snapshot({ learnerRef: 'student:8' })
  const rebuilt = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    evidence,
    2,
  )

  const result = await rebuilt.rebuild({ learnerRef: 'student:8' })

  assert.deepEqual(result, expected)
})

test('rebuilding one learner preserves another learner\'s idempotency receipts', async () => {
  const evidence = new InMemoryLearningEvidence()
  const store = new InMemoryLearnerInsightStore()
  const insight = new LearnerInsightHandler(store, evidence)
  const otherLearnerEvent = assessmentEvent({
    eventId: 'learning-evidence-recorded:90',
    evidenceRef: 'learning-evidence:90',
    occurredAt: '2026-08-24T15:00:00.000Z',
    score: 100,
    correct: true,
    learnerRef: 'student:9',
  })
  const learnerEightEvent = assessmentEvent({
    eventId: 'learning-evidence-recorded:1',
    evidenceRef: 'learning-evidence:1',
    occurredAt: '2026-08-24T15:00:00.000Z',
    score: 67,
    correct: false,
  })
  await insight.consume(otherLearnerEvent)
  await evidence.record(
    [eventFact(learnerEightEvent)],
    { requestId: 'request-rebuild-isolation', correlationId: 'cycle-insight-1' },
  )

  await insight.rebuild({ learnerRef: 'student:8' })
  const duplicate = await insight.consume(otherLearnerEvent)
  const otherSnapshot = await insight.snapshot({ learnerRef: 'student:9' })

  assert.equal(duplicate.status, 'duplicate')
  assert.equal(otherSnapshot.sourceVersion, 1)
})

test('rebuild retries when a live event is consumed during evidence replay', async () => {
  const store = new InMemoryLearnerInsightStore()
  const older = assessmentEvent({
    eventId: 'learning-evidence-recorded:1',
    evidenceRef: 'learning-evidence:1',
    occurredAt: '2026-08-24T16:00:00.000Z',
    score: 67,
    correct: false,
  })
  const live = assessmentEvent({
    eventId: 'learning-evidence-recorded:2',
    evidenceRef: 'learning-evidence:2',
    occurredAt: '2026-08-24T17:00:00.000Z',
    score: 100,
    correct: true,
  })
  let queryCount = 0
  let insight: LearnerInsightHandler
  const evidence = {
    query: async () => {
      queryCount++
      if (queryCount === 1) {
        await insight.consume(live)
        return { records: [evidenceRecord(older)] }
      }
      return { records: [evidenceRecord(live), evidenceRecord(older)] }
    },
  }
  insight = new LearnerInsightHandler(store, evidence)

  const snapshot = await insight.rebuild({ learnerRef: 'student:8' })

  assert.equal(queryCount, 2)
  assert.equal(snapshot.sourceVersion, 2)
  assert.equal(snapshot.knowledgePoints[0].stage, 'awaiting_teachback')
  assert.deepEqual(snapshot.recentEvidenceRefs, [
    'learning-evidence:1',
    'learning-evidence:2',
  ])
})

function assessmentEvent(input: {
  eventId: string
  evidenceRef: string
  occurredAt: string
  score: number
  correct: boolean
  sourceRef?: string
  learnerRef?: string
}): LearningEvidenceRecordedEvent {
  return {
    eventId: input.eventId,
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: input.evidenceRef,
    stateVersion: 1,
    correlationId: 'cycle-insight-1',
    occurredAt: input.occurredAt,
    payload: {
      evidenceRef: input.evidenceRef,
      learnerRef: input.learnerRef || 'student:8',
      behaviorType: 'practice_submitted',
      source: {
        type: 'practice',
        ref: input.sourceRef || `micro-assessment:${input.evidenceRef}`,
      },
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      result: {
        status: 'completed',
        stateVersion: 1,
        score: input.score,
        correct: input.correct,
      },
    },
  }
}

function correctionEvent(input: {
  eventId: string
  evidenceRef: string
  occurredAt: string
  resolved: boolean
}): LearningEvidenceRecordedEvent {
  return {
    eventId: input.eventId,
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: input.evidenceRef,
    stateVersion: 2,
    correlationId: 'cycle-insight-1',
    occurredAt: input.occurredAt,
    payload: {
      evidenceRef: input.evidenceRef,
      learnerRef: 'student:8',
      behaviorType: 'correction_completed',
      source: { type: 'wrong_question', ref: 'wrong-question:41' },
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      result: {
        status: 'completed',
        stateVersion: 2,
        correct: input.resolved,
        wrongCount: input.resolved ? 0 : 1,
        resolved: input.resolved,
      },
    },
  }
}

function teachbackEvent(input: {
  eventId: string
  evidenceRef: string
  occurredAt: string
  passed: boolean
}): LearningEvidenceRecordedEvent {
  return {
    eventId: input.eventId,
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: input.evidenceRef,
    stateVersion: 2,
    correlationId: 'cycle-insight-1',
    causationId: 'micro-assessment:41-1',
    occurredAt: input.occurredAt,
    payload: {
      evidenceRef: input.evidenceRef,
      learnerRef: 'student:8',
      behaviorType: 'teachback_submitted',
      source: { type: 'teachback', ref: 'teachback:micro-assessment:41-1' },
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      result: {
        status: 'completed',
        stateVersion: 2,
        score: input.passed ? 100 : 75,
        correct: input.passed,
      },
    },
  }
}

function retestEvent(input: {
  eventId: string
  evidenceRef: string
  occurredAt: string
  passed: boolean
}): LearningEvidenceRecordedEvent {
  return {
    eventId: input.eventId,
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: input.evidenceRef,
    stateVersion: 3,
    correlationId: 'cycle-insight-1',
    causationId: 'teachback-1',
    occurredAt: input.occurredAt,
    payload: {
      evidenceRef: input.evidenceRef,
      learnerRef: 'student:8',
      behaviorType: 'retest_submitted',
      source: { type: 'task', ref: 'daily-task:77' },
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      result: {
        status: 'completed',
        stateVersion: 3,
        score: input.passed ? 100 : 67,
        correct: input.passed,
      },
    },
  }
}

function eventFact(event: LearningEvidenceRecordedEvent): LearningEvidenceFact {
  return {
    idempotencyKey: event.eventId,
    learnerRef: event.payload.learnerRef,
    behaviorType: event.payload.behaviorType,
    source: event.payload.source,
    contentRefs: event.payload.contentRefs,
    knowledgePointRefs: event.payload.knowledgePointRefs,
    occurredAt: event.occurredAt,
    result: event.payload.result,
  } as LearningEvidenceFact
}

function evidenceRecord(event: LearningEvidenceRecordedEvent) {
  return {
    evidenceRef: event.payload.evidenceRef,
    correlationId: event.correlationId,
    ...(event.causationId ? { causationId: event.causationId } : {}),
    ...eventFact(event),
  }
}
