import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { InMemoryLearningAccessRelations } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { InMemoryLearnerInsightStore } from '../src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'
import { InMemoryLearningProjectionFreshness } from '../src/learning-core/projection/adapters/in-memory/in-memory-learning-projection-freshness'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'
import type { GuardianWrongQuestionSummarySource } from '../src/learning-core/projection/implementation/guardian-wrong-question-summary-source'
import { PrismaGuardianWrongQuestionSummarySource } from '../src/learning-core/projection/adapters/prisma/prisma-guardian-wrong-question-summary-source'
import { LearningCoreError } from '../src/learning-core/public/v1'
import type { LearningAccessAuditRecord } from '../src/learning-core/access/implementation/learning-access-audit'

const context = { requestId: 'request:wrong-summary', correlationId: 'correlation:wrong-summary', occurredAt: '2026-08-27T00:00:00.000Z' }

test('guardian wrong summary authorizes before Source and returns unavailable only after an allowed Source failure', async () => {
  let calls = 0
  const source: GuardianWrongQuestionSummarySource = { read: async () => { calls += 1; throw new Error('storage') } }
  const denied = projection([], source)
  await assert.rejects(() => denied.read({ view: 'guardian_wrong_question_summary', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context }), (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden')
  assert.equal(calls, 0)
  const allowed = projection([{ guardianRef: 'parent:3', learnerRef: 'student:8' }], source)
  const unavailable = await allowed.read({ view: 'guardian_wrong_question_summary', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context })
  if (unavailable.view !== 'guardian_wrong_question_summary') throw new Error('wrong projection')
  assert.equal(unavailable.freshness, 'unavailable'); assert.deepEqual(unavailable.subjects, [])
  assert.equal(calls, 1)
})

test('Prisma Source groups by wrongCount, not isMastered, across overlapping knowledge points without leaking IDs', async () => {
  const source = new PrismaGuardianWrongQuestionSummarySource({
    user: { findUnique: async () => ({ id: 8, name: ' 小林 ' }) },
    wrongQuestion: { findMany: async args => {
      assert.equal((args as { select: Record<string, unknown> }).select.isMastered, undefined)
      return [{ id: 101, questionId: 11, wrongCount: 2, updatedAt: new Date('2026-08-26T00:00:00.000Z'), question: { id: 11, subjectId: 1, subject: { id: 1, name: '数学' }, knowledgePointId: 3, knowledgePoints: [{ knowledgePoint: { id: 3, name: '方程', chapter: { subjectId: 1 } } }, { knowledgePoint: { id: 4, name: '代数', chapter: { subjectId: 1 } } }] } }, { id: 102, questionId: 12, wrongCount: 0, isMastered: 1, updatedAt: new Date('2026-08-27T00:00:00.000Z'), question: { id: 12, subjectId: 1, subject: { id: 1, name: '数学' }, knowledgePointId: null, knowledgePoints: [] } }]
    } },
    knowledgePoint: { findMany: async () => [{ id: 3, name: '方程', chapter: { subjectId: 1 } }] },
  }, () => '2026-08-27T01:00:00.000Z')
  assert.deepEqual(await source.read({ learnerRef: 'student:8' }), {
    learnerRef: 'student:8', child: { displayName: '小林' }, generatedAt: '2026-08-27T01:00:00.000Z', freshness: 'current', subjects: [{ subject: '数学', totalWrong: 2, pendingCorrection: 1, corrected: 1, unclassifiedWrong: 1, updatedAt: '2026-08-27T00:00:00.000Z', knowledgePoints: [{ name: '代数', totalWrong: 1, pendingCorrection: 1, corrected: 0, updatedAt: '2026-08-26T00:00:00.000Z' }, { name: '方程', totalWrong: 1, pendingCorrection: 1, corrected: 0, updatedAt: '2026-08-26T00:00:00.000Z' }] }],
  })
})

test('Source fails closed for duplicate wrong-question IDs and unsafe learner refs', async () => {
  const duplicate = { id: 1, questionId: 9, wrongCount: 1, updatedAt: new Date('2026-08-27T00:00:00.000Z'), question: { id: 9, subjectId: 1, subject: { id: 1, name: '数学' }, knowledgePointId: null, knowledgePoints: [] } }
  const source = new PrismaGuardianWrongQuestionSummarySource({ user: { findUnique: async () => ({ id: 8, name: '小林' }) }, wrongQuestion: { findMany: async () => [duplicate, duplicate] }, knowledgePoint: { findMany: async () => [] } }, () => '2026-08-27T01:00:00.000Z')
  assert.deepEqual(await source.read({ learnerRef: 'student:8' }), { learnerRef: 'student:invalid', freshness: 'unavailable', subjects: [] })
  assert.deepEqual(await source.read({ learnerRef: 'student:9007199254740992' }), { learnerRef: 'student:invalid', freshness: 'unavailable', subjects: [] })
})

test('guardian wrong summary asks LearningAccess with its dedicated capability', async () => {
  let received: LearningAccessAuditRecord | undefined
  const source: GuardianWrongQuestionSummarySource = { read: async () => ({ learnerRef: 'student:8', child: { displayName: '小林' }, generatedAt: '2026-08-27T00:00:00.000Z', freshness: 'current', subjects: [] }) }
  const relations = new InMemoryLearningAccessRelations({ actors: [{ actorRef: 'parent:3', roles: ['parent'], active: true }, { actorRef: 'student:8', roles: ['student'], active: true }], learners: [{ learnerRef: 'student:8', active: true }], guardianBindings: [{ guardianRef: 'parent:3', learnerRef: 'student:8' }] })
  const access = new LearningAccessHandler(relations, { record: async entry => { received = entry; return 'audit:1' } }, relations)
  const handler = new LearningProjectionHandler(access, new LearnerInsightHandler(new InMemoryLearnerInsightStore(), new InMemoryLearningEvidence()), new InMemoryLearningProjectionFreshness(), undefined, undefined, undefined, undefined, undefined, source)
  const result = await handler.read({ view: 'guardian_wrong_question_summary', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context })
  assert.equal(received?.query?.capability, 'guardian_wrong_question_summary.read')
  assert.equal(result.view, 'guardian_wrong_question_summary')
  assert.equal(result.freshness, 'current')
})

test('Handler strips no Source fields: malformed or extra Source output becomes unavailable', async () => {
  const source = { read: async () => ({ learnerRef: 'student:8', child: { displayName: '小林' }, generatedAt: '2026-08-27T00:00:00.000Z', freshness: 'current', subjects: [], wrongQuestionId: 8 }) } as unknown as GuardianWrongQuestionSummarySource
  const result = await projection([{ guardianRef: 'parent:3', learnerRef: 'student:8' }], source).read({ view: 'guardian_wrong_question_summary', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context })
  if (result.view !== 'guardian_wrong_question_summary') throw new Error('wrong projection')
  assert.deepEqual({ freshness: result.freshness, subjects: result.subjects }, { freshness: 'unavailable', subjects: [] })
})

test('Handler fails closed when a same-name Source result belongs to another learner', async () => {
  const source = { read: async () => ({ learnerRef: 'student:9', child: { displayName: '小林' }, generatedAt: '2026-08-27T00:00:00.000Z', freshness: 'current', subjects: [] }) } as unknown as GuardianWrongQuestionSummarySource
  const result = await projection([{ guardianRef: 'parent:3', learnerRef: 'student:8' }], source).read({ view: 'guardian_wrong_question_summary', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context })
  if (result.view !== 'guardian_wrong_question_summary') throw new Error('wrong projection')
  assert.equal(result.freshness, 'unavailable')
})

test('Source fail-closes malformed question, subject, point, counter and timestamp variants', async () => {
  const valid = { id: 1, questionId: 9, wrongCount: 1, updatedAt: new Date('2026-08-27T00:00:00.000Z'), question: { id: 9, subjectId: 1, subject: { id: 1, name: '数学' }, knowledgePointId: 3, knowledgePoints: [{ knowledgePoint: { id: 3, name: '方程', chapter: { subjectId: 1 } } }] } }
  const variants = [
    { ...valid, question: null },
    { ...valid, question: { ...valid.question, subject: null } },
    { ...valid, question: { ...valid.question, subjectId: null } },
    { ...valid, questionId: 0, question: { ...valid.question, id: 0 } },
    { ...valid, questionId: -1, question: { ...valid.question, id: -1 } },
    { ...valid, question: { ...valid.question, id: 0 } },
    { ...valid, question: { ...valid.question, id: -1 } },
    { ...valid, question: { ...valid.question, knowledgePointId: 4 } },
    { ...valid, question: { ...valid.question, knowledgePoints: [{ knowledgePoint: { id: 3, name: '方程', chapter: { subjectId: 2 } } }] } },
    { ...valid, question: { ...valid.question, knowledgePoints: [{ knowledgePoint: { id: 3, name: '方程', chapter: { subjectId: 1 } } }, { knowledgePoint: { id: 3, name: '方程', chapter: { subjectId: 1 } } }] } },
    { ...valid, wrongCount: -1 },
    { ...valid, updatedAt: new Date('invalid') },
  ]
  for (const row of variants) {
    const source = new PrismaGuardianWrongQuestionSummarySource({ user: { findUnique: async () => ({ id: 8, name: '小林' }) }, wrongQuestion: { findMany: async () => [row] }, knowledgePoint: { findMany: async () => [{ id: 3, name: '方程', chapter: { subjectId: 1 } }] } }, () => '2026-08-27T01:00:00.000Z')
    assert.equal((await source.read({ learnerRef: 'student:8' })).freshness, 'unavailable')
  }
})

test('Source returns current empty set with canonical Clock and does not use isMastered', async () => {
  const source = new PrismaGuardianWrongQuestionSummarySource({ user: { findUnique: async () => ({ id: 8, name: '小林' }) }, wrongQuestion: { findMany: async () => [] }, knowledgePoint: { findMany: async () => [] } }, () => '2026-08-27T01:00:00.000Z')
  assert.deepEqual(await source.read({ learnerRef: 'student:8' }), { learnerRef: 'student:8', child: { displayName: '小林' }, generatedAt: '2026-08-27T01:00:00.000Z', freshness: 'current', subjects: [] })
})

test('Source uses wrongCount, maximum updatedAt, and zh-Hans-CN names for two distinct subjects', async () => {
  const rows = [
    { id: 1, questionId: 11, wrongCount: 0, updatedAt: new Date('2026-08-25T00:00:00.000Z'), question: { id: 11, subjectId: 1, subject: { id: 1, name: '语文' }, knowledgePointId: 3, knowledgePoints: [] } },
    { id: 2, questionId: 12, wrongCount: 1, updatedAt: new Date('2026-08-27T00:00:00.000Z'), question: { id: 12, subjectId: 1, subject: { id: 1, name: '语文' }, knowledgePointId: 3, knowledgePoints: [] } },
    { id: 3, questionId: 13, wrongCount: 1, updatedAt: new Date('2026-08-26T00:00:00.000Z'), question: { id: 13, subjectId: 2, subject: { id: 2, name: '数学' }, knowledgePointId: null, knowledgePoints: [] } },
  ]
  const source = new PrismaGuardianWrongQuestionSummarySource({
    user: { findUnique: async () => ({ id: 8, name: '小林' }) },
    wrongQuestion: { findMany: async () => rows },
    knowledgePoint: { findMany: async () => [{ id: 3, name: '字词', chapter: { subjectId: 1 } }] },
  }, () => '2026-08-27T02:00:00.000Z')
  const result = await source.read({ learnerRef: 'student:8' })
  if (result.freshness !== 'current') throw new Error('expected current source result')
  assert.deepEqual(result.subjects.map(subject => subject.subject), ['数学', '语文'])
  assert.deepEqual(result.subjects[1], {
    subject: '语文', totalWrong: 2, pendingCorrection: 1, corrected: 1, unclassifiedWrong: 0,
    updatedAt: '2026-08-27T00:00:00.000Z',
    knowledgePoints: [{ name: '字词', totalWrong: 2, pendingCorrection: 1, corrected: 1, updatedAt: '2026-08-27T00:00:00.000Z' }],
  })
})

test('Source fail-closes same display names that resolve to different subject or knowledge-point identities', async () => {
  const row = (id: number, subjectId: number, pointId: number) => ({
    id, questionId: id + 10, wrongCount: 1, updatedAt: new Date('2026-08-27T00:00:00.000Z'),
    question: { id: id + 10, subjectId, subject: { id: subjectId, name: '数学' }, knowledgePointId: pointId, knowledgePoints: [] },
  })
  const sameSubjectName = new PrismaGuardianWrongQuestionSummarySource({
    user: { findUnique: async () => ({ id: 8, name: '小林' }) },
    wrongQuestion: { findMany: async () => [row(1, 1, 3), row(2, 2, 4)] },
    knowledgePoint: { findMany: async () => [{ id: 3, name: '方程', chapter: { subjectId: 1 } }, { id: 4, name: '几何', chapter: { subjectId: 2 } }] },
  })
  const samePointName = new PrismaGuardianWrongQuestionSummarySource({
    user: { findUnique: async () => ({ id: 8, name: '小林' }) },
    wrongQuestion: { findMany: async () => [row(1, 1, 3), row(2, 1, 4)] },
    knowledgePoint: { findMany: async () => [{ id: 3, name: '方程', chapter: { subjectId: 1 } }, { id: 4, name: '方程', chapter: { subjectId: 1 } }] },
  })
  assert.equal((await sameSubjectName.read({ learnerRef: 'student:8' })).freshness, 'unavailable')
  assert.equal((await samePointName.read({ learnerRef: 'student:8' })).freshness, 'unavailable')
})

test('guardian summary rejects unbound, inactive, and unauditable access without calling Source', async () => {
  const source: GuardianWrongQuestionSummarySource = { read: async () => { throw new Error('Source must not be called') } }
  const cases = [
    { label: 'unbound relation', bindings: [] as Array<{ guardianRef: string; learnerRef: string }>, actorActive: true, learnerActive: true, auditFails: false },
    { label: 'inactive guardian', bindings: [{ guardianRef: 'parent:3', learnerRef: 'student:8' }], actorActive: false, learnerActive: true, auditFails: false },
    { label: 'inactive learner', bindings: [{ guardianRef: 'parent:3', learnerRef: 'student:8' }], actorActive: true, learnerActive: false, auditFails: false },
    { label: 'audit unavailable', bindings: [{ guardianRef: 'parent:3', learnerRef: 'student:8' }], actorActive: true, learnerActive: true, auditFails: true },
  ]
  for (const item of cases) {
    let calls = 0
    const guardedSource: GuardianWrongQuestionSummarySource = { read: async query => { calls += 1; return source.read(query) } }
    const relations = new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'parent:3', roles: ['parent'], active: item.actorActive }, { actorRef: 'student:8', roles: ['student'], active: true }],
      learners: [{ learnerRef: 'student:8', active: item.learnerActive }], guardianBindings: item.bindings,
    })
    const audit = { record: async () => { if (item.auditFails) throw new Error('audit unavailable'); return 'audit:1' } }
    const handler = new LearningProjectionHandler(new LearningAccessHandler(relations, audit, relations), new LearnerInsightHandler(new InMemoryLearnerInsightStore(), new InMemoryLearningEvidence()), new InMemoryLearningProjectionFreshness(), undefined, undefined, undefined, undefined, undefined, guardedSource)
    await assert.rejects(() => handler.read({ view: 'guardian_wrong_question_summary', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context }))
    assert.equal(calls, 0, item.label)
  }
})

