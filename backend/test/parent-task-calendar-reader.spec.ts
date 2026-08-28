import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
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

test('future reader validates every allowed source identity and fails closed before emitting an invalid row', async () => {
  const rows = [
    { id: 1, userId: 8, learningLocalDate: '2026-08-28', learningTimezone: 'Asia/Shanghai', taskType: 'lesson', status: 'pending', taskDate: new Date('2026-08-27T16:00:00.000Z'), sourceType: 'teacher_assignment', sourceId: 11 },
    { id: 2, userId: 8, learningLocalDate: '2026-08-29', learningTimezone: 'Asia/Shanghai', taskType: 'review', status: 'pending', taskDate: new Date('2026-08-28T16:00:00.000Z'), sourceType: 'spaced_retest', sourceId: 12 },
    { id: 3, userId: 8, learningLocalDate: '2026-08-30', learningTimezone: 'Asia/Shanghai', taskType: 'practice', status: 'pending', taskDate: new Date('2026-08-29T16:00:00.000Z'), sourceType: 'learning_plan_item', sourceId: 13 },
    { id: 4, userId: 8, learningLocalDate: '2026-08-31', learningTimezone: 'Asia/Shanghai', taskType: 'daily', status: 'pending', taskDate: new Date('2026-08-30T16:00:00.000Z'), sourceType: 'family_agreement', sourceId: 14 },
    { id: 5, userId: 8, learningLocalDate: '2026-09-01', learningTimezone: 'Asia/Shanghai', taskType: 'daily', status: 'pending', taskDate: new Date('2026-08-31T16:00:00.000Z'), sourceType: 'weak_point', sourceId: null },
    { id: 6, userId: 8, learningLocalDate: '2026-08-27', learningTimezone: 'Asia/Shanghai', taskType: 'daily', status: 'pending', taskDate: new Date('2026-08-26T16:00:00.000Z'), sourceType: null, sourceId: null },
  ]
  let sourceQuery = 0
  const reader = new PrismaParentTaskCalendarReader({
    $queryRawUnsafe: async () => ++sourceQuery === 3 ? [
      { learningLocalDate: '2026-08-27', pending: 1 },
      { learningLocalDate: '2026-08-28', pending: 1 },
      { learningLocalDate: '2026-08-29', pending: 1 },
      { learningLocalDate: '2026-08-30', pending: 1 },
      { learningLocalDate: '2026-08-31', pending: 1 },
      { learningLocalDate: '2026-09-01', pending: 1 },
    ] : [],
    learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 1, verifiedTaskCount: 1 }) }, learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
    studyTasksDaily: { findMany: async () => rows },
    teacherTaskPublication: { findUnique: async () => ({ taskType: 'lesson', scheduledFor: rows[0].taskDate, dueAt: new Date('2026-08-28T08:00:00.000Z') }), findMany: async () => [{ id: 11, taskType: 'lesson', scheduledFor: rows[0].taskDate, dueAt: new Date('2026-08-28T08:00:00.000Z') }] },
    learningEvidenceRecord: {
      findUnique: async () => ({ learnerId: 8, behaviorType: 'teachback_submitted', sourceType: 'teachback', sourceRef: 'teachback:micro-assessment:1-1', contentRefs: ['lesson:1'], result: { status: 'completed', score: 100, correct: true }, correlationId: 'cycle:12' }),
      findMany: async (query: any) => query.where.id ? [{ id: 12, learnerId: 8, behaviorType: 'teachback_submitted', sourceType: 'teachback', sourceRef: 'teachback:micro-assessment:1-1', contentRefs: ['lesson:1'], knowledgePointRefs: ['knowledge-point:1'], evidence: { refs: ['micro-assessment:1-1'] }, result: { status: 'completed', score: 100, correct: true }, correlationId: 'cycle:12' }] : [{ occurredAt: new Date('2026-08-25T16:00:00.000Z'), sourceType: 'task', sourceRef: 'daily-task:2', contentRefs: ['lesson:1'], evidence: { refs: ['learning-evidence:12'] }, result: { earliestAt: rows[1].taskDate.toISOString(), latestAt: '2026-09-04T00:00:00.000Z' }, correlationId: 'cycle:12', causationId: 'learning-evidence:12' }],
    },
    learningPlanItem: { findUnique: async () => ({ sourceType: 'unmastered_reinforcement', scheduledFor: rows[2].taskDate, materializedTaskId: 3, planVersion: { learnerId: 8 } }), findMany: async () => [{ id: 13, sourceType: 'unmastered_reinforcement', scheduledFor: rows[2].taskDate, materializedTaskId: 3, planVersion: { learnerId: 8 } }] },
    familyAgreement: { findUnique: async () => ({ learnerId: 8, status: 'confirmed', confirmedFor: rows[3].taskDate, materializedTaskId: 4, candidateSnapshot: { sourceType: 'student_choice' } }), findMany: async () => [{ id: 14, learnerId: 8, status: 'confirmed', confirmedFor: rows[3].taskDate, materializedTaskId: 4, candidateSnapshot: { sourceType: 'student_choice' } }] },
  } as any)
  const futureScope = { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' }
  const result = await reader.future({ learnerRef: 'student:8', scope: futureScope })
  assert.deepEqual(result.overdue, { pending: 1 })
  assert.equal(result.days.reduce((total, day) => total + day.pending, 0), 5)
  let badRaw = 0
  const bad = new PrismaParentTaskCalendarReader({
    $queryRawUnsafe: async () => ++badRaw === 2 ? [{ id: 1 }] : [],
    learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 1, verifiedTaskCount: 1 }) }, learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) }, studyTasksDaily: { findMany: async () => [{ ...rows[0], sourceType: 'unknown' }] },
  } as any)
  await assert.rejects(() => bad.future({ learnerRef: 'student:8', scope: futureScope }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
})

