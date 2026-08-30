import { InMemoryTeacherPaperBatchPermitStore } from '../src/learning-core/access/adapters/in-memory/in-memory-teacher-paper-batch-permit-store'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { TeacherPaperBatchPermitOwner } from '../src/learning-core/access/implementation/teacher-paper-batch-permit-owner'
import { InMemoryPaperAssessmentBatchStore } from '../src/learning-core/adapters/in-memory/in-memory-paper-assessment-batch-store'
import { PaperAssessmentBatchHandler } from '../src/learning-core/implementation/paper-assessment-batch-handler'
import { PaperAssessmentBatchIntakeOrchestrator } from '../src/learning-core/implementation/paper-assessment-batch-intake-orchestrator'
import { ReviewedWholePaperBatchCoordinator } from '../src/learning-core/implementation/reviewed-whole-paper-batch-coordinator'

const now = () => new Date('2029-01-01T00:00:00.000Z')
const actor = { actorId: 'teacher:7' as const, role: 'teacher' as const }
const bindingRef = 'course-content-binding:11111111-1111-4111-8111-111111111111' as const
const command = {
  actor,
  classRef: 'class:8' as const,
  bindingRef,
  courseRef: 'course:9' as const,
  learnerRefs: ['student:10', 'student:11'] as Array<`student:${number}`>,
  context: { requestId: 'request-1', correlationId: 'correlation-1', idempotencyKey: 'whole-paper-create-1', occurredAt: '2029-01-01T00:00:00.000Z' },
}
const catalogScope = {
  bindingRef, bindingVersion: 4, contentRef: 'content:1', contentTitle: '内容', courseRef: command.courseRef, courseTitle: '课程', lessonRef: 'lesson:12', lessonTitle: '课时',
  documentRef: 'document:1', documentVersionRef: 'document-version:1:1', documentVersionGeneration: 1, documentTitle: '文档', subject: '数学', grade: null, textbook: null, knowledgePoints: [],
}

test('教师整卷批次创建、私有资产 stage、整卷 child prepare 和 batch link 形成一条可重放链路', async () => {
  const permits = new TeacherPaperBatchPermitOwner(new InMemoryTeacherPaperBatchPermitStore(), now)
  const batches = new PaperAssessmentBatchHandler(new InMemoryPaperAssessmentBatchStore())
  const intake = new PaperAssessmentBatchIntakeOrchestrator(permits, batches, now)
  const staged: any[] = []; const children: any[] = []
  const content = {
    listTeacherAssignableScopes: async () => ({ items: [catalogScope] }),
    resolveTeacherPaperScope: async ({ learnerRef }: any) => ({ classRef: command.classRef, learnerRef, lessonRef: catalogScope.lessonRef, teachingScopeRef: bindingRef, teachingScopeVersion: 4 }),
  }
  const coordinator = new ReviewedWholePaperBatchCoordinator(content as any, permits, intake, batches, {
    stagePaperIntake: async (input: any) => { staged.push(input); return { assetRef: '22222222-2222-4222-8222-222222222222', expiresAt: '2029-01-02T00:00:00.000Z', replayed: false } },
  }, {
    admit: async (input: any) => { children.push(input); return { attemptRef: input.attemptRef, assetRef: input.assetRef, replayed: false } },
  }, now)

  const created = await coordinator.create(command)
  const replay = await coordinator.create(command)
  assert.equal(created.batch.assessmentKind, 'reviewed_whole_paper')
  assert.equal(created.batch.classRef, command.classRef)
  assert.equal(created.batch.bindingRef, bindingRef)
  assert.equal(created.batch.courseRef, command.courseRef)
  assert.equal(replay.replayed, true)
  assert.equal(replay.batch.batchRef, created.batch.batchRef)

  const item = created.batch.items[0]
  const linked = await coordinator.upload({
    actor, batchRef: created.batch.batchRef, itemRef: item.itemRef, displayName: '试卷.pdf', declaredMimeType: 'application/pdf', contentHash: 'a'.repeat(64), ingressRef: { receipt: 'ingress-receipt-test.json' } as any,
    context: { ...command.context, idempotencyKey: 'whole-paper-upload-1' },
  })
  assert.deepEqual(staged[0].actor, { actorId: item.learnerRef, role: 'student' })
  assert.match(staged[0].idempotencyKey, /^whole-paper:/)
  assert.equal(children[0].learnerRef, item.learnerRef)
  assert.equal(children[0].lessonRef, catalogScope.lessonRef)
  assert.equal(children[0].bindingRef, bindingRef)
  assert.equal(linked.items[0].phase, 'attempt_linked')
  assert.match(linked.items[0].wholePaperChildRef || '', /^reviewed-whole-paper:/)
  assert.equal(JSON.stringify(linked).includes('assetContentHash'), false)
})
