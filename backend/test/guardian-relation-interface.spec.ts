import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { InMemoryLearningAccessRelations } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'
import {
  LearningRelationChangeError,
} from '../src/learning-core/access/public/v1'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('a guardian binding request remains unauthorized until the learner confirms it', async () => {
  const relations = new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'parent:12', roles: ['parent'], active: true },
      { actorRef: 'student:8', roles: ['student'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', active: true }],
  })
  const access = new LearningAccessHandler(
    relations,
    new InMemoryLearningAccessAudit(),
    relations,
  )

  const change = await access.changeRelation({
    action: 'request_guardian_binding',
    actor: { actorId: 'parent:12', role: 'parent' },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    relationshipLabel: 'mother',
    context: {
      requestId: 'request:binding-request',
      idempotencyKey: 'binding-request:12:8:1',
      correlationId: 'correlation:binding-lifecycle',
      occurredAt: '2026-08-24T12:00:00.000Z',
    },
  })

  assert.deepEqual(change, {
    relationRef: 'guardian-relation:1',
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    relationshipLabel: 'mother',
    status: 'pending',
    stateVersion: 1,
    correlationId: 'correlation:binding-lifecycle',
    changedAt: '2026-08-24T12:00:00.000Z',
    auditRef: 'guardian-relation-event:1',
    replayed: false,
  })

  const decision = await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:pending-authorization',
      correlationId: 'correlation:binding-lifecycle',
      occurredAt: '2026-08-24T12:01:00.000Z',
    },
  })

  assert.equal(decision.decision, 'deny')

  const confirmed = await access.changeRelation({
    action: 'confirm_guardian_binding',
    actor: { actorId: 'student:8', role: 'student' },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:binding-confirm',
      idempotencyKey: 'binding-confirm:12:8:1',
      correlationId: 'correlation:binding-lifecycle',
      occurredAt: '2026-08-24T12:02:00.000Z',
    },
  })

  assert.equal(confirmed.status, 'active')
  assert.equal(confirmed.stateVersion, 2)
  assert.equal(confirmed.auditRef, 'guardian-relation-event:2')

  const allowed = await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:active-authorization',
      correlationId: 'correlation:binding-lifecycle',
      occurredAt: '2026-08-24T12:03:00.000Z',
    },
  })

  assert.equal(allowed.decision, 'allow')
  if (allowed.decision === 'allow') {
    assert.equal(allowed.projectionScope, 'guardian_summary')
  }
})

test('a rejected or unbound guardian relation can be requested again without retaining access', async () => {
  const relations = new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'parent:12', roles: ['parent'], active: true },
      { actorRef: 'student:8', roles: ['student'], active: true },
      { actorRef: 'admin:1', roles: ['admin'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', active: true }],
  })
  const access = new LearningAccessHandler(
    relations,
    new InMemoryLearningAccessAudit(),
    relations,
  )
  const context = (suffix: string, minute: number) => ({
    requestId: `request:${suffix}`,
    idempotencyKey: `idempotency:${suffix}`,
    correlationId: 'correlation:relation-transitions',
    occurredAt: `2026-08-24T13:${String(minute).padStart(2, '0')}:00.000Z`,
  })

  await access.changeRelation({
    action: 'request_guardian_binding',
    actor: { actorId: 'parent:12', role: 'parent' },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    context: context('request-1', 0),
  })
  const rejected = await access.changeRelation({
    action: 'reject_guardian_binding',
    actor: { actorId: 'student:8', role: 'student' },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    context: context('reject', 1),
  })
  assert.equal(rejected.status, 'rejected')
  assert.equal(rejected.stateVersion, 2)

  const requestedAgain = await access.changeRelation({
    action: 'request_guardian_binding',
    actor: { actorId: 'parent:12', role: 'parent' },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    context: context('request-2', 2),
  })
  assert.equal(requestedAgain.status, 'pending')
  assert.equal(requestedAgain.stateVersion, 3)

  const confirmed = await access.changeRelation({
    action: 'confirm_guardian_binding',
    actor: { actorId: 'admin:1', role: 'admin' },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    context: context('admin-confirm', 3),
  })
  assert.equal(confirmed.status, 'active')
  assert.equal(confirmed.stateVersion, 4)

  const unbound = await access.changeRelation({
    action: 'unbind_guardian_binding',
    actor: { actorId: 'parent:12', role: 'parent' },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    context: context('unbind', 4),
  })
  assert.equal(unbound.status, 'unbound')
  assert.equal(unbound.stateVersion, 5)

  const decision = await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:after-unbind',
      correlationId: 'correlation:relation-transitions',
      occurredAt: '2026-08-24T13:05:00.000Z',
    },
  })
  assert.equal(decision.decision, 'deny')
})

