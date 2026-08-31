import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InProcessLearningEvents } from '../src/learning-core/events/adapters/in-process/in-process-learning-events'
import { InMemoryLearningEventOutbox } from '../src/learning-core/events/adapters/in-memory/in-memory-learning-event-outbox'
import { PrismaLearningEventOutbox } from '../src/learning-core/events/adapters/prisma/prisma-learning-event-outbox'
import { LearningEventOutboxDispatcher } from '../src/learning-core/events/implementation/learning-event-outbox-dispatcher'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import type { LearningEvidenceFact } from '../src/learning-core/evidence/public/v1'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { InMemoryLearningAccessRelations } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'
import { InMemoryLearnerInsightStore } from '../src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'
import { InMemoryLearningProjectionFreshness } from '../src/learning-core/projection/adapters/in-memory/in-memory-learning-projection-freshness'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'

process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET || 'test-learning-evidence-source-version-secret'

const fact: LearningEvidenceFact = {
  idempotencyKey: 'task-evidence-outbox-1',
  learnerRef: 'student:8',
  behaviorType: 'task_completed',
  source: { type: 'task', ref: 'daily-task:77' },
  contentRefs: ['daily-task:77', 'lesson:41'],
  knowledgePointRefs: ['knowledge-point:12'],
  occurredAt: '2026-08-24T08:30:00.000Z',
  result: {
    status: 'completed',
    stateVersion: 3,
    taskType: 'review',
  },
  evidence: {
    summary: 'private detail must stay in the evidence store',
  },
}

test('TEST-EVENT-001: a future Module receives a committed learning-evidence.recorded.v1 event once', async () => {
  const harness = createPrismaHarness()
  const evidence = new PrismaLearningEvidenceAdapter(harness.store)
  const events = new InProcessLearningEvents()
  const dispatcher = new LearningEventOutboxDispatcher(
    new PrismaLearningEventOutbox(harness.store),
    events,
  )
  const received: unknown[] = []
  events.subscribe('learning-evidence.recorded.v1', event => {
    received.push(event)
  })

  const first = await evidence.record([fact], {
    requestId: 'request-outbox-1',
    correlationId: 'cycle-outbox-1',
    causationId: 'complete-task-command-1',
  })
  const duplicate = await evidence.record([fact], {
    requestId: 'request-outbox-retry',
    correlationId: 'cycle-outbox-retry',
  })

  assert.equal(received.length, 0)
  assert.equal(harness.state.outboxRows.length, 1)
  assert.equal(first.results[0].status, 'recorded')
  assert.equal(duplicate.results[0].status, 'duplicate')

  const result = await dispatcher.dispatchPending({
    now: new Date('2100-01-01T00:00:00.000Z'),
    limit: 10,
  })

  assert.deepEqual(result, { selected: 1, published: 1, failed: 0 })
  assert.deepEqual(received, [{
    eventId: 'learning-evidence-recorded:1',
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: 'learning-evidence:1',
    stateVersion: 3,
    correlationId: 'cycle-outbox-1',
    causationId: 'complete-task-command-1',
    occurredAt: '2026-08-24T08:30:00.000Z',
    payload: {
      evidenceRef: 'learning-evidence:1',
      learnerRef: 'student:8',
      behaviorType: 'task_completed',
      source: { type: 'task', ref: 'daily-task:77' },
      contentRefs: ['daily-task:77', 'lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      result: {
        status: 'completed',
        stateVersion: 3,
        taskType: 'review',
      },
    },
  }])

  assert.deepEqual(await dispatcher.dispatchPending({
    now: new Date('2100-01-01T00:00:01.000Z'),
    limit: 10,
  }), { selected: 0, published: 0, failed: 0 })
})

