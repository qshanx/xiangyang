import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { InMemoryIntervention } from '../src/learning-core/adapters/in-memory/in-memory-intervention'
import { InMemoryLearningPlan } from '../src/learning-core/plan/adapters/in-memory/in-memory-learning-plan'
import {
  prioritizeCandidates,
  samePlanItems,
  type PlanCandidate,
} from '../src/learning-core/plan/implementation/plan-priority'

const NOW = '2026-08-26T02:00:00.000Z' // Asia/Shanghai 2026-08-26 10:00
const DAY = {
  dayStartAt: '2026-08-25T16:00:00.000Z',
  dayEndAt: '2026-08-26T15:59:59.999Z',
  now: NOW,
}

const student = { actorId: 'student:8', role: 'student' as const }
const parent = { actorId: 'parent:3', role: 'parent' as const }

function queryContext(occurredAt = NOW) {
  return { requestId: 'req-plan', correlationId: 'cor-plan', occurredAt }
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

async function readToday(plan: InMemoryLearningPlan, occurredAt = NOW) {
  const projection = await plan.read({
    view: 'learner_today_plan',
    actor: student,
    context: queryContext(occurredAt),
  })
  assert.equal(projection.view, 'learner_today_plan')
  return projection
}

test('固定六层优先级：紧急教师任务 > 复测/未掌握 > 普通教师任务 > 下一课 > 家庭约定 > 学生自选', () => {
  const items = prioritizeCandidates([
    candidate({ candidateKey: 'choice:1', sourceType: 'student_choice' }),
    candidate({ candidateKey: 'next-lesson:lesson:9', sourceType: 'course_next_lesson' }),
    candidate({ candidateKey: 'agreement:1', sourceType: 'family_agreement' }),
    candidate({
      candidateKey: 'teacher-task:publication:2',
      sourceType: 'teacher_assignment',
      scheduledFor: '2026-08-26T01:00:00.000Z',
    }),
    candidate({ candidateKey: 'unmastered:knowledge-point:5', sourceType: 'unmastered_reinforcement' }),
    candidate({
      candidateKey: 'teacher-task:publication:1',
      sourceType: 'teacher_assignment',
      dueAt: '2026-08-26T12:00:00.000Z',
      scheduledFor: '2026-08-26T01:00:00.000Z',
    }),
    candidate({ candidateKey: 'spaced-retest:cycle:7', sourceType: 'spaced_retest' }),
  ], DAY)

  assert.deepEqual(items.map(item => item.priorityTier), [1, 2, 2, 3, 4, 5, 6])
  assert.equal(items[0].candidateKey, 'teacher-task:publication:1')
  assert.equal(items[1].candidateKey, 'spaced-retest:cycle:7')
  assert.equal(items[2].candidateKey, 'unmastered:knowledge-point:5')
  assert.equal(items[3].candidateKey, 'teacher-task:publication:2')
  assert.equal(items[4].candidateKey, 'next-lesson:lesson:9')
  assert.equal(items[5].candidateKey, 'agreement:1')
  assert.equal(items[6].candidateKey, 'choice:1')
})

test('本地日界为 [start, end)：恰好次日零点的截止不算今日紧急任务', () => {
  const context = {
    dayStartAt: '2026-08-25T16:00:00.000Z',
    dayEndAt: '2026-08-26T16:00:00.000Z',
    now: NOW,
  }
  const item = prioritizeCandidates([candidate({
    candidateKey: 'teacher-task:publication:midnight',
    sourceType: 'teacher_assignment',
    dueAt: context.dayEndAt,
  })], context)[0]
  assert.equal(item.priorityTier, 3)
})

test('同层内排序稳定：逾期优先，再按截止/计划时间，最后按候选键', () => {
  const items = prioritizeCandidates([
    candidate({
      candidateKey: 'teacher-task:publication:3',
      sourceType: 'teacher_assignment',
      dueAt: '2026-08-26T10:00:00.000Z',
    }),
    candidate({
      candidateKey: 'teacher-task:publication:1',
      sourceType: 'teacher_assignment',
      dueAt: '2026-08-26T08:00:00.000Z',
    }),
    candidate({
      candidateKey: 'teacher-task:publication:2',
      sourceType: 'teacher_assignment',
      dueAt: '2026-08-25T08:00:00.000Z', // 已逾期
    }),
  ], DAY)

  assert.deepEqual(items.map(item => item.candidateKey), [
    'teacher-task:publication:2',
    'teacher-task:publication:1',
    'teacher-task:publication:3',
  ])
})

test('今日计划恰好一个 main，其余全部 optional，重读不产生新版本', async () => {
  const plan = new InMemoryLearningPlan([
    candidate({ candidateKey: 'unmastered:knowledge-point:5', sourceType: 'unmastered_reinforcement' }),
    candidate({ candidateKey: 'next-lesson:lesson:9', sourceType: 'course_next_lesson' }),
    candidate({ candidateKey: 'choice:1', sourceType: 'student_choice' }),
  ])

  const first = await readToday(plan)
  assert.equal(first.version, 1)
  assert.equal(first.changeReason, 'initial')
  assert.equal(first.localDate, '2026-08-26')
  assert.equal(first.mainItem?.candidateKey, 'unmastered:knowledge-point:5')
  assert.equal(first.mainItem?.role, 'main')
  assert.equal(first.optionalItems.length, 2)
  assert.ok(first.optionalItems.every(item => item.role === 'optional'))

  const again = await readToday(plan)
  assert.equal(again.planRef, first.planRef)
  assert.equal(again.version, 1)
})

test('事件触发重排：新教师任务到来生成 urgent_teacher_task 新版本，内容不变则不生成', async () => {
  const source = new InMemoryLearningPlan([
    candidate({ candidateKey: 'choice:1', sourceType: 'student_choice' }),
  ])
  const first = await readToday(source)
  assert.equal(first.version, 1)

  // 重放同内容事件：不产生新版本
  await source.handleEvidenceRecorded({
    eventId: 'evt-1',
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: 'student:8',
    stateVersion: 1,
    correlationId: 'cor-1',
    occurredAt: NOW,
    payload: {
      evidenceRef: 'learning-evidence:1',
      learnerRef: 'student:8',
      behaviorType: 'teacher_task_assigned',
      source: { type: 'teacher-task', ref: 'teacher-task-publication:1' },
      contentRefs: [],
      knowledgePointRefs: [],
      result: {},
    },
  })
  const afterReplay = await readToday(source)
  assert.equal(afterReplay.version, 1)

  // 候选集合真的变化：生成新版本并带原因
  source.candidateSource.setCandidates([
    candidate({ candidateKey: 'choice:1', sourceType: 'student_choice' }),
    candidate({
      candidateKey: 'teacher-task:publication:1',
      sourceType: 'teacher_assignment',
      dueAt: '2026-08-26T12:00:00.000Z',
      existingTaskRef: 'daily-task:51',
      title: '教师任务',
    }),
  ])
  await source.handleEvidenceRecorded({
    eventId: 'evt-2',
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: 'student:8',
    stateVersion: 2,
    correlationId: 'cor-2',
    occurredAt: NOW,
    payload: {
      evidenceRef: 'learning-evidence:2',
      learnerRef: 'student:8',
      behaviorType: 'teacher_task_assigned',
      source: { type: 'teacher-task', ref: 'teacher-task-publication:1' },
      contentRefs: [],
      knowledgePointRefs: [],
      result: {},
    },
  })
  const next = await readToday(source)
  assert.equal(next.version, 2)
  assert.equal(next.changeReason, 'urgent_teacher_task')
  assert.equal(next.mainItem?.candidateKey, 'teacher-task:publication:1')
  assert.equal(next.mainItem?.taskRef, 'daily-task:51')
})

test('复测到期在首次读取当日计划时生成 retest_due 版本，重读和并发读取不重复版本', async () => {
  const plan = new InMemoryLearningPlan([
    candidate({ candidateKey: 'choice:1', sourceType: 'student_choice' }),
  ])
  const first = await readToday(plan)
  assert.equal(first.version, 1)

  plan.candidateSource.setCandidates([
    candidate({ candidateKey: 'choice:1', sourceType: 'student_choice' }),
    candidate({
      candidateKey: 'spaced-retest:cycle:7',
      sourceType: 'spaced_retest',
      scheduledFor: '2026-08-26T00:00:00.000Z',
      existingTaskRef: 'daily-task:52',
      action: { kind: 'enter_task', target: { kind: 'spaced_retest', taskRef: 'daily-task:52', cycleRef: 'learning-evidence:7', lessonRef: 'lesson:9' } },
    }),
  ])

  const [left, right] = await Promise.all([readToday(plan), readToday(plan)])
  assert.equal(left.version, 2)
  assert.equal(right.version, 2)
  assert.equal(left.planRef, right.planRef)
  assert.equal(left.changeReason, 'retest_due')
  assert.equal(left.mainItem?.candidateKey, 'spaced-retest:cycle:7')

  const again = await readToday(plan)
  assert.equal(again.version, 2)
})

test('学生承诺已物化而重排失败时，重放补齐唯一 student_commit 版本', async () => {
  const plan = new InMemoryLearningPlan([
    candidate({ candidateKey: 'choice:1', sourceType: 'student_choice',
      action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:12' } } }),
  ], { intervention: new InMemoryIntervention() })
  const first = await readToday(plan)
  const originalCollect = plan.candidateSource.collect.bind(plan.candidateSource)
  let failNextCollect = true
  plan.candidateSource.collect = async request => {
    if (failNextCollect) {
      failNextCollect = false
      throw new LearningCoreError('dependency_unavailable', '模拟重排候选读取失败')
    }
    return originalCollect(request)
  }
  const command = {
    type: 'commit_plan_item',
    actor: student,
    context: {
      requestId: 'req-student-commit',
      idempotencyKey: 'student-commit',
      correlationId: 'cor-student-commit',
      occurredAt: NOW,
    },
    itemRef: first.mainItem!.itemRef,
  } as const
  await assert.rejects(
    plan.dispatch(command),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
  const outcome = await plan.dispatch({
    ...command,
    context: { ...command.context, requestId: 'req-student-commit-retry', idempotencyKey: 'student-commit-retry' },
  })
  assert.equal(outcome.version, 2)
  const replanned = await readToday(plan)
  assert.equal(replanned.changeReason, 'student_commit')
})

test('主项完成事件触发 main_item_completed 重排，次主项不触发', async () => {
  const plan = new InMemoryLearningPlan([
    candidate({
      candidateKey: 'teacher-task:publication:1',
      sourceType: 'teacher_assignment',
      dueAt: '2026-08-26T12:00:00.000Z',
      existingTaskRef: 'daily-task:51',
      title: '主任务',
    }),
    candidate({
      candidateKey: 'teacher-task:publication:2',
      sourceType: 'teacher_assignment',
      dueAt: '2026-08-26T13:00:00.000Z',
      existingTaskRef: 'daily-task:52',
      title: '次任务',
    }),
  ])
  const first = await readToday(plan)
  assert.equal(first.mainItem?.taskRef, 'daily-task:51')

  // 完成的是 optional 项：不重排
  await plan.handleEvidenceRecorded({
    eventId: 'evt-3',
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: 'student:8',
    stateVersion: 3,
    correlationId: 'cor-3',
    occurredAt: NOW,
    payload: {
      evidenceRef: 'learning-evidence:3',
      learnerRef: 'student:8',
      behaviorType: 'task_completed',
      source: { type: 'task', ref: 'daily-task:52' },
      contentRefs: [],
      knowledgePointRefs: [],
      result: {},
    },
  })
  assert.equal((await readToday(plan)).version, 1)

  // 候选源中主任务消失（已完成），主项完成事件触发重排
  plan.candidateSource.setCandidates([
    candidate({
      candidateKey: 'teacher-task:publication:2',
      sourceType: 'teacher_assignment',
      dueAt: '2026-08-26T13:00:00.000Z',
      existingTaskRef: 'daily-task:52',
      title: '次任务',
    }),
  ])
  await plan.handleEvidenceRecorded({
    eventId: 'evt-4',
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: 'student:8',
    stateVersion: 4,
    correlationId: 'cor-4',
    occurredAt: NOW,
    payload: {
      evidenceRef: 'learning-evidence:4',
      learnerRef: 'student:8',
      behaviorType: 'task_completed',
      source: { type: 'task', ref: 'daily-task:51' },
      contentRefs: [],
      knowledgePointRefs: [],
      result: {},
    },
  })
  const next = await readToday(plan)
  assert.equal(next.version, 2)
  assert.equal(next.changeReason, 'main_item_completed')
  assert.equal(next.mainItem?.candidateKey, 'teacher-task:publication:2')
})

test('等价计划比较：仅排序与关联一致才算等价', () => {
  const base = [
    { candidateKey: 'a', role: 'main' as const, priorityTier: 1, rank: 1, taskRef: 'daily-task:1', action: { kind: 'enter_task' as const, target: { kind: 'teacher_task' as const, taskRef: 'daily-task:1' } } },
    { candidateKey: 'b', role: 'optional' as const, priorityTier: 2, rank: 2, action: { kind: 'commit_plan_item' as const, target: reinforcementTarget() } },
  ]
  assert.equal(samePlanItems(base, [...base]), true)
  assert.equal(samePlanItems(base, [base[1], base[0]] as any), false)
  assert.equal(samePlanItems(base, [{ ...base[0], taskRef: undefined }, base[1]]), false)
  assert.equal(samePlanItems(base, [{ ...base[0], action: { kind: 'enter_task', target: { kind: 'teacher_task', taskRef: 'daily-task:2' } } }, base[1]]), false)
  assert.equal(samePlanItems(base, base.slice(0, 1)), false)
})

test('低优先级的已确认家庭约定保持 optional，不挤占 main', async () => {
  const plan = new InMemoryLearningPlan([
    candidate({ candidateKey: 'unmastered:knowledge-point:5', sourceType: 'unmastered_reinforcement' }),
    candidate({
      candidateKey: 'agreement:confirm:1',
      sourceType: 'family_agreement',
      title: '家庭约定任务',
    }),
  ])
  const projection = await readToday(plan)
  assert.equal(projection.mainItem?.candidateKey, 'unmastered:knowledge-point:5')
  const agreementItem = projection.optionalItems
    .find(item => item.candidateKey === 'agreement:confirm:1')
  assert.ok(agreementItem)
  assert.equal(agreementItem.role, 'optional')
})

test('学生只能选择当前已验证候选：持久快照替换原候选并保留其稳定 target', async () => {
  const plan = new InMemoryLearningPlan([
    candidate({ candidateKey: 'next-lesson:lesson:9', sourceType: 'course_next_lesson',
      action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:9' } } }),
  ], { intervention: new InMemoryIntervention() })
  await readToday(plan)
  const choice = await plan.dispatch({ type: 'select_plan_candidate', actor: student,
    context: { requestId: 'req-choice', idempotencyKey: 'choice-1', correlationId: 'cor-choice', occurredAt: NOW },
    candidateKey: 'next-lesson:lesson:9' })
  assert.equal(choice.replayed, false)
  const choiceReplay = await plan.dispatch({ type: 'select_plan_candidate', actor: student,
    context: { requestId: 'req-choice-replay', idempotencyKey: 'choice-1', correlationId: 'cor-choice', occurredAt: NOW },
    candidateKey: 'next-lesson:lesson:9' })
  assert.equal(choiceReplay.choiceRef, choice.choiceRef)
  assert.equal(choiceReplay.replayed, true)
  const after = await readToday(plan)
  const items = [after.mainItem, ...after.optionalItems].filter(Boolean)
  assert.equal(items.some(item => item!.candidateKey === 'next-lesson:lesson:9'), false)
  const selected = items.find(item => item!.sourceType === 'student_choice')!
  assert.equal(selected.action.target.kind, 'course_lesson')
  assert.equal(selected.action.target.lessonRef, 'lesson:9')
  const committed = await plan.dispatch({ type: 'commit_plan_item', actor: student,
    context: { requestId: 'req-choice-commit', idempotencyKey: 'choice-commit', correlationId: 'cor-choice-commit', occurredAt: NOW },
    itemRef: selected.itemRef })
  const replay = await plan.dispatch({ type: 'commit_plan_item', actor: student,
    context: { requestId: 'req-choice-commit-replay', idempotencyKey: 'choice-commit-replay', correlationId: 'cor-choice-commit', occurredAt: NOW },
    itemRef: selected.itemRef })
  assert.equal(replay.taskRef, committed.taskRef)
  assert.equal((await readToday(plan)).mainItem, null)
  const tomorrow = await readToday(plan, '2026-08-26T16:00:00.000Z')
  assert.equal(tomorrow.mainItem?.candidateKey, 'next-lesson:lesson:9')
  await assert.rejects(
    plan.dispatch({ type: 'select_plan_candidate', actor: student,
      context: { requestId: 'req-choice-bad', idempotencyKey: 'choice-bad', correlationId: 'cor-choice-bad', occurredAt: NOW },
      candidateKey: 'free-text:数学' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
})

test('自主选择写入后重排失败可按同键重放并只补齐一个 student_commit 版本', async () => {
  const plan = new InMemoryLearningPlan([
    candidate({ candidateKey: 'next-lesson:lesson:9', sourceType: 'course_next_lesson',
      action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:9' } } }),
  ])
  await readToday(plan)
  const originalCollect = plan.candidateSource.collect.bind(plan.candidateSource)
  let collectCount = 0
  plan.candidateSource.collect = async request => {
    collectCount += 1
    if (collectCount === 2) throw new LearningCoreError('dependency_unavailable', '模拟选择后重排失败')
    return originalCollect(request)
  }
  const command = {
    type: 'select_plan_candidate' as const,
    actor: student,
    context: { requestId: 'req-choice-recovery', idempotencyKey: 'choice-recovery', correlationId: 'cor-choice-recovery', occurredAt: NOW },
    candidateKey: 'next-lesson:lesson:9',
  }
  await assert.rejects(
    plan.dispatch(command),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
  const replay = await plan.dispatch({ ...command, context: { ...command.context, requestId: 'req-choice-recovery-retry' } })
  assert.equal(replay.replayed, true)
  assert.equal((await readToday(plan)).version, 2)
  assert.equal((await readToday(plan)).changeReason, 'student_commit')
})

test('非学生角色读取今日计划在存储前拒绝；未绑定家长读候选被拒绝', async () => {
  const plan = new InMemoryLearningPlan([], {
    guardianBindings: [{ parentRef: 'parent:3', learnerRef: 'student:8' }],
  })

  await assert.rejects(
    plan.read({
      view: 'learner_today_plan',
      actor: parent,
      context: queryContext(),
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden',
  )

  await assert.rejects(
    plan.read({
      view: 'guardian_action_candidates',
      actor: { actorId: 'parent:99', role: 'parent' },
      learnerRef: 'student:8',
      context: queryContext(),
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden',
  )

  // 绑定家长可以读候选，且候选不含家庭约定与学生自选来源
  plan.candidateSource.setCandidates([
    candidate({ candidateKey: 'unmastered:knowledge-point:5', sourceType: 'unmastered_reinforcement' }),
    candidate({ candidateKey: 'agreement:1', sourceType: 'family_agreement' }),
    candidate({ candidateKey: 'choice:1', sourceType: 'student_choice' }),
  ])
  const candidates = await plan.read({
    view: 'guardian_action_candidates',
    actor: parent,
    learnerRef: 'student:8',
    context: queryContext(),
  })
  assert.equal(candidates.view, 'guardian_action_candidates')
  assert.deepEqual(
    candidates.candidates.map(item => item.candidateKey),
    ['unmastered:knowledge-point:5'],
  )
})
