import * as assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'

const databaseUrl = process.env.ISSUE108_DATABASE_URL

test('course-content binding audit is dry-run only, emits a resumable redacted checkpoint and never writes', { skip: !databaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  // The script itself opens `SET TRANSACTION READ ONLY`; this sentinel catches
  // accidental audit logging as well without racing the separate concurrency spec.
  const auditLogCount = () => prisma.auditLog.count()
  try {
    const before = await auditLogCount()
    const first = spawnSync(process.execPath, ['--require', 'ts-node/register', 'scripts/audit-course-content-bindings.ts', '--dry-run', '--limit=1'], {
      cwd: process.cwd(), env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: 'utf8',
    })
    assert.equal(first.status, 0, first.stderr)
    const report = JSON.parse(first.stdout)
    assert.equal(report.mode, 'dry-run')
    assert.equal(report.readOnly, true)
    assert.equal(typeof report.checkpoint, 'string')
    assert.deepEqual(Object.keys(report.findings).sort(), ['broken_chain', 'multiple_candidates', 'unbound', 'unit_or_section_parent', 'version_missing'])
    assert.equal(first.stdout.includes('issue108'), false, 'the dry-run report must not disclose fixture titles or identities')
    assert.equal(await auditLogCount(), before)

    const resumed = spawnSync(process.execPath, ['--require', 'ts-node/register', 'scripts/audit-course-content-bindings.ts', '--dry-run', '--limit=1', `--cursor=${report.checkpoint}`], {
      cwd: process.cwd(), env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: 'utf8',
    })
    assert.equal(resumed.status, 0, resumed.stderr)
    assert.equal(typeof JSON.parse(resumed.stdout).checkpoint, 'string')
    assert.equal(await auditLogCount(), before)
  } finally {
    await prisma.$disconnect()
  }
})