test('failed in-process delivery remains pending and can be retried', async () => {
  const outbox = new InMemoryLearningEventOutbox()
  const events = new InProcessLearningEvents()
  const dispatcher = new LearningEventOutboxDispatcher(outbox, events, 1_000)
  let attempts = 0
  events.subscribe('learning-evidence.recorded.v1', () => {
    attempts++
    if (attempts === 1) throw new Error('projection_temporarily_unavailable')
  })
  await outbox.append({
    eventId: 'learning-evidence-recorded:9',
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: 'learning-evidence:9',
    stateVersion: 1,
    correlationId: 'cycle-retry-1',
    occurredAt: '2026-08-24T09:00:00.000Z',
    payload: {
      evidenceRef: 'learning-evidence:9',
      learnerRef: 'student:8',
      behaviorType: 'tutor_answered',
      source: { type: 'learning_unit', ref: 'student-v2:41' },
      contentRefs: ['document:9'],
      knowledgePointRefs: [],
      result: { status: 'completed', stateVersion: 1 },
    },
  })

  assert.deepEqual(await dispatcher.dispatchPending({
    now: new Date('2026-08-24T09:00:00.000Z'),
    limit: 10,
  }), { selected: 1, published: 0, failed: 1 })
  assert.deepEqual(await dispatcher.dispatchPending({
    now: new Date('2026-08-24T09:00:00.999Z'),
    limit: 10,
  }), { selected: 0, published: 0, failed: 0 })
  assert.deepEqual(await dispatcher.dispatchPending({
    now: new Date('2026-08-24T09:00:01.000Z'),
    limit: 10,
  }), { selected: 1, published: 1, failed: 0 })
  assert.equal(attempts, 2)
})

test('an event stays pending until its first in-process subscriber is ready', async () => {
  const outbox = new InMemoryLearningEventOutbox()
  const events = new InProcessLearningEvents()
  const dispatcher = new LearningEventOutboxDispatcher(outbox, events, 1_000)
  const delivered: string[] = []
  await outbox.append(recordedEvent('learning-evidence-recorded:10'))

  assert.deepEqual(await dispatcher.dispatchPending({
    now: new Date('2026-08-24T09:00:00.000Z'),
    limit: 10,
  }), { selected: 1, published: 0, failed: 1 })

  events.subscribe('learning-evidence.recorded.v1', event => {
    delivered.push(event.eventId)
  })
  assert.deepEqual(await dispatcher.dispatchPending({
    now: new Date('2026-08-24T09:00:01.000Z'),
    limit: 10,
  }), { selected: 1, published: 1, failed: 0 })
  assert.deepEqual(delivered, ['learning-evidence-recorded:10'])
})

test('teachback prose remains internal evidence, never Outbox or guardian/instructor projections', async () => {
  const explanation = '学生私密阐述：先设未知数，再按题意列式。'
  const followUpPrompt = '为什么这一步可以消元？'
  const followUpAnswer = '学生私密回答：因为替换后只剩一个未知数。'
  const harness = createPrismaHarness()
  const evidence = new PrismaLearningEvidenceAdapter(harness.store)
  const events = new InProcessLearningEvents()
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    evidence,
  )
  events.subscribe('learning-evidence.recorded.v1', async event => {
    await insight.consume(event)
  })

  await evidence.record([{
    idempotencyKey: 'teachback-private-evidence-1',
    learnerRef: 'student:8',
    behaviorType: 'teachback_submitted',
    source: { type: 'teachback', ref: 'teachback:micro-assessment:41-1' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-24T09:00:00.000Z',
    result: { status: 'completed', stateVersion: 2, score: 100, correct: true },
    evidence: {
      teachback: {
        conceptCorrect: true,
        evidenceUsed: true,
        logicalSteps: true,
        followUpHandled: true,
        feedback: '思路清楚。',
        explanation,
        followUpPrompt,
        followUpAnswer,
      },
    },
  }], { requestId: 'request-private-teachback', correlationId: 'cycle-private-teachback' })

  assert.match(JSON.stringify(harness.state.evidenceRows), /学生私密阐述/)
  const outboxJson = JSON.stringify(harness.state.outboxRows)
  assert.doesNotMatch(outboxJson, /学生私密阐述|为什么这一步可以消元|学生私密回答/)

  const dispatcher = new LearningEventOutboxDispatcher(
    new PrismaLearningEventOutbox(harness.store),
    events,
  )
  await dispatcher.dispatchPending({ now: new Date('2100-01-01T00:00:00.000Z'), limit: 10 })

  const relations = new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'parent:3', roles: ['parent'], active: true },
      { actorRef: 'teacher:5', roles: ['teacher'], active: true },
      { actorRef: 'student:8', roles: ['student'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', active: true }],
    guardianBindings: [{ guardianRef: 'parent:3', learnerRef: 'student:8' }],
    teachingAssignments: [{
      instructorRef: 'teacher:5', learnerRef: 'student:8', classRef: 'class:2', assignmentRole: 'head_teacher',
    }],
  })
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    insight,
    new InMemoryLearningProjectionFreshness({ 'student:8': 1 }),
  )
  const context = {
    requestId: 'request-private-projection',
    correlationId: 'correlation-private-projection',
    occurredAt: '2026-08-25T01:00:00.000Z',
  }
  const [guardian, instructor] = await Promise.all([
    projection.read({ view: 'learner_insight', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context }),
    projection.read({ view: 'learner_insight', actor: { actorId: 'teacher:5', role: 'teacher' }, learnerRef: 'student:8', context }),
  ])
  assert.doesNotMatch(JSON.stringify(guardian), /学生私密阐述|为什么这一步可以消元|学生私密回答/)
  assert.doesNotMatch(JSON.stringify(instructor), /学生私密阐述|为什么这一步可以消元|学生私密回答/)
})

