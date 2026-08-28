import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { mkdtemp, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  auditTeacherTaskDisplaySnapshots,
  auditExitCode,
  parseAuditArgs,
  parseCheckpoint,
  readCheckpoint,
  writeCheckpoint,
} from '../scripts/audit-teacher-task-display-snapshots'

test('teacher task display snapshot audit validates pagination and resume arguments', () => {
  assert.deepEqual(parseAuditArgs(['--cursor', '12', '--batch-size', '1000', '--checkpoint-file', '/tmp/checkpoint', '--resume']), {
    cursor: 12, batchSize: 1000, checkpointFile: '/tmp/checkpoint', resume: true,
  })
  for (const args of [ ['--batch-size', '0'], ['--batch-size', '1001'], ['--resume'], ['--cursor'], ['--unexpected', 'x'] ]) {
    assert.throws(() => parseAuditArgs(args), (error: any) => error.exitCode === 2)
  }
  assert.throws(() => parseCheckpoint({ schemaVersion: 1, scriptVersion: 1, lastPublicationId: -1, counts: {} }), (error: any) => error.exitCode === 2)
  assert.equal(auditExitCode({ present: 1, missing: 1, unprovable: 0, invalid: 0 }), 0)
  assert.equal(auditExitCode({ present: 1, missing: 1, unprovable: 1, invalid: 0 }), 4)
})

test('teacher task display snapshot audit reports a bounded page and resumes atomically', async () => {
  const query: any[] = []
  const prisma = { teacherTaskPublication: { findMany: async (input: unknown) => {
    query.push(input)
    return [
      { id: 8, publisherDisplayNameSnapshot: '王老师' },
      { id: 9, publisherDisplayNameSnapshot: null },
      { id: 10, publisherDisplayNameSnapshot: '  ' },
    ]
  } } }
  const first = await auditTeacherTaskDisplaySnapshots(prisma as any, { cursor: 7, batchSize: 3 })
  assert.deepEqual(first, { summary: { present: 1, missing: 1, unprovable: 0, invalid: 1 }, nextCursor: 10, lastPublicationId: 10 })
  assert.deepEqual(query[0], {
    where: { id: { gt: 7 } }, orderBy: { id: 'asc' }, take: 3,
    select: { id: true, publisherDisplayNameSnapshot: true },
  })
  const directory = await mkdtemp(join(tmpdir(), 'issue43-audit-'))
  const checkpointFile = join(directory, 'checkpoint.json')
  await writeCheckpoint(checkpointFile, { schemaVersion: 1, scriptVersion: 1, lastPublicationId: 10, counts: first.summary })
  assert.deepEqual(await readCheckpoint(checkpointFile), { schemaVersion: 1, scriptVersion: 1, lastPublicationId: 10, counts: first.summary })
  assert.equal((await stat(checkpointFile)).mode & 0o777, 0o600)
})
