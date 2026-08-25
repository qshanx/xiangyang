import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { TeacherTaskAssignmentHandler, type TeacherTaskStore, type TeacherTaskTransaction } from '../src/learning-core/teacher-task/implementation/teacher-task-assignment-handler'
import { LearningCoreError, type AssignTaskCommand } from '../src/learning-core/public/v1'
import { InterventionHandler } from '../src/learning-core/implementation/intervention-handler'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'

const context = {
  requestId: 'request-1',
  idempotencyKey: 'publish-1',
  correlationId: 'cycle-1',
  occurredAt: '2026-08-25T08:00:00.000Z',
}

const guidance = {
  reason: '巩固本章核心方法',
  estimatedMinutes: 20,
  completionCriteria: '独立完成练习并提交结果',
  nextStep: '完成后进行三题微测',
}

class InMemoryTeacherTaskStore implements TeacherTaskStore {
  publications: any[] = []
  tasks: any[] = []
  feedbacks: any[] = []
  createdInputs: any[] = []
  readonly evidence = new InMemoryLearningEvidence()
  failEvidence = false

  async transaction<T>(callback: (transaction: TeacherTaskTransaction) => Promise<T>): Promise<T> {
    const publications = [...this.publications]
    const tasks = [...this.tasks]
    const feedbacks = [...this.feedbacks]
    const createdInputs = [...this.createdInputs]
    try {
      return await callback({
      findPublicationByIdempotency: async key => this.publications.find(item => item.idempotencyKey === key) || null,
      createPublication: async input => {
        const row = {
          id: this.publications.length + 1,
          ...input,
          stateVersion: 1,
          createdAt: new Date('2026-08-25T08:00:01.000Z'),
        }
        this.publications.push(row)
        return row
      },
      createDailyTasks: async input => {
        this.createdInputs.push(...input)
        for (const task of input) {
          if (!this.tasks.some(item => item.userId === task.userId && item.sourceId === task.sourceId)) {
            this.tasks.push({ id: this.tasks.length + 100, ...task, status: 'pending' })
          }
        }
      },
      recordEvidence: (facts, context) => {
        if (this.failEvidence) throw new Error('evidence_unavailable')
        return this.evidence.record(facts, context)
      },
      findFeedbackByIdempotency: async key => this.feedbacks.find(item => item.idempotencyKey === key) || null,
      createFeedback: async input => {
        const row = {
          id: this.feedbacks.length + 1,
          ...input,
          stateVersion: 1,
          createdAt: new Date('2026-08-25T08:10:00.000Z'),
        }
        this.feedbacks.push(row)
        return row
      },
      })
    } catch (error) {
      this.publications = publications
      this.tasks = tasks
      this.feedbacks = feedbacks
      this.createdInputs = createdInputs
      throw error
    }
  }

  async listPublications(input: { teacherId: number; classId: number }) {
    return this.publications
      .filter(item => item.teacherId === input.teacherId && item.classId === input.classId)
      .map(item => ({ ...item }))
  }

  async findFeedbackTask(input: { dailyTaskId: number }) {
    const task = this.tasks.find(item => item.id === input.dailyTaskId)
    if (!task) return null
    return {
      id: task.id,
      learnerId: task.userId,
      status: task.status,
      sourceType: task.sourceType,
      sourceId: task.sourceId,
      publication: this.publications.find(item => item.id === task.sourceId) || null,
    }
  }

  async listTasks(input: { publicationIds: number[]; learnerIds: number[] }) {
    return this.tasks
      .filter(item => input.publicationIds.includes(item.sourceId) && input.learnerIds.includes(item.userId))
      .map(item => ({ sourceId: item.sourceId, status: item.status }))
  }
}

function createHandler(store = new InMemoryTeacherTaskStore(), classes = ['class:12']) {
  const access = {
    listAuthorizedLearners: async () => ({
      learners: [
        { learnerRef: 'student:8', displayName: '小明', assignments: classes.map(classRef => ({ classRef, className: '一班' })) },
        { learnerRef: 'student:9', displayName: '小红', assignments: classes.map(classRef => ({ classRef, className: '一班' })) },
      ],
      auditRef: 'access-audit:1',
    }),
  }
  return {
    handler: new InterventionHandler(
      {} as any,
      access as any,
      undefined,
      undefined,
      new TeacherTaskAssignmentHandler(access as any, store, { validate: async () => undefined }),
    ),
    store,
  }
}

test('teacher publishes one idempotent task batch through Intervention into every authorized learner daily task', async () => {
  const { handler, store } = createHandler()
  const command: AssignTaskCommand = {
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context,
    classRef: 'class:12',
    title: '完成第四章练习',
    description: '先独立完成，再向 AI 提问。',
    taskType: 'practice',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
    dueAt: '2026-08-26T16:00:00.000Z',
    contentScope: { documentRef: 'document:382', chapterRef: 'document-outline:101' },
  }

  const first = await handler.dispatch(command)
  const replay = await handler.dispatch(command)

  assert.equal(first.publicationRef, 'teacher-task-publication:1')
  assert.equal(first.learnerCount, 2)
  assert.equal(first.replayed, false)
  assert.deepEqual(first.guidance, guidance)
  assert.equal(replay.replayed, true)
  assert.equal(store.publications.length, 1)
  assert.deepEqual(store.createdInputs.map(item => ({
    userId: item.userId,
    sourceType: item.sourceType,
    sourceId: item.sourceId,
    taskType: item.taskType,
  })), [
    { userId: 8, sourceType: 'teacher_assignment', sourceId: 1, taskType: 'practice' },
    { userId: 9, sourceType: 'teacher_assignment', sourceId: 1, taskType: 'practice' },
  ])
  assert.deepEqual((await store.evidence.query({ learnerRef: 'student:8' })).records, [{
    evidenceRef: 'learning-evidence:1',
    correlationId: 'cycle-1',
    idempotencyKey: 'teacher-task-publication:1:student:8',
    learnerRef: 'student:8',
    behaviorType: 'teacher_task_assigned',
    source: { type: 'teacher_task', ref: 'teacher-task-publication:1' },
    contentRefs: ['document:382', 'document-outline:101'],
    knowledgePointRefs: [],
    occurredAt: '2026-08-25T08:00:00.000Z',
    result: {
      status: 'observed',
      stateVersion: 1,
      taskType: 'practice',
      dueAt: '2026-08-26T16:00:00.000Z',
    },
  }])
})

