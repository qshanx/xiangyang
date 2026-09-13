import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import type { PrismaClient } from '@prisma/client'
import { PrismaGuardianPracticeReportSource } from '../src/learning-core/projection/adapters/prisma/prisma-guardian-practice-report-source'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'
import { InMemoryLearningAccessRelations } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { InMemoryLearnerInsightStore } from '../src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'
import { InMemoryLearningProjectionFreshness } from '../src/learning-core/projection/adapters/in-memory/in-memory-learning-projection-freshness'

const now = new Date('2026-09-13T01:00:00.000Z')
function fixture() {
  return {
    wrongQuestionReview: { findMany: async (_q: any) => [
      { id: 1, wrongQuestionId: 10, reviewResult: 0, createdAt: new Date('2026-09-12T01:00:00Z') },
      { id: 2, wrongQuestionId: 10, reviewResult: 1, createdAt: now },
      { id: 3, wrongQuestionId: 11, reviewResult: 0, createdAt: now },
    ] },
    studentUploadedWrongQuestionTrainingSet: { findMany: async (_q: any): Promise<any[]> => [
      { wrongQuestionId: 12, updatedAt: now, submittedAnswers: [{ correct: true, correctAnswer: 'PRIVATE' }, { correct: false }] },
    ] },
    learningEvidenceRecord: { findMany: async (_q: any): Promise<any[]> => [
      { sourceRef: 'variant-practice:wrong-question:10:question:25', result: { correct: true }, occurredAt: now },
    ] },
    wrongQuestion: { findMany: async (_q: any) => [10, 11, 12].map(id => ({ id, question: { knowledgePointId: 1, subject: { name: '数学' } } })) },
    knowledgePoint: { findMany: async () => [{ id: 1, name: '方程' }] },
  }
}
test('report counts practiced originals once, takes latest correction, separates variants and strips private fields', async () => {
  const db = fixture()
  const read = db.wrongQuestionReview.findMany
  db.wrongQuestionReview.findMany = async q => {
    assert.equal(q.where.userId, 8); assert.equal(q.where.wrongQuestion.userId, 8)
    assert.equal(q.where.createdAt.gte.toISOString(), '2026-09-06T16:00:00.000Z')
    return read(q)
  }
  const report = await new PrismaGuardianPracticeReportSource(db as unknown as PrismaClient, () => now).read(8)
  assert.deepEqual(report.summary, { practiced: 3, corrected: 1, needsPractice: 1, variantOnly: 1 })
  assert.equal(report.items[0].variant.correct, 1)
  assert.equal(report.items[2].variant.answered, 2)
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE|correctAnswer|wrongQuestionId|questionId|userId/)
})
test('missing optional source means partial; connection failures are not empty reports', async () => {
  const db = fixture()
  db.studentUploadedWrongQuestionTrainingSet.findMany = async () => { throw { code: 'P2021' } }
  db.wrongQuestion.findMany = async () => [10, 11].map(id => ({ id, question: { knowledgePointId: 1, subject: { name: '数学' } } }))
  const source = new PrismaGuardianPracticeReportSource(db as unknown as PrismaClient, () => now)
  assert.equal((await source.read(8)).coverage, 'partial')
  db.studentUploadedWrongQuestionTrainingSet.findMany = async () => { throw { code: 'P1001' } }
  await assert.rejects(() => source.read(8))
})
test('shared account authorizes its own report; other learner and student role never read source', async () => {
  const relations = new InMemoryLearningAccessRelations({ actors: [{ actorRef: 'parent:8', roles: ['parent', 'student'], active: true }, { actorRef: 'student:8', roles: ['parent', 'student'], active: true }], learners: [{ learnerRef: 'student:8', active: true }], guardianBindings: [] })
  let calls = 0
  const source = { read: async () => { calls++; return new PrismaGuardianPracticeReportSource(fixture() as unknown as PrismaClient, () => now).read(8) } }
  const handler = new LearningProjectionHandler(new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations), new LearnerInsightHandler(new InMemoryLearnerInsightStore(), new InMemoryLearningEvidence()), new InMemoryLearningProjectionFreshness(), undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, source)
  const query = { view: 'guardian_practice_report' as const, actor: { actorId: 'parent:8', role: 'parent' as const }, learnerRef: 'student:8', context: { requestId: 'report:test', correlationId: 'report:test', occurredAt: now.toISOString() } }
  await handler.read(query)
  assert.equal(calls, 1)
  await assert.rejects(() => handler.read({ ...query, learnerRef: 'student:9' }))
  await assert.rejects(() => handler.read({ ...query, actor: { actorId: 'student:8', role: 'student' } }))
  assert.equal(calls, 1)
})
