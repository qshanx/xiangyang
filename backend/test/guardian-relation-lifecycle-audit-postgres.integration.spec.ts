import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { PrismaClient } from '@prisma/client'

const databaseUrl = process.env.ISSUE55A_DATABASE_URL

test('lifecycle audit is read-only, accepts a migration baseline and rejects a broken event chain', { skip: !databaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const marker = `issue55a-audit-${Date.now()}`
  let parentId: number | undefined
  let childId: number | undefined
  let relationId: number | undefined
  let eventId: number | undefined
  const counts = () => Promise.all([
    prisma.guardianRelationState.count(), prisma.guardianRelationEvent.count(), prisma.parentChild.count(), prisma.auditLog.count(),
  ])
  try {
    const parent = await prisma.user.create({ data: { username: `${marker}-parent`, password: 'fixture', name: marker, status: 1 } })
    const child = await prisma.user.create({ data: { username: `${marker}-child`, password: 'fixture', name: marker, status: 1 } })
    parentId = parent.id; childId = child.id
    const now = new Date('2026-08-28T00:00:00.000Z')
    const relation = await prisma.guardianRelationState.create({ data: { parentId, childId, relationshipLabel: 'mother', status: 'active', version: 1, requestedAt: now, confirmedAt: now } })
    relationId = relation.id
    await prisma.parentChild.create({ data: { parentId, childId, relation: 'mother' } })
    const event = await prisma.guardianRelationEvent.create({ data: { relationStateId: relationId, parentId, childId, actorRef: 'system:migration', action: 'migrate_guardian_binding', fromStatus: null, toStatus: 'active', relationshipLabel: 'mother', stateVersion: 1, idempotencyKey: `${marker}:event`, inputHash: '0'.repeat(64), requestId: marker, correlationId: marker, changedAt: now } })
    eventId = event.id
    const before = await counts()
    const pass = spawnSync(process.execPath, ['--require', 'ts-node/register', 'scripts/audit-guardian-relation-lifecycle.ts'], { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: 'utf8' })
    assert.equal(pass.status, 0, pass.stderr)
    assert.deepEqual(await counts(), before)
    await prisma.guardianRelationEvent.update({ where: { id: eventId }, data: { fromStatus: 'pending' } })
    const brokenBefore = await counts()
    const failed = spawnSync(process.execPath, ['--require', 'ts-node/register', 'scripts/audit-guardian-relation-lifecycle.ts'], { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: 'utf8' })
    assert.equal(failed.status, 1)
    assert.match(failed.stdout, /event_transition_drift/)
    assert.deepEqual(await counts(), brokenBefore)
  } finally {
    if (eventId) await prisma.guardianRelationEvent.deleteMany({ where: { id: eventId } })
    if (parentId && childId) await prisma.parentChild.deleteMany({ where: { parentId, childId } })
    if (relationId) await prisma.guardianRelationState.deleteMany({ where: { id: relationId } })
    if (parentId) await prisma.user.deleteMany({ where: { id: parentId } })
    if (childId) await prisma.user.deleteMany({ where: { id: childId } })
    await prisma.$disconnect()
  }
})