test('teacher task requires complete actionable guidance', async () => {
  const { handler, store } = createHandler()
  await assert.rejects(() => handler.dispatch({
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context,
    classRef: 'class:12',
    title: '缺少完成标准的任务',
    taskType: 'practice',
    guidance: { ...guidance, estimatedMinutes: 0 },
    scheduledFor: '2026-08-26T00:00:00.000Z',
  }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
  assert.equal(store.publications.length, 0)
})

test('teacher task publication rolls back when its evidence cannot be appended', async () => {
  const { handler, store } = createHandler()
  store.failEvidence = true
  await assert.rejects(() => handler.dispatch({
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context,
    classRef: 'class:12',
    title: '证据不可用时不能半发布',
    taskType: 'practice',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
  }), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
  assert.equal(store.publications.length, 0)
  assert.equal(store.tasks.length, 0)
})

test('teacher gives idempotent feedback only after an assigned learner completes the task', async () => {
  const { handler, store } = createHandler()
  await handler.dispatch({
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context,
    classRef: 'class:12',
    title: '完成第一章练习',
    taskType: 'practice',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
  })
  const task = store.tasks[0]
  await assert.rejects(() => handler.dispatch({
    type: 'send_teacher_task_feedback',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context: { ...context, idempotencyKey: 'feedback-1' },
    taskRef: `daily-task:${task.id}`,
    message: '请先完成任务再查看反馈。',
  }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state')

  task.status = 'completed'
  const command = {
    type: 'send_teacher_task_feedback' as const,
    actor: { actorId: 'teacher:4', role: 'teacher' as const },
    context: { ...context, idempotencyKey: 'feedback-1' },
    taskRef: `daily-task:${task.id}`,
    message: '解题步骤完整，下一步做三题微测。',
  }
  const first = await handler.dispatch(command)
  const replay = await handler.dispatch(command)

  assert.deepEqual(first, {
    kind: 'teacher_task_feedback',
    feedbackRef: 'teacher-task-feedback:1',
    teacherRef: 'teacher:4',
    learnerRef: 'student:8',
    taskRef: `daily-task:${task.id}`,
    message: '解题步骤完整，下一步做三题微测。',
    correlationId: 'cycle-1',
    stateVersion: 1,
    createdAt: '2026-08-25T08:10:00.000Z',
    replayed: false,
  })
  assert.equal(replay.replayed, true)
  assert.equal(store.feedbacks.length, 1)
  const feedbackEvidence = (await store.evidence.query({ learnerRef: 'student:8' })).records
    .find(record => record.behaviorType === 'teacher_task_feedback_received')
  assert.deepEqual(feedbackEvidence, {
    evidenceRef: 'learning-evidence:3',
    correlationId: 'cycle-1',
    causationId: 'teacher-task-publication:1',
    idempotencyKey: 'teacher-task-feedback:1',
    learnerRef: 'student:8',
    behaviorType: 'teacher_task_feedback_received',
    source: { type: 'teacher_task', ref: 'teacher-task-feedback:1' },
    contentRefs: [],
    knowledgePointRefs: [],
    occurredAt: '2026-08-25T08:00:00.000Z',
    result: { status: 'observed', stateVersion: 1, taskRef: `daily-task:${task.id}` },
    evidence: { refs: ['teacher-task-publication:1'] },
  })
  assert.equal(JSON.stringify(feedbackEvidence).includes(command.message), false)
})

test('teacher worklist aggregates task completion only for the authorized class roster', async () => {
  const { handler, store } = createHandler()
  await handler.dispatch({
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context,
    classRef: 'class:12',
    title: '复习错题',
    taskType: 'review',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
  })
  store.tasks[0].status = 'completed'
  store.tasks[1].status = 'skipped'
  const worklist = await handler.progress({
    view: 'teacher_task_worklist',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    classRef: 'class:12',
    context: { requestId: 'read-1', correlationId: 'cycle-2', occurredAt: '2026-08-25T08:00:00.000Z' },
  })

  assert.deepEqual(worklist.publications.map(item => ({
    title: item.title,
    pending: item.pendingCount,
    completed: item.completedCount,
    skipped: item.skippedCount,
  })), [{ title: '复习错题', pending: 0, completed: 1, skipped: 1 }])
})

test('teacher cannot publish across a class missing from the authorized roster', async () => {
  const { handler, store } = createHandler(undefined, ['class:12'])
  await assert.rejects(() => handler.dispatch({
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context,
    classRef: 'class:13',
    title: '越权任务',
    taskType: 'daily',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
  }), (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden')
  assert.equal(store.publications.length, 0)
})

test('idempotency key cannot be reused for a different teacher task', async () => {
  const { handler } = createHandler()
  const base: AssignTaskCommand = {
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context,
    classRef: 'class:12',
    title: '第一份任务',
    taskType: 'daily',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
  }
  await handler.dispatch(base)
  await assert.rejects(() => handler.dispatch({ ...base, title: '另一份任务' }), (error: unknown) => (
    error instanceof LearningCoreError && error.code === 'idempotency_conflict'
  ))
})
