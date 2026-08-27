import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { InMemoryLearningPlan } from '../src/learning-core/plan/adapters/in-memory/in-memory-learning-plan'
import { InMemoryIntervention } from '../src/learning-core/adapters/in-memory/in-memory-intervention'
import type { PlanCandidate } from '../src/learning-core/plan/implementation/plan-priority'

const NOW = '2026-08-26T02:00:00.000Z'
const student = { actorId: 'student:8', role: 'student' as const }
const parent = { actorId: 'parent:3', role: 'parent' as const }
const bindings = [{ parentRef: 'parent:3', learnerRef: 'student:8' }]

function queryContext(occurredAt = NOW) {
  return { requestId: 'req-fa', correlationId: 'cor-fa', occurredAt }
}

function commandContext(key: string, occurredAt = NOW) {
  return { requestId: `req-${key}`, idempotencyKey: key, correlationId: `cor-${key}`, occurredAt }
}

function candidate(overrides: Partial<PlanCandidate> & { candidateKey: string }): PlanCandidate {
  return {
    sourceType: 'unmastered_reinforcement',
    sourceSnapshot: {},
    title: '巩固练习：分数乘法',
    description: null,
    scheduledFor: null,
    dueAt: null,
    action: { kind: 'commit_and_start', route: '/student/ai-teacher' },
    ...overrides,
  }
}

function setup(candidates: PlanCandidate[] = [candidate({ candidateKey: 'unmastered:knowledge-point:5' })]) {
  const intervention = new InMemoryIntervention()
  const plan = new InMemoryLearningPlan(candidates, { guardianBindings: bindings, intervention })
  return { plan, intervention }
}

async function propose(
  plan: InMemoryLearningPlan,
  key: string,
  itemRef = 'unmastered:knowledge-point:5',
  proposedFor = '2026-08-26T11:00:00.000Z',
  actor: { actorId: string; role: 'parent' | 'student' } = parent,
) {
  const outcome = await plan.dispatch({
    type: 'propose_family_agreement',
    actor,
    context: commandContext(key),
    learnerRef: 'student:8',
    itemRef,
    proposedFor,
  })
  assert.equal(outcome.kind, 'family_agreement')
  return outcome
}

test('只有已绑定家长可以提议；约定只能引用当前有效候选', async () => {
  const { plan } = setup()

  await assert.rejects(
    propose(plan, 'fa-unbound', 'unmastered:knowledge-point:5', '2026-08-26T11:00:00.000Z', {
      actorId: 'parent:99',
      role: 'parent',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden',
  )

  await assert.rejects(
    propose(plan, 'fa-unknown', 'next-lesson:lesson:404'),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )

  await assert.rejects(
    propose(plan, 'fa-student', 'unmastered:knowledge-point:5', '2026-08-26T11:00:00.000Z', student),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden',
  )
})

test('confirm：确认后物化任务、生成 family_agreement_confirmed 新版本，重放返回同一结果', async () => {
  const { plan } = setup()
  // 先建立今日首版，确认后的重排才有可比较的旧版本
  const before = await plan.read({
    view: 'learner_today_plan',
    actor: student,
    context: queryContext(),
  })
  assert.equal(before.view, 'learner_today_plan')
  assert.equal(before.version, 1)

  const proposed = await propose(plan, 'fa-confirm')
  assert.equal(proposed.status, 'proposed')

  const confirmed = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-confirm-resp', '2026-08-26T03:00:00.000Z'),
    agreementRef: proposed.agreementRef,
    decision: 'confirm',
  })
  assert.equal(confirmed.status, 'confirmed')
  assert.equal(confirmed.confirmedFor, '2026-08-26T11:00:00.000Z')
  assert.equal(confirmed.proposedAt, NOW)
  assert.equal(confirmed.statusChangedAt, '2026-08-26T03:00:00.000Z')
  assert.equal(confirmed.confirmedAt, '2026-08-26T03:00:00.000Z')
  assert.match(confirmed.taskRef || '', /^daily-task:9\d{5}$/)
  assert.equal(confirmed.replayed, false)

  // 确认触发的重排已生成带原因的下一版本；约定候选携带既有 taskRef 回到计划
  const today = await plan.read({
    view: 'learner_today_plan',
    actor: student,
    context: queryContext(),
  })
  assert.equal(today.view, 'learner_today_plan')
  assert.equal(today.version, 2)
  assert.equal(today.changeReason, 'family_agreement_confirmed')
  const agreementItem = [today.mainItem, ...today.optionalItems]
    .find(item => item?.sourceType === 'family_agreement')
  assert.ok(agreementItem)
  assert.equal(agreementItem.taskRef, confirmed.taskRef)

  // 重放 confirm：返回同一约定与同一 taskRef
  const replayed = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-confirm-resp-replay'),
    agreementRef: proposed.agreementRef,
    decision: 'confirm',
  })
  assert.equal(replayed.status, 'confirmed')
  assert.equal(replayed.taskRef, confirmed.taskRef)
  assert.equal(replayed.replayed, true)
  // 重放不改变权威状态时间
  assert.equal(replayed.proposedAt, NOW)
  assert.equal(replayed.statusChangedAt, '2026-08-26T03:00:00.000Z')
  assert.equal(replayed.confirmedAt, '2026-08-26T03:00:00.000Z')
})

