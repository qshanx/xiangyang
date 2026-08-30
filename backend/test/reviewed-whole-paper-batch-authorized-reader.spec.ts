import { InMemoryPaperAssessmentBatchStore } from '../src/learning-core/adapters/in-memory/in-memory-paper-assessment-batch-store'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { PaperAssessmentBatchHandler } from '../src/learning-core/implementation/paper-assessment-batch-handler'
import { PaperAssessmentBatchProgressReader } from '../src/learning-core/implementation/paper-assessment-batch-progress-reader'
import { ReviewedWholePaperBatchAuthorizedReader } from '../src/learning-core/implementation/reviewed-whole-paper-batch-authorized-reader'

const actor = { actorId: 'teacher:7' as const, role: 'teacher' as const }
const batchRef = 'paper-assessment-batch:11111111-1111-4111-8111-111111111111'
const bindingRef = 'course-content-binding:22222222-2222-4222-8222-222222222222'

test('整卷批次进度先后重验当前教师范围，并只投影安全 batch phase', async () => {
  const batches = new PaperAssessmentBatchHandler(new InMemoryPaperAssessmentBatchStore())
  await batches.createFromPermitRecovery(actor, {
    batchRef, businessKey: 'teacher-paper-batch:7:whole-read:1', classRef: 'class:8', assessmentKind: 'reviewed_whole_paper', bindingRef, courseRef: 'course:9', teachingScopeRef: bindingRef,
    items: [
      { itemRef: 'paper-assessment-batch-item:33333333-3333-4333-8333-333333333333', learnerRef: 'student:10', ordinal: 1 },
      { itemRef: 'paper-assessment-batch-item:44444444-4444-4444-8444-444444444444', learnerRef: 'student:11', ordinal: 2 },
    ],
  })
  let resolved = 0
  const reader = new ReviewedWholePaperBatchAuthorizedReader({
    listTeacherAssignableScopes: async () => ({ items: [{ bindingRef, bindingVersion: 3, courseRef: 'course:9', lessonRef: 'lesson:12' }] }),
    resolveTeacherPaperScope: async ({ learnerRef }: any) => { resolved += 1; return { classRef: 'class:8', learnerRef, lessonRef: 'lesson:12', teachingScopeRef: bindingRef, teachingScopeVersion: 3 } },
  } as any, batches, new PaperAssessmentBatchProgressReader(batches))

  const progress = await reader.read({ actor, batchRef, context: { requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2029-01-01T00:00:00.000Z' } })
  assert.equal(progress.batchRef, batchRef)
  assert.equal(progress.assessmentKind, 'reviewed_whole_paper')
  assert.equal(progress.bindingRef, bindingRef)
  assert.equal(progress.courseRef, 'course:9')
  assert.equal(progress.total, 2)
  assert.equal(resolved, 2)
  assert.equal(Object.prototype.hasOwnProperty.call(progress.items[0], 'assetRef'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(progress.items[0], 'wholePaperChildRef'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(progress.items[0], 'attemptRef'), false)
})
