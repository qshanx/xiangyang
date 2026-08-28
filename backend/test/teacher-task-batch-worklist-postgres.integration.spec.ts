import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'

const databaseUrl = process.env.ISSUE43_DATABASE_URL

test('PostgreSQL #43 migration preserves legacy publications and adds bounded worklist support', { skip: !databaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const rollback = new Error('issue43 fixture rollback')
  const suffix = `${process.pid}-${Date.now()}`
  try {
    const columns = await prisma.$queryRawUnsafe<Array<{ column_name: string; is_nullable: string }>>(
      `SELECT column_name, is_nullable FROM information_schema.columns
       WHERE table_name = 'teacher_task_publications' AND column_name = 'publisher_display_name_snapshot'`,
    )
    assert.deepEqual(columns, [{ column_name: 'publisher_display_name_snapshot', is_nullable: 'YES' }])
    const indexes = await prisma.$queryRawUnsafe<Array<{ indexname: string }>>(
      `SELECT indexname FROM pg_indexes WHERE tablename = 'teacher_task_publications'`,
    )
    assert.ok(indexes.some(index => index.indexname === 'teacher_task_publications_class_scheduled_id_idx'))

    await assert.rejects(prisma.$transaction(async tx => {
      const teacher = await tx.user.create({ data: { username: `issue43-teacher-${suffix}`, password: 'x', name: 'Issue43 Teacher' } })
      const grade = await tx.grade.create({ data: { code: `i43${suffix}`.slice(0, 20), name: 'Issue43' } })
      const classroom = await tx.class.create({ data: { name: `Issue43 ${suffix}`, gradeId: grade.id } })
      const legacy = await tx.teacherTaskPublication.create({ data: {
        teacherId: teacher.id,
        classId: classroom.id,
        title: 'Legacy publication',
        taskType: 'practice',
        scheduledFor: new Date(),
        guidance: {},
        idempotencyKey: `legacy-${suffix}`,
        commandFingerprint: 'a'.repeat(64),
        correlationId: `issue43-${suffix}`,
      } })
      assert.equal(legacy.publisherDisplayNameSnapshot, null)
      throw rollback
    }), rollback)
  } finally {
    await prisma.$disconnect()
  }
})
