import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { PrismaLearningPlanStore } from '../src/learning-core/plan/adapters/prisma/prisma-learning-plan-store'
import { LearningPlanHandler } from '../src/learning-core/plan/implementation/learning-plan-handler'
import { GuardianFamilyAgreementCursorCodec } from '../src/learning-core/plan/implementation/guardian-family-agreement-cursor'
import { LearningCoreError, type LearningAccess } from '../src/learning-core/public/v1'

const testDatabaseUrl = validatedTestDatabaseUrl()
const parentId = 650000 + (process.pid % 10000)
const learnerId = parentId + 1
const secret = 'issue65 shared cursor signing secret for dedicated integration database'

function validatedTestDatabaseUrl(): string | undefined {
  const value = process.env.TEST_DATABASE_URL
  if (!value) return undefined
  const parsed = new URL(value)
  if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1' || parsed.pathname !== '/issue65') {
    throw new Error('TEST_DATABASE_URL must name the dedicated local issue65 PostgreSQL database')
  }
  return value
}

function context() { return { requestId: 'issue65-pg', correlationId: 'issue65-pg', occurredAt: new Date().toISOString() } }

test('opt-in PostgreSQL integration fixes cross-instance pages, TTL cleanup, cursor binding and database constraints', { skip: !testDatabaseUrl }, async () => {
  const prismaA = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const prismaB = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  let allowed = true
  const access: LearningAccess = {
    async authorize(query) {
      return allowed
        ? { decision: 'allow', reason: 'guardian_binding', accessMode: 'guardian_binding', capability: query.capability, parentRef: query.actor.actorId, learnerRef: query.learnerRef, projectionScope: 'guardian_summary', auditRef: 'audit:1' }
        : { decision: 'deny', reason: 'not_authorized', capability: query.capability, learnerRef: query.learnerRef, auditRef: 'audit:2' }
    },
    async listBoundLearners() { return { learners: [], auditRef: 'audit:1' } },
    async listAuthorizedLearners() { return { learners: [], auditRef: 'audit:1' } },
    async changeRelation() { throw new Error('not used') },
    async listAuthorizedClasses() { throw new Error('not used') },
    async listGuardianRelationManagement() { throw new Error('not used') },
    async unbindGuardianRelation() { throw new Error('not used') },
  }
  const codec = new GuardianFamilyAgreementCursorCodec(secret)
  try {
    // 专用数据库可预先清理遗留到期行，确保随后由 Handler 创建的 fresh snapshot 不会被 janitor 删除。
    await new PrismaLearningPlanStore(prismaA as any).deleteExpiredGuardianFamilyAgreementSnapshots()
    await prismaA.guardianFamilyAgreementPageSnapshot.deleteMany({ where: { parentId, learnerId } })
    await prismaA.familyAgreement.deleteMany({ where: { parentId, learnerId } })
    for (let index = 1; index <= 21; index += 1) {
      await prismaA.familyAgreement.create({ data: {
        parentId, learnerId, candidateKey: `issue65-candidate-${index}`,
        candidateSnapshot: { sourceType: 'unmastered_reinforcement', title: `巩固练习 ${index}`, description: 'never snapshot', action: { private: true } },
        proposedFor: new Date('2026-08-29T08:00:00.000Z'), proposedAt: new Date(`2026-08-28T${String(index % 10).padStart(2, '0')}:00:00.000Z`),
        idempotencyKey: `issue65-${process.pid}-${index}`, commandFingerprint: `${index}`.padStart(64, '0'),
      } })
    }
    const handlerA = new LearningPlanHandler(new PrismaLearningPlanStore(prismaA as any), [], undefined, access, codec)
    const handlerB = new LearningPlanHandler(new PrismaLearningPlanStore(prismaB as any), [], undefined, access, codec)
    const query = { view: 'guardian_family_agreements' as const, actor: { actorId: `parent:${parentId}`, role: 'parent' as const }, learnerRef: `student:${learnerId}`, context: context() }
    const first = await handlerA.read(query)
    assert.equal(first.items.length, 20)
    assert.ok(first.nextCursor)
    assert.equal(await new PrismaLearningPlanStore(prismaB as any).deleteExpiredGuardianFamilyAgreementSnapshots(), 0)
    const sameEffectiveStatusAt = first.items.filter(item => item.effectiveStatusAt === first.items[0]!.effectiveStatusAt)
    assert.ok(sameEffectiveStatusAt.length >= 2)
    assert.deepEqual(
      sameEffectiveStatusAt.map(item => Number(item.agreementRef.slice('family-agreement:'.length))),
      [...sameEffectiveStatusAt]
        .map(item => Number(item.agreementRef.slice('family-agreement:'.length)))
        .sort((left, right) => right - left),
    )
    const decoded = codec.open(first.nextCursor!)
    const snapshot = await prismaA.guardianFamilyAgreementPageSnapshot.findUniqueOrThrow({ where: { snapshotRef: decoded.snapshotRef }, include: { items: true } })
    assert.equal(snapshot.items.length, 21)
    assert.equal(JSON.stringify(snapshot.items).includes('never snapshot'), false)
    assert.equal(JSON.stringify(snapshot.items).includes('issue65-candidate'), false)
    await assert.rejects(() => prismaA.$executeRawUnsafe(
      'INSERT INTO guardian_family_agreement_page_snapshot_items (snapshot_ref, ordinal, agreement_ref, safe_title, candidate_type, status, proposed_at, proposed_for, effective_status_at, is_rescheduled) VALUES ($1::uuid, 0, $2, $3, $4, $5, NOW(), NOW(), NOW(), false)',
      snapshot.snapshotRef, 'family-agreement:999999', 'safe', 'course_next_lesson', 'proposed',
    ))
    await assert.rejects(() => prismaA.$executeRawUnsafe(
      'INSERT INTO guardian_family_agreement_page_snapshot_items (snapshot_ref, ordinal, agreement_ref, safe_title, candidate_type, status, proposed_at, proposed_for, effective_status_at, is_rescheduled) VALUES ($1::uuid, 99, $2, $3, $4, $5, NOW(), NOW(), NOW(), false)',
      snapshot.snapshotRef, snapshot.items[0]!.agreementRef, 'safe', 'course_next_lesson', 'proposed',
    ))
    await assert.rejects(() => prismaA.$executeRawUnsafe(
      'INSERT INTO guardian_family_agreement_page_snapshot_items (snapshot_ref, ordinal, agreement_ref, safe_title, candidate_type, status, proposed_at, proposed_for, effective_status_at, is_rescheduled) VALUES ($1::uuid, 0, $2, $3, $4, $5, NOW(), NOW(), NOW(), false)',
      '33333333-3333-4333-8333-333333333333', 'family-agreement:999998', 'safe', 'course_next_lesson', 'proposed',
    ))
    // 在首、续页间修改权威事实，另一实例续页仍只读已提交 snapshot。
    await prismaA.familyAgreement.updateMany({ where: { parentId, learnerId }, data: { candidateSnapshot: { sourceType: 'unmastered_reinforcement', title: 'changed source' } } })
    const second = await handlerB.read({ ...query, cursor: first.nextCursor! })
    assert.equal(second.items.length, 1)
    assert.equal(second.asOf, first.asOf)
    assert.notEqual(second.items[0]?.candidate.safeTitle, 'changed source')

    await assert.rejects(
      handlerB.read({ ...query, actor: { actorId: `parent:${parentId + 9}`, role: 'parent' }, cursor: first.nextCursor! }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
    )
    allowed = false
    await assert.rejects(
      handlerB.read({ ...query, cursor: first.nextCursor! }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
    )
    allowed = true
    await assert.rejects(
      handlerB.read({ ...query, cursor: codec.seal('11111111-1111-4111-8111-111111111111', 0) }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
    )
    await assert.rejects(
      handlerB.read({ ...query, cursor: 'forged.cursor' }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
    )

    const futureSnapshotRef = '44444444-4444-4444-8444-444444444444'
    const expiredSnapshotRef = '55555555-5555-4555-8555-555555555555'
    await prismaA.$executeRawUnsafe(
      `INSERT INTO guardian_family_agreement_page_snapshots
        (snapshot_ref, parent_id, learner_id, as_of, timezone, schema_version, item_count, created_at, expires_at)
       VALUES ($1::uuid, $2, $3, (transaction_timestamp() AT TIME ZONE 'UTC'), 'Asia/Shanghai', 1, 0,
               (transaction_timestamp() AT TIME ZONE 'UTC'), (transaction_timestamp() AT TIME ZONE 'UTC') + INTERVAL '10 minutes')`,
      futureSnapshotRef, parentId, learnerId,
    )
    await prismaA.$executeRawUnsafe(
      `INSERT INTO guardian_family_agreement_page_snapshots
        (snapshot_ref, parent_id, learner_id, as_of, timezone, schema_version, item_count, created_at, expires_at)
       VALUES ($1::uuid, $2, $3, (transaction_timestamp() AT TIME ZONE 'UTC'), 'Asia/Shanghai', 1, 1,
               (transaction_timestamp() AT TIME ZONE 'UTC') - INTERVAL '2 minutes',
               (transaction_timestamp() AT TIME ZONE 'UTC') - INTERVAL '1 minute')`,
      expiredSnapshotRef, parentId, learnerId,
    )
    await prismaA.$executeRawUnsafe(
      `INSERT INTO guardian_family_agreement_page_snapshot_items
       (snapshot_ref, ordinal, agreement_ref, safe_title, candidate_type, status, proposed_at, proposed_for, effective_status_at, is_rescheduled)
       VALUES ($1::uuid, 0, 'family-agreement:999999', 'safe', 'course_next_lesson', 'proposed',
               (transaction_timestamp() AT TIME ZONE 'UTC'), (transaction_timestamp() AT TIME ZONE 'UTC'),
               (transaction_timestamp() AT TIME ZONE 'UTC'), false)`,
      expiredSnapshotRef,
    )
    assert.ok((await new PrismaLearningPlanStore(prismaB as any).deleteExpiredGuardianFamilyAgreementSnapshots()) >= 1)
    assert.ok(await prismaB.guardianFamilyAgreementPageSnapshot.findUnique({ where: { snapshotRef: futureSnapshotRef } }))
    assert.equal(await prismaB.guardianFamilyAgreementPageSnapshot.findUnique({ where: { snapshotRef: expiredSnapshotRef } }), null)
    assert.equal(await prismaB.guardianFamilyAgreementPageSnapshotItem.count({ where: { snapshotRef: expiredSnapshotRef } }), 0)
    await prismaA.$executeRawUnsafe(
      'UPDATE guardian_family_agreement_page_snapshots SET expires_at = created_at + INTERVAL \'1 millisecond\' WHERE snapshot_ref = $1::uuid',
      snapshot.snapshotRef,
    )
    await assert.rejects(
      handlerB.read({ ...query, cursor: first.nextCursor! }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
    )

    await assert.rejects(() => prismaA.$executeRawUnsafe(
      'INSERT INTO guardian_family_agreement_page_snapshots (snapshot_ref, parent_id, learner_id, as_of, timezone, schema_version, item_count, created_at, expires_at) VALUES ($1::uuid, $2, $3, NOW(), $4, 1, 0, NOW(), NOW())',
      '22222222-2222-4222-8222-222222222222', parentId, learnerId, 'Asia/Shanghai',
    ))
    await assert.rejects(() => prismaA.$executeRawUnsafe(
      'INSERT INTO guardian_family_agreement_page_snapshot_items (snapshot_ref, ordinal, agreement_ref, safe_title, candidate_type, status, proposed_at, proposed_for, effective_status_at, is_rescheduled) VALUES ($1::uuid, -1, $2, $3, $4, $5, NOW(), NOW(), NOW(), false)',
      snapshot.snapshotRef, 'family-agreement:negative-ordinal', 'safe', 'course_next_lesson', 'proposed',
    ))
  } finally {
    await prismaA.guardianFamilyAgreementPageSnapshot.deleteMany({ where: { parentId, learnerId } })
    await prismaA.familyAgreement.deleteMany({ where: { parentId, learnerId } })
    await prismaA.$disconnect()
    await prismaB.$disconnect()
  }
})
