import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { TeacherTaskAssignmentHandler, type TeacherTaskStore, type TeacherTaskTransaction } from '../src/learning-core/teacher-task/implementation/teacher-task-assignment-handler'
import {
  LearningCoreError,
  type AssignTaskCommand,
  type Intervention,
  type LearningProjection,
} from '../src/learning-core/public/v1'
import { InterventionHandler } from '../src/learning-core/implementation/intervention-handler'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { InMemoryLearningAccessRelations } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'
import { InMemoryLearnerInsightStore } from '../src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'
import { InMemoryLearningProjectionFreshness } from '../src/learning-core/projection/adapters/in-memory/in-memory-learning-projection-freshness'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'

process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'teacher-task-interface-source-version-secret-at-least-32'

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
  targets: any[] = []
  questionPreviewClaims: any[] = []
  createdInputs: any[] = []
  completionEvidence: Array<{ taskRef: string; evidenceRef: string }> = []
  readonly evidence = new InMemoryLearningEvidence()
  failEvidence = false

  async findPublicationByIdempotency(key: string) { return this.publications.find(item => item.idempotencyKey === key) || null }

  async transaction<T>(callback: (transaction: TeacherTaskTransaction) => Promise<T>): Promise<T> {
    const publications = [...this.publications]
    const tasks = [...this.tasks]
    const feedbacks = [...this.feedbacks]
    const questionPreviewClaims = [...this.questionPreviewClaims]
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
      findDailyTasksForPublication: async input => this.tasks
        .filter(item => item.sourceId === input.publicationId && input.learnerIds.includes(item.userId))
        .map(item => ({ id: item.id, learnerId: item.userId })),
      createV2Targets: async input => { this.targets.push(...input) },
      claimQuestionPreview: async input => {
        this.questionPreviewClaims.push(input)
        return { questionSelectionRef: 'question-selection:0000000000000000000000000000000000000000' }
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
      this.questionPreviewClaims = questionPreviewClaims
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
      .map(item => ({
        taskRef: `daily-task:${item.id}`,
        learnerRef: `student:${item.userId}`,
        publicationId: item.sourceId,
        status: item.status,
      }))
  }

  async listTaskCompletionEvidence(input: { taskRefs: string[] }) {
    return this.completionEvidence.filter(item => input.taskRefs.includes(item.taskRef))
  }
}

function createHandler(
  store = new InMemoryTeacherTaskStore(),
  classes = ['class:12'],
  learnerIds = [8, 9],
  accessOverride?: any,
  contentCatalog?: any,
) {
  const defaultAccess = {
    authorize: async ({ actor, learnerRef }: any) => ({
      decision: actor.role === 'student' && actor.actorId === learnerRef ? 'allow' : 'deny',
    }),
    listAuthorizedLearners: async () => ({
      learners: learnerIds.map(id => ({
        learnerRef: `student:${id}`,
        displayName: `学生${id}`,
        assignments: classes.map(classRef => ({ classRef, className: '一班' })),
      })),
      auditRef: 'access-audit:1',
    }),
  }
  const access = accessOverride || defaultAccess
  const taskReader = {
    listToday: async ({ learnerRef, scheduledFor }: any) => store.tasks
      .filter(task => `student:${task.userId}` === learnerRef && task.taskDate.toISOString() === scheduledFor)
      .map(task => ({
        taskRef: `daily-task:${task.id}`,
        taskType: task.taskType,
        title: task.title,
        description: task.description ?? null,
        status: task.status,
        scheduledFor: task.taskDate.toISOString(),
        correlationId: task.correlationId,
        taskOrigin: task.sourceType === 'teacher_assignment'
          ? { kind: 'teacher' as const, publicationRef: `teacher-task-publication:${task.sourceId}` }
          : undefined,
      })),
  }
  const taskCompletion = {
    complete: async (request: any) => {
      const task = store.tasks.find(item => `daily-task:${item.id}` === request.taskRef)
      if (!task || `student:${task.userId}` !== request.learnerRef) {
        throw new LearningCoreError('not_found', '学习任务不存在')
      }
      task.status = 'completed'
      const receipt = await store.evidence.record([{
        idempotencyKey: `complete:${request.context.idempotencyKey}`,
        learnerRef: request.learnerRef,
        behaviorType: 'task_completed',
        source: { type: 'task', ref: request.taskRef },
        contentRefs: [request.taskRef],
        knowledgePointRefs: [],
        occurredAt: request.context.occurredAt,
        result: { status: 'completed', stateVersion: 1, taskType: task.taskType },
      }], request.context)
      const evidenceRefs = receipt.results.map(result => result.evidenceRef)
      store.completionEvidence.push(...evidenceRefs.map(evidenceRef => ({ taskRef: request.taskRef, evidenceRef })))
      return {
        stateVersion: 1,
        completedAt: request.context.occurredAt,
        taskType: task.taskType,
        evidenceRefs,
        correlationId: request.context.correlationId,
      }
    },
  }
  return {
    handler: new InterventionHandler(
      taskCompletion,
      access as any,
      undefined,
      taskReader,
      new TeacherTaskAssignmentHandler(access as any, store, { validate: async () => undefined }, { scope: async () => { throw new Error('not used') }, localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }), range: async () => ({ timezone: 'Asia/Shanghai', localStart: '2026-08-28', localEnd: '2026-08-28', periodStart: '2026-08-27T16:00:00.000Z', periodEnd: '2026-08-28T16:00:00.000Z', localDayCount: 1, policyVersion: 1 }) } as any, contentCatalog),
    ),
    store,
    access,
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

