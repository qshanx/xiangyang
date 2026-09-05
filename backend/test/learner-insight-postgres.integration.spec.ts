import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { PrismaLearnerInsightStore } from '../src/learning-core/insight/adapters/prisma/prisma-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'
import type { LearningEvidenceRecordedEvent } from '../src/learning-core/events/public/v1'

process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
const url = process.env.ISSUE508_TEST_DATABASE_URL
if (url) {
  const parsed = new URL(url)
  if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1' || parsed.pathname !== '/issue508') {
    throw new Error('ISSUE508_TEST_DATABASE_URL must use the dedicated local issue508 database')
  }
}

test('PostgreSQL: delayed consumption retries without losing new facts or crossing learners', { skip: !url, timeout: 30000 }, async () => {
  const firstClient = new PrismaClient({ datasources: { db: { url } } })
  const secondClient = new PrismaClient({ datasources: { db: { url } } })
  const learnerId = 850000 + process.pid % 10000
  const learnerRef = `student:${learnerId}`
  const otherRef = `student:${learnerId + 1}`
  const evidence = new InMemoryLearningEvidence()
  const firstStore = new PrismaLearnerInsightStore(firstClient as any)
  const secondStore = new PrismaLearnerInsightStore(secondClient as any)
  const firstHandler = new LearnerInsightHandler(firstStore, evidence)
  const secondHandler = new LearnerInsightHandler(secondStore, evidence)
  let release!: () => void
  let arrived!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const waiting = new Promise<void>(resolve => { arrived = resolve })
  let pending: Promise<unknown> | undefined

  async function record(sequence: number, student = learnerRef) {
    const recorded = await evidence.record([{
      learnerRef: student, idempotencyKey: `issue508:${learnerId}:${sequence}`,
      behaviorType: 'tutor_answered', source: { type: 'learning_unit', ref: `conversation:${learnerId + sequence}` },
      contentRefs: [], knowledgePointRefs: [], occurredAt: `2026-09-05T00:00:0${sequence}.000Z`,
      result: { status: 'completed' },
    }], { requestId: `request:${sequence}`, correlationId: 'issue508:concurrency' })
    const page = await evidence.querySnapshot({ learnerRef: student, evidenceRefs: [recorded.results[0].evidenceRef] })
    const item = page.records[0]
    return {
      eventId: `learning-evidence-recorded:${item.evidenceRef.split(':')[1]}`,
      eventType: 'learning-evidence.recorded.v1', aggregateRef: item.evidenceRef,
      stateVersion: 1, correlationId: item.correlationId, occurredAt: item.occurredAt,
      payload: {
        evidenceRef: item.evidenceRef, learnerRef: item.learnerRef, behaviorType: item.behaviorType,
        source: item.source, contentRefs: item.contentRefs, knowledgePointRefs: item.knowledgePointRefs, result: item.result,
      },
    } as LearningEvidenceRecordedEvent
  }

  try {
    const older = await record(1)
    const apply = firstStore.apply.bind(firstStore)
    let delayed = false
    firstStore.apply = async (eventId, student, update) => {
      if (!delayed) { delayed = true; arrived(); await gate }
      return apply(eventId, student, update)
    }
    pending = firstHandler.consume(older)
    await waiting
    const newer = await record(2)
    await secondHandler.consume(newer)
    await secondHandler.consume(await record(3, otherRef))
    release()
    await pending
    assert.equal((await secondHandler.snapshot({ learnerRef })).evidenceCount, 2)
    assert.equal((await firstHandler.snapshot({ learnerRef: otherRef })).evidenceCount, 1)
    assert.equal((await secondHandler.consume(older)).status, 'duplicate')
    assert.equal((await secondHandler.consume(newer)).status, 'duplicate')
    const rebuilt = await firstHandler.rebuild({ learnerRef })
    assert.equal(rebuilt.evidenceCount, 2)
    assert.equal((await secondHandler.consume(newer)).snapshot.evidenceCount, 2)

    // A failure inside the actual transaction must not acknowledge the event.
    await assert.rejects(() => firstStore.apply(`issue508-failure:${learnerId}`, learnerRef, () => {
      throw new Error('injected-transaction-failure')
    }), /injected-transaction-failure/)
    const recovered = await secondStore.apply(`issue508-failure:${learnerId}`, learnerRef, current => current!)
    assert.equal(recovered.status, 'applied')
    assert.equal(recovered.state.sourceVersion, 2)
  } finally {
    release()
    await pending?.catch(() => undefined)
    await firstClient.learnerInsightSnapshot.deleteMany({ where: { learnerId: { in: [learnerId, learnerId + 1] } } })
    await Promise.all([firstClient.$disconnect(), secondClient.$disconnect()])
  }
})
