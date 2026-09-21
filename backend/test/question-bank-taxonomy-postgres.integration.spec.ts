import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'

const databaseUrl = process.env.ISSUE511_DATABASE_URL

if (databaseUrl) {
  const url = new URL(databaseUrl)
  if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1'
    || url.port !== '55481' || url.pathname !== '/issue511') {
    throw new Error('ISSUE511_DATABASE_URL must use the dedicated local issue511 database')
  }
}

test('PostgreSQL: question taxonomy migration preserves normalized textbook editions, import batches, and versioned test sets', { skip: !databaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = `${process.pid}-${Date.now()}`
  try {
    const tables = await prisma.$queryRawUnsafe<Array<{ tablename: string }>>(
      `SELECT tablename FROM pg_tables
       WHERE (schemaname = 'public' AND tablename IN ('question_import_batches', 'question_import_batch_items', 'question_sets', 'question_set_versions', 'question_set_version_items')) OR (schemaname = 'rag' AND tablename = 'textbook_editions')
       ORDER BY tablename`,
    )
    assert.deepEqual(tables.map(row => row.tablename), [
      'question_import_batch_items', 'question_import_batches', 'question_set_version_items',
      'question_set_versions', 'question_sets', 'textbook_editions',
    ])

    const userId = await id(prisma, `INSERT INTO users (username, password, name, updated_at) VALUES ('issue511-user-${suffix}', 'x', 'Issue511', CURRENT_TIMESTAMP) RETURNING id`)
    const gradeId = await id(prisma, `INSERT INTO grades (code, name) VALUES ('i511g${suffix}'::varchar(20), 'Issue511 Grade') RETURNING id`)
    const otherGradeId = await id(prisma, `INSERT INTO grades (code, name) VALUES ('i511h${suffix}'::varchar(20), 'Issue511 Other Grade') RETURNING id`)
    const subjectId = await id(prisma, `INSERT INTO subjects (code, name) VALUES ('i511s${suffix}'::varchar(20), 'Issue511 Subject') RETURNING id`)
    const textbookId = await id(prisma, `INSERT INTO rag.textbooks (name) VALUES ('Issue511 Textbook ${suffix}') RETURNING id`)
    const editionId = await id(prisma, `INSERT INTO rag.textbook_editions (code, textbook_id, grade_id, subject_id, edition_label, volume_label, updated_at) VALUES ('i511e${suffix}'::varchar(80), $1, $2, $3, '2026', '上册', CURRENT_TIMESTAMP) RETURNING id`, textbookId, gradeId, subjectId)
    const courseId = await id(prisma, `INSERT INTO courses (name, grade_id, subject_id, textbook_id, textbook_edition_id, updated_at) VALUES ('Issue511 Course ${suffix}', $1, $2, $3, $4, CURRENT_TIMESTAMP) RETURNING id`, gradeId, subjectId, textbookId, editionId)
    const bankId = await id(prisma, `INSERT INTO question_banks (name, course_id, created_by_id, status, updated_at) VALUES ('Issue511 Bank ${suffix}', $1, $2, 1, CURRENT_TIMESTAMP) RETURNING id`, courseId, userId)
    const lessonId = await id(prisma, `INSERT INTO chapters (course_id, title, type, updated_at) VALUES ($1, '第一单元第一课时', 'lesson', CURRENT_TIMESTAMP) RETURNING id`, courseId)
    const pointId = await id(prisma, `INSERT INTO knowledge_points (chapter_id, name, updated_at) VALUES ($1, '有理数加法', CURRENT_TIMESTAMP) RETURNING id`, lessonId)
    const siblingLessonId = await id(prisma, `INSERT INTO chapters (course_id, title, type, updated_at) VALUES ($1, '第二单元第一课时', 'lesson', CURRENT_TIMESTAMP) RETURNING id`, courseId)
    const siblingPointId = await id(prisma, `INSERT INTO knowledge_points (chapter_id, name, updated_at) VALUES ($1, '整式加法', CURRENT_TIMESTAMP) RETURNING id`, siblingLessonId)
    const otherCourseId = await id(prisma, `INSERT INTO courses (name, grade_id, subject_id, updated_at) VALUES ('Issue511 Other Course ${suffix}', $1, $2, CURRENT_TIMESTAMP) RETURNING id`, gradeId, subjectId)
    const otherBankId = await id(prisma, `INSERT INTO question_banks (name, course_id, created_by_id, status, updated_at) VALUES ('Issue511 Other Bank ${suffix}', $1, $2, 1, CURRENT_TIMESTAMP) RETURNING id`, otherCourseId, userId)
    const questionId = await id(prisma, `INSERT INTO questions (question_bank_id, type, title, content, correct_answer, created_by_id, content_hash, content_version, updated_at) VALUES ($1, 'single_choice', '题干', '{"format":"xiangyang-question-bank/v1"}', 'A', $2, repeat('a', 64), 1, CURRENT_TIMESTAMP) RETURNING id`, bankId, userId)
    const otherQuestionId = await id(prisma, `INSERT INTO questions (question_bank_id, type, title, content, correct_answer, created_by_id, content_hash, content_version, updated_at) VALUES ($1, 'single_choice', '另一题干', '{"format":"xiangyang-question-bank/v1"}', 'A', $2, repeat('a', 64), 1, CURRENT_TIMESTAMP) RETURNING id`, otherBankId, userId)
    const secondQuestionId = await id(prisma, `INSERT INTO questions (question_bank_id, type, title, content, correct_answer, created_by_id, content_hash, content_version, updated_at) VALUES ($1, 'single_choice', '第二题干', '{"format":"xiangyang-question-bank/v1"}', 'B', $2, repeat('c', 64), 2, CURRENT_TIMESTAMP) RETURNING id`, bankId, userId)

    const batchId = await id(prisma, `INSERT INTO question_import_batches (batch_ref, question_bank_id, course_id, lesson_id, primary_knowledge_point_id, title, kind, source_kind, source_digest, classification_suggestion, classification_suggested_at, classification_status, created_by_id, confirmed_by_id, confirmed_at) VALUES ('question-import-batch:${suffix}', $1, $2, $3, $4, '第一单元测试', 'unit_test', 'teacher_markdown', repeat('b', 64), '{"lesson":"第一单元第一课时","primaryKnowledgePoint":"有理数加法"}'::jsonb, CURRENT_TIMESTAMP, 'confirmed', $5, $5, CURRENT_TIMESTAMP) RETURNING id`, bankId, courseId, lessonId, pointId, userId)
    await prisma.$executeRawUnsafe(`INSERT INTO question_import_batch_items (import_batch_id, question_id, ordinal, question_content_version, question_content_hash) VALUES ($1, $2, 1, 1, repeat('a', 64))`, batchId, questionId)
    const setId = await id(prisma, `INSERT INTO question_sets (set_ref, question_bank_id, course_id, title, kind, status, created_by_id, updated_at) VALUES ('question-set:${suffix}', $1, $2, '第一单元测试', 'unit_test', 'draft', $3, CURRENT_TIMESTAMP) RETURNING id`, bankId, courseId, userId)
    const versionId = await id(prisma, `INSERT INTO question_set_versions (question_set_id, version, lesson_id, primary_knowledge_point_id, import_batch_id, status, created_by_id) VALUES ($1, 1, $2, $3, $4, 'draft', $5) RETURNING id`, setId, lessonId, pointId, batchId, userId)
    await prisma.$executeRawUnsafe(`INSERT INTO question_set_version_items (question_set_version_id, question_id, ordinal, question_content_version, question_content_hash) VALUES ($1, $2, 1, 1, repeat('a', 64))`, versionId, questionId)

    await assert.rejects(() => prisma.$executeRawUnsafe(
      `INSERT INTO question_import_batches (batch_ref, question_bank_id, course_id, lesson_id, primary_knowledge_point_id, title, kind, source_kind, source_digest, classification_status, created_by_id) VALUES ('question-import-batch-duplicate:${suffix}', $1, $2, $3, $4, '第一单元测试', 'unit_test', 'teacher_markdown', repeat('b', 64), 'draft', $5)`,
      bankId, courseId, lessonId, pointId, userId,
    ))
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `INSERT INTO question_import_batches (batch_ref, question_bank_id, course_id, lesson_id, primary_knowledge_point_id, title, kind, source_kind, source_digest, classification_status, created_by_id) VALUES ('question-import-batch-cross-course:${suffix}', $1, $2, $3, $4, '跨课程', 'unit_test', 'teacher_markdown', repeat('c', 64), 'draft', $5)`,
      bankId, otherCourseId, lessonId, pointId, userId,
    ))
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `INSERT INTO question_sets (set_ref, question_bank_id, course_id, title, kind, status, created_by_id, updated_at) VALUES ('question-set-cross-course:${suffix}', $1, $2, '跨课程', 'unit_test', 'draft', $3, CURRENT_TIMESTAMP)`,
      bankId, otherCourseId, userId,
    ))
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `INSERT INTO question_set_versions (question_set_id, version, lesson_id, primary_knowledge_point_id, status, created_by_id) VALUES ($1, 2, $2, $3, 'draft', $4)`,
      setId, lessonId, siblingPointId, userId,
    ))
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `INSERT INTO question_import_batch_items (import_batch_id, question_id, ordinal, question_content_version, question_content_hash) VALUES ($1, $2, 2, 1, repeat('a', 64))`,
      batchId, otherQuestionId,
    ))
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `INSERT INTO question_set_version_items (question_set_version_id, question_id, ordinal, question_content_version, question_content_hash) VALUES ($1, $2, 2, 1, repeat('a', 64))`,
      versionId, questionId,
    ))
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `INSERT INTO question_set_version_items (question_set_version_id, question_id, ordinal, question_content_version, question_content_hash) VALUES ($1, $2, 2, 1, repeat('a', 64))`,
      versionId, secondQuestionId,
    ))
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `UPDATE question_import_batch_items SET question_content_hash = repeat('d', 64) WHERE import_batch_id = $1`,
      batchId,
    ))
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `INSERT INTO courses (name, grade_id, subject_id, textbook_edition_id, updated_at) VALUES ('Issue511 Wrong Edition ${suffix}', $1, $2, $3, CURRENT_TIMESTAMP)`,
      otherGradeId, subjectId, editionId,
    ))
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `UPDATE questions SET estimated_duration_seconds = 0 WHERE id = $1`,
      questionId,
    ))
    await prisma.$executeRawUnsafe(
      `UPDATE question_set_versions SET status = 'published', published_at = CURRENT_TIMESTAMP WHERE id = $1`,
      versionId,
    )
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `UPDATE question_set_version_items SET ordinal = 2 WHERE question_set_version_id = $1 AND question_id = $2`,
      versionId, questionId,
    ))
    await assert.rejects(() => prisma.$executeRawUnsafe(
      `DELETE FROM question_set_versions WHERE id = $1`,
      versionId,
    ))
  } finally {
    await prisma.$disconnect()
  }
})

async function id(prisma: PrismaClient, sql: string, ...values: unknown[]): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<Array<{ id: number }>>(sql, ...values)
  assert.equal(rows.length, 1)
  return rows[0].id
}
