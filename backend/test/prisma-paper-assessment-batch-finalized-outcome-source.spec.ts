import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaPaperAssessmentBatchFinalizedOutcomeSource } from '../src/learning-core/adapters/prisma/prisma-paper-assessment-batch-finalized-outcome-source'

const items = [
  { itemRef: 'paper-assessment-batch-item:11111111-1111-4111-8111-111111111111', learnerRef: 'student:10' as const, attemptRef: 'paper-assessment:1' },
  { itemRef: 'paper-assessment-batch-item:22222222-2222-4222-8222-222222222222', learnerRef: 'student:11' as const, attemptRef: 'paper-assessment:2' },
  { itemRef: 'paper-assessment-batch-item:33333333-3333-4333-8333-333333333333', learnerRef: 'student:12' as const, attemptRef: 'paper-assessment:3' },
] as const
const batchScope = {
  privacyOwnerRef: 'teacher:7' as const,
  classRef: 'class:8' as const,
  unitRef: 'lesson:9' as const,
  teachingScopeRef: 'course-content-binding:77777777-7777-4777-8777-777777777777' as const,
}

function teacherAttempt(overrides: Record<string, unknown>): any {
  return {
    operatorId: 7,
    operatorRole: 'teacher',
    source: 'teacher_collected_upload',
    authorizationScope: 'teacher_class',
    teacherScope: { classRef: batchScope.classRef, teachingScopeRef: batchScope.teachingScopeRef, teachingScopeVersion: 1 },
    confirmationIdempotencyKey: null,
    confirmedByRef: null,
    confirmationState: null,
    confirmationPayloadHash: null,
    confirmationOutcome: null,
    confirmedAt: null,
    ...overrides,
  }
}

test('PrismaPaperAssessmentBatchFinalizedOutcomeSource uses one bounded query and returns only finalized availability', async () => {
  let calls = 0
  const findMany = async () => {
    calls += 1
    return [
      teacherAttempt({ id: 1, learnerId: 10, lessonId: 9, state: 'confirmed', confirmationIdempotencyKey: 'confirm:1', confirmationState: 'confirmed', confirmedByRef: 'teacher:7', confirmationPayloadHash: 'a'.repeat(64), confirmationOutcome: { score: 1, answers: ['private'] }, confirmedAt: new Date('2030-01-01T00:00:00.000Z') }),
      teacherAttempt({ id: 2, learnerId: 11, lessonId: 9, state: 'ocr_failed' }),
      teacherAttempt({ id: 3, learnerId: 12, lessonId: 9, state: 'ocr_pending' }),
    ]
  }
  const source = new PrismaPaperAssessmentBatchFinalizedOutcomeSource({ paperAssessmentAttempt: { findMany } })

  const result = await source.read({ ...batchScope, items })

  assert.equal(calls, 1)
  assert.deepEqual(result, [
    { itemRef: items[0].itemRef, learnerRef: 'student:10', bucket: 'finalized' },
    { itemRef: items[1].itemRef, learnerRef: 'student:11', bucket: 'failed' },
    { itemRef: items[2].itemRef, learnerRef: 'student:12', bucket: 'unconfirmed' },
  ])
  assert.doesNotMatch(JSON.stringify(result), /score|answer|attemptRef/u)
})

test('PrismaPaperAssessmentBatchFinalizedOutcomeSource fails closed on receipt, owner, scope, learner, unit, or attempt drift', async () => {
  const source = new PrismaPaperAssessmentBatchFinalizedOutcomeSource({
    paperAssessmentAttempt: { findMany: async () => [teacherAttempt({ id: 1, learnerId: 99, lessonId: 9, state: 'confirmed', confirmationIdempotencyKey: 'confirm:1', confirmationState: 'confirmed', confirmedByRef: 'teacher:7', confirmationPayloadHash: 'a'.repeat(64), confirmationOutcome: {}, confirmedAt: new Date() })] },
  })
  await assert.rejects(source.read({ ...batchScope, items: [items[0]] }), (error: any) => error?.code === 'dependency_unavailable')
  await assert.rejects(new PrismaPaperAssessmentBatchFinalizedOutcomeSource({
    paperAssessmentAttempt: { findMany: async () => [teacherAttempt({ id: 1, learnerId: 10, lessonId: 9, state: 'confirmed', confirmationState: 'claimed' })] },
  }).read({ ...batchScope, items: [items[0]] }), (error: any) => error?.code === 'dependency_unavailable')
  await assert.rejects(new PrismaPaperAssessmentBatchFinalizedOutcomeSource({
    paperAssessmentAttempt: { findMany: async () => [teacherAttempt({ id: 1, learnerId: 10, lessonId: 9, state: 'confirmed', confirmationIdempotencyKey: '', confirmationState: 'confirmed', confirmedByRef: 'teacher:7', confirmationPayloadHash: 'incomplete', confirmationOutcome: {}, confirmedAt: new Date() })] },
  }).read({ ...batchScope, items: [items[0]] }), (error: any) => error?.code === 'dependency_unavailable')
  await assert.rejects(new PrismaPaperAssessmentBatchFinalizedOutcomeSource({
    paperAssessmentAttempt: { findMany: async () => [teacherAttempt({ id: 1, learnerId: 10, lessonId: 9, state: 'confirmed', operatorId: 8, confirmationIdempotencyKey: 'confirm:1', confirmationState: 'confirmed', confirmedByRef: 'teacher:8', confirmationPayloadHash: 'a'.repeat(64), confirmationOutcome: {}, confirmedAt: new Date() })] },
  }).read({ ...batchScope, items: [items[0]] }), (error: any) => error?.code === 'dependency_unavailable')
  await assert.rejects(new PrismaPaperAssessmentBatchFinalizedOutcomeSource({
    paperAssessmentAttempt: { findMany: async () => [teacherAttempt({ id: 1, learnerId: 10, lessonId: 9, state: 'confirmed', teacherScope: { classRef: 'class:8', teachingScopeRef: 'course-content-binding:88888888-8888-4888-8888-888888888888' }, confirmationIdempotencyKey: 'confirm:1', confirmationState: 'confirmed', confirmedByRef: 'teacher:7', confirmationPayloadHash: 'a'.repeat(64), confirmationOutcome: {}, confirmedAt: new Date() })] },
  }).read({ ...batchScope, items: [items[0]] }), (error: any) => error?.code === 'dependency_unavailable')
  await assert.rejects(new PrismaPaperAssessmentBatchFinalizedOutcomeSource({
    paperAssessmentAttempt: { findMany: async () => [] },
  }).read({ ...batchScope, items: [items[0]] }), (error: any) => error?.code === 'dependency_unavailable')
})