test('v2 assignment claims one ContentCatalog receipt then atomically persists target rows', async () => {
  const previous = process.env.TEACHER_INTERVENTION_V2_MODE
  process.env.TEACHER_INTERVENTION_V2_MODE = 'enabled'
  const calls: any[] = []
  const resolution = {
    resolutionRef: 'teacher-task-scope-resolution:1', kind: 'knowledge_targets' as const, classRef: 'class:12',
    contentSnapshot: { documentRef: 'document:1', documentVersionRef: 'document-version:1', displayTitleSnapshot: '第一章' },
    targets: [{ knowledgePointRef: 'knowledge-point:3', knowledgePointDisplayNameSnapshot: '分数', lessonRef: 'lesson:2', lessonDisplayNameSnapshot: '第一课', bindingRef: 'course-content-binding:4', bindingVersion: 2 }],
    resolvedAt: '2026-08-25T08:00:00.000Z', expiresAt: '2026-08-25T08:10:00.000Z', contentHash: 'a'.repeat(64),
  }
  try {
    const { handler, store } = createHandler(undefined, undefined, undefined, undefined, {
      resolveTeacherTaskScope: async (command: any) => { calls.push(['resolve', command]); return resolution },
      claimTeacherTaskScopeResolution: async (command: any) => { calls.push(['claim', command]); return resolution },
    })
    const command: AssignTaskCommand = {
      type: 'assign', actor: { actorId: 'teacher:4', role: 'teacher' },
      context: { ...context, idempotencyKey: 'publish-v2' }, classRef: 'class:12', title: '分数复习', taskType: 'practice', guidance,
      scheduledFor: '2026-08-26T00:00:00.000Z', contractVersion: 2, kind: 'knowledge_targets',
      contentSelection: { kind: 'versioned', documentVersionRef: 'document-version:1' },
      knowledgePointTargets: [{ knowledgePointRef: 'knowledge-point:3', bindingRef: 'course-content-binding:4' }],
      questionPreviewRef: 'teacher-task-question-preview:11111111-1111-1111-1111-111111111111',
    }
    await handler.dispatch(command)
    const replay = await handler.dispatch(command)
    assert.equal(calls[0][0], 'resolve')
    assert.equal(calls[1][0], 'claim')
    assert.equal(calls[0][1].requestFingerprintV2, calls[1][1].requestFingerprintV2)
    assert.equal(calls.length, 2)
    assert.equal(replay.replayed, true)
    assert.equal(store.publications[0].resolutionRef, resolution.resolutionRef)
    assert.equal(store.targets.length, 2)
    assert.equal(store.targets[0].targets[0].knowledgePointRef, 'knowledge-point:3')
    assert.deepEqual(store.questionPreviewClaims, [{
      previewRef: 'teacher-task-question-preview:11111111-1111-1111-1111-111111111111',
      publicationId: 1,
      teacherId: 4,
      classId: 12,
      lessonRef: 'lesson:2',
      knowledgePointRef: 'knowledge-point:3',
    }])
  } finally {
    if (previous === undefined) delete process.env.TEACHER_INTERVENTION_V2_MODE
    else process.env.TEACHER_INTERVENTION_V2_MODE = previous
  }
})

