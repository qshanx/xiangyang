import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'

const databaseUrl = process.env.ISSUE511_DATABASE_URL

if (databaseUrl) {
  const url = new URL(databaseUrl)
  if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '55481' || url.pathname !== '/issue511') {
    throw new Error('ISSUE511_DATABASE_URL must use the dedicated local issue511 database')
  }
}

let savepointSequence = 0
async function expectPgReject(tx: any, operation: () => Promise<unknown>) {
  const savepoint = `issue511_profile_expected_failure_${++savepointSequence}`
  await tx.$executeRawUnsafe(`SAVEPOINT ${savepoint}`)
  let failure: unknown
  try { await operation() } catch (error) { failure = error }
  assert.ok(failure, 'PostgreSQL should reject this invalid profile or RAG evidence state')
  await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${savepoint}`)
}

const hash = (value: string) => createHash('sha256').update(value).digest('hex')

test('PostgreSQL: learner attempt facts and published question RAG evidence keep profiles and textbook evidence replayable', { skip: !databaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const rollback = new Error('issue511 learner profile fixture rollback')
  const suffix = `${process.pid}-${Date.now()}`
  try {
    const tables = await prisma.$queryRawUnsafe<Array<{ tablename: string }>>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename IN
       ('learner_question_attempts', 'learner_question_attempt_knowledge_points', 'learner_knowledge_point_snapshots', 'question_set_version_item_rag_evidence') ORDER BY tablename`,
    )
    assert.deepEqual(tables.map(row => row.tablename), [
      'learner_knowledge_point_snapshots', 'learner_question_attempt_knowledge_points',
      'learner_question_attempts', 'question_set_version_item_rag_evidence',
    ])

    await assert.rejects(prisma.$transaction(async tx => {
      const userId = await id(tx, `INSERT INTO users (username, password, name, updated_at) VALUES ('issue511-profile-user-${suffix}', 'x', 'Issue511', CURRENT_TIMESTAMP) RETURNING id`)
      const gradeId = await id(tx, `INSERT INTO grades (code, name) VALUES ('i511pg${suffix}'::varchar(20), 'Issue511 Grade') RETURNING id`)
      const subjectId = await id(tx, `INSERT INTO subjects (code, name) VALUES ('i511ps${suffix}'::varchar(20), 'Issue511 Subject') RETURNING id`)
      const courseId = await id(tx, `INSERT INTO courses (name, grade_id, subject_id, updated_at) VALUES ('Issue511 Profile Course ${suffix}', $1, $2, CURRENT_TIMESTAMP) RETURNING id`, gradeId, subjectId)
      const lessonId = await id(tx, `INSERT INTO chapters (course_id, title, type, updated_at) VALUES ($1, '第一单元第一课时', 'lesson', CURRENT_TIMESTAMP) RETURNING id`, courseId)
      const pointId = await id(tx, `INSERT INTO knowledge_points (chapter_id, name, updated_at) VALUES ($1, '有理数加法', CURRENT_TIMESTAMP) RETURNING id`, lessonId)
      const otherPointId = await id(tx, `INSERT INTO knowledge_points (chapter_id, name, updated_at) VALUES ($1, '有理数减法', CURRENT_TIMESTAMP) RETURNING id`, lessonId)
      const bankId = await id(tx, `INSERT INTO question_banks (name, course_id, created_by_id, status, updated_at) VALUES ('Issue511 Profile Bank ${suffix}', $1, $2, 1, CURRENT_TIMESTAMP) RETURNING id`, courseId, userId)
      const questionHash = hash(`question-${suffix}`)
      const questionId = await id(tx, `INSERT INTO questions (question_bank_id, type, title, content, correct_answer, knowledge_point_id, created_by_id, content_hash, content_version, updated_at) VALUES ($1, 'single_choice', '题干', '{"format":"xiangyang-question-bank/v1"}', 'A', $2, $3, $4, 1, CURRENT_TIMESTAMP) RETURNING id`, bankId, pointId, userId, questionHash)
      const setId = await id(tx, `INSERT INTO question_sets (set_ref, question_bank_id, course_id, title, kind, status, created_by_id, updated_at) VALUES ('question-set:profile:${suffix}', $1, $2, '第一单元测试', 'unit_test', 'draft', $3, CURRENT_TIMESTAMP) RETURNING id`, bankId, courseId, userId)
      const versionId = await id(tx, `INSERT INTO question_set_versions (question_set_id, version, lesson_id, primary_knowledge_point_id, status, created_by_id) VALUES ($1, 1, $2, $3, 'draft', $4) RETURNING id`, setId, lessonId, pointId, userId)
      const itemId = await id(tx, `INSERT INTO question_set_version_items (question_set_version_id, question_id, ordinal, question_content_version, question_content_hash) VALUES ($1, $2, 1, 1, $3) RETURNING id`, versionId, questionId, questionHash)

      const knowledgeBaseId = await id(tx, `INSERT INTO rag.knowledge_bases (name, created_by_id, updated_at) VALUES ('Issue511 Textbook KB ${suffix}', $1, CURRENT_TIMESTAMP) RETURNING id`, userId)
      const documentId = await id(tx, `INSERT INTO rag.knowledge_documents (knowledge_base_id, file_name, file_type, file_size_bytes, file_path, file_hash, uploaded_by_id, updated_at) VALUES ($1, 'math.pdf', 'application/pdf', 1, 'math.pdf', $2, $3, CURRENT_TIMESTAMP) RETURNING id`, knowledgeBaseId, hash(`document-${suffix}`), userId)
      const documentVersionId = await id(tx, `INSERT INTO rag.knowledge_document_versions (version_ref, document_id, generation, idempotency_key, canonical_input_fingerprint, attempt_token_hash, document_kind, retrieval_mode, version_policy_fingerprint, status, source_file_name_snapshot, source_file_type, source_file_size_bytes, source_file_hash, created_by_id) VALUES ($1, $2, 1, $3, $4, $5, 'textbook', 'lexical', $6, 'building', 'math.pdf', 'application/pdf', 1, $7, $8) RETURNING id`, `document-version:profile:${suffix}`, documentId, `profile-${suffix}`, hash(`input-${suffix}`), hash(`attempt-${suffix}`), hash(`policy-${suffix}`), hash(`source-${suffix}`), userId)
      const blockHash = hash(`block-${suffix}`)
      const blockId = await id(tx, `INSERT INTO rag.document_version_blocks (block_ref, document_version_id, block_index, block_type, content, normalized_content, content_hash, quality_level, updated_at) VALUES ($1, $2, 0, 'TEXT', '有理数加法规则', '有理数加法规则', $3, 'PASS', CURRENT_TIMESTAMP) RETURNING id`, `document-block:profile:${suffix}`, documentVersionId, blockHash)
      await tx.$executeRawUnsafe(`UPDATE rag.knowledge_document_versions SET status = 'ready', ready_at = CURRENT_TIMESTAMP WHERE id = $1`, documentVersionId)
      const bindingId = await id(tx, `INSERT INTO course_content_scope_bindings (binding_ref, lesson_id, document_version_id, scope_fingerprint, generation, status, state_version, created_by_id) VALUES ($1, $2, $3, $4, 1, 'active', 1, $5) RETURNING id`, `binding:profile:${suffix}`, lessonId, documentVersionId, hash(`binding-${suffix}`), userId)

      await expectPgReject(tx, () => tx.$executeRawUnsafe(
        `INSERT INTO question_set_version_item_rag_evidence (evidence_ref, question_set_version_item_id, knowledge_point_id, course_content_scope_binding_id, document_version_id, document_version_block_id, evidence_role, block_content_hash) VALUES ($1, $2, $3, $4, $5, $6, 'rule', $7)`,
        `evidence:bad:${suffix}`, itemId, pointId, bindingId, documentVersionId, blockId, hash('forged'),
      ))
      const evidenceId = await id(tx, `INSERT INTO question_set_version_item_rag_evidence (evidence_ref, question_set_version_item_id, knowledge_point_id, course_content_scope_binding_id, document_version_id, document_version_block_id, evidence_role, block_content_hash) VALUES ($1, $2, $3, $4, $5, $6, 'rule', $7) RETURNING id`, `evidence:good:${suffix}`, itemId, pointId, bindingId, documentVersionId, blockId, blockHash)
      await tx.$executeRawUnsafe(`UPDATE question_set_versions SET status = 'published', published_at = CURRENT_TIMESTAMP WHERE id = $1`, versionId)
      await expectPgReject(tx, () => tx.$executeRawUnsafe(`DELETE FROM question_set_version_item_rag_evidence WHERE id = $1`, evidenceId))

      const attemptId = await id(tx, `INSERT INTO learner_question_attempts (attempt_ref, learner_id, question_id, question_set_version_item_id, source_type, source_ref, question_content_version, question_content_hash, submitted_answer, outcome, earned_score, max_score, duration_seconds, knowledge_point_count, submitted_at, graded_at) VALUES ($1, $2, $3, $4, 'question_set', $5, 1, $6, '{"choice":"B"}', 'incorrect', 0, 1, 42, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) RETURNING id`, `attempt:${suffix}`, userId, questionId, itemId, `question-set-version:${versionId}`, questionHash)
      await tx.$executeRawUnsafe(`INSERT INTO learner_question_attempt_knowledge_points (attempt_id, knowledge_point_id, weight) VALUES ($1, $2, 1)`, attemptId, pointId)
      const snapshotId = await id(tx, `INSERT INTO learner_knowledge_point_snapshots (snapshot_ref, learner_id, knowledge_point_id, through_attempt_id, calculation_version, attempt_count, correct_count, incorrect_count, partial_count, total_earned_score, total_max_score, mastery_score_bps, last_attempt_at, last_incorrect_at, calculated_at) VALUES ($1, $2, $3, $4, 'v1', 1, 0, 1, 0, 0, 1, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) RETURNING id`, `snapshot:${suffix}`, userId, pointId, attemptId)
      await expectPgReject(tx, () => tx.$executeRawUnsafe(`UPDATE learner_question_attempts SET outcome = 'correct' WHERE id = $1`, attemptId))
      await expectPgReject(tx, () => tx.$executeRawUnsafe(`UPDATE learner_knowledge_point_snapshots SET mastery_score_bps = 10000 WHERE id = $1`, snapshotId))
      await expectPgReject(tx, async () => {
        const invalidAttemptId = await id(tx, `INSERT INTO learner_question_attempts (attempt_ref, learner_id, question_id, question_set_version_item_id, source_type, source_ref, question_content_version, question_content_hash, submitted_answer, outcome, earned_score, max_score, knowledge_point_count, submitted_at, graded_at) VALUES ($1, $2, $3, $4, 'question_set', $5, 1, $6, '{"choice":"B"}', 'incorrect', 0, 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) RETURNING id`, `attempt:wrong-kp:${suffix}`, userId, questionId, itemId, `question-set-version:${versionId}:retry`, questionHash)
        await tx.$executeRawUnsafe(`INSERT INTO learner_question_attempt_knowledge_points (attempt_id, knowledge_point_id, weight) VALUES ($1, $2, 1)`, invalidAttemptId, otherPointId)
        await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE')
      })
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE')
      throw rollback
    }), rollback)
  } finally {
    await prisma.$disconnect()
  }
})

async function id(prisma: PrismaClient | any, sql: string, ...values: unknown[]): Promise<number> {
  const rows = await prisma.$queryRawUnsafe(sql, ...values) as Array<{ id: number }>
  assert.equal(rows.length, 1)
  return rows[0].id
}
