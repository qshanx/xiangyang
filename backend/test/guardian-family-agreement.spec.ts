import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { InMemoryLearningPlanStore } from '../src/learning-core/plan/adapters/in-memory/in-memory-learning-plan'
import { LearningPlanHandler } from '../src/learning-core/plan/implementation/learning-plan-handler'
import { GuardianFamilyAgreementCursorCodec } from '../src/learning-core/plan/implementation/guardian-family-agreement-cursor'
import type { LearningAccess } from '../src/learning-core/public/v1'

const now = '2026-08-28T08:00:00.000Z'
const actor = { actorId: 'parent:3', role: 'parent' as const }
const context = { requestId: 'guardian-agreement-read', correlationId: 'guardian-agreement-read', occurredAt: now }

test('家长家庭约定查询先授权，只返回脱敏白名单与固定状态排序', async () => {
  const store = new InMemoryLearningPlanStore()
  await store.createOrReplayAgreement({
    parentRef: 'parent:3', learnerRef: 'student:8', candidateKey: 'private-candidate-key',
    snapshot: { sourceType: 'unmastered_reinforcement', title: '分数乘法巩固练习', description: '不得泄露', action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:12' } } },
    proposedFor: '2026-08-29T08:00:00.000Z', proposedAt: '2026-08-26T08:00:00.000Z',
    idempotencyKey: 'guardian-agreement-1', commandFingerprint: 'a'.repeat(64),
  })
  const accessCalls: string[] = []
  const access: LearningAccess = {
    async authorize(query) {
      accessCalls.push(query.capability)
      return { decision: 'allow', reason: 'guardian_binding', accessMode: 'guardian_binding', capability: query.capability, parentRef: query.actor.actorId, learnerRef: query.learnerRef, projectionScope: 'guardian_summary', auditRef: 'audit:1' }
    },
    async listBoundLearners() { return { learners: [], auditRef: 'audit:1' } },
    async listAuthorizedLearners() { return { learners: [], auditRef: 'audit:1' } },
    async listAuthorizedClasses() { return { classes: [], auditRef: 'audit:1' } },
    async listGuardianRelationManagement() { throw new Error('not used') },
    async unbindGuardianRelation() { throw new Error('not used') },
    async changeRelation() { throw new Error('not used') },
  }
  const plan = new LearningPlanHandler(
    store, [], undefined, access,
    new GuardianFamilyAgreementCursorCodec('a cursor secret shared by every application instance'),
  )

  const result = await plan.read({ view: 'guardian_family_agreements', actor, learnerRef: 'student:8', context })

  assert.deepEqual(accessCalls, ['family_agreement.read'])
  assert.equal(result.view, 'guardian_family_agreements')
  assert.equal(result.items.length, 1)
  assert.deepEqual(Object.keys(result.items[0]!).sort(), [
    'agreementRef', 'candidate', 'effectiveStatusAt', 'isRescheduled', 'proposedAt', 'proposedFor', 'status', 'statusChangedAt',
  ])
  assert.deepEqual(result.items[0]!.candidate, { safeTitle: '分数乘法巩固练习', type: 'unmastered_reinforcement' })
  assert.equal(JSON.stringify(result).includes('private-candidate-key'), false)
  assert.equal(JSON.stringify(result).includes('不得泄露'), false)
})

test('家长约定只采用授权返回的 canonical 亲子身份，shared_self 和不匹配结果分别通过/拒绝', async () => {
  const store = new InMemoryLearningPlanStore()
  await store.createOrReplayAgreement({ parentRef: 'parent:8', learnerRef: 'student:8', candidateKey: 'shared', snapshot: { sourceType: 'course_next_lesson', title: '本人课程', description: null, action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:12' } } }, proposedFor: now, proposedAt: now, idempotencyKey: 'shared', commandFingerprint: 'c'.repeat(64) })
  const access = (mismatch: boolean): LearningAccess => ({
    authorize: async query => ({ decision: 'allow', reason: 'shared_self', accessMode: 'shared_self', capability: query.capability, parentRef: mismatch ? 'parent:9' : 'parent:8', learnerRef: query.learnerRef, projectionScope: 'guardian_summary', auditRef: 'audit:shared' }),
    listBoundLearners: async () => ({ learners: [], auditRef: 'audit:shared' }), listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:shared' }), listAuthorizedClasses: async () => ({ classes: [], auditRef: 'audit:shared' }), listGuardianRelationManagement: async () => { throw new Error('not used') }, unbindGuardianRelation: async () => { throw new Error('not used') }, changeRelation: async () => { throw new Error('not used') },
  })
  const codec = new GuardianFamilyAgreementCursorCodec('a cursor secret shared by every application instance')
  const query = { view: 'guardian_family_agreements' as const, actor: { actorId: 'parent:8', role: 'parent' as const }, learnerRef: 'student:8', context }
  assert.equal((await new LearningPlanHandler(store, [], undefined, access(false), codec).read(query)).items.length, 1)
  await assert.rejects(new LearningPlanHandler(store, [], undefined, access(true), codec).read(query), (error: unknown) => (error as { code?: string }).code === 'not_found')
})

test('缺少签名密钥和携带 legacy v 的 cursor 都失败关闭', async () => {
  const store = new InMemoryLearningPlanStore()
  const access: LearningAccess = { authorize: async query => ({ decision: 'allow', reason: 'guardian_binding', accessMode: 'guardian_binding', capability: query.capability, parentRef: query.actor.actorId, learnerRef: query.learnerRef, projectionScope: 'guardian_summary', auditRef: 'audit:1' }), listBoundLearners: async () => ({ learners: [], auditRef: 'audit:1' }), listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:1' }), listAuthorizedClasses: async () => ({ classes: [], auditRef: 'audit:1' }), listGuardianRelationManagement: async () => { throw new Error('not used') }, unbindGuardianRelation: async () => { throw new Error('not used') }, changeRelation: async () => { throw new Error('not used') } }
  const query = { view: 'guardian_family_agreements' as const, actor, learnerRef: 'student:8', context }
  await assert.rejects(new LearningPlanHandler(store, [], undefined, access, new GuardianFamilyAgreementCursorCodec(undefined)).read(query), (error: unknown) => (error as { code?: string }).code === 'dependency_unavailable')
  const secret = 'a cursor secret shared by every application instance'
  const payload = Buffer.from(JSON.stringify({ v: 1, snapshotRef: '00000000-0000-4000-8000-000000000001', position: 0 })).toString('base64url')
  const legacy = `${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`
  await assert.rejects(new LearningPlanHandler(store, [], undefined, access, new GuardianFamilyAgreementCursorCodec(secret)).read({ ...query, cursor: legacy }), (error: unknown) => (error as { code?: string }).code === 'invalid_command')
})

test('终态保留窗口以 Asia/Shanghai 当前业务日含第 89 天、排除第 90 天', async () => {
  const store = new InMemoryLearningPlanStore()
  const create = (key: string) => store.createOrReplayAgreement({ parentRef: 'parent:3', learnerRef: 'student:8', candidateKey: key, snapshot: { sourceType: 'course_next_lesson', title: key, description: null, action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:12' } } }, proposedFor: now, proposedAt: now, idempotencyKey: key, commandFingerprint: key.padEnd(64, 'x') })
  const within = await create('within-89')
  const outside = await create('outside-90')
  const daysAgo = (days: number) => { const value = new Date(); value.setUTCDate(value.getUTCDate() - days); return value.toISOString() }
  await store.transitionAgreement({ agreementRef: within.agreement.agreementRef, toStatus: 'rejected', confirmedFor: null, confirmedAt: null, statusChangedAt: daysAgo(89) })
  await store.transitionAgreement({ agreementRef: outside.agreement.agreementRef, toStatus: 'rejected', confirmedFor: null, confirmedAt: null, statusChangedAt: daysAgo(90) })
  const access: LearningAccess = { authorize: async query => ({ decision: 'allow', reason: 'guardian_binding', accessMode: 'guardian_binding', capability: query.capability, parentRef: query.actor.actorId, learnerRef: query.learnerRef, projectionScope: 'guardian_summary', auditRef: 'audit:1' }), listBoundLearners: async () => ({ learners: [], auditRef: 'audit:1' }), listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:1' }), listAuthorizedClasses: async () => ({ classes: [], auditRef: 'audit:1' }), listGuardianRelationManagement: async () => { throw new Error('not used') }, unbindGuardianRelation: async () => { throw new Error('not used') }, changeRelation: async () => { throw new Error('not used') } }
  const result = await new LearningPlanHandler(store, [], undefined, access, new GuardianFamilyAgreementCursorCodec('a cursor secret shared by every application instance')).read({ view: 'guardian_family_agreements', actor, learnerRef: 'student:8', context })
  assert.deepEqual(result.items.map(item => item.candidate.safeTitle), ['within-89'])
})

test('分页 cursor 只推进 snapshot ordinal，续页撤权时失败关闭', async () => {
  const store = new InMemoryLearningPlanStore()
  for (let index = 1; index <= 21; index += 1) {
    await store.createOrReplayAgreement({
      parentRef: 'parent:3', learnerRef: 'student:8', candidateKey: `candidate:${index}`,
      snapshot: { sourceType: 'course_next_lesson', title: `课程学习 ${index}`, description: null, action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:12' } } },
      proposedFor: '2026-08-29T08:00:00.000Z', proposedAt: `2026-08-28T${String(index % 10).padStart(2, '0')}:00:00.000Z`,
      idempotencyKey: `page-${index}`, commandFingerprint: String(index).padStart(64, '0'),
    })
  }
  let allowed = true
  const access: LearningAccess = {
    async authorize(query) {
      return allowed
        ? { decision: 'allow', reason: 'guardian_binding', accessMode: 'guardian_binding', capability: query.capability, parentRef: query.actor.actorId, learnerRef: query.learnerRef, projectionScope: 'guardian_summary', auditRef: 'audit:1' }
        : { decision: 'deny', reason: 'not_authorized', capability: query.capability, learnerRef: query.learnerRef, auditRef: 'audit:2' }
    },
    async listBoundLearners() { return { learners: [], auditRef: 'audit:1' } },
    async listAuthorizedLearners() { return { learners: [], auditRef: 'audit:1' } },
    async listAuthorizedClasses() { return { classes: [], auditRef: 'audit:1' } },
    async listGuardianRelationManagement() { throw new Error('not used') },
    async unbindGuardianRelation() { throw new Error('not used') },
    async changeRelation() { throw new Error('not used') },
  }
  const plan = new LearningPlanHandler(store, [], undefined, access, new GuardianFamilyAgreementCursorCodec('a cursor secret shared by every application instance'))
  const first = await plan.read({ view: 'guardian_family_agreements', actor, learnerRef: 'student:8', context })
  assert.equal(first.items.length, 20)
  assert.ok(first.nextCursor)
  assert.deepEqual(Object.keys(JSON.parse(Buffer.from(first.nextCursor!.split('.')[0], 'base64url').toString('utf8'))).sort(), ['position', 'snapshotRef'])
  allowed = false
  await assert.rejects(
    plan.read({ view: 'guardian_family_agreements', actor, learnerRef: 'student:8', cursor: first.nextCursor!, context }),
    (error: unknown) => (error as { code?: string }).code === 'not_found',
  )
})
