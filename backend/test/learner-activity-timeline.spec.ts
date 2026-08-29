import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'
import { LearnerActivityTimelineSource } from '../src/learning-core/projection/implementation/learner-activity-timeline-source'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('learner activity timeline uses canonical evidence, calendar policy, and safe summaries only', async () => {
  const source = new LearnerActivityTimelineSource({
    query: async () => ({ records: [] }),
    querySnapshot: async () => ({ records: [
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
      { kind: 'lesson', occurredAt: '2026-08-29T01:00:00.000Z', localDate: '2026-08-29', title: '完成课时学习', summary: '已完成 15 分钟学习', detailStatus: 'not_applicable' },
      { kind: 'practice', occurredAt: '2026-08-29T02:00:00.000Z', localDate: '2026-08-29', title: '完成一次练习', summary: '已提交练习结果', detailStatus: 'summary_only' },
    ],
  })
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
