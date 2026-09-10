import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'
import { LearnerActivityTimelineSource } from '../src/learning-core/projection/implementation/learner-activity-timeline-source'
import { PrismaLearnerActivityIdentityStore } from '../src/learning-core/projection/adapters/prisma/prisma-learner-activity-identity-store'
import { LearningCoreError } from '../src/learning-core/public/v1'

function activitySource(evidence: any, calendar: any, clock = { now: () => new Date('2026-08-29T03:00:00.000Z') }) {
  const rows: any[] = []
  const states = new Map<number, any>()
  const db: any = {
    $transaction: async (work: any) => work(db),
    learnerActivityIdentity: {
      upsert: async ({ where, create }: any) => {
        let row = rows.find(item => item.evidenceRef === where.evidenceRef)
        if (!row) { row = { publicId: `00000000-0000-4000-8000-${String(rows.length + 1).padStart(12, '0')}`, ...create }; rows.push(row) }
        return row
      },
      findUnique: async ({ where }: any) => rows.find(row => Object.entries(where).every(([key, value]) => row[key] === value)) || null,
      findMany: async ({ where }: any) => rows.filter(row => row.learnerId === where.learnerId),
    },
    learnerActivityIndexState: {
      findUnique: async ({ where }: any) => states.get(where.learnerId) || null,
      upsert: async ({ where, create, update }: any) => {
        const state = states.has(where.learnerId) ? { ...states.get(where.learnerId), ...update } : create
        states.set(where.learnerId, state); return state
      },
    },
    learnerActivityInbox: { findMany: async () => [] },
  }
  return new LearnerActivityTimelineSource(evidence, calendar, new PrismaLearnerActivityIdentityStore(db), clock)
}

