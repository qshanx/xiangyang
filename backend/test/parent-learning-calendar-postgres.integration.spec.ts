import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { PrismaParentTaskCalendarReader } from '../src/learning-core/intervention/adapters/prisma/prisma-parent-task-summary-readers'

const url = validateUrl()
function validateUrl() {
  const value = process.env.TEST_DATABASE_URL
  if (!value) return undefined
  const parsed = new URL(value)
  if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1' || parsed.port !== '55472' || parsed.pathname !== '/issue57') throw new Error('TEST_DATABASE_URL must target dedicated issue57 PostgreSQL')
  return value
}

test('opt-in PostgreSQL validates #57 Shanghai backfill expression, audit gate, constraints, revision and calendar keyset', { skip: !url }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const suffix = `${process.pid}${Date.now()}`.slice(-12)
  let userId: number | undefined
  try {
    const boundary = await prisma.$queryRawUnsafe<Array<{ before: string; after: string }>>(
      `SELECT to_char((TIMESTAMP '2026-08-27 15:59:00' AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD') AS before,
              to_char((TIMESTAMP '2026-08-27 16:00:00' AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD') AS after`,
    )
    assert.deepEqual(boundary[0], { before: '2026-08-27', after: '2026-08-28' })
    const user = await prisma.user.create({ data: { username: `issue57-${suffix}`, password: 'x', name: 'Issue57' } }); userId = user.id
    const audit = await prisma.learningCalendarBackfillAudit.findUnique({ where: { id: 1 } })
    assert.ok(audit && audit.completedAt && audit.policyVersion === 1 && audit.timezone === 'Asia/Shanghai' && audit.taskCount === audit.verifiedTaskCount)
    assert.equal((await prisma.learningCalendarRevision.findUniqueOrThrow({ where: { learnerId: user.id } })).revision, 1)
    // Simulate an old binary: it knows neither persisted calendar column. The
    // migration trigger must derive both fields at the UTC/Shanghai boundary.
    await prisma.$executeRawUnsafe(`INSERT INTO study_tasks_daily (user_id, task_type, title, status, task_date, sort_order, created_at, updated_at) VALUES (${user.id}, 'daily', 'legacy', 'pending', TIMESTAMP '2026-08-27 15:59:00', 9, NOW(), NOW())`)
    assert.equal((await prisma.learningCalendarRevision.findUniqueOrThrow({ where: { learnerId: user.id } })).revision, 2)
    const legacy = await prisma.studyTasksDaily.findFirstOrThrow({ where: { userId: user.id, title: 'legacy' } })
    assert.equal(legacy.learningTimezone, 'Asia/Shanghai')
    assert.equal(legacy.learningLocalDate, '2026-08-27')
    await prisma.$executeRawUnsafe(`UPDATE study_tasks_daily SET task_date = TIMESTAMP '2026-08-27 16:00:00' WHERE id = ${legacy.id}`)
    assert.equal((await prisma.learningCalendarRevision.findUniqueOrThrow({ where: { learnerId: user.id } })).revision, 3)
    const movedLegacy = await prisma.studyTasksDaily.findUniqueOrThrow({ where: { id: legacy.id } })
    assert.equal(movedLegacy.learningLocalDate, '2026-08-28')
    const first = await prisma.studyTasksDaily.create({ data: { userId: user.id, taskType: 'practice', title: 'private title', status: 'pending', taskDate: new Date('2026-08-27T16:00:00.000Z'), learningLocalDate: '2026-08-28', learningTimezone: 'Asia/Shanghai', sortOrder: 0 } })
    const second = await prisma.studyTasksDaily.create({ data: { userId: user.id, taskType: 'lesson', title: 'private title 2', status: 'completed', taskDate: new Date('2026-08-27T16:00:00.000Z'), learningLocalDate: '2026-08-28', learningTimezone: 'Asia/Shanghai', sortOrder: 1 } })
    await prisma.studyTasksDaily.create({ data: { userId: user.id, taskType: 'daily', title: 'future private title', status: 'pending', taskDate: new Date('2026-08-28T16:00:00.000Z'), learningLocalDate: '2026-08-29', learningTimezone: 'Asia/Shanghai', sortOrder: 2 } })
    await assert.rejects(() => prisma.$executeRawUnsafe(`INSERT INTO learning_calendar_revisions (learner_id, revision, updated_at) VALUES (-999999, 1, NOW())`))
    await assert.rejects(() => prisma.$executeRawUnsafe(`UPDATE study_tasks_daily SET learning_local_date = NULL WHERE id = ${first.id}`))
    const indexes = await prisma.$queryRawUnsafe<Array<{ indexdef: string }>>(`SELECT indexdef FROM pg_indexes WHERE tablename = 'study_tasks_daily'`)
    assert.ok(indexes.some(row => row.indexdef.includes('learning_local_date') && row.indexdef.includes('learning_timezone') && row.indexdef.includes('status')))
    await prisma.studyTasksDaily.update({ where: { id: first.id }, data: { status: 'completed' } })
    assert.equal((await prisma.learningCalendarRevision.findUniqueOrThrow({ where: { learnerId: user.id } })).revision, 7)
    await assert.rejects(() => prisma.$transaction(async tx => { await tx.studyTasksDaily.update({ where: { id: second.id }, data: { status: 'skipped' } }); throw new Error('rollback') }))
    assert.equal((await prisma.learningCalendarRevision.findUniqueOrThrow({ where: { learnerId: user.id } })).revision, 7)
    assert.equal((await prisma.studyTasksDaily.findUniqueOrThrow({ where: { id: second.id } })).status, 'completed')
    const reader = new PrismaParentTaskCalendarReader(prisma)
    const scope = { timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 7, month: '2026-08' as const, throughLocalDate: '2026-08-28' }
    assert.deepEqual(await reader.month({ learnerRef: `student:${user.id}`, scope }), [{ localDate: '2026-08-28', planned: 3, completed: 2, pending: 1, skipped: 0 }])
    const page = await reader.day({ learnerRef: `student:${user.id}`, scope, localDate: '2026-08-28', take: 51 })
    assert.deepEqual(page.map(row => row.taskRef), [`daily-task:${legacy.id}`, `daily-task:${first.id}`, `daily-task:${second.id}`].sort((a, b) => Number(a.slice(11)) - Number(b.slice(11))))
    assert.equal(JSON.stringify(page).includes('private title'), false)

    const raceSourceId = Number(suffix.slice(-6)) + 1000000
    const raceAt = new Date('2026-08-30T02:00:00.000Z')
    const race = await Promise.allSettled([
      prisma.studyTasksDaily.create({ data: { userId: user.id, taskType: 'review', sourceType: 'spaced_retest', sourceId: raceSourceId, title: 'new writer', status: 'pending', taskDate: raceAt, learningLocalDate: '2026-08-30', learningTimezone: 'Asia/Shanghai', sortOrder: 3 } }),
      prisma.$executeRawUnsafe(`INSERT INTO study_tasks_daily (user_id, task_type, source_type, source_id, title, status, task_date, sort_order, created_at, updated_at) VALUES (${user.id}, 'review', 'spaced_retest', ${raceSourceId}, 'old writer', 'pending', TIMESTAMP '2026-08-30 02:00:00', 3, NOW(), NOW())`),
    ])
    assert.equal(race.filter(result => result.status === 'fulfilled').length, 1)
    const rejected = race.find(result => result.status === 'rejected') as PromiseRejectedResult
    assert.ok(rejected && !/deadlock|40P01|P2034/i.test(String(rejected.reason)))
    assert.equal(await prisma.studyTasksDaily.count({ where: { userId: user.id, sourceType: 'spaced_retest', sourceId: raceSourceId } }), 1)
    assert.equal((await prisma.learningCalendarRevision.findUniqueOrThrow({ where: { learnerId: user.id } })).revision, 8)
    const sparseUser = await prisma.user.create({ data: { username: `issue57-sparse-${suffix}`, password: 'x', name: 'Issue57 sparse' } })
    try {
      assert.deepEqual(await reader.month({ learnerRef: `student:${sparseUser.id}`, scope: { ...scope, calendarRevision: 1 } }), [])
    } finally { await prisma.user.delete({ where: { id: sparseUser.id } }) }
  } finally {
    if (userId) { await prisma.studyTasksDaily.deleteMany({ where: { userId } }); await prisma.learningCalendarRevision.deleteMany({ where: { learnerId: userId } }); await prisma.user.deleteMany({ where: { id: userId } }) }
    await prisma.$disconnect()
  }
})