function recordedEvent(eventId: string) {
  const evidenceId = eventId.slice('learning-evidence-recorded:'.length)
  return {
    eventId,
    eventType: 'learning-evidence.recorded.v1' as const,
    aggregateRef: `learning-evidence:${evidenceId}`,
    stateVersion: 1,
    correlationId: 'cycle-retry-1',
    occurredAt: '2026-08-24T09:00:00.000Z',
    payload: {
      evidenceRef: `learning-evidence:${evidenceId}`,
      learnerRef: 'student:8',
      behaviorType: 'tutor_answered' as const,
      source: { type: 'learning_unit' as const, ref: 'student-v2:41' },
      contentRefs: ['document:9'],
      knowledgePointRefs: [],
      result: { status: 'completed' as const, stateVersion: 1 },
    },
  }
}

function createPrismaHarness() {
  const state = {
    evidenceRows: [] as any[],
    outboxRows: [] as any[],
  }
  const store: any = {
    $transaction: async (work: (transaction: any) => Promise<unknown>) => {
      const evidenceSnapshot = state.evidenceRows.map(row => ({ ...row }))
      const outboxSnapshot = state.outboxRows.map(row => ({ ...row }))
      try {
        return await work(store)
      } catch (error) {
        state.evidenceRows = evidenceSnapshot
        state.outboxRows = outboxSnapshot
        throw error
      }
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => state.evidenceRows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        if (state.evidenceRows.some(row => row.idempotencyKey === data[0].idempotencyKey)) {
          return { count: 0 }
        }
        state.evidenceRows.push({ id: state.evidenceRows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async () => state.evidenceRows,
    },
    learningEventOutbox: {
      createMany: async ({ data }: any) => {
        if (state.outboxRows.some(row => row.eventId === data[0].eventId)) return { count: 0 }
        state.outboxRows.push({
          id: state.outboxRows.length + 1,
          status: 'pending',
          attempts: 0,
          availableAt: new Date(0),
          publishedAt: null,
          lastError: null,
          ...data[0],
        })
        return { count: 1 }
      },
      findMany: async ({ where, take }: any) => state.outboxRows
        .filter(row => row.status === where.status && row.availableAt <= where.availableAt.lte)
        .slice(0, take),
      updateMany: async ({ where, data }: any) => {
        const row = state.outboxRows.find(item => (
          item.eventId === where.eventId && item.status === where.status
        ))
        if (!row) return { count: 0 }
        Object.assign(row, data, {
          attempts: typeof data.attempts === 'object'
            ? row.attempts + data.attempts.increment
            : data.attempts ?? row.attempts,
        })
        return { count: 1 }
      },
    },
  }
  return { state, store }
}