test('learner activity timeline uses canonical evidence, calendar policy, and safe summaries only', async () => {
  const source = activitySource({
    query: async () => ({ records: [] }),
    querySnapshot: async () => ({ sourceVersion: 'learning-evidence-source.v1.timeline', records: [
      { evidenceRef: 'learning-evidence:9', learnerRef: 'student:8', behaviorType: 'lesson_completed', source: { type: 'lesson', ref: 'lesson:2' }, result: { status: 'completed', completion: 'created', durationMinutes: 15, completedLessons: 1, totalLessons: 2 }, contentRefs: ['lesson:2'], knowledgePointRefs: [], idempotencyKey: 'hidden', occurredAt: '2026-08-29T01:00:00.000Z', correlationId: 'hidden' },
      { evidenceRef: 'learning-evidence:10', learnerRef: 'student:8', behaviorType: 'practice_submitted', source: { type: 'practice', ref: 'assessment:3' }, result: { status: 'completed', score: 100, correct: true }, contentRefs: [], knowledgePointRefs: [], idempotencyKey: 'hidden', occurredAt: '2026-08-29T02:00:00.000Z', correlationId: 'hidden' },
    ] }),
    compareSourceVersions: async () => 'same',
  } as any, {
    localDate: async () => ({ localDate: '2026-08-29', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-28T16:00:00.000Z' }),
  } as any)

  assert.deepEqual(await source.read({ learnerRef: 'student:8', occurredAt: '2026-08-29T03:00:00.000Z', filter: 'all', limit: 20 }), {
    timezone: 'Asia/Shanghai',
    items: [
      { activityRef: 'learning-activity:00000000-0000-4000-8000-000000000001', kind: 'lesson', occurredAt: '2026-08-29T01:00:00.000Z', localDate: '2026-08-29', title: '完成课时学习', summary: '已完成 15 分钟学习', detailStatus: 'not_applicable' },
      { activityRef: 'learning-activity:00000000-0000-4000-8000-000000000002', kind: 'practice', occurredAt: '2026-08-29T02:00:00.000Z', localDate: '2026-08-29', title: '完成一次练习', summary: '已提交练习结果', detailStatus: 'summary_only' },
    ],
  })
})

test('activity timeline fails closed when its evidence snapshot has no usable source fence', async () => {
  const source = activitySource({
    query: async () => ({ records: [] }),
    querySnapshot: async () => ({ records: [], sourceVersion: '  ' }),
    compareSourceVersions: async () => 'same',
  } as any, {
    localDate: async () => ({ localDate: '2026-08-29', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-28T16:00:00.000Z' }),
  } as any)

  await assert.rejects(
    () => activityProjection(source).read({
      view: 'learner_activity_timeline',
      actor: { actorId: 'student:8', role: 'student' },
      learnerRef: 'student:8',
      filter: 'all',
      context: { requestId: 'request:activity-fence', correlationId: 'correlation:activity-fence', occurredAt: '2026-08-29T03:00:00.000Z' },
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
})

test('activity projection authorizes the self-only reader before calling its evidence source', async () => {
  let reads = 0
  const source = { read: async () => { reads += 1; return { timezone: 'Asia/Shanghai', items: [] } } } as unknown as LearnerActivityTimelineSource
  const projection = new LearningProjectionHandler(
    { authorize: async (query: any) => ({ decision: 'allow', reason: 'self', capability: query.capability, learnerRef: query.learnerRef, projectionScope: 'learner_full', auditRef: 'learning-access-audit:1' }) } as any,
    {} as any, {} as any,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    source,
  )
  const result = await projection.read({ view: 'learner_activity_timeline', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', filter: 'all', context: { requestId: 'request:activity', correlationId: 'correlation:activity', occurredAt: '2026-08-29T03:00:00.000Z' } })
  assert.deepEqual(result, { view: 'learner_activity_timeline', scope: 'learner_full', learnerRef: 'student:8', accessAuditRef: 'learning-access-audit:1', timezone: 'Asia/Shanghai', freshness: 'current', items: [] })
  await assert.rejects(() => projection.read({ view: 'learner_activity_timeline', actor: { actorId: 'parent:8', role: 'parent' }, learnerRef: 'student:8', filter: 'all', context: { requestId: 'request:activity-parent', correlationId: 'correlation:activity-parent', occurredAt: '2026-08-29T03:00:00.000Z' } } as any), (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden')
  assert.equal(reads, 1)
})

test('activity calendar uses the policy month and a durable opaque ref for a safe single-record detail', async () => {
  const previous = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET
  process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = 'test-learning-activity-detail-secret-at-least-32'
  let now = new Date('2026-08-29T03:00:00.000Z')
  const record = { evidenceRef: 'learning-evidence:10', learnerRef: 'student:8', behaviorType: 'practice_submitted', source: { type: 'practice', ref: 'assessment:3' }, result: { status: 'completed', score: 100, correct: true }, contentRefs: [], knowledgePointRefs: [], idempotencyKey: 'activity-detail-test', occurredAt: '2026-08-29T02:00:00.000Z', correlationId: 'hidden' }
  const source = activitySource({
    query: async () => ({ records: [] }),
    querySnapshot: async (query: any) => {
      if (query.learnerRef !== 'student:8') return { records: [], sourceVersion: 'learning-evidence-source.v1.test' }
      if (query.idempotencyKey) return { records: query.idempotencyKey === record.idempotencyKey ? [record] : [], sourceVersion: 'learning-evidence-source.v1.test' }
      return { records: [record], sourceVersion: 'learning-evidence-source.v1.test', nextCursor: undefined }
    },
    compareSourceVersions: async () => 'same',
  } as any, {
    month: async () => ({ timezone: 'Asia/Shanghai', localStart: '2026-08-01', localEnd: '2026-08-31', periodStart: '2026-07-31T16:00:00.000Z', periodEnd: '2026-08-31T16:00:00.000Z', localDayCount: 31, policyVersion: 1, localDates: Array.from({ length: 31 }, (_, index) => `2026-08-${String(index + 1).padStart(2, '0')}`) }),
    localDate: async () => ({ localDate: '2026-08-29', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-28T16:00:00.000Z' }),
  } as any, { now: () => now })
  try {
    const calendar = await source.readCalendar({ learnerRef: 'student:8', month: '2026-08' })
    assert.equal(calendar.days.length, 31)
    assert.equal(calendar.monthActiveDays, 1)
    await assert.rejects(() => source.readCalendar({ learnerRef: 'student:8', month: '2026-09' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
    await assert.rejects(() => source.readCalendar({ learnerRef: 'student:8', month: '2024-07' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
    const activity = calendar.days[28].activities[0]
    assert.equal(activity.kind, 'practice')
    assert.equal(activity.activityRef.includes('learning-evidence'), false)
    assert.deepEqual(await source.readDetail({ learnerRef: 'student:8', activityRef: activity.activityRef }), {
      activityRef: activity.activityRef,
      localDate: '2026-08-29',
      kind: 'practice',
      occurredAt: '2026-08-29T02:00:00.000Z',
      title: '完成一次练习',
      summary: '已提交练习结果',
      detailStatus: 'summary_only',
      detail: 'summary_only',
    })
    const missingDetailFence = activitySource({
      query: async () => ({ records: [] }),
      querySnapshot: async () => ({ records: [record], sourceVersion: ' ' }),
      compareSourceVersions: async () => 'same',
    } as any, {
      localDate: async () => ({ localDate: '2026-08-29', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-28T16:00:00.000Z' }),
    } as any, { now: () => now })
    await assert.rejects(() => missingDetailFence.readDetail({ learnerRef: 'student:8', activityRef: activity.activityRef }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
    await assert.rejects(() => source.readDetail({ learnerRef: 'student:9', activityRef: activity.activityRef }), (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found')
    await assert.rejects(() => source.readDetail({ learnerRef: 'student:8', activityRef: `${activity.activityRef}x` }), (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found')
    now = new Date('2026-08-29T03:15:00.001Z')
    assert.equal((await source.readDetail({ learnerRef: 'student:8', activityRef: activity.activityRef })).activityRef, activity.activityRef)
  } finally {
    if (previous === undefined) delete process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET
    else process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = previous
  }
})

test('activity calendar pins a non-empty evidence fence across every source page', async () => {
  const previous = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET
  process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = 'test-learning-activity-fence-secret-at-least-32'
  const calls: any[] = []
  const records = [
    { evidenceRef: 'learning-evidence:1', learnerRef: 'student:8', behaviorType: 'practice_submitted', source: { type: 'practice', ref: 'assessment:1' }, result: { status: 'completed', score: 1, correct: true }, contentRefs: [], knowledgePointRefs: [], idempotencyKey: 'fence-1', occurredAt: '2026-08-01T01:00:00.000Z', correlationId: 'hidden' },
    { evidenceRef: 'learning-evidence:2', learnerRef: 'student:8', behaviorType: 'practice_submitted', source: { type: 'practice', ref: 'assessment:2' }, result: { status: 'completed', score: 1, correct: true }, contentRefs: [], knowledgePointRefs: [], idempotencyKey: 'fence-2', occurredAt: '2026-08-02T01:00:00.000Z', correlationId: 'hidden' },
  ]
  const calendar = { month: async () => monthFixture(), localDate: async ({ occurredAt }: any) => ({ localDate: occurredAt.slice(0, 10), timezone: 'Asia/Shanghai', dayStartAt: '2026-07-31T16:00:00.000Z' }) } as any
  try {
    const paged = activitySource({
    query: async () => ({ records: [] }),
    querySnapshot: async (query: any) => {
      calls.push(query)
      return !query.cursor ? { records: [records[0]], sourceVersion: 'fence:1', nextCursor: 'learning-evidence:1' } : { records: [records[1]], sourceVersion: 'fence:1' }
    },
    compareSourceVersions: async () => 'same',
    } as any, calendar)
    assert.equal((await paged.readCalendar({ learnerRef: 'student:8', month: '2026-08' })).monthActiveDays, 2)
    assert.equal(calls[1].throughSourceVersion, 'fence:1')
    const emptyFence = activitySource({ query: async () => ({ records: [] }), querySnapshot: async () => ({ records: [], sourceVersion: '  ' }), compareSourceVersions: async () => 'same' } as any, calendar)
    await assert.rejects(() => emptyFence.readCalendar({ learnerRef: 'student:8', month: '2026-08' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
    const invalidFence = activitySource({ query: async () => ({ records: [] }), querySnapshot: async () => ({ records: [], sourceVersion: 'malformed' }), compareSourceVersions: async () => 'before' } as any, calendar)
    await assert.rejects(() => invalidFence.readCalendar({ learnerRef: 'student:8', month: '2026-08' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
  } finally {
    if (previous === undefined) delete process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET
    else process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = previous
  }
})

function monthFixture() {
  return { timezone: 'Asia/Shanghai', localStart: '2026-08-01', localEnd: '2026-08-31', periodStart: '2026-07-31T16:00:00.000Z', periodEnd: '2026-08-31T16:00:00.000Z', localDayCount: 31, policyVersion: 1, localDates: Array.from({ length: 31 }, (_, index) => `2026-08-${String(index + 1).padStart(2, '0')}`) }
}

function activityProjection(source: LearnerActivityTimelineSource) {
  return new LearningProjectionHandler(
    { authorize: async (query: any) => ({ decision: 'allow', reason: 'self', capability: query.capability, learnerRef: query.learnerRef, projectionScope: 'learner_full', auditRef: 'learning-access-audit:1' }) } as any,
    {} as any, {} as any,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    source,
  )
}
