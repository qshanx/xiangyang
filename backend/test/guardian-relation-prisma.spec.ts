import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { PrismaGuardianRelationChanges } from '../src/learning-core/access/adapters/prisma/prisma-guardian-relation-changes'
import { PrismaLearningAccessRelations } from '../src/learning-core/access/adapters/prisma/prisma-learning-access-relations'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'

function createRelationStore() {
  let relationState: any = null
  let activeProjection = false
  const events: any[] = []
  const audits: any[] = []
  const users = [
    { id: 12, status: 1, roles: [{ role: { name: 'parent' } }] },
    { id: 8, status: 1, roles: [{ role: { name: 'student' } }] },
  ]
  const store: any = {
    $transaction: async (work: (tx: any) => Promise<unknown>) => work(store),
    user: { findMany: async () => users },
    guardianRelationEvent: {
      findUnique: async ({ where }: any) => events.find(event => (
        event.actorRef === where.actorRef_idempotencyKey.actorRef
        && event.idempotencyKey === where.actorRef_idempotencyKey.idempotencyKey
      )) ?? null,
      create: async ({ data }: any) => {
        const event = { id: events.length + 1, ...data }
        events.push(event)
        return event
      },
    },
    guardianRelationState: {
      findUnique: async () => relationState,
      create: async ({ data }: any) => {
        relationState = { id: 31, ...data }
        return relationState
      },
      updateMany: async ({ where, data }: any) => {
        if (
          !relationState
          || relationState.id !== where.id
          || relationState.status !== where.status
          || relationState.version !== where.version
        ) return { count: 0 }
        relationState = {
          ...relationState,
          ...data,
          version: relationState.version + data.version.increment,
        }
        return { count: 1 }
      },
    },
    parentChild: {
      findUnique: async () => activeProjection ? { id: 91 } : null,
      upsert: async () => {
        activeProjection = true
        return { id: 91 }
      },
      deleteMany: async () => {
        const count = activeProjection ? 1 : 0
        activeProjection = false
        return { count }
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        const audit = { id: audits.length + 1, ...data }
        audits.push(audit)
        return audit
      },
    },
    classTeacher: { findMany: async () => [] },
  }
  return { store, events, audits, users }
}

test('the Prisma-backed relation lifecycle publishes only confirmed bindings to authorization', async () => {
  const { store, events } = createRelationStore()
  const changes = new PrismaGuardianRelationChanges(store)
  const access = new LearningAccessHandler(
    new PrismaLearningAccessRelations(store),
    new InMemoryLearningAccessAudit(),
    changes,
  )
  const context = (suffix: string, minute: number) => ({
    requestId: `request:prisma-${suffix}`,
    idempotencyKey: `idempotency:prisma-${suffix}`,
    correlationId: 'correlation:prisma-relation',
    occurredAt: `2026-08-24T15:${String(minute).padStart(2, '0')}:00.000Z`,
  })

  const pending = await access.changeRelation({
    action: 'request_guardian_binding',
    actor: { actorId: 'parent:12', role: 'parent' },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    relationshipLabel: 'guardian',
    context: context('request', 0),
  })
  assert.equal(pending.status, 'pending')
  assert.equal(pending.relationRef, 'guardian-relation:31')
  assert.equal(pending.correlationId, 'correlation:prisma-relation')
  assert.equal((await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:prisma-pending-read',
      correlationId: 'correlation:prisma-relation',
      occurredAt: '2026-08-24T15:01:00.000Z',
    },
  })).decision, 'deny')

  const active = await access.changeRelation({
    action: 'confirm_guardian_binding',
    actor: { actorId: 'student:8', role: 'student' },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    context: context('confirm', 2),
  })
  assert.equal(active.status, 'active')
  assert.equal((await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:prisma-active-read',
      correlationId: 'correlation:prisma-relation',
      occurredAt: '2026-08-24T15:03:00.000Z',
    },
  })).decision, 'allow')

  const unbound = await access.changeRelation({
    action: 'unbind_guardian_binding',
    actor: { actorId: 'student:8', role: 'student' },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    context: context('unbind', 4),
  })
  assert.equal(unbound.status, 'unbound')
  assert.equal((await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:prisma-unbound-read',
      correlationId: 'correlation:prisma-relation',
      occurredAt: '2026-08-24T15:05:00.000Z',
    },
  })).decision, 'deny')
  assert.deepEqual(events.map(event => event.toStatus), ['pending', 'active', 'unbound'])
})

test('the Prisma-backed relation lifecycle replays one durable event', async () => {
  const { store, events, users } = createRelationStore()
  const changes = new PrismaGuardianRelationChanges(store)
  const command = {
    action: 'request_guardian_binding' as const,
    actor: { actorId: 'parent:12', role: 'parent' as const },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:durable-idempotency',
      idempotencyKey: 'idempotency:durable-idempotency',
      correlationId: 'correlation:durable-idempotency',
      occurredAt: '2026-08-24T15:10:00.000Z',
    },
  }

  const first = await changes.change(command)
  users[0].status = 0
  const replay = await changes.change({
    ...command,
    context: { ...command.context, requestId: 'request:durable-retry' },
  })

  assert.equal(events.length, 1)
  assert.equal(replay.replayed, true)
  assert.equal(replay.auditRef, first.auditRef)
  assert.equal(replay.relationRef, first.relationRef)
})

test('the Prisma-backed relation lifecycle audits rejected state transitions', async () => {
  const { store, audits } = createRelationStore()
  const changes = new PrismaGuardianRelationChanges(store)

  await assert.rejects(
    changes.change({
      action: 'confirm_guardian_binding',
      actor: { actorId: 'student:8', role: 'student' },
      guardianRef: 'parent:12',
      learnerRef: 'student:8',
      context: {
        requestId: 'request:rejected-confirm',
        idempotencyKey: 'idempotency:rejected-confirm',
        correlationId: 'correlation:rejected-confirm',
        occurredAt: '2026-08-24T15:11:00.000Z',
      },
    }),
    (error: unknown) => (
      error instanceof Error
      && 'code' in error
      && error.code === 'invalid_state'
    ),
  )

  assert.equal(audits.length, 1)
  assert.equal(audits[0].auditType, 'guardian_relation')
  assert.equal(audits[0].afterValue.result, 'rejected')
  assert.equal(audits[0].afterValue.errorCode, 'invalid_state')
})

test('the migration backfills active bindings without treating pending requests as active', () => {
  const migration = readFileSync(
    'prisma/migrations/20260824120000_add_guardian_relation_lifecycle/migration.sql',
    'utf8',
  )

  assert.match(migration, /CREATE TABLE "guardian_relation_states"/)
  assert.match(migration, /CREATE TABLE "guardian_relation_events"/)
  assert.match(migration, /FROM "parent_children"/)
  assert.match(migration, /'active'/)
  assert.match(migration, /ON CONFLICT \("parent_id", "child_id"\) DO NOTHING/)
  assert.match(migration, /UNIQUE INDEX "guardian_relation_events_actor_ref_idempotency_key_key"/)
  assert.match(migration, /ELSE 'other'/)
  assert.match(migration, /guardian_relation_states_relationship_label_check/)
  assert.match(migration, /guardian_relation_events_relationship_label_check/)
  assert.doesNotMatch(migration, /ALTER TABLE "parent_children" ADD COLUMN "status"/)
})