test('cross-role smoke: teacher publishes, student reads and completes, then teacher sees completion', async () => {
  const { handler } = createHandler()
  const publication = await handler.dispatch({
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context: { ...context, idempotencyKey: 'cross-role-publish', correlationId: 'cross-role-cycle' },
    classRef: 'class:12',
    learnerRefs: ['student:8'],
    title: '跨角色任务',
    taskType: 'practice',
    guidance,
    scheduledFor: '2026-08-25T00:00:00.000Z',
    contentScope: { documentRef: 'document:382', chapterRef: 'document-outline:101' },
  })

  assert.equal(publication.publicationRef, 'teacher-task-publication:1')
  const beforeCompletion = await handler.progress({
    view: 'learner_today_tasks',
    actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'cross-role-read-pending', correlationId: publication.correlationId, occurredAt: context.occurredAt },
  })
  assert.deepEqual(beforeCompletion.tasks.map(task => ({ taskRef: task.taskRef, status: task.status, taskOrigin: task.taskOrigin })), [{
    taskRef: 'daily-task:100',
    status: 'pending',
    taskOrigin: { kind: 'teacher', publicationRef: publication.publicationRef },
  }])

  const completion = await handler.dispatch({
    type: 'complete_task',
    actor: { actorId: 'student:8', role: 'student' },
    context: { ...context, idempotencyKey: 'cross-role-complete', correlationId: publication.correlationId },
    taskRef: 'daily-task:100',
  })
  assert.equal(completion.status, 'completed')
  const afterCompletion = await handler.progress({
    view: 'learner_today_tasks',
    actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'cross-role-read-completed', correlationId: publication.correlationId, occurredAt: context.occurredAt },
  })
  assert.equal(afterCompletion.tasks[0]?.status, 'completed')

  const worklist = await handler.progress({
    view: 'teacher_task_worklist',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    classRef: 'class:12',
    context: { requestId: 'cross-role-worklist', correlationId: publication.correlationId, occurredAt: context.occurredAt },
  })
  assert.equal(worklist.publications[0]?.completedCount, 1)
  assert.equal(worklist.publications[0]?.completionRate, 1)
})

test('teacher publishes an authorized filtered group or one learner without creating tasks for the rest of the class', async () => {
  const { handler, store } = createHandler()
  const command: AssignTaskCommand = {
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context: { ...context, idempotencyKey: 'publish-selected-learner' },
    classRef: 'class:12',
    learnerRefs: ['student:9'],
    title: '补做错题订正',
    taskType: 'review',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
  }

  const first = await handler.dispatch(command)
  const replay = await handler.dispatch(command)

  assert.equal(first.learnerCount, 1)
  assert.equal(replay.replayed, true)
  assert.deepEqual(store.tasks.map(item => item.userId), [9])
  assert.deepEqual((await store.evidence.query({ learnerRef: 'student:8' })).records, [])
  assert.equal((await store.evidence.query({ learnerRef: 'student:9' })).records[0].behaviorType, 'teacher_task_assigned')
  const worklist = await handler.progress({
    view: 'teacher_task_worklist',
    actor: command.actor,
    classRef: command.classRef,
    context: { requestId: 'read-selected-learner', correlationId: 'cycle-selected-learner', occurredAt: context.occurredAt },
  })
  assert.equal(worklist.publications[0].learnerCount, 1)
})