test('引用既有任务的候选确认后不新建任务，直接复用既有 taskRef', async () => {
  const { plan } = setup([candidate({
    candidateKey: 'teacher-task:publication:1',
    sourceType: 'teacher_assignment',
    title: '教师布置的任务',
    existingTaskRef: 'daily-task:51',
    action: { kind: 'enter_task', route: '/student/ai-teacher?taskId=51' },
  })])
  const proposed = await propose(plan, 'fa-existing', 'teacher-task:publication:1')
  const confirmed = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-existing-resp'),
    agreementRef: proposed.agreementRef,
    decision: 'confirm',
  })
  assert.equal(confirmed.status, 'confirmed')
  assert.equal(confirmed.taskRef, 'daily-task:51')
})

test('reschedule：确认时间改为学生给出的新时间', async () => {
  const { plan } = setup()
  const proposed = await propose(plan, 'fa-reschedule')
  const rescheduled = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-reschedule-resp', '2026-08-26T04:00:00.000Z'),
    agreementRef: proposed.agreementRef,
    decision: 'reschedule',
    scheduledFor: '2026-08-27T11:30:00.000Z',
  })
  assert.equal(rescheduled.status, 'confirmed')
  // 改期保留最初 proposedFor 与最终 confirmedFor；确认时刻为改期发生的服务端时间
  assert.equal(rescheduled.proposedFor, '2026-08-26T11:00:00.000Z')
  assert.equal(rescheduled.confirmedFor, '2026-08-27T11:30:00.000Z')
  assert.equal(rescheduled.proposedAt, NOW)
  assert.equal(rescheduled.statusChangedAt, '2026-08-26T04:00:00.000Z')
  assert.equal(rescheduled.confirmedAt, '2026-08-26T04:00:00.000Z')
  assert.ok(rescheduled.taskRef)
})

