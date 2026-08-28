import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaLearningEventOutbox } from '../src/learning-core/events/adapters/prisma/prisma-learning-event-outbox'
import { TeacherTaskFollowUpLifecycleReconciler } from '../src/learning-core/events/implementation/teacher-task-follow-up-lifecycle-reconciler'

const lifecycle = (stateVersion: number, eventId = `lifecycle:${stateVersion}`) => ({
  eventId,
  eventType: 'teacher-task-follow-up.lifecycle.v1' as const,
  aggregateRef: 'teacher-task-follow-up-cycle:8',
  stateVersion,
  correlationId: 'correlation-23',
  occurredAt: `2026-08-29T00:00:0${stateVersion}.000Z`,
  payload: {
    schemaVersion: 1 as const,
    teacherTaskTargetRef: 'teacher-task-target:7', knowledgePointRef: 'knowledge-point:11',
    attemptRef: 'teacher-task-attempt:1', cycleRef: 'teacher-task-follow-up-cycle:8', attemptNumber: 1,
    transition: 'step_changed' as const, step: 'awaiting_teachback' as const, verdict: 'in_progress' as const,
  },
})

test('TEST-TEACHER-INTERVENTION-WORKER-001: lifecycle replay is bounded, parks unknown versions, and records a checkpoint gap for reconciliation', async () => {
  const harness = harnessStore()
  const outbox = new PrismaLearningEventOutbox(harness.store)
  await outbox.append(lifecycle(1))
  await outbox.append(lifecycle(3))
  await outbox.append({ ...lifecycle(2, 'lifecycle:unknown'), payload: { ...lifecycle(2).payload, schemaVersion: 2 } } as any)

  const pending = await outbox.readPending(new Date('2026-08-29T01:00:00.000Z'), 10)
  assert.deepEqual(pending.map(item => item.event.eventId), ['lifecycle:1', 'lifecycle:3'])
  assert.equal(harness.rows.find(row => row.eventId === 'lifecycle:unknown')?.status, 'parked')
  assert.match(harness.rows.find(row => row.eventId === 'lifecycle:unknown')?.parkReason ?? '', /unknown_lifecycle_schema_version/)

  const replay = await outbox.replay({ eventType: 'teacher-task-follow-up.lifecycle.v1', aggregateRef: 'teacher-task-follow-up-cycle:8', limit: 10 })
  assert.deepEqual(replay.items.map(event => event.stateVersion), [1])
  assert.deepEqual(replay.gap, { expectedStateVersion: 2, observedStateVersion: 3 })
  assert.equal(replay.completeThroughStateVersion, 1)

  const reconciler = new TeacherTaskFollowUpLifecycleReconciler(harness.store, () => new Date('2026-08-29T01:00:00.000Z'))
  await reconciler.consume(lifecycle(1))
  await reconciler.consume(lifecycle(1)) // at-least-once delivery must not advance the checkpoint twice
  await reconciler.consume(lifecycle(3))
  assert.deepEqual(harness.checkpoints, [{ cycleRef: 'teacher-task-follow-up-cycle:8', projectorVersion: 'teacher-task-follow-up.lifecycle.v1', lastSourceStateVersion: 1, lastEventId: 'lifecycle:1' }])
  assert.deepEqual(harness.jobs.map(job => ({ cycleRef: job.cycleRef, expectedStateVersion: job.expectedStateVersion, observedStateVersion: job.observedStateVersion })), [{ cycleRef: 'teacher-task-follow-up-cycle:8', expectedStateVersion: 2, observedStateVersion: 3 }])

  harness.rows.find(row => row.eventId === 'lifecycle:unknown')!.payload.schemaVersion = 1
  await outbox.unpark('lifecycle:unknown', new Date('2026-08-29T01:05:00.000Z'))
  assert.equal(harness.rows.find(row => row.eventId === 'lifecycle:unknown')?.status, 'pending')
  assert.doesNotMatch(JSON.stringify(harness.rows), /答案正文|学生讲解|教师私有备注/)
})

function harnessStore() {
  const rows: any[] = []; const checkpoints: any[] = []; const inbox: any[] = []; const jobs: any[] = []
  const store: any = {
    $transaction: async (work: any) => work(store),
    learningEventOutbox: {
      createMany: async ({ data }: any) => { for (const item of data) if (!rows.some(row => row.eventId === item.eventId)) rows.push({ id: rows.length + 1, status: 'pending', attempts: 0, availableAt: new Date(0), ...item }); return { count: data.length } },
      findMany: async ({ where, orderBy, take }: any) => rows.filter(row => (
        (!where?.status || row.status === where.status) && (!where?.eventType || row.eventType === where.eventType)
          && (!where?.aggregateRef || row.aggregateRef === where.aggregateRef)
          && (!where?.availableAt?.lte || row.availableAt <= where.availableAt.lte)
          && (!where?.stateVersion?.gt || row.stateVersion > where.stateVersion.gt)
          && (!where?.stateVersion?.lte || row.stateVersion <= where.stateVersion.lte)
      )).sort((a, b) => a.stateVersion - b.stateVersion || a.id - b.id).slice(0, take),
      updateMany: async ({ where, data }: any) => { const selected = rows.filter(row => Object.entries(where).every(([key, value]) => row[key] === value)); for (const row of selected) Object.assign(row, data); return { count: selected.length } },
    },
    teacherTaskFollowUpInbox: { createMany: async ({ data }: any) => { if (inbox.some(row => row.eventId === data[0].eventId && row.projectorVersion === data[0].projectorVersion)) return { count: 0 }; inbox.push(data[0]); return { count: 1 } } },
    teacherTaskFollowUpCheckpoint: {
      findUnique: async ({ where }: any) => checkpoints.find(row => row.cycleRef === where.cycleRef_projectorVersion.cycleRef && row.projectorVersion === where.cycleRef_projectorVersion.projectorVersion) ?? null,
      upsert: async ({ where, create, update }: any) => { const existing = checkpoints.find(row => row.cycleRef === where.cycleRef_projectorVersion.cycleRef && row.projectorVersion === where.cycleRef_projectorVersion.projectorVersion); if (existing) Object.assign(existing, update); else checkpoints.push(create) },
    },
    teacherTaskFollowUpReconcileJob: { createMany: async ({ data }: any) => { if (!jobs.some(row => row.cycleRef === data[0].cycleRef && row.projectorVersion === data[0].projectorVersion && row.expectedStateVersion === data[0].expectedStateVersion && row.observedStateVersion === data[0].observedStateVersion)) jobs.push(data[0]); return { count: 1 } } },
  }
  return { store, rows, checkpoints, jobs }
}