test('guardian summary denies pending, rejected, and revoked bindings before Source reads', async () => {
  let calls = 0
  const source: GuardianWrongQuestionSummarySource = { read: async () => { calls += 1; throw new Error('Source must not be called') } }
  const relations = new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'parent:3', roles: ['parent'], active: true }, { actorRef: 'student:8', roles: ['student'], active: true }],
    learners: [{ learnerRef: 'student:8', active: true }],
  })
  const access = new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations)
  const handler = new LearningProjectionHandler(access, new LearnerInsightHandler(new InMemoryLearnerInsightStore(), new InMemoryLearningEvidence()), new InMemoryLearningProjectionFreshness(), undefined, undefined, undefined, undefined, undefined, source)
  const read = () => handler.read({ view: 'guardian_wrong_question_summary', actor: { actorId: 'parent:3', role: 'parent' }, learnerRef: 'student:8', context })
  let commandRun = 0
  const command = (action: 'request_guardian_binding' | 'reject_guardian_binding' | 'confirm_guardian_binding' | 'unbind_guardian_binding', actor: { actorId: string; role: 'parent' | 'student' }) => ({ action, actor, guardianRef: 'parent:3', learnerRef: 'student:8', context: { ...context, idempotencyKey: `idempotency:${action}:${++commandRun}` } })

  await access.changeRelation({ ...command('request_guardian_binding', { actorId: 'parent:3', role: 'parent' }), relationshipLabel: 'guardian' })
  await assert.rejects(read); assert.equal(calls, 0)
  await access.changeRelation(command('reject_guardian_binding', { actorId: 'student:8', role: 'student' }))
  await assert.rejects(read); assert.equal(calls, 0)
  await access.changeRelation({ ...command('request_guardian_binding', { actorId: 'parent:3', role: 'parent' }), relationshipLabel: 'guardian' })
  await access.changeRelation(command('confirm_guardian_binding', { actorId: 'student:8', role: 'student' }))
  await access.changeRelation(command('unbind_guardian_binding', { actorId: 'parent:3', role: 'parent' }))
  await assert.rejects(read); assert.equal(calls, 0)
})

function projection(bindings: Array<{ guardianRef: string; learnerRef: string }>, source: GuardianWrongQuestionSummarySource) {
  const relations = new InMemoryLearningAccessRelations({ actors: [{ actorRef: 'parent:3', roles: ['parent'], active: true }, { actorRef: 'student:8', roles: ['student'], active: true }], learners: [{ learnerRef: 'student:8', active: true }], guardianBindings: bindings })
  return new LearningProjectionHandler(new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations), new LearnerInsightHandler(new InMemoryLearnerInsightStore(), new InMemoryLearningEvidence()), new InMemoryLearningProjectionFreshness(), undefined, undefined, undefined, undefined, undefined, source)
}