test('relation changes replay the same idempotency key and reject conflicting reuse', async () => {
  const actors = [
    { actorRef: 'parent:12', roles: ['parent' as const], active: true },
    { actorRef: 'student:8', roles: ['student' as const], active: true },
  ]
  const relations = new InMemoryLearningAccessRelations({
    actors,
    learners: [{ learnerRef: 'student:8', active: true }],
  })
  const access = new LearningAccessHandler(
    relations,
    new InMemoryLearningAccessAudit(),
    relations,
  )
  const command = {
    action: 'request_guardian_binding' as const,
    actor: { actorId: 'parent:12', role: 'parent' as const },
    guardianRef: 'parent:12',
    learnerRef: 'student:8',
    relationshipLabel: 'father' as const,
    context: {
      requestId: 'request:idempotent-relation',
      idempotencyKey: 'idempotency:relation:12:8',
      correlationId: 'correlation:idempotent-relation',
      occurredAt: '2026-08-24T14:00:00.000Z',
    },
  }

  const first = await access.changeRelation(command)
  const replay = await access.changeRelation({
    ...command,
    context: { ...command.context, requestId: 'request:idempotent-retry' },
  })
  assert.equal(replay.replayed, true)
  assert.equal(replay.relationRef, first.relationRef)
  assert.equal(replay.auditRef, first.auditRef)
  assert.equal(replay.stateVersion, 1)
  assert.equal(replay.correlationId, 'correlation:idempotent-relation')

  actors[0].active = false
  const replayAfterDisable = await access.changeRelation(command)
  assert.equal(replayAfterDisable.auditRef, first.auditRef)
  assert.equal(replayAfterDisable.replayed, true)

  await assert.rejects(
    access.changeRelation({ ...command, relationshipLabel: 'mother' }),
    (error: unknown) => {
      assert.ok(error instanceof LearningRelationChangeError)
      assert.equal(error.code, 'idempotency_conflict')
      return true
    },
  )
})

test('relation changes expose stable forbidden and invalid-state errors', async () => {
  const relations = new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'parent:12', roles: ['student'], active: true },
      { actorRef: 'student:8', roles: ['student'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', active: true }],
  })
  const access = new LearningAccessHandler(
    relations,
    new InMemoryLearningAccessAudit(),
    relations,
  )

  const validRelations = new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'parent:12', roles: ['parent'], active: true },
      { actorRef: 'student:8', roles: ['student'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', active: true }],
  })
  const validAccess = new LearningAccessHandler(
    validRelations,
    new InMemoryLearningAccessAudit(),
    validRelations,
  )
  await assert.rejects(
    access.changeRelation({
      action: 'request_guardian_binding',
      actor: { actorId: 'parent:12', role: 'parent' },
      guardianRef: 'parent:12',
      learnerRef: 'student:8',
      context: {
        requestId: 'request:spoofed-parent',
        idempotencyKey: 'idempotency:spoofed-parent',
        correlationId: 'correlation:stable-errors',
        occurredAt: '2026-08-24T14:10:00.000Z',
      },
    }),
    (error: unknown) => {
      assert.ok(error instanceof LearningRelationChangeError)
      assert.equal(error.code, 'forbidden')
      return true
    },
  )

  await assert.rejects(
    validAccess.changeRelation({
      action: 'confirm_guardian_binding',
      actor: { actorId: 'student:8', role: 'student' },
      guardianRef: 'parent:12',
      learnerRef: 'student:8',
      context: {
        requestId: 'request:no-pending-relation',
        idempotencyKey: 'idempotency:no-pending-relation',
        correlationId: 'correlation:stable-errors',
        occurredAt: '2026-08-24T14:11:00.000Z',
      },
    }),
    (error: unknown) => {
      assert.ok(error instanceof LearningRelationChangeError)
      assert.equal(error.code, 'invalid_state')
      return true
    },
  )
})

test('invalid relationship labels are rejected before a relation adapter is called', async () => {
  let adapterCalls = 0
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations(),
    new InMemoryLearningAccessAudit(),
    {
      change: async () => {
        adapterCalls += 1
        throw new Error('must not be called')
      },
      unbindManaged: async () => {
        adapterCalls += 1
        throw new Error('must not be called')
      },
    },
  )

  await assert.rejects(
    access.changeRelation({
      action: 'request_guardian_binding',
      actor: { actorId: 'parent:12', role: 'parent' },
      guardianRef: 'parent:12',
      learnerRef: 'student:8',
      relationshipLabel: 'owner' as any,
      context: {
        requestId: 'request:invalid-label',
        idempotencyKey: 'idempotency:invalid-label',
        correlationId: 'correlation:invalid-label',
        occurredAt: '2026-08-24T14:12:00.000Z',
      },
    }),
    (error: unknown) => (
      error instanceof LearningCoreError
      && error.code === 'invalid_command'
    ),
  )
  assert.equal(adapterCalls, 0)
})

test('management lists only active owned relations and managed unbind is replay-safe', async () => {
  const relations = new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'parent:12', roles: ['parent'], active: true },
      { actorRef: 'student:8', roles: ['student'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', displayName: '小林', active: true }],
    guardianBindings: [{ guardianRef: 'parent:12', learnerRef: 'student:8' }],
  })
  const audit = new InMemoryLearningAccessAudit()
  const access = new LearningAccessHandler(relations, audit, relations)
  const context = { requestId: 'request:management', correlationId: 'correlation:management', occurredAt: '2026-08-28T00:00:00.000Z' }
  assert.deepEqual(await access.listGuardianRelationManagement({ actor: { actorId: 'parent:12', role: 'parent' }, context }), {
    mode: 'guardian_binding', relations: [{ relationRef: 'guardian-relation:1', displayName: '小林' }], auditRef: 'learning-access-audit:1',
  })
  const first = await access.unbindGuardianRelation({ actor: { actorId: 'parent:12', role: 'parent' }, relationRef: 'guardian-relation:1', context: { ...context, idempotencyKey: 'unbind:1' } })
  assert.equal(first.outcome, 'unbound')
  const replay = await access.unbindGuardianRelation({ actor: { actorId: 'parent:12', role: 'parent' }, relationRef: 'guardian-relation:1', context: { ...context, idempotencyKey: 'unbind:1' } })
  assert.deepEqual(replay, { ...first, replayed: true })
  const revoked = await access.unbindGuardianRelation({ actor: { actorId: 'parent:12', role: 'parent' }, relationRef: 'guardian-relation:1', context: { ...context, idempotencyKey: 'unbind:2' } })
  assert.equal(revoked.outcome, 'access_revoked')
})
