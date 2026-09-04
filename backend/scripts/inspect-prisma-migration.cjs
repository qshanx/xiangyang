const migrationName = process.argv[2]
const assertRecoverable = process.argv[3] === '--assert-recoverable'
if (!migrationName || !/^\d{14}_[a-z0-9_]+$/.test(migrationName)) {
  console.error('用法: inspect-prisma-migration.cjs <migration-name>')
  process.exit(2)
}

const { PrismaClient } = require('@prisma/client')

async function main() {
  const prisma = new PrismaClient()
  try {
    const records = await prisma.$queryRawUnsafe(`
      SELECT
        migration_name AS "migrationName",
        started_at AS "startedAt",
        finished_at AS "finishedAt",
        rolled_back_at AS "rolledBackAt",
        LEFT(logs, 2000) AS logs
      FROM "_prisma_migrations"
      WHERE migration_name = $1
    `, migrationName)
    const objectStates = await prisma.$queryRawUnsafe(`
      SELECT
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'wrong_questions' AND column_name = 'upload_coach_card'
        ) AS "uploadCoachCardColumn",
        to_regclass('public.student_uploaded_wrong_question_drafts') IS NOT NULL AS "draftTable",
        to_regclass('public.student_uploaded_wrong_question_training_sets') IS NOT NULL AS "trainingSetTable",
        to_regclass('public.student_uploaded_wrong_question_drafts_user_id_status_expires_at_idx') IS NOT NULL AS "draftIndex",
        to_regclass('public.student_uploaded_wrong_question_training_sets_wrong_question_id_attempt_key') IS NOT NULL AS "trainingSetUniqueIndex",
        to_regclass('public.student_uploaded_wrong_question_training_sets_wrong_question_id_status_idx') IS NOT NULL AS "trainingSetStatusIndex",
        EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_uploaded_wrong_question_drafts_user_id_fkey') AS "draftUserForeignKey",
        EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_uploaded_wrong_question_training_sets_wrong_question_id_fkey') AS "trainingSetWrongQuestionForeignKey",
        EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_uploaded_wrong_question_training_sets_user_id_fkey') AS "trainingSetUserForeignKey"
    `)
    const conflicts = await prisma.$queryRawUnsafe(`
      SELECT
        n.nspname AS schema,
        c.relname AS name,
        c.relkind AS kind,
        CASE WHEN c.relkind = 'i' THEN pg_get_indexdef(c.oid) END AS "indexDefinition"
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'student_uploaded_wrong_question_training_sets_wrong_question_id'
    `)
    const record = records[0] || null
    const recoverable = !!record
      && !record.finishedAt
      && !record.rolledBackAt
      && record.logs?.includes('Database error code: 42P07')
      && record.logs?.includes('student_uploaded_wrong_question_training_sets_wrong_question_id')
      && Object.values(objectStates[0] || {}).every(value => value === false)
      && conflicts.length === 0
    console.log(JSON.stringify({
      migration: record && {
        name: record.migrationName,
        startedAt: record.startedAt,
        finishedAt: record.finishedAt,
        rolledBackAt: record.rolledBackAt,
        failureLog: record.logs,
      },
      objects: objectStates[0],
      conflictingRelations: conflicts,
      recoverable,
    }, null, 2))
    if (assertRecoverable && !recoverable) process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
