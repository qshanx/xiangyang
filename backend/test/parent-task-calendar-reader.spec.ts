import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { PrismaParentTaskCalendarReader } from '../src/learning-core/intervention/adapters/prisma/prisma-parent-task-summary-readers'
import { LearningCalendarPolicyHandler } from '../src/learning-core/plan/implementation/learning-calendar-policy-handler'

const scope = { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, month: '2026-08', throughLocalDate: '2026-08-28' }

test('migration installs the legacy writer trigger before historical backfill starts', () => {
  const migration = readFileSync('prisma/migrations/20260828030000_add_parent_learning_calendar/migration.sql', 'utf8')
  const trigger = migration.indexOf('CREATE TRIGGER study_tasks_daily_learning_calendar_legacy_sync')
  const revisionTrigger = migration.indexOf('CREATE TRIGGER study_tasks_daily_learning_calendar_revision_bump')
  const backfill = migration.indexOf('UPDATE "study_tasks_daily"\nSET "learning_timezone"')
  assert.ok(trigger >= 0 && revisionTrigger > trigger && backfill > revisionTrigger)
  assert.match(migration, /study_tasks_daily_learning_calendar_legacy_sync[\s\S]*?BEFORE INSERT OR UPDATE OF "task_date"/)
  assert.match(migration, /study_tasks_daily_learning_calendar_revision_bump[\s\S]*?AFTER INSERT OR UPDATE OF "task_date", "status"/)
  assert.equal(migration.trimStart().startsWith('BEGIN;'), true)
  assert.equal(migration.trimEnd().endsWith('COMMIT;'), true)
})

test('calendar reader closes before its group source when backfill audit version, timezone, or counts are invalid', async () => {
  for (const audit of [
    { completedAt: new Date(), policyVersion: 2, timezone: 'Asia/Shanghai', taskCount: 1, verifiedTaskCount: 1 },
    { completedAt: new Date(), policyVersion: 1, timezone: 'UTC', taskCount: 1, verifiedTaskCount: 1 },
    { completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 2, verifiedTaskCount: 1 },
  ]) {
    let groups = 0
    const reader = new PrismaParentTaskCalendarReader({
      $queryRawUnsafe: async () => [],
      learningCalendarBackfillAudit: { findUnique: async () => audit },
      learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
      studyTasksDaily: { findFirst: async () => null, groupBy: async () => { groups += 1; return [] } },
    } as any)
    await assert.rejects(() => reader.month({ learnerRef: 'student:8', scope }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
    assert.equal(groups, 0)
  }
})

test('calendar reader rejects a damaged canonical schedule before grouping the month', async () => {
  let groups = 0
  const reader = new PrismaParentTaskCalendarReader({
    $queryRawUnsafe: async () => [{ id: 9 }],
    learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 1, verifiedTaskCount: 1 }) },
    learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
    studyTasksDaily: { groupBy: async () => { groups += 1; return [] } },
  } as any)
  await assert.rejects(() => reader.month({ learnerRef: 'student:8', scope }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
  assert.equal(groups, 0)
})

test('calendar policy and reader both reject a missing persisted learner revision', async () => {
  const policy = new LearningCalendarPolicyHandler({ readCalendarRevision: async () => null })
  await assert.rejects(
    () => policy.scope({ learnerRef: 'student:8', occurredAt: '2026-08-28T03:00:00.000Z' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )

  const reader = new PrismaParentTaskCalendarReader({
    learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 0, verifiedTaskCount: 0 }) },
    learningCalendarRevision: { findUnique: async () => null },
  } as any)
  await assert.rejects(
    () => reader.month({ learnerRef: 'student:8', scope }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
})