test('reject：拒绝后不可再确认，重放拒绝返回同一结果', async () => {
  const { plan } = setup()
  const proposed = await propose(plan, 'fa-reject')

  const rejected = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-reject-resp'),
    agreementRef: proposed.agreementRef,
    decision: 'reject',
  })
  assert.equal(rejected.status, 'rejected')
  assert.equal(rejected.confirmedFor, null)

  const replayed = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-reject-replay'),
    agreementRef: proposed.agreementRef,
    decision: 'reject',
  })
  assert.equal(replayed.replayed, true)
  assert.equal(replayed.status, 'rejected')

  await assert.rejects(
    plan.dispatch({
      type: 'respond_family_agreement',
      actor: student,
      context: commandContext('fa-reject-confirm'),
      agreementRef: proposed.agreementRef,
      decision: 'confirm',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

test('候选失效：确认命令迁移为 invalidated；重读列表绝不改变约定状态', async () => {
  const { plan } = setup()
  const proposed = await propose(plan, 'fa-stale')

  // 候选在确认前完成/消失
  plan.candidateSource.setCandidates([])
  const outcome = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-stale-resp'),
    agreementRef: proposed.agreementRef,
    decision: 'confirm',
  })
  assert.equal(outcome.status, 'invalidated')
  assert.equal(outcome.taskRef, undefined)

  await assert.rejects(
    plan.dispatch({
      type: 'respond_family_agreement',
      actor: student,
      context: commandContext('fa-stale-again'),
      agreementRef: proposed.agreementRef,
      decision: 'confirm',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )

  // 读取没有状态迁移副作用：候选消失后仍返回原始 proposed 状态。
  plan.candidateSource.setCandidates([candidate({ candidateKey: 'unmastered:knowledge-point:6' })])
  const second = await propose(plan, 'fa-lazy', 'unmastered:knowledge-point:6')
  assert.equal(second.status, 'proposed')
  plan.candidateSource.setCandidates([])
  const list = await plan.read({
    view: 'learner_family_agreements',
    actor: student,
    context: queryContext(),
  })
  assert.equal(list.view, 'learner_family_agreements')
  const unread = list.agreements.find(agreement => agreement.agreementRef === second.agreementRef)
  assert.equal(unread?.status, 'proposed')

  const invalidated = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-lazy-confirm'),
    agreementRef: second.agreementRef,
    decision: 'confirm',
  })
  assert.equal(invalidated.status, 'invalidated')

  // 失效不会自动替换为其他候选：今日计划中没有约定项
  const today = await plan.read({
    view: 'learner_today_plan',
    actor: student,
    context: queryContext(),
  })
  assert.equal(today.view, 'learner_today_plan')
  assert.ok(![today.mainItem, ...today.optionalItems].some(item => (
    item?.sourceType === 'family_agreement'
  )))
})

test('并发回应只有一个生效：confirm 与 reject 竞争时结果是单一终态', async () => {
  const { plan } = setup()
  const proposed = await propose(plan, 'fa-race')

  const [first, second] = await Promise.allSettled([
    plan.dispatch({
      type: 'respond_family_agreement',
      actor: student,
      context: commandContext('fa-race-confirm'),
      agreementRef: proposed.agreementRef,
      decision: 'confirm',
    }),
    plan.dispatch({
      type: 'respond_family_agreement',
      actor: student,
      context: commandContext('fa-race-reject'),
      agreementRef: proposed.agreementRef,
      decision: 'reject',
    }),
  ])

  const outcomes = [first, second].map(result => (
    result.status === 'fulfilled' ? result.value.status : (result.reason as LearningCoreError).code
  ))
  // 一个进入终态；另一个要么按同一终态重放冲突报错，要么读到已处理状态
  assert.equal(new Set(outcomes.filter(value => value === 'confirmed' || value === 'rejected')).size, 1)
  const list = await plan.read({
    view: 'learner_family_agreements',
    actor: student,
    context: queryContext(),
  })
  assert.equal(list.view, 'learner_family_agreements')
  const agreement = list.agreements.find(entry => entry.agreementRef === proposed.agreementRef)
  assert.ok(['confirmed', 'rejected'].includes(agreement?.status || ''))
  assert.equal(agreement?.stateVersion, 2)
})

test('提议幂等：同键同载荷返回原约定，同键不同载荷报幂等冲突', async () => {
  const { plan } = setup()
  const first = await propose(plan, 'fa-idem')
  const replayed = await propose(plan, 'fa-idem')
  assert.equal(replayed.agreementRef, first.agreementRef)
  assert.equal(replayed.replayed, true)
  // 同键重放不改变 proposedAt 等既有状态事实
  assert.equal(replayed.proposedAt, first.proposedAt)
  assert.equal(replayed.statusChangedAt, null)

  await assert.rejects(
    propose(plan, 'fa-idem', 'unmastered:knowledge-point:5', '2026-08-26T12:00:00.000Z'),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
})

test('并发提议在同一幂等键上原子重放；不同指纹稳定报冲突', async () => {
  const { plan } = setup([
    candidate({ candidateKey: 'unmastered:knowledge-point:5' }),
    candidate({ candidateKey: 'unmastered:knowledge-point:6' }),
  ])
  const [left, right] = await Promise.all([
    propose(plan, 'fa-concurrent'),
    propose(plan, 'fa-concurrent'),
  ])
  assert.equal(left.agreementRef, right.agreementRef)
  assert.deepEqual([left.replayed, right.replayed].sort(), [false, true])

  const outcomes = await Promise.allSettled([
    propose(plan, 'fa-concurrent-conflict', 'unmastered:knowledge-point:5'),
    propose(plan, 'fa-concurrent-conflict', 'unmastered:knowledge-point:6'),
  ])
  assert.equal(outcomes.filter(outcome => outcome.status === 'fulfilled').length, 1)
  const rejected = outcomes.find(outcome => outcome.status === 'rejected')
  assert.ok(rejected?.status === 'rejected'
    && rejected.reason instanceof LearningCoreError
    && rejected.reason.code === 'idempotency_conflict')
})

test('确认已物化而重排失败时，confirmed 重放补齐唯一 family_agreement_confirmed 版本', async () => {
  const { plan } = setup()
  await plan.read({ view: 'learner_today_plan', actor: student, context: queryContext() })
  const proposed = await propose(plan, 'fa-recover')
  const originalCollect = plan.candidateSource.collect.bind(plan.candidateSource)
  let armedCalls = 0
  plan.candidateSource.collect = async request => {
    armedCalls++
    if (armedCalls === 2) {
      throw new LearningCoreError('dependency_unavailable', '模拟重排候选读取失败')
    }
    return originalCollect(request)
  }

  await assert.rejects(
    plan.dispatch({
      type: 'respond_family_agreement',
      actor: student,
      context: commandContext('fa-recover-first'),
      agreementRef: proposed.agreementRef,
      decision: 'confirm',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )

  const recovered = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-recover-retry'),
    agreementRef: proposed.agreementRef,
    decision: 'confirm',
  })
  assert.equal(recovered.replayed, true)
  const today = await plan.read({ view: 'learner_today_plan', actor: student, context: queryContext() })
  assert.equal(today.version, 2)
  assert.equal(today.changeReason, 'family_agreement_confirmed')
  const replayedAgain = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-recover-retry-again'),
    agreementRef: proposed.agreementRef,
    decision: 'confirm',
  })
  assert.equal(replayedAgain.taskRef, recovered.taskRef)
  assert.equal((await plan.read({ view: 'learner_today_plan', actor: student, context: queryContext() })).version, 2)
})

