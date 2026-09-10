import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaLearningPlanStore } from '../src/learning-core/plan/adapters/prisma/prisma-learning-plan-store'

test('Prisma guardian agreement snapshot uses RepeatableRead and persists only DTO whitelist fields', async () => {
  let transactionOptions: unknown
  let agreementQuery: any
  let create: any
  const snapshot = {
    snapshotRef: '11111111-1111-4111-8111-111111111111', parentId: 3, learnerId: 8,
    asOf: new Date('2026-08-28T08:00:00.000Z'), timezone: 'Asia/Shanghai', schemaVersion: 1,
    expiresAt: new Date('2026-08-28T08:15:00.000Z'), itemCount: 1,
  }
  const prisma: any = {
    async $transaction(work: any, options: unknown) { transactionOptions = options; return work(prisma) },
    async $queryRawUnsafe() { return [{ now: new Date('2026-08-28T08:00:00.000Z') }] },
    async $executeRawUnsafe(query: string) {
      assert.match(query, /DELETE FROM "guardian_family_agreement_page_snapshots"/)
      assert.match(query, /transaction_timestamp\(\) AT TIME ZONE 'UTC'/)
      return 1
    },
    familyAgreement: {
      async findMany(args: any) {
        agreementQuery = args
        return [{
          id: 7, parentId: 3, learnerId: 8, candidateKey: 'secret-candidate',
          candidateSnapshot: { sourceType: 'unmastered_reinforcement', title: '分数乘法巩固练习', description: '不得保存', action: { kind: 'commit_plan_item', target: { kind: 'reinforcement_practice', lessonRef: 'lesson:41', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:5' } } },
          proposedFor: new Date('2026-08-28T11:00:00.000Z'), confirmedFor: null,
          status: 'proposed', stateVersion: 1, commandFingerprint: 'a'.repeat(64),
          proposedAt: new Date('2026-08-28T07:00:00.000Z'), statusChangedAt: null, confirmedAt: null, materializedTaskId: null,
        }]
      },
    },
    guardianFamilyAgreementPageSnapshot: {
      async create(args: any) { create = args; return snapshot },
      async findUnique() { return snapshot },
      async deleteMany() { return { count: 1 } },
    },
    guardianFamilyAgreementPageSnapshotItem: { async findMany() { return [] } },
  }
  const store = new PrismaLearningPlanStore(prisma)
  const result = await store.createGuardianFamilyAgreementSnapshot({
    parentRef: 'parent:3', learnerRef: 'student:8', timezone: 'Asia/Shanghai', schemaVersion: 1, ttlMs: 15 * 60 * 1000,
    project: agreements => agreements.map(agreement => ({
      agreementRef: agreement.agreementRef,
      candidate: { safeTitle: agreement.snapshot.title, type: agreement.snapshot.sourceType },
      status: agreement.status, proposedAt: agreement.proposedAt, proposedFor: agreement.proposedFor,
      statusChangedAt: null, effectiveStatusAt: agreement.proposedAt, isRescheduled: false,
    })),
  })
  assert.deepEqual(transactionOptions, { isolationLevel: 'RepeatableRead' })
  assert.deepEqual(agreementQuery.where, { parentId: 3, learnerId: 8 })
  assert.equal(agreementQuery.select.parentId, true)
  assert.equal(agreementQuery.select.learnerId, true)
  const item = create.data.items.create[0]
  assert.deepEqual(Object.keys(item).sort(), [
    'agreementRef', 'candidateType', 'confirmedAt', 'confirmedFor', 'effectiveStatusAt', 'isRescheduled', 'ordinal', 'proposedAt', 'proposedFor', 'safeTitle', 'status', 'statusChangedAt',
  ])
  assert.equal(JSON.stringify(item).includes('secret-candidate'), false)
  assert.equal(JSON.stringify(item).includes('不得保存'), false)
  assert.equal(result.snapshotRef, snapshot.snapshotRef)
  await assert.rejects(store.readGuardianFamilyAgreementSnapshotPage({ snapshotRef: result.snapshotRef, position: 0, take: 20 }))
  assert.equal(await store.deleteExpiredGuardianFamilyAgreementSnapshots(), 1)
})
