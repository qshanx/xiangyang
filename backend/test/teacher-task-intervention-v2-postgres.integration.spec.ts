import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'

const databaseUrl = process.env.ISSUE23_DATABASE_URL

let savepointSequence = 0
async function expectPgReject(tx: any, operation: () => Promise<unknown>) {
  const savepoint = `issue23_expected_failure_${++savepointSequence}`
  await tx.$executeRawUnsafe(`SAVEPOINT ${savepoint}`)
  let failure: unknown
  try { await operation() } catch (error) { failure = error }
  assert.ok(failure, 'PostgreSQL should reject this duplicate durable identity')
  await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${savepoint}`)
}

test('PostgreSQL #23 migration enforces scope, target, and feedback durable identities', { skip: !databaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const rollback = new Error('issue23 fixture rollback')
  const suffix = `${process.pid}-${Date.now()}`
  try {
    const indexes = await prisma.$queryRawUnsafe<Array<{ indexname: string }>>(
      `SELECT indexname FROM pg_indexes WHERE tablename IN ('teacher_task_scope_resolutions', 'teacher_task_targets', 'teacher_task_feedbacks') ORDER BY indexname`,
    )
    assert.ok(indexes.some(row => row.indexname === 'teacher_task_scope_resolutions_idempotency_key_key'))
    assert.ok(indexes.some(row => row.indexname === 'teacher_task_targets_publication_learner_key'))
    assert.ok(indexes.some(row => row.indexname === 'teacher_task_feedbacks_feedback_ref_key'))

    await assert.rejects(prisma.$transaction(async tx => {
      const teacher = await tx.user.create({ data: { username: `issue23-teacher-${suffix}`, password: 'x', name: 'Issue23 Teacher' } })
      const learner = await tx.user.create({ data: { username: `issue23-learner-${suffix}`, password: 'x', name: 'Issue23 Learner' } })
      const grade = await tx.grade.create({ data: { code: `i23${suffix}`.slice(0, 20), name: 'Issue23' } })
      const classroom = await tx.class.create({ data: { name: `Issue23 ${suffix}`, gradeId: grade.id } })
      const publication = await tx.teacherTaskPublication.create({ data: {
        teacherId: teacher.id, classId: classroom.id, title: 'Issue23', taskType: 'practice', scheduledFor: new Date(),
        guidance: {}, idempotencyKey: `publication-${suffix}`, commandFingerprint: 'a'.repeat(64), correlationId: `correlation-${suffix}`,
      } })
      const task = (sourceId: number) => tx.studyTasksDaily.create({ data: {
        userId: learner.id, taskType: 'practice', sourceType: 'issue23', sourceId, title: 'Issue23', taskDate: new Date(),
        learningLocalDate: '2026-08-29', learningTimezone: 'Asia/Shanghai',
      } })
      const [firstTask, secondTask] = await Promise.all([task(1), task(2)])

      const resolution = (ref: string) => tx.$executeRawUnsafe(
        `INSERT INTO "teacher_task_scope_resolutions" ("resolution_ref", "teacher_id", "class_id", "idempotency_key", "request_fingerprint_v2", "resolved_fingerprint", "resolved_content_hash", "resolved_scope", "resolved_at", "expires_at")
         VALUES ($1, $2, $3, $4, $5, $6, $7, '{}'::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + INTERVAL '5 minutes')`,
        ref, teacher.id, classroom.id, `scope-key-${suffix}`, 'b'.repeat(64), 'c'.repeat(64), 'd'.repeat(64),
      )
      await resolution(`resolution:${suffix}:one`)
      await expectPgReject(tx, () => resolution(`resolution:${suffix}:two`))

      const target = (dailyTaskId: number, targetRef: string) => tx.$executeRawUnsafe(
        `INSERT INTO "teacher_task_targets" ("publication_id", "learner_id", "daily_task_id", "target_ref") VALUES ($1, $2, $3, $4)`,
        publication.id, learner.id, dailyTaskId, targetRef,
      )
      await target(firstTask.id, `target:${suffix}:one`)
      await expectPgReject(tx, () => target(secondTask.id, `target:${suffix}:two`))

      const feedback = (ref: string, key: string) => tx.$executeRawUnsafe(
        `INSERT INTO "teacher_task_feedbacks" ("teacher_id", "learner_id", "daily_task_id", "publication_id", "message", "idempotency_key", "command_fingerprint", "correlation_id", "feedback_ref", "delivered_at")
         VALUES ($1, $2, $3, $4, 'Issue23', $5, $6, $7, $8, CURRENT_TIMESTAMP)`,
        teacher.id, learner.id, firstTask.id, publication.id, key, 'e'.repeat(64), `feedback-correlation-${suffix}`, ref,
      )
      await feedback(`feedback:${suffix}`, `feedback-key:${suffix}:one`)
      await expectPgReject(tx, () => feedback(`feedback:${suffix}`, `feedback-key:${suffix}:two`))
      throw rollback
    }), rollback)
  } finally {
    await prisma.$disconnect()
  }
})