test('权威状态时间：proposedAt 为提议服务端时间，statusChangedAt 只在实际迁移时写入，纯读取不改变', async () => {
  const { plan } = setup()
  const proposed = await propose(plan, 'fa-ts', 'unmastered:knowledge-point:5', '2026-08-26T11:00:00.000Z')
  // 初始 proposed：proposedAt 为命令服务端时间，statusChangedAt/confirmedAt 为空
  assert.equal(proposed.proposedAt, NOW)
  assert.equal(proposed.statusChangedAt, null)
  assert.equal(proposed.confirmedAt, null)

  // 纯读取不产生任何状态时间变化
  const before = await plan.read({
    view: 'learner_family_agreements',
    actor: student,
    context: queryContext('2026-08-26T05:00:00.000Z'),
  })
  const read = before.agreements.find(entry => entry.agreementRef === proposed.agreementRef)
  assert.equal(read?.proposedAt, NOW)
  assert.equal(read?.statusChangedAt, null)
  assert.equal(read?.confirmedAt, null)

  // rejected：statusChangedAt 为实际迁移的服务端时间，confirmedAt 保持空
  const rejected = await plan.dispatch({
    type: 'respond_family_agreement',
    actor: student,
    context: commandContext('fa-ts-resp', '2026-08-26T06:00:00.000Z'),
    agreementRef: proposed.agreementRef,
    decision: 'reject',
  })
  assert.equal(rejected.status, 'rejected')
  assert.equal(rejected.proposedAt, NOW)
  assert.equal(rejected.statusChangedAt, '2026-08-26T06:00:00.000Z')
  assert.equal(rejected.confirmedAt, null)
  assert.equal(rejected.confirmedFor, null)

  // 候选消失后纯读取保留 proposed 状态与全部权威时间。
  plan.candidateSource.setCandidates([candidate({ candidateKey: 'unmastered:knowledge-point:6' })])
  const second = await propose(plan, 'fa-ts-lazy', 'unmastered:knowledge-point:6')
  plan.candidateSource.setCandidates([])
  const after = await plan.read({
    view: 'learner_family_agreements',
    actor: student,
    context: queryContext('2026-08-26T07:00:00.000Z'),
  })
  const lazy = after.agreements.find(entry => entry.agreementRef === second.agreementRef)
  assert.equal(lazy?.status, 'proposed')
  assert.equal(lazy?.statusChangedAt, null)
  assert.equal(lazy?.confirmedAt, null)
  // 已 rejected 的约定不被惰性迁移触碰
  const stillRejected = after.agreements.find(entry => entry.agreementRef === proposed.agreementRef)
  assert.equal(stillRejected?.statusChangedAt, '2026-08-26T06:00:00.000Z')
})
