import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { InMemoryLearningPlan } from '../src/learning-core/plan/adapters/in-memory/in-memory-learning-plan'
import { InMemoryIntervention } from '../src/learning-core/adapters/in-memory/in-memory-intervention'
import { PrismaPlanItemMaterializationProcessor } from '../src/learning-core/adapters/prisma/prisma-plan-item-materialization-processor'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { InterventionHandler } from '../src/learning-core/implementation/intervention-handler'
import type { PlanCandidate } from '../src/learning-core/plan/implementation/plan-priority'

const NOW = '2026-08-26T02:00:00.000Z'
const student = { actorId: 'student:8', role: 'student' as const }

function queryContext(occurredAt = NOW) {
  return { requestId: 'req-mat', correlationId: 'cor-mat', occurredAt }
}

function commandContext(key: string, occurredAt = NOW) {
  return { requestId: `req-${key}`, idempotencyKey: key, correlationId: `cor-${key}`, occurredAt }
}

function candidate(overrides: Partial<PlanCandidate> & { candidateKey: string }): PlanCandidate {
  return {
    sourceType: 'student_choice',
    sourceSnapshot: {},
    title: overrides.candidateKey,
    description: null,
    scheduledFor: null,
    dueAt: null,
    action: { kind: 'commit_plan_item', target: reinforcementTarget() },
    ...overrides,
  }
}