test('future reader preflights wrong timezone, date, enum facts before returning an empty partition', async () => {
  for (const malformed of ['wrong-timezone', 'wrong-local-date', 'unknown-status', 'unknown-type']) {
    let reads = 0
    const reader = new PrismaParentTaskCalendarReader({
      $queryRawUnsafe: async () => [{ id: 9 }],
      learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 1, verifiedTaskCount: 1 }) }, learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
      studyTasksDaily: { findMany: async () => { reads += 1; return [] } },
    } as any)
    await assert.rejects(() => reader.future({ learnerRef: 'student:8', scope: { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' } }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable', malformed)
    assert.equal(reads, 0)
  }
})

test('future preflight includes task-date window mismatches and non-positive ids before any reader output', async () => {
  for (const condition of ['task-date-mismatch', 'non-positive-id']) {
    let sql = ''; let reads = 0
    const reader = new PrismaParentTaskCalendarReader({
      $queryRawUnsafe: async (query: string) => { sql = query; return [{ id: condition === 'non-positive-id' ? 0 : 9 }] },
      learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 1, verifiedTaskCount: 1 }) }, learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
      studyTasksDaily: { findMany: async () => { reads += 1; return [] } },
    } as any)
    await assert.rejects(() => reader.future({ learnerRef: 'student:8', scope: { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' } }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
    assert.match(sql, /"id" <= 0/)
    assert.match(sql, /to_char\(\("task_date" AT TIME ZONE 'UTC'\) AT TIME ZONE \$3, 'YYYY-MM-DD'\) <= \$2/)
    assert.equal(reads, 0)
  }
})

test('spaced retest refuses non-mastery, broken chain, and wrong earliest scheduling before output', async () => {
  const taskDate = new Date('2026-08-28T16:00:00.000Z')
  const row = { id: 2, userId: 8, learningLocalDate: '2026-08-29', learningTimezone: 'Asia/Shanghai', taskType: 'review', status: 'pending', taskDate, sourceType: 'spaced_retest', sourceId: 12 }
  const validEvidence = { learnerId: 8, behaviorType: 'teachback_submitted', sourceType: 'teachback', sourceRef: 'teachback:micro-assessment:1-1', contentRefs: ['lesson:1'], result: { status: 'completed', score: 100, correct: true }, correlationId: 'cycle:12' }
  const validSchedule = { occurredAt: new Date('2026-08-25T16:00:00.000Z'), sourceType: 'task', sourceRef: 'daily-task:2', contentRefs: ['lesson:1'], evidence: { refs: ['learning-evidence:12'] }, result: { earliestAt: taskDate.toISOString(), latestAt: '2026-09-04T00:00:00.000Z' }, correlationId: 'cycle:12', causationId: 'learning-evidence:12' }
  for (const invalid of [
    { evidence: { ...validEvidence, result: { ...validEvidence.result, score: 99 } }, schedule: validSchedule },
    { evidence: { ...validEvidence, result: { ...validEvidence.result, correct: false } }, schedule: validSchedule },
    { evidence: validEvidence, schedule: { ...validSchedule, evidence: { refs: [] } } },
    { evidence: validEvidence, schedule: { ...validSchedule, result: { ...validSchedule.result, earliestAt: '2026-08-29T16:00:00.000Z' } } },
  ]) {
    let raw = 0
    const reader = new PrismaParentTaskCalendarReader({
      $queryRawUnsafe: async () => ++raw === 2 ? [{ id: 2 }] : [],
      learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 1, verifiedTaskCount: 1 }) },
      learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
      studyTasksDaily: { findMany: async () => [row] },
      learningEvidenceRecord: { findUnique: async () => invalid.evidence, findMany: async () => [invalid.schedule] },
    } as any)
    await assert.rejects(() => reader.future({ learnerRef: 'student:8', scope: { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' } }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
  }
})

test('spaced retest requires one causally correlated schedule before output', async () => {
  const taskDate = new Date('2026-08-28T16:00:00.000Z')
  const row = { id: 2, userId: 8, learningLocalDate: '2026-08-29', learningTimezone: 'Asia/Shanghai', taskType: 'review', status: 'pending', taskDate, sourceType: 'spaced_retest', sourceId: 12 }
  const evidence = { learnerId: 8, behaviorType: 'teachback_submitted', sourceType: 'teachback', sourceRef: 'teachback:micro-assessment:1-1', contentRefs: ['lesson:1'], result: { status: 'completed', score: 100, correct: true }, correlationId: 'cycle:12' }
  const schedule = { occurredAt: new Date('2026-08-25T16:00:00.000Z'), sourceType: 'task', sourceRef: 'daily-task:2', contentRefs: ['lesson:1'], evidence: { refs: ['learning-evidence:12'] }, result: { earliestAt: taskDate.toISOString(), latestAt: '2026-09-04T00:00:00.000Z' }, correlationId: 'cycle:12', causationId: 'learning-evidence:12' }
  for (const schedules of [
    [schedule, schedule],
    [{ ...schedule, causationId: 'learning-evidence:13' }],
    [{ ...schedule, correlationId: 'cycle:13' }],
  ]) {
    let raw = 0
    const reader = new PrismaParentTaskCalendarReader({
      $queryRawUnsafe: async () => ++raw === 2 ? [{ id: 2 }] : [],
      learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 1, verifiedTaskCount: 1 }) },
      learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
      studyTasksDaily: { findMany: async () => [row] },
      learningEvidenceRecord: { findUnique: async () => evidence, findMany: async () => schedules },
    } as any)
    await assert.rejects(() => reader.future({ learnerRef: 'student:8', scope: { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' } }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
  }
})

test('spaced retest preflight requires canonical teachback, unique micro questions, and a shared lesson', async () => {
  let sourceSql = ''
  let rawCalls = 0
  const reader = new PrismaParentTaskCalendarReader({
    $queryRawUnsafe: async (sql: string) => { if (++rawCalls === 2) sourceSql = sql; return [] },
    learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 0, verifiedTaskCount: 0 }) },
    learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
    studyTasksDaily: { findMany: async () => [] },
  } as any)
  await reader.future({ learnerRef: 'student:8', scope: { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' } })
  const canonicalTeachback = /^teachback:micro-assessment:((([a-z][a-z0-9-]*):[1-9][0-9]*)|([1-9][0-9]*)(-([1-9][0-9]*)|:([^:\s]+)))$/
  assert.equal(canonicalTeachback.test('teachback:micro-assessment:1-1'), true)
  assert.equal(canonicalTeachback.test('teachback:micro-assessment:lesson:1'), true)
  for (const sourceRef of ['teachback:garbage', 'teachback:lesson:1', 'teachback:1']) assert.equal(canonicalTeachback.test(sourceRef), false)
  assert.match(sourceSql, /e\."source_ref" !~ '\^teachback:micro-assessment:/)
  assert.match(sourceSql, /count\(DISTINCT q\).* = 3/)
  assert.match(sourceSql, /unnest\(s\."content_refs"\).*unnest\(e\."content_refs"\).*unnest\(m\."content_refs"\).*\^lesson/)
  assert.match(sourceSql, /e\."source_ref" = \('teachback:' \|\| m\."source_ref"\)/)
  assert.match(sourceSql, /m\."source_type" = 'practice'/)
  assert.match(sourceSql, /e\."causation_id" = \('learning-evidence:' \|\| m\."id"\)/)
  assert.match(sourceSql, /f\."candidate_snapshot"->>'sourceType'/)
  const initialLessons = ['lesson:1', 'lesson:2']; const scheduleLessons = ['lesson:1']; const microLessons = ['lesson:2']
  assert.equal(scheduleLessons.some(ref => initialLessons.includes(ref)), true)
  assert.equal(microLessons.some(ref => initialLessons.includes(ref)), true)
  assert.equal(scheduleLessons.some(ref => initialLessons.includes(ref) && microLessons.includes(ref)), false)
})

test('spaced retest rejects a practice source or causation mismatch before page reads', async () => {
  for (const broken of [
    { micro: { id: 41, sourceType: 'teachback' }, initial: { causationId: 'learning-evidence:41' } },
    { micro: { id: 41, sourceType: 'practice' }, initial: { causationId: 'learning-evidence:42' } },
  ]) {
    let rawCalls = 0; let reads = 0
    const reader = new PrismaParentTaskCalendarReader({
      $queryRawUnsafe: async () => ++rawCalls === 2 ? [{ id: broken.micro.id }] : [],
      learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 1, verifiedTaskCount: 1 }) },
      learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
      studyTasksDaily: { findMany: async () => { reads += 1; return [] } },
    } as any)
    await assert.rejects(() => reader.futureDay({ learnerRef: 'student:8', scope: { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' }, localDate: '2026-08-29', take: 51 }), error => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
    assert.equal(reads, 0)
  }
})

test('future validates completed, skipped, and later source facts before the first page can emit', async () => {
  const rows: any[] = Array.from({ length: 502 }, (_, index) => ({ id: index + 1, userId: 8, learningLocalDate: '2026-08-29', learningTimezone: 'Asia/Shanghai', taskType: 'daily', status: 'pending', taskDate: new Date('2026-08-28T16:00:00.000Z'), sourceType: null, sourceId: null }))
  rows[500] = { ...rows[500], status: 'completed', sourceType: 'unknown' }
  rows[501] = { ...rows[501], status: 'skipped', sourceType: 'unknown' }
  const takes: number[] = []
  let raw = 0
  const reader = new PrismaParentTaskCalendarReader({
    $queryRawUnsafe: async () => ++raw % 2 === 0 ? [{ id: 501 }] : [],
    learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 502, verifiedTaskCount: 502 }) },
    learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
    studyTasksDaily: { findMany: async (query: any) => { takes.push(query.take); const after = query.where.id?.gt || 0; return rows.filter(row => row.id > after).slice(0, query.take) } },
  } as any)
  const scope = { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' }
  for (const read of [
    () => reader.future({ learnerRef: 'student:8', scope }),
    () => reader.futureDay({ learnerRef: 'student:8', scope, localDate: '2026-08-29', take: 51 }),
    () => reader.futureOverdue({ learnerRef: 'student:8', scope, take: 51 }),
  ]) await assert.rejects(read, (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
  assert.deepEqual(takes, [])
})

test('future cursor source preflight has a fixed query bound and batches page due dates', async () => {
  const rows = Array.from({ length: 51 }, (_, index) => ({
    id: index + 1, learningLocalDate: '2026-08-29', learningTimezone: 'Asia/Shanghai', taskType: 'daily', status: 'pending',
    taskDate: new Date('2026-08-28T16:00:00.000Z'), sourceType: null, sourceId: null,
  }))
  let rawCalls = 0; let taskReads = 0; let publicationReads = 0
  const reader = new PrismaParentTaskCalendarReader({
    $queryRawUnsafe: async () => { rawCalls += 1; return [] },
    learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 5000, verifiedTaskCount: 5000 }) },
    learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
    studyTasksDaily: { findMany: async () => { taskReads += 1; return rows } },
    teacherTaskPublication: { findMany: async () => { publicationReads += 1; return [] } },
  } as any)
  const facts = await reader.futureDay({ learnerRef: 'student:8', scope: { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' }, localDate: '2026-08-29', take: 51 })
  assert.equal(facts.length, 51)
  assert.equal(rawCalls, 2)
  assert.equal(taskReads, 1)
  assert.equal(publicationReads, 0)
})

test('future teacher dueAt is keyed by daily task id and a missing publication fails closed', async () => {
  const row = {
    id: 91, learningLocalDate: '2026-08-29', learningTimezone: 'Asia/Shanghai', taskType: 'lesson', status: 'pending',
    taskDate: new Date('2026-08-28T16:00:00.000Z'), sourceType: 'teacher_assignment', sourceId: 12,
  }
  const scope = { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' }
  const ready = { learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 1, verifiedTaskCount: 1 }) }, learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) } }
  const reader = new PrismaParentTaskCalendarReader({
    ...ready, $queryRawUnsafe: async () => [], studyTasksDaily: { findMany: async () => [row] },
    teacherTaskPublication: { findMany: async () => [{ id: 12, dueAt: new Date('2026-08-29T08:00:00.000Z') }] },
  } as any)
  const [fact] = await reader.futureDay({ learnerRef: 'student:8', scope, localDate: '2026-08-29', take: 51 })
  assert.equal(row.id === row.sourceId, false)
  assert.equal(fact.dueAt, '2026-08-29T08:00:00.000Z')

  const missing = new PrismaParentTaskCalendarReader({
    ...ready, $queryRawUnsafe: async () => [], studyTasksDaily: { findMany: async () => [row] },
    teacherTaskPublication: { findMany: async () => [] },
  } as any)
  await assert.rejects(() => missing.futureDay({ learnerRef: 'student:8', scope, localDate: '2026-08-29', take: 51 }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
})

test('future summary aggregates more than one thousand pending tasks in one bounded read', async () => {
  let rawCalls = 0
  const reader = new PrismaParentTaskCalendarReader({
    $queryRawUnsafe: async () => ++rawCalls === 3 ? [
      { learningLocalDate: '2026-08-27', pending: 1001 },
      { learningLocalDate: '2026-08-29', pending: 1002 },
    ] : [],
    learningCalendarBackfillAudit: { findUnique: async () => ({ completedAt: new Date(), policyVersion: 1, timezone: 'Asia/Shanghai', taskCount: 2003, verifiedTaskCount: 2003 }) },
    learningCalendarRevision: { findUnique: async () => ({ revision: 1 }) },
    studyTasksDaily: { findMany: async () => { throw new Error('summary must not page through tasks') } },
  } as any)
  const summary = await reader.future({ learnerRef: 'student:8', scope: { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, todayLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03' } })
  assert.deepEqual(summary, { days: [{ localDate: '2026-08-29', pending: 1002 }], overdue: { pending: 1001 } })
  assert.equal(rawCalls, 3)
})

function runtimeSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return ['test', 'tests', 'dist', 'build', 'node_modules'].includes(entry.name) ? [] : runtimeSourceFiles(path)
    return entry.isFile() && path.endsWith('.ts') && !path.endsWith('.d.ts') ? [path] : []
  })
}

function balanced(source: string, start: number, open: string, close: string): string {
  let depth = 0
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === open) depth += 1
    if (source[index] === close && --depth === 0) return source.slice(start, index + 1)
  }
  throw new Error(`unclosed ${open}`)
}

function propertyPayload(source: string, property: string): string | undefined {
  const found = new RegExp(`\\b${property}\\s*:\\s*[\\[{]`, 'g').exec(source)
  if (!found) return undefined
  const start = found.index + found[0].length - 1
  return balanced(source, start, source[start], source[start] === '{' ? '}' : ']')
}

test('all runtime StudyTasksDaily writers preserve source identity after creation', () => {
  const writes: Array<{ file: string; operation: string; call: string }> = []
  for (const file of runtimeSourceFiles('src')) {
    const source = readFileSync(file, 'utf8')
    const calls = /\.studyTasksDaily\.(createMany|create|upsert|updateMany|update)\s*\(/g
    for (const match of source.matchAll(calls)) {
      const open = source.indexOf('(', match.index)
      writes.push({ file: relative('src', file), operation: match[1], call: balanced(source, open, '(', ')') })
    }
  }
  assert.ok(writes.some(write => write.file.endsWith('prisma-task-completion-processor.ts') && write.operation === 'updateMany'))
  assert.ok(writes.length > 0)
  let allowedSourceIdentityWrites = 0
  for (const write of writes) {
    const payloads = write.operation === 'upsert'
      ? [{ location: 'upsert.create', payload: propertyPayload(write.call, 'create') }, { location: 'upsert.update', payload: propertyPayload(write.call, 'update') }]
      : [{ location: write.operation, payload: propertyPayload(write.call, 'data') }]
    for (const { location, payload } of payloads) {
      if (!payload || !/\bsource(Type|Id)\s*:/.test(payload)) continue
      assert.ok(['create', 'createMany', 'upsert.create'].includes(location), `${write.file} ${location} must not rewrite source identity`)
      allowedSourceIdentityWrites += 1
    }
  }
  assert.ok(allowedSourceIdentityWrites > 0)
})
