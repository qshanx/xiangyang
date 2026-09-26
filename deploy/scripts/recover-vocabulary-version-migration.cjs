#!/usr/bin/env node
// Recover only the known, atomically rolled-back #887 migration failure.
// Never remove schema objects, change learner data, or mark a migration applied.
const { execFileSync } = require('node:child_process')
const path = require('node:path')
const migrationName = '20260926190000_vocabulary_content_version_protection'

async function recover(prisma, resolveRolledBack) {
  const failed = await prisma.$queryRawUnsafe(`SELECT migration_name, logs, applied_steps_count
    FROM public._prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL`)
  if (failed.length === 0) return 'no-failed-migration'
  if (failed.length !== 1 || failed[0].migration_name !== migrationName
      || failed[0].applied_steps_count !== 0
      || !String(failed[0].logs).includes('Database error code: 21000')
      || !String(failed[0].logs).includes('ON CONFLICT DO UPDATE command cannot affect row a second time')) {
    throw new Error('未匹配已验证的词汇迁移失败，停止自动恢复；需要人工核对。')
  }
  const [objects] = await prisma.$queryRawUnsafe(`SELECT
    to_regclass('public.vocabulary_words') IS NOT NULL
    OR to_regclass('public.vocabulary_learning_round_contents') IS NOT NULL
    OR to_regclass('public.vocabulary_content_invalidations') IS NOT NULL
    OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
      AND table_name='vocabulary_entries' AND column_name IN ('word_id','is_current')) AS partial`)
  if (objects.partial) throw new Error('词汇迁移存在部分表或列，拒绝标记回滚；未修改生产数据。')
  await resolveRolledBack(migrationName)
  return 'known-failure-marked-rolled-back'
}

module.exports = { recover }
if (require.main === module) {
  const { PrismaClient } = require(path.resolve('node_modules/@prisma/client'))
  const prisma = new PrismaClient()
  const schema = process.argv[2] || path.resolve('prisma/schema.prisma')
  recover(prisma, name => execFileSync(process.execPath, [path.resolve('node_modules/prisma/build/index.js'),
    'migrate', 'resolve', '--rolled-back', name, '--schema', schema], { stdio: 'pipe', env: process.env }))
    .then(result => console.log('词汇迁移恢复检查：' + result))
    .catch(() => { console.error('词汇迁移恢复条件未满足，停止发布；需核对失败记录及部分迁移对象。'); process.exitCode = 1 })
    .finally(() => prisma.$disconnect())
}