function reinforcementTarget() {
  return { kind: 'reinforcement_practice' as const, lessonRef: 'lesson:12', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:5' }
}

async function readToday(plan: InMemoryLearningPlan) {
  const projection = await plan.read({
    view: 'learner_today_plan',
    actor: student,
    context: queryContext(),
  })
  assert.equal(projection.view, 'learner_today_plan')
  return projection
}

test('教师任务与到期复测已是正式任务：commit 直接返回既有 taskRef，不重复物化', async () => {
  const intervention = new InMemoryIntervention()
  const plan = new InMemoryLearningPlan([
    candidate({
      candidateKey: 'teacher-task:publication:1',
      sourceType: 'teacher_assignment',
      title: '教师布置的任务',
      existingTaskRef: 'daily-task:51',
      action: { kind: 'enter_task', target: { kind: 'teacher_task', taskRef: 'daily-task:51' } },
    }),
    candidate({
      candidateKey: 'spaced-retest:cycle:7',
      sourceType: 'spaced_retest',
      title: '复测任务',
      existingTaskRef: 'daily-task:52',
      action: { kind: 'enter_task', target: { kind: 'spaced_retest', taskRef: 'daily-task:52', cycleRef: 'learning-evidence:7', lessonRef: 'lesson:9' } },
    }),
  ], { intervention })

  const today = await readToday(plan)
  for (const item of [today.mainItem!, ...today.optionalItems]) {
    const outcome = await plan.dispatch({
      type: 'commit_plan_item',
      actor: student,
      context: commandContext(`commit-${item.itemRef}`),
      itemRef: item.itemRef,
    })
    assert.equal(outcome.kind, 'commit_plan_item')
    assert.equal(outcome.replayed, true)
    assert.ok(['daily-task:51', 'daily-task:52'].includes(outcome.taskRef))
  }
  // 不产生任何新物化任务
  const tasks = await intervention.progress({
    view: 'learner_today_tasks',
    actor: student,
    context: queryContext(),
  })
  assert.equal(tasks.tasks.length, 0)
})

test('未掌握计划项 commit 只以 plan item 业务键启动既有五题周期，不走旧物化 writer', async () => {
  const intervention = new InMemoryIntervention()
  const starts: any[] = []
  const plan = new InMemoryLearningPlan([
    candidate({
      candidateKey: 'unmastered:knowledge-point:5',
      sourceType: 'unmastered_reinforcement',
      title: '巩固练习：分数乘法',
    }),
  ], {
    intervention,
    learningUnit: { execute: async (command: any) => {
      starts.push(command)
      return { taskRef: 'daily-task:81', selectionRef: 'question-selection:41', questions: [] }
    } } as any,
  })

  const before = await intervention.progress({
    view: 'learner_today_tasks',
    actor: student,
    context: queryContext(),
  })
  assert.equal(before.tasks.length, 0)

  const today = await readToday(plan)
  const outcome = await plan.dispatch({
    type: 'commit_plan_item',
    actor: student,
    context: commandContext('commit-unmastered'),
    itemRef: today.mainItem!.itemRef,
  })
  assert.equal(outcome.kind, 'commit_plan_item')
  assert.equal(outcome.replayed, false)
  assert.equal(outcome.taskRef, 'daily-task:81')
  assert.deepEqual(starts, [{
    type: 'start_reinforcement_cycle', actor: student, context: commandContext('commit-unmastered'),
    lessonRef: 'lesson:12', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:5',
    selectionBusinessKey: today.mainItem!.itemRef,
  }])

  const after = await intervention.progress({
    view: 'learner_today_tasks',
    actor: student,
    context: queryContext(),
  })
  assert.equal(after.tasks.length, 0)
})

test('五题周期已创建但计划回写失败时，重放返回原任务且标记 replayed', async () => {
  const intervention = new InMemoryIntervention()
  let starts = 0
  const plan = new InMemoryLearningPlan([
    candidate({
      candidateKey: 'unmastered:knowledge-point:recover',
      sourceType: 'unmastered_reinforcement',
      title: '可恢复的巩固练习',
      action: { kind: 'commit_plan_item', target: reinforcementTarget() },
    }),
  ], { intervention, learningUnit: { execute: async () => ({
    taskRef: 'daily-task:81', selectionRef: 'question-selection:41', questions: [], replayed: starts++ > 0,
  }) } as any })
  const before = await readToday(plan)
  const itemRef = before.mainItem!.itemRef
  const originalMark = plan.store.markItemMaterialized.bind(plan.store)
  let failOnce = true
  plan.store.markItemMaterialized = async (...args) => {
    if (failOnce) {
      failOnce = false
      throw new Error('simulated_plan_item_mark_failure')
    }
    return originalMark(...args)
  }

  await assert.rejects(
    plan.dispatch({
      type: 'commit_plan_item', actor: student, itemRef,
      context: commandContext('commit-recover'),
    }),
    /simulated_plan_item_mark_failure/,
  )
  const recovered = await plan.dispatch({
    type: 'commit_plan_item', actor: student, itemRef,
    context: commandContext('commit-recover'),
  })
  assert.equal(recovered.replayed, true)
  const today = await readToday(plan)
  const materialized = [today.mainItem, ...today.optionalItems]
    .find(item => item?.candidateKey === 'unmastered:knowledge-point:recover')
  assert.equal(materialized?.taskRef, recovered.taskRef)
  assert.equal(materialized?.action.kind, 'enter_task')

  const lostResponseRetry = await plan.dispatch({
    type: 'commit_plan_item', actor: student, itemRef,
    context: commandContext('commit-recover'),
  })
  assert.equal(lostResponseRetry.taskRef, recovered.taskRef)
  assert.equal(lostResponseRetry.replayed, true)
})

test('同一计划项来源重复物化返回同一 taskRef；同键不同输入报幂等冲突', async () => {
  const intervention = new InMemoryIntervention()
  const request = {
    type: 'materialize_plan_item' as const,
    actor: student,
    learnerRef: 'student:8',
    planSourceRef: 'plan-item:41',
    taskType: 'practice' as const,
    title: '巩固练习：分数乘法',
    scheduledFor: '2026-08-25T16:00:00.000Z',
  }

  const first = await intervention.dispatch({ ...request, context: commandContext('mat-1') })
  assert.equal(first.kind, 'plan_item_materialization')
  const second = await intervention.dispatch({ ...request, context: commandContext('mat-2') })
  assert.equal(second.taskRef, first.taskRef)
  assert.equal(second.created, false)

  await assert.rejects(
    intervention.dispatch({
      ...request,
      title: '另一份标题',
      context: commandContext('mat-3'),
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
})

test('物化后重排：同一 candidateKey 携带既有 taskRef 进入新版本，不产生重复候选', async () => {
  const intervention = new InMemoryIntervention()
  const plan = new InMemoryLearningPlan([
    candidate({
      candidateKey: 'unmastered:knowledge-point:5',
      sourceType: 'unmastered_reinforcement',
      title: '巩固练习：分数乘法',
      action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:12' } },
    }),
  ], { intervention })
  const today = await readToday(plan)
  const outcome = await plan.dispatch({
    type: 'commit_plan_item',
    actor: student,
    context: commandContext('commit-replan'),
    itemRef: today.mainItem!.itemRef,
  })

  // 模拟生产环境任务候选源：物化任务被重新收集并携带原 candidateKey + taskRef
  plan.candidateSource.setCandidates([
    candidate({
      candidateKey: 'unmastered:knowledge-point:5',
      sourceType: 'unmastered_reinforcement',
      title: '巩固练习：分数乘法',
      existingTaskRef: outcome.taskRef,
      action: { kind: 'enter_task', target: { kind: 'course_lesson', lessonRef: 'lesson:12' } },
    }),
  ])
  // 触发一次重排（生产中由事件订阅驱动），让新候选集合进入下一版本
  await plan.handleEvidenceRecorded({
    eventId: 'evt-replan',
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: 'student:8',
    stateVersion: 9,
    correlationId: 'cor-replan',
    occurredAt: NOW,
    payload: {
      evidenceRef: 'learning-evidence:9',
      learnerRef: 'student:8',
      behaviorType: 'teacher_task_assigned',
      source: { type: 'teacher-task', ref: 'teacher-task-publication:9' },
      contentRefs: [],
      knowledgePointRefs: [],
      result: {},
    },
  })
  const replanned = await readToday(plan)
  assert.equal(replanned.mainItem?.candidateKey, 'unmastered:knowledge-point:5')
  assert.equal(replanned.mainItem?.taskRef, outcome.taskRef)
  assert.equal(replanned.optionalItems.length, 0)
})

test('已确认计划项在同一原始 Prisma 事务内创建任务、plan_item_committed 事实和 Outbox，重放不重复追加', async () => {
  const harness = createPrismaMaterializationHarness()
  const first = await harness.intervention.dispatch(materializationCommand('plan-commit-41'))
  const replay = await harness.intervention.dispatch(materializationCommand('plan-commit-41-retry', {
    occurredAt: '2026-08-27T09:45:00.000Z',
  }))

  assert.equal(first.kind, 'plan_item_materialization')
  assert.equal(first.created, true)
  assert.equal(replay.taskRef, first.taskRef)
  assert.equal(replay.created, false)
  assert.equal(harness.state.transactionCount, 2)
  assert.deepEqual(harness.state.tasks, [{
    id: 77,
    userId: 8,
    taskType: 'practice',
    sourceType: 'learning_plan_item',
    sourceId: 41,
    title: '巩固练习：分数乘法',
    description: null,
    status: 'pending',
    taskDate: new Date('2026-08-27T08:30:00.000Z'),
    learningLocalDate: '2026-08-27',
    learningTimezone: 'Asia/Shanghai',
    createdAt: new Date('2026-08-27T08:30:00.000Z'),
  }])
  assert.deepEqual(harness.state.evidenceRows.map(row => ({
    behaviorType: row.behaviorType,
    sourceType: row.sourceType,
    sourceRef: row.sourceRef,
    contentRefs: row.contentRefs,
    result: row.result,
  })), [{
    behaviorType: 'plan_item_committed',
    sourceType: 'plan_item',
    sourceRef: 'plan-item:41',
    contentRefs: ['daily-task:77'],
    result: { status: 'observed', stateVersion: 1, taskType: 'practice', taskRef: 'daily-task:77' },
  }])
  assert.equal(harness.state.outboxRows.length, 1)
  assert.equal(harness.state.outboxRows[0].eventType, 'learning-evidence.recorded.v1')
  assert.equal(harness.state.evidenceRows[0].occurredAt.toISOString(), '2026-08-27T08:30:00.000Z')
})

test('同一计划来源改排期或任务快照时冲突，不保留第二个任务、事实或 Outbox', async () => {
  const harness = createPrismaMaterializationHarness()
  await harness.intervention.dispatch(materializationCommand('plan-commit-source-41'))

  await assert.rejects(
    harness.intervention.dispatch(materializationCommand('plan-commit-source-41-reschedule', {
      scheduledFor: '2026-08-28T08:30:00.000Z',
    })),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    harness.intervention.dispatch(materializationCommand('plan-commit-source-41-title', {
      title: '另一份巩固练习',
    })),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )

  assert.equal(harness.state.tasks.length, 1)
  assert.equal(harness.state.evidenceRows.length, 1)
  assert.equal(harness.state.outboxRows.length, 1)
})

test('Outbox 写入失败时，计划项物化不保留任务或事实', async () => {
  const harness = createPrismaMaterializationHarness({ outbox: true })

  await assert.rejects(
    harness.intervention.dispatch(materializationCommand('plan-commit-outbox-failure')),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )

  assert.equal(harness.state.tasks.length, 0)
  assert.equal(harness.state.evidenceRows.length, 0)
  assert.equal(harness.state.outboxRows.length, 0)
})

function materializationCommand(
  idempotencyKey: string,
  overrides: Partial<{ occurredAt: string; scheduledFor: string; title: string }> = {},
) {
  const occurredAt = overrides.occurredAt || '2026-08-27T08:30:00.000Z'
  return {
    type: 'materialize_plan_item' as const,
    actor: student,
    learnerRef: 'student:8',
    planSourceRef: 'plan-item:41',
    taskType: 'practice' as const,
    title: overrides.title || '巩固练习：分数乘法',
    scheduledFor: overrides.scheduledFor || '2026-08-27T08:30:00.000Z',
    context: commandContext(idempotencyKey, occurredAt),
  }
}

function createPrismaMaterializationHarness(failures: { outbox?: boolean } = {}) {
  const state = {
    tasks: [] as any[],
    evidenceRows: [] as any[],
    outboxRows: [] as any[],
    transactionCount: 0,
  }
  const transaction: any = {
    studyTasksDaily: {
      findFirst: async ({ where }: any) => state.tasks.find(task => (
        task.userId === where.userId
        && task.taskDate.getTime() === where.taskDate.getTime()
        && task.sourceType === where.sourceType
        && task.sourceId === where.sourceId
      )) || null,
      create: async ({ data }: any) => {
        const task = {
          id: state.tasks.length + 77,
          ...data,
          createdAt: new Date('2026-08-27T08:30:00.000Z'),
        }
        state.tasks.push(task)
        return task
      },
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => state.evidenceRows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        if (state.evidenceRows.some(row => row.idempotencyKey === data[0].idempotencyKey)) {
          return { count: 0 }
        }
        state.evidenceRows.push({ id: state.evidenceRows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async () => state.evidenceRows,
    },
    learningEventOutbox: {
      createMany: async ({ data }: any) => {
        if (failures.outbox) throw new Error('outbox_write_failed')
        state.outboxRows.push({ id: state.outboxRows.length + 1, ...data[0] })
        return { count: 1 }
      },
    },
  }
  const store: any = {
    $transaction: async (work: (current: any, raw: any) => Promise<unknown>) => {
      state.transactionCount++
      const tasks = [...state.tasks]
      const evidenceRows = [...state.evidenceRows]
      const outboxRows = [...state.outboxRows]
      try {
        return await work(transaction, transaction)
      } catch (error) {
        state.tasks = tasks
        state.evidenceRows = evidenceRows
        state.outboxRows = outboxRows
        throw error
      }
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(store)
  const materialization = new PrismaPlanItemMaterializationProcessor(
    store,
    evidence,
    rawTransaction => evidence.inTransaction(rawTransaction),
    { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') }, scope: async () => { throw new Error('not used') }, localDate: async input => ({ localDate: input.occurredAt.slice(0, 10), timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }), range: async () => ({ timezone: 'Asia/Shanghai', localStart: '2026-08-28', localEnd: '2026-08-28', periodStart: '2026-08-27T16:00:00.000Z', periodEnd: '2026-08-28T16:00:00.000Z', localDayCount: 1, policyVersion: 1 }) },
  )
  return {
    state,
    intervention: new InterventionHandler(
      { complete: async () => { throw new Error('not_used') } },
      undefined,
      undefined,
      undefined,
      undefined,
      materialization,
    ),
  }
}
