import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaTeacherTaskV2Processor } from '../src/learning-core/teacher-task/adapters/prisma-teacher-task-v2-processor'

test('TeacherTaskV2Processor cancels only the owning publication and exposes parent-safe deliveries', async () => {
  const previousSecret = process.env.TEACHER_TASK_V2_CURSOR_SECRET
  process.env.TEACHER_TASK_V2_CURSOR_SECRET = 'teacher-task-v2-test-cursor-secret-0123456789'
  try {
  const store = new FakeTeacherTaskV2Store()
  const processor = new PrismaTeacherTaskV2Processor(store as any, () => new Date('2026-08-29T00:00:00.000Z'), undefined, {
    listAuthorizedLearners: async () => ({ learners: [{ assignments: [{ classRef: 'class:1' }] }] }),
  } as any)
  const context = { requestId: 'request-1', idempotencyKey: 'cancel-1', correlationId: 'correlation-1', occurredAt: '2026-08-29T00:00:00.000Z' }

  const cancelled = await processor.dispatch({
    type: 'cancel_teacher_task_publication',
    actor: { actorId: 'teacher:7', role: 'teacher' },
    publicationRef: 'teacher-task-publication:41',
    reason: '课堂调整',
    context,
  })
  assert.deepEqual(cancelled, {
    kind: 'teacher_task_publication_cancelled',
    publicationRef: 'teacher-task-publication:41',
    cancelledAt: '2026-08-29T00:00:00.000Z',
    replayed: false,
  })
  assert.equal(store.publication.publicationStatus, 'cancelled')
  assert.equal(store.publication.cancelledById, 7)

  const replay = await processor.dispatch({
    type: 'cancel_teacher_task_publication',
    actor: { actorId: 'teacher:7', role: 'teacher' },
    publicationRef: 'teacher-task-publication:41',
    reason: '课堂调整',
    context,
  })
  assert.equal(replay.replayed, true)

  const deliveries = await processor.parentSharedFeedbackDeliveries({
    view: 'parent_shared_feedback_deliveries',
    actor: { actorId: 'parent:9', role: 'parent' }, learnerRef: 'student:11',
    context: { requestId: 'request-2', correlationId: 'correlation-2', occurredAt: '2026-08-29T00:00:00.000Z' },
  })
  assert.deepEqual(deliveries.items, [{
    feedbackRef: 'teacher-task-feedback:55', taskRef: 'daily-task:71',
    deliveredAt: '2026-08-29T00:05:00.000Z',
    parentDestination: { kind: 'teacher_task_feedback_detail', learnerRef: 'student:11', taskRef: 'daily-task:71' },
  }])
  assert.equal(deliveries.contractVersion, 1)
  assert.equal(JSON.stringify(deliveries).includes('不向家长泄露的反馈正文'), false)
  store.feedbacks.push({ ...store.feedback, id: 54, feedbackRef: 'teacher-task-feedback:54', deliveredAt: new Date('2026-08-28T00:05:00.000Z') })
  const firstPage = await processor.parentSharedFeedbackDeliveries({
    view: 'parent_shared_feedback_deliveries', actor: { actorId: 'parent:9', role: 'parent' }, learnerRef: 'student:11', limit: 1,
    context: { requestId: 'request-3', correlationId: 'correlation-3', occurredAt: '2026-08-29T00:00:00.000Z' },
  })
  assert.ok(firstPage.nextCursor)
  await assert.rejects(() => processor.parentSharedFeedbackDeliveries({
    view: 'parent_shared_feedback_deliveries', actor: { actorId: 'parent:10', role: 'parent' }, learnerRef: 'student:11', cursor: firstPage.nextCursor!,
    context: { requestId: 'request-4', correlationId: 'correlation-4', occurredAt: '2026-08-29T00:00:00.000Z' },
  }), (error: unknown) => error instanceof Error && (error as any).code === 'invalid_command')
  } finally {
    if (previousSecret === undefined) delete process.env.TEACHER_TASK_V2_CURSOR_SECRET
    else process.env.TEACHER_TASK_V2_CURSOR_SECRET = previousSecret
  }
})

class FakeTeacherTaskV2Store {
  publication = {
    id: 41, teacherId: 7, classId: 1, title: '分数复习', publicationStatus: 'active',
    cancelledAt: null as Date | null, cancelledById: null as number | null, cancellationReason: null as string | null,
  }
  feedback = {
    id: 55, learnerId: 11, dailyTaskId: 71, feedbackRef: 'teacher-task-feedback:55',
    deliveredAt: new Date('2026-08-29T00:05:00.000Z'), message: '不向家长泄露的反馈正文',
  }
  feedbacks = [this.feedback]
  async $transaction<T>(callback: (tx: this) => Promise<T>): Promise<T> { return callback(this) }
  teacherTaskPublication = {
    findUnique: async ({ where }: any) => where.id === this.publication.id ? this.publication : null,
    update: async ({ data }: any) => Object.assign(this.publication, data),
  }
  teacherTaskFeedback = {
    findMany: async () => this.feedbacks,
  }
  teacherTaskTarget = {
    findMany: async () => [],
    findUnique: async () => null,
  }
  teacherTaskPrivateNote = { findUnique: async () => null, create: async () => { throw new Error('unused') } }
  teacherTaskFollowUpProjection = { findMany: async () => [] }
}
