import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { TeacherTaskQuestionsHandler } from '../src/learning-core/teacher-task/implementation/teacher-task-questions-handler'
import { LearningCoreError, type TeacherTaskQuestionPreviewCommand } from '../src/learning-core/public/v1'

const command: TeacherTaskQuestionPreviewCommand = {
  actor: { actorId: 'teacher:21', role: 'teacher' }, classRef: 'class:4',
  bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111', knowledgePointRef: 'knowledge-point:8',
  importBatchRef: 'question-import-batch:11111111-1111-1111-1111-111111111111', learnerIds: [9, 8, 9],
  context: { requestId: 'preview', correlationId: 'preview', occurredAt: '2026-09-10T00:00:00.000Z', idempotencyKey: 'preview-request' },
}
function fixture() {
  const calls: string[] = []
  let receipt: any = null
  const items = Array.from({ length: 5 }, (_, i) => ({ ordinal: i + 1, questionContentVersion: 1, questionContentHash: `hash-${i}`, question: { id: i + 1, contentVersion: 1, contentHash: `hash-${i}` } }))
  const batch = { lessonId: 7, primaryKnowledgePointId: 8, classificationStatus: 'confirmed', items }
  const selection = { status: 'ready' as const, selectionRef: 'question-selection:test',
    items: items.map((_, i) => ({ questionRef: `question:${i + 1}`, type: 'single_choice', stem: `题 ${i + 1}`, options: [{ label: 'A', content: '答案' }] })),
    gradingSnapshot: items.map((_, i) => ({ questionRef: `question:${i + 1}`, correctAnswer: 'A' })),
  }
  const prisma: any = {
    questionImportBatch: { findUnique: async (query: any) => { calls.push('batch'); assert.deepEqual(query.where, { batchRef: command.importBatchRef }); return batch } },
    teacherTaskQuestionPreview: {
      findUnique: async (query: any) => { assert.deepEqual(query.where.teacherId_idempotencyKey, { teacherId: 21, idempotencyKey: 'preview-request' }); return receipt },
      create: async ({ data }: any) => { calls.push('receipt'); assert.equal(data.anchorLearnerId, 8); assert.equal(data.classId, 4); receipt = data; return receipt },
    },
  }
  const catalog: any = { listTeacherAssignableScopes: async (query: any) => {
    calls.push('scope'); assert.deepEqual(query.actor, command.actor); assert.equal(query.classRef, 'class:4')
    return { items: [{ bindingRef: command.bindingRef, courseRef: 'course:3', lessonRef: 'lesson:7', knowledgePoints: [{ knowledgePointRef: 'knowledge-point:8' }] }] }
  } }
  const access: any = { listAuthorizedLearners: async (query: any) => {
    calls.push('roster'); assert.equal(query.capability, 'teacher_task.assign'); assert.deepEqual(query.actor, command.actor)
    return { learners: [8, 9].map(id => ({ learnerRef: `student:${id}`, assignments: [{ classRef: 'class:4' }] })) }
  } }
  const owner: any = { selectForTeacherTask: async (query: any) => {
    calls.push('selection'); assert.equal(query.anchorLearnerRef, 'student:8'); assert.equal(query.lessonRef, 'lesson:7'); assert.equal(query.knowledgePointRef, 'knowledge-point:8')
    assert.deepEqual(query.questionRefs, items.map((_, i) => `question:${i + 1}`)); assert.equal(query.count, 5)
    return selection
  } }
  return { handler: new TeacherTaskQuestionsHandler(prisma, catalog, access, owner), calls, batch }
}
test('teacher preview authorizes scope and roster before freezing the exact five questions and replaying its receipt', async () => {
  const { handler, calls } = fixture()
  const result = await handler.preview(command)
  assert.deepEqual(calls, ['scope', 'roster', 'batch', 'selection', 'receipt'])
  assert.equal(result.questions.length, 5)
  assert.deepEqual(Object.keys(result.questions[0]).sort(), ['correctAnswer', 'options', 'stem', 'type'])
  assert.equal(result.replayed, false)
  const replay = await handler.preview(command)
  assert.equal(replay.questionPreviewRef, result.questionPreviewRef)
  assert.equal(replay.replayed, true)
  assert.equal(calls.filter(call => call === 'receipt').length, 1)
})
test('teacher preview denies out-of-roster learners before reading any questions or issuing receipts', async () => {
  const { handler, calls } = fixture()
  await assert.rejects(() => handler.preview({ ...command, learnerIds: [10] }), (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden')
  assert.deepEqual(calls, ['scope', 'roster'])
})
test('teacher preview denies an unauthorized content target before reading the roster', async () => {
  const { handler, calls } = fixture()
  await assert.rejects(() => handler.preview({ ...command, knowledgePointRef: 'knowledge-point:99' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found')
  assert.deepEqual(calls, ['scope'])
})
test('teacher preview rejects stale imported content before selection or receipt writes', async () => {
  const { handler, calls, batch } = fixture()
  batch.items[0].question.contentVersion = 2
  await assert.rejects(() => handler.preview(command), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state')
  assert.deepEqual(calls, ['scope', 'roster', 'batch'])
})
