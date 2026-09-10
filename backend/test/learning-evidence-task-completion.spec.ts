process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaTaskCompletionProcessor } from '../src/learning-core/adapters/prisma/prisma-task-completion-processor'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { InterventionHandler } from '../src/learning-core/implementation/intervention-handler'

test('Intervention atomically completes a daily task and records task_completed evidence', async () => {
  let task = {
    id: 77,
    userId: 8,
    taskType: 'review',
    sourceType: 'auto_generate',
    sourceId: 41,
    status: 'pending',
    completedAt: null as Date | null,
  }
  let evidenceRows: any[] = []
  let outboxRows: any[] = []
  let transactionCount = 0
  const store: any = {
    $transaction: async (work: (
      transaction: any,
      rawTransaction: any,
    ) => Promise<unknown>) => {
      transactionCount++
      const taskSnapshot = { ...task }
      const evidenceSnapshot = [...evidenceRows]
      const outboxSnapshot = [...outboxRows]
      try {
        return await work(store, store)
      } catch (error) {
        task = taskSnapshot
        evidenceRows = evidenceSnapshot
        outboxRows = outboxSnapshot
        throw error
      }
    },
    studyTasksDaily: {
      findFirst: async ({ where }: any) => (
        task.id === where.id && task.userId === where.userId ? { ...task } : null
      ),
      updateMany: async ({ where, data }: any) => {
        const matches = task.id === where.id
          && task.userId === where.userId
          && task.status === where.status
          && task.completedAt === where.completedAt
        if (!matches) return { count: 0 }
        task = { ...task, ...data }
        return { count: 1 }
      },
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => evidenceRows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        if (evidenceRows.some(row => row.idempotencyKey === data[0].idempotencyKey)) {
          return { count: 0 }
        }
        evidenceRows.push({ id: evidenceRows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async ({ where, take }: any) => evidenceRows
        .filter(row => row.learnerId === where.learnerId)
        .filter(row => !where.idempotencyKey || row.idempotencyKey === where.idempotencyKey)
        .filter(row => !where.sourceRef || row.sourceRef === where.sourceRef)
        .filter(row => !where.behaviorType || where.behaviorType.in.includes(row.behaviorType))
        .slice(0, take),
    },
    learningEventOutbox: {
      createMany: async ({ data }: any) => {
        outboxRows.push({ id: outboxRows.length + 1, ...data[0] })
        return { count: 1 }
      },
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(store)
  const intervention = new InterventionHandler(new PrismaTaskCompletionProcessor(
    store,
    evidence,
    transaction => evidence.inTransaction(transaction),
  ))

  const outcome = await intervention.dispatch({
    type: 'complete_task',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-task-1',
      idempotencyKey: 'complete-task-1',
      correlationId: 'cycle-task-1',
      occurredAt: '2026-08-24T08:30:00.000Z',
    },
    taskRef: 'daily-task:77',
  })
  const recorded = await evidence.query({
    learnerRef: 'student:8',
    behaviorTypes: ['task_completed'],
  })

  assert.deepEqual(outcome, {
    taskRef: 'daily-task:77',
    learnerRef: 'student:8',
    correlationId: 'cycle-task-1',
    stateVersion: 1,
    status: 'completed',
    completedAt: '2026-08-24T08:30:00.000Z',
    evidenceRefs: ['learning-evidence:1'],
  })
  assert.equal(transactionCount, 1)
  assert.equal(task.status, 'completed')
  assert.deepEqual(task.completedAt, new Date('2026-08-24T08:30:00.000Z'))
  assert.equal(outboxRows.length, 1)
  assert.equal(outboxRows[0].eventType, 'learning-evidence.recorded.v1')
  assert.deepEqual(recorded.records, [{
    evidenceRef: 'learning-evidence:1',
    correlationId: 'cycle-task-1',
    idempotencyKey: 'complete-task-1',
    learnerRef: 'student:8',
    behaviorType: 'task_completed',
    source: { type: 'task', ref: 'daily-task:77' },
    contentRefs: ['daily-task:77', 'lesson:41'],
    knowledgePointRefs: [],
    occurredAt: '2026-08-24T08:30:00.000Z',
    result: {
      status: 'completed',
      stateVersion: 1,
      taskType: 'review',
    },
    evidence: {
      refs: ['lesson:41'],
      inputHash: recorded.records[0].evidence?.inputHash,
    },
  }])
})

test('task completion replays the original outcome without a second transaction', async () => {
  const harness = createHarness()
  const command = taskCommand()

  const first = await harness.intervention.dispatch(command)
  const replay = await harness.intervention.dispatch({
    ...command,
    context: { ...command.context, requestId: 'request-task-retry' },
  })

  assert.deepEqual(replay, first)
  assert.equal(harness.state.transactionCount, 1)
  assert.equal(harness.state.evidenceRows.length, 1)
})

test('reusing a task-completion idempotency key for another task is rejected', async () => {
  const harness = createHarness([77, 78])
  const command = taskCommand()
  await harness.intervention.dispatch(command)

  await assert.rejects(
    () => harness.intervention.dispatch({ ...command, taskRef: 'daily-task:78' }),
    (error: any) => error?.code === 'idempotency_conflict',
  )

  assert.equal(harness.state.tasks[1].status, 'pending')
  assert.equal(harness.state.evidenceRows.length, 1)
})

test('a teacher-assigned task preserves its publication cycle and textbook scope in completion evidence', async () => {
  const harness = createHarness()
  harness.state.tasks[0].sourceType = 'teacher_assignment'
  harness.state.tasks[0].sourceId = 11
  harness.state.publications.push({
    id: 11,
    correlationId: 'cycle-teacher-11',
    contentScope: {
      documentRef: 'document:382',
      chapterRef: 'document-outline:101',
    },
    guidance: {
      reason: '巩固第一章基础',
      estimatedMinutes: 20,
      completionCriteria: '独立完成并提交',
      nextStep: '完成后进入微测',
    },
  })

  const outcome = await harness.intervention.dispatch({
    ...taskCommand(),
    managedCompletion: 'learning_round',
    context: {
      ...taskCommand().context,
      idempotencyKey: 'complete-teacher-task-77',
      correlationId: 'browser-request-cycle',
    },
  })
  const recorded = await harness.evidence.query({
    learnerRef: 'student:8',
    idempotencyKey: 'complete-teacher-task-77',
    limit: 1,
  })

  assert.equal(outcome.correlationId, 'cycle-teacher-11')
  assert.deepEqual(recorded.records[0].contentRefs, [
    'daily-task:77',
    'document:382',
    'document-outline:101',
  ])
  assert.equal(recorded.records[0].correlationId, 'cycle-teacher-11')
  assert.equal(recorded.records[0].causationId, 'teacher-task-publication:11')
})

test('a scheduled retest task can only be completed by its trusted retest submission', async () => {
  const harness = createHarness()
  harness.state.tasks[0].sourceType = 'spaced_retest'
  harness.state.tasks[0].sourceId = 62

  await assert.rejects(
    () => harness.intervention.dispatch(taskCommand()),
    (error: any) => error?.code === 'forbidden',
  )
  await assert.rejects(
    () => harness.intervention.dispatch({ ...taskCommand(), managedCompletion: 'spaced_retest' }),
    (error: any) => error?.code === 'invalid_state',
  )
  assert.equal(harness.state.tasks[0].status, 'pending')

  const schedule = await harness.evidence.record([{
    idempotencyKey: 'schedule-retest-77',
    learnerRef: 'student:8',
    behaviorType: 'retest_scheduled',
    source: { type: 'task', ref: 'daily-task:77' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: [],
    occurredAt: '2026-08-24T09:00:00.000Z',
    result: {
      status: 'completed',
      earliestAt: '2026-08-27T00:00:00.000Z',
      latestAt: '2026-08-31T23:59:59.999Z',
    },
    evidence: { refs: ['learning-evidence:62'] },
  }], {
    requestId: 'request-schedule',
    correlationId: 'cycle-retest-77',
    causationId: 'learning-evidence:62',
  })

  await assert.rejects(
    () => harness.intervention.dispatch({ ...taskCommand(), managedCompletion: 'spaced_retest' }),
    (error: any) => error?.code === 'invalid_state',
  )
  assert.equal(harness.state.tasks[0].status, 'pending')

  const retest = await harness.evidence.record([{
    idempotencyKey: 'submit-retest-77',
    learnerRef: 'student:8',
    behaviorType: 'retest_submitted',
    source: { type: 'task', ref: 'daily-task:77' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-27T09:00:00.000Z',
    result: { status: 'completed', score: 100, correct: true },
    evidence: {
      refs: ['question:1', 'question:2', 'question:3'],
      assessment: {
        items: [
          { questionRef: 'question:1', correct: true },
          { questionRef: 'question:2', correct: true },
          { questionRef: 'question:3', correct: true },
        ],
      },
    },
  }], {
    requestId: 'request-retest',
    correlationId: 'cycle-retest-77',
    causationId: schedule.results[0].evidenceRef,
  })
  const command = taskCommand()
  const outcome = await harness.intervention.dispatch({
    ...command,
    managedCompletion: 'spaced_retest',
    context: {
      ...command.context,
      idempotencyKey: 'complete-retest-77',
      correlationId: 'cycle-retest-77',
      causationId: retest.results[0].evidenceRef,
    },
  })

  assert.equal(outcome.status, 'completed')
  assert.equal(harness.state.tasks[0].status, 'completed')
})

test('task state rolls back when task_completed evidence cannot be recorded', async () => {
  const harness = createHarness([77], { evidence: true })

  await assert.rejects(
    () => harness.intervention.dispatch(taskCommand()),
    (error: any) => error?.code === 'dependency_unavailable',
  )

  assert.equal(harness.state.tasks[0].status, 'pending')
  assert.equal(harness.state.tasks[0].completedAt, null)
  assert.equal(harness.state.evidenceRows.length, 0)
})

test('task state and evidence roll back when their outbox event cannot be recorded', async () => {
  const harness = createHarness([77], { outbox: true })

  await assert.rejects(
    () => harness.intervention.dispatch(taskCommand()),
    (error: any) => error?.code === 'dependency_unavailable',
  )

  assert.equal(harness.state.tasks[0].status, 'pending')
  assert.equal(harness.state.tasks[0].completedAt, null)
  assert.equal(harness.state.evidenceRows.length, 0)
  assert.equal(harness.state.outboxRows.length, 0)
})

function taskCommand() {
  return {
    type: 'complete_task' as const,
    actor: { actorId: 'student:8', role: 'student' as const },
    context: {
      requestId: 'request-task-1',
      idempotencyKey: 'complete-task-1',
      correlationId: 'cycle-task-1',
      occurredAt: '2026-08-24T08:30:00.000Z',
    },
    taskRef: 'daily-task:77',
  }
}

function createHarness(
  ids = [77],
  failures: { evidence?: boolean; outbox?: boolean } = {},
) {
  const state = {
    tasks: ids.map(id => ({
      id,
      userId: 8,
      taskType: 'review',
      sourceType: 'auto_generate',
      sourceId: 41,
      status: 'pending',
      completedAt: null as Date | null,
    })),
    evidenceRows: [] as any[],
    outboxRows: [] as any[],
    publications: [] as any[],
    transactionCount: 0,
  }
  const store: any = {
    $transaction: async (work: (
      transaction: any,
      rawTransaction: any,
    ) => Promise<unknown>) => {
      state.transactionCount++
      const taskSnapshot = state.tasks.map(task => ({ ...task }))
      const evidenceSnapshot = [...state.evidenceRows]
      const outboxSnapshot = [...state.outboxRows]
      try {
        return await work(store, store)
      } catch (error) {
        state.tasks = taskSnapshot
        state.evidenceRows = evidenceSnapshot
        state.outboxRows = outboxSnapshot
        throw error
      }
    },
    studyTasksDaily: {
      findFirst: async ({ where }: any) => {
        const task = state.tasks.find(item => item.id === where.id && item.userId === where.userId)
        return task ? { ...task } : null
      },
      updateMany: async ({ where, data }: any) => {
        const task = state.tasks.find(item => item.id === where.id && item.userId === where.userId)
        if (!task || task.status !== where.status || task.completedAt !== where.completedAt) {
          return { count: 0 }
        }
        Object.assign(task, data)
        return { count: 1 }
      },
    },
    teacherTaskPublication: {
      findUnique: async ({ where }: any) => state.publications.find(item => item.id === where.id) || null,
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => state.evidenceRows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        if (failures.evidence) throw new Error('evidence_write_failed')
        if (state.evidenceRows.some(row => row.idempotencyKey === data[0].idempotencyKey)) {
          return { count: 0 }
        }
        state.evidenceRows.push({ id: state.evidenceRows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async ({ where, take }: any) => state.evidenceRows
        .filter(row => row.learnerId === where.learnerId)
        .filter(row => !where.idempotencyKey || row.idempotencyKey === where.idempotencyKey)
        .filter(row => !where.sourceRef || row.sourceRef === where.sourceRef)
        .filter(row => !where.behaviorType || where.behaviorType.in.includes(row.behaviorType))
        .slice(0, take),
    },
    learningEventOutbox: {
      createMany: async ({ data }: any) => {
        if (failures.outbox) throw new Error('outbox_write_failed')
        if (state.outboxRows.some(row => row.eventId === data[0].eventId)) {
          return { count: 0 }
        }
        state.outboxRows.push({ id: state.outboxRows.length + 1, ...data[0] })
        return { count: 1 }
      },
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(store)
  const intervention = new InterventionHandler(new PrismaTaskCompletionProcessor(
    store,
    evidence,
    transaction => evidence.inTransaction(transaction),
  ))
  return { state, evidence, intervention }
}