test('teacher cannot publish a selected learner outside the authorized class roster', async () => {
  const { handler, store } = createHandler()
  await assert.rejects(() => handler.dispatch({
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context: { ...context, idempotencyKey: 'publish-outside-roster' },
    classRef: 'class:12',
    learnerRefs: ['student:99'],
    title: '越权筛选任务',
    taskType: 'practice',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
  }), (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden')
  assert.equal(store.publications.length, 0)
  assert.equal(store.tasks.length, 0)
})

test('teacher task idempotency treats a selected learner set as unordered but rejects a different set', async () => {
  const { handler, store } = createHandler()
  const command: AssignTaskCommand = {
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context: { ...context, idempotencyKey: 'publish-unordered-group' },
    classRef: 'class:12',
    learnerRefs: ['student:9', 'student:8'],
    title: '筛选组巩固练习',
    taskType: 'practice',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
  }
  await handler.dispatch(command)
  const replay = await handler.dispatch({ ...command, learnerRefs: ['student:8', 'student:9'] })

  assert.equal(replay.replayed, true)
  assert.equal(store.publications.length, 1)
  assert.deepEqual(store.tasks.map(task => task.userId), [8, 9])
  await assert.rejects(() => handler.dispatch({ ...command, learnerRefs: ['student:8'] }), (error: unknown) => (
    error instanceof LearningCoreError && error.code === 'idempotency_conflict'
  ))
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

test('teacher worklist returns authoritative completion, incomplete learners and effect evidence for a filtered group', async () => {
  const { handler, store } = createHandler(undefined, ['class:12'], [8, 9, 10])
  await handler.dispatch({
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context: { ...context, idempotencyKey: 'publish-effect-worklist' },
    classRef: 'class:12',
    learnerRefs: ['student:10', 'student:8'],
    title: '筛选组巩固',
    taskType: 'practice',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
  })
  store.tasks.find(task => task.userId === 8).status = 'completed'
  store.completionEvidence = [{ taskRef: 'daily-task:100', evidenceRef: 'learning-evidence:72' }]

  const worklist = await handler.progress({
    view: 'teacher_task_worklist',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    classRef: 'class:12',
    context: { requestId: 'read-effect-worklist', correlationId: 'cycle-effect-worklist', occurredAt: context.occurredAt },
  })

  assert.equal(worklist.publications[0].learnerCount, 2)
  assert.equal(worklist.publications[0].completionRate, 0.5)
  assert.deepEqual(worklist.publications[0].incompleteLearnerRefs, ['student:10'])
  assert.deepEqual(worklist.publications[0].effectEvidenceRefs, ['learning-evidence:72'])

  store.completionEvidence = []
  const withoutEvidence = await handler.progress({
    view: 'teacher_task_worklist',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    classRef: 'class:12',
    context: { requestId: 'read-empty-effect-worklist', correlationId: 'cycle-effect-worklist', occurredAt: context.occurredAt },
  })
  assert.deepEqual(withoutEvidence.publications[0].effectEvidenceRefs, [])
})

test('teacher worklist fails closed before counting malformed persisted task or evidence identities', async () => {
  const { handler, store } = createHandler()
  await handler.dispatch({
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context: { ...context, idempotencyKey: 'publish-malformed-worklist' },
    classRef: 'class:12',
    title: '任务数据校验',
    taskType: 'practice',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
  })
  store.tasks[0].status = 'unknown'
  await assert.rejects(() => handler.progress({
    view: 'teacher_task_worklist', actor: { actorId: 'teacher:4', role: 'teacher' }, classRef: 'class:12',
    context: { requestId: 'read-malformed-task', correlationId: 'cycle-malformed-task', occurredAt: context.occurredAt },
  }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state')

  store.tasks[0].status = 'completed'
  store.completionEvidence = [{ taskRef: 'daily-task:100', evidenceRef: 'evidence:bad' }]
  await assert.rejects(() => handler.progress({
    view: 'teacher_task_worklist', actor: { actorId: 'teacher:4', role: 'teacher' }, classRef: 'class:12',
    context: { requestId: 'read-malformed-evidence', correlationId: 'cycle-malformed-evidence', occurredAt: context.occurredAt },
  }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state')
})

test('tracer: public teacher worklist discovery drives filtered publication, completion and recovery', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([{
    idempotencyKey: 'tracer-discovery-evidence',
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: 'micro-assessment:41-1' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: context.occurredAt,
    result: { status: 'completed', stateVersion: 1, score: 67, correct: false },
  }], {
    requestId: 'tracer-discovery-evidence',
    correlationId: 'tracer-discovery-cycle',
  })
  const insight = new LearnerInsightHandler(new InMemoryLearnerInsightStore(), evidence)
  await insight.consume({
    eventId: 'learning-evidence-recorded:tracer-1',
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: 'learning-evidence:1',
    stateVersion: 1,
    correlationId: 'tracer-discovery-cycle',
    occurredAt: context.occurredAt,
    payload: {
      evidenceRef: 'learning-evidence:1',
      learnerRef: 'student:8',
      behaviorType: 'practice_submitted',
      source: { type: 'practice', ref: 'micro-assessment:41-1' },
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      result: { status: 'completed', stateVersion: 1, score: 67, correct: false },
    },
  })
  const relations = new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'teacher:4', roles: ['teacher'], active: true }],
    learners: [
      { learnerRef: 'student:8', displayName: '小林', active: true },
      { learnerRef: 'student:9', displayName: '小周', active: true },
      { learnerRef: 'student:10', displayName: '小陈', active: true },
    ],
    teachingAssignments: [8, 9, 10].map(id => ({
      instructorRef: 'teacher:4', learnerRef: `student:${id}`, classRef: 'class:12',
      className: '一班', assignmentRole: 'head_teacher' as const,
    })),
  })
  const access = new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations)
  const projection = new LearningProjectionHandler(
    access,
    insight,
    new InMemoryLearningProjectionFreshness({ 'student:8': 1 }),
  )
  const { handler } = createHandler(undefined, ['class:12'], [8, 9, 10], access)
  const learningProjection: LearningProjection = projection
  const intervention: Intervention = handler
  const discovery = await learningProjection.read({
    view: 'teacher_worklist',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    classRef: 'class:12',
    context: { requestId: 'tracer-discovery', correlationId: 'tracer-discovery-cycle', occurredAt: context.occurredAt },
  })
  assert.equal(discovery.view, 'teacher_worklist')
  const targetLearnerRefs = discovery.learners
    .filter(learner => learner.attention !== 'none')
    .slice(0, 2)
    .map(learner => learner.learnerRef)
  assert.deepEqual(new Set(targetLearnerRefs), new Set(['student:8', 'student:10']))
  const publication = await intervention.dispatch({
    type: 'assign',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    context: { ...context, idempotencyKey: 'tracer-publish' },
    classRef: 'class:12',
    learnerRefs: targetLearnerRefs,
    title: '依据班级工作清单巩固',
    taskType: 'practice',
    guidance,
    scheduledFor: '2026-08-26T00:00:00.000Z',
    contentScope: { documentRef: 'document:382', chapterRef: 'document-outline:101' },
  })
  const completion = await intervention.dispatch({
    type: 'complete_task',
    actor: { actorId: 'student:8', role: 'student' },
    context: { ...context, idempotencyKey: 'tracer-complete', correlationId: publication.correlationId },
    taskRef: 'daily-task:100',
  })
  const recovered = await intervention.progress({
    view: 'teacher_task_worklist',
    actor: { actorId: 'teacher:4', role: 'teacher' },
    classRef: 'class:12',
    context: { requestId: 'tracer-recover', correlationId: publication.correlationId, occurredAt: context.occurredAt },
  })

  assert.deepEqual(completion.evidenceRefs, ['learning-evidence:3'])
  assert.deepEqual(recovered.publications[0].incompleteLearnerRefs, ['student:10'])
  assert.deepEqual(recovered.publications[0].effectEvidenceRefs, completion.evidenceRefs)
  assert.equal(recovered.publications[0].completionRate, 0.5)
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

test('V2 worklist reads fixed targets for every authorized class publication by default and honors explicit off', async () => {
  const store = new InMemoryTeacherTaskStore()
  const access = {
    listAuthorizedClasses: async () => ({
      classes: [{ classRef: 'class:12', displayName: '一班', learnerCount: 0, accessScope: { role: 'head_teacher' as const, coverage: 'class_summary' as const } }],
      auditRef: 'access-audit:class-12',
    }),
    listAuthorizedLearners: async () => ({
      learners: [8, 9].map(id => ({ learnerRef: `student:${id}`, assignments: [{ classRef: 'class:12' }] })),
      auditRef: 'access-audit:class-12',
    }),
  }
  const { handler } = createHandler(store, ['class:12'], [8, 9], access)
  const batchRows = [{
    id: 7, teacherId: 5, classId: 12, title: '历史任务', taskType: 'practice', guidance,
    scheduledFor: new Date('2026-08-26T00:00:00.000Z'), dueAt: null, correlationId: 'c', stateVersion: 2,
    createdAt: new Date('2026-08-25T00:00:00.000Z'), updatedAt: new Date('2026-08-27T00:00:00.000Z'), commandFingerprint: 'x',
    publicationStatus: 'active', cancelledAt: null, publisherDisplayNameSnapshot: '王老师', feedbacks: [],
    targets: [{ learnerId: 8, dailyTaskId: 100, dailyTask: { status: 'pending' }, knowledgeTargets: [{ knowledgePointRef: 'knowledge-point:1', knowledgePointDisplayNameSnapshot: '分数' }], followUpProjections: [{ followUpStep: 'awaiting_completion', effect: 'pending', updatedAt: new Date('2026-08-27T00:00:00.000Z') }] }],
  }]
  ;(store as any).listBatchWorklistV2 = async () => ({
    asOf: batchRows[0].updatedAt, sourceFence: { publicationCount: 1, targetCount: 1, followUpProjectionCount: 1, feedbackCount: 0, correctionRoundCount: 0, maxPublicationStateVersion: 2, updatedAt: batchRows[0].updatedAt },
    summary: { batches: { active: 1, needsAction: 0, ended: 0 }, targetDenominator: 1, targets: Object.fromEntries(['pending', 'correctionPending', 'followUpInProgress', 'needsReinforcement', 'incompleteFollowUp', 'temporarilyUnavailable', 'feedbackPending'].map(key => [key, { denominator: 1, values: { matching: key === 'pending' ? 1 : 0, notMatching: key === 'pending' ? 0 : 1 }, unknown: 0, completeness: 'complete' }])), completeness: 'complete', updatedAt: batchRows[0].updatedAt },
    rows: batchRows, hasMore: true,
  })
  const query: any = { view: 'teacher_task_worklist', contractVersion: 2, actor: { actorId: 'teacher:4', role: 'teacher' }, classRef: 'class:12', context: { requestId: 'v2-read', correlationId: 'v2-cycle', occurredAt: '2026-08-27T00:00:00.000Z' } }
  const previous = process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE
  const previousKeys = process.env.TEACHER_TASK_BATCH_WORKLIST_CURSOR_KEYS
  delete process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE
  process.env.TEACHER_TASK_BATCH_WORKLIST_CURSOR_KEYS = `active:${Buffer.alloc(32, 7).toString('base64')}`
  const result: any = await handler.progress(query)
  assert.equal(result.contractVersion, 2)
  assert.equal(result.publications[0].publicationRef, 'teacher-task-publication:7')
  assert.equal(result.publications[0].targetSummary.learnerCount, 1)
  assert.equal(result.publications[0].targetSummary.kind, 'learners')
  assert.equal(result.publications[0].publisher.displayName, '王老师')
  assert.equal('effectEvidenceRefs' in result.publications[0], false)
  process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE = 'off'
  await assert.rejects(() => handler.progress(query), (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
  process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE = 'enabled'
  await assert.rejects(
    () => handler.progress({ ...query, cursor: `${result.nextCursor}.unexpected` }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
  const previousShadowAllowlist = process.env.TEACHER_TASK_BATCH_WORKLIST_SHADOW_ALLOWLIST
  process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE = 'shadow'
  process.env.TEACHER_TASK_BATCH_WORKLIST_SHADOW_ALLOWLIST = 'teacher:4'
  const shadowResponse: any = await handler.progress({ ...query, contractVersion: undefined })
  assert.equal(shadowResponse.contractVersion, undefined)
  await assert.rejects(
    () => handler.progress(query),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
  if (previous === undefined) delete process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE
  else process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE = previous
  if (previousKeys === undefined) delete process.env.TEACHER_TASK_BATCH_WORKLIST_CURSOR_KEYS
  else process.env.TEACHER_TASK_BATCH_WORKLIST_CURSOR_KEYS = previousKeys
  if (previousShadowAllowlist === undefined) delete process.env.TEACHER_TASK_BATCH_WORKLIST_SHADOW_ALLOWLIST
  else process.env.TEACHER_TASK_BATCH_WORKLIST_SHADOW_ALLOWLIST = previousShadowAllowlist
})
