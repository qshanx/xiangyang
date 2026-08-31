import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import {
  agreementActions,
  createLearningPlanHttpAdapter,
  createTodayPlanResource,
  guardianFamilyAgreementLoadFailedState,
} from '../src/modules/learning-plan.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'

const planItem = {
  itemRef: 'plan-item:41',
  candidateKey: 'unmastered:knowledge-point:5',
  sourceType: 'unmastered_reinforcement',
  title: '巩固练习：分数乘法',
  description: '该知识点仍需巩固',
  scheduledFor: null,
  priorityTier: 2,
  priorityReason: '复测到期或知识点仍需巩固',
  role: 'main',
  action: { kind: 'commit_plan_item', target: { kind: 'reinforcement_practice', lessonRef: 'lesson:12', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:5' } },
}

const taskItem = {
  ...planItem,
  itemRef: 'plan-item:42',
  candidateKey: 'teacher-task:publication:1',
  sourceType: 'teacher_assignment',
  role: 'optional',
  priorityTier: 1,
  taskRef: 'daily-task:51',
  action: { kind: 'enter_task', target: { kind: 'teacher_task', taskRef: 'daily-task:51' } },
}

const todayPlanPayload = {
  planRef: 'learning-plan:9',
  localDate: '2026-08-26',
  timezone: 'Asia/Shanghai',
  version: 3,
  changeReason: 'urgent_teacher_task',
  mainItem: planItem,
  optionalItems: [taskItem],
  coachAction: null,
}

function httpStub(routes) {
  const calls = []
  return {
    calls,
    async get(path) { calls.push({ method: 'get', path }); return { data: routes.get } },
    async post(path, body, headers) { calls.push({ method: 'post', path, body, headers }); return { data: routes.post } },
    async patch(path, body, headers) { calls.push({ method: 'patch', path, body, headers }); return { data: routes.patch } },
  }
}

test('今日学习响应严格解码：main/optional 角色与顺序原样保留', async () => {
  const http = httpStub({ get: todayPlanPayload })
  const adapter = createLearningPlanHttpAdapter(http)
  const plan = await adapter.readTodayPlan()

  assert.equal(http.calls[0].path, '/student/today-learning')
  assert.equal(plan.version, 3)
  assert.equal(plan.changeReason, 'urgent_teacher_task')
  assert.equal(plan.mainItem.role, 'main')
  assert.equal(plan.mainItem.taskRef, undefined)
  assert.equal(plan.optionalItems.length, 1)
  assert.equal(plan.optionalItems[0].itemRef, 'plan-item:42')
  assert.equal(plan.optionalItems[0].taskRef, 'daily-task:51')
  assert.equal(plan.coachAction, null)
})

test('今日学习只显示服务端行动事实，并拒绝缺失或伪造提醒', async () => {
  const coachAction = {
    actionRef: 'action-card:8', title: '复述提公因式法', description: '用两句话说清步骤。',
    status: 'needs_execution', scheduledForLocalDate: '2026-08-31', missedStreak: 3, reminder: '需要执行行动计划',
  }
  const plan = await createLearningPlanHttpAdapter(httpStub({ get: { ...todayPlanPayload, coachAction } })).readTodayPlan()
  assert.deepEqual(plan.coachAction, coachAction)
  await assert.rejects(createLearningPlanHttpAdapter(httpStub({ get: { ...todayPlanPayload, coachAction: { ...coachAction, reminder: '立即执行' } } })).readTodayPlan(), /learning_coach_action_invalid_response/)
  await assert.rejects(createLearningPlanHttpAdapter(httpStub({ get: (() => { const { coachAction: _unused, ...withoutCoachAction } = todayPlanPayload; return withoutCoachAction })() })).readTodayPlan(), /learning_plan_invalid_response/)
})

test('畸形响应一律拒绝，不进入视图', async () => {
  const adapter = createLearningPlanHttpAdapter(httpStub({
    get: { ...todayPlanPayload, optionalItems: [{ ...taskItem, taskRef: 'not-a-ref' }] },
  }))
  await assert.rejects(adapter.readTodayPlan(), /learning_plan_invalid_response/)

  const badMain = createLearningPlanHttpAdapter(httpStub({
    get: { ...todayPlanPayload, mainItem: { ...planItem, role: 'hero' } },
  }))
  await assert.rejects(badMain.readTodayPlan(), /learning_plan_invalid_response/)

  const badVersion = createLearningPlanHttpAdapter(httpStub({
    get: { ...todayPlanPayload, version: 0 },
  }))
  await assert.rejects(badVersion.readTodayPlan(), /learning_plan_invalid_response/)

  const reversedRoles = createLearningPlanHttpAdapter(httpStub({
    get: { ...todayPlanPayload, mainItem: { ...planItem, role: 'optional' } },
  }))
  await assert.rejects(reversedRoles.readTodayPlan(), /learning_plan_invalid_response/)
  const optionalMain = createLearningPlanHttpAdapter(httpStub({
    get: { ...todayPlanPayload, optionalItems: [{ ...taskItem, role: 'main' }] },
  }))
  await assert.rejects(optionalMain.readTodayPlan(), /learning_plan_invalid_response/)

  const retiredReinforcementTarget = createLearningPlanHttpAdapter(httpStub({
    get: { ...todayPlanPayload, mainItem: { ...planItem, action: { kind: 'commit_plan_item', target: { kind: 'reinforcement_practice', lessonRef: 'lesson:12', knowledgePointRef: 'knowledge-point:5', questionRefs: ['question:31', 'question:32', 'question:33'] } } } },
  }))
  await assert.rejects(retiredReinforcementTarget.readTodayPlan(), /learning_plan_invalid_response/)

  const badTarget = createLearningPlanHttpAdapter(httpStub({
    get: { ...todayPlanPayload, mainItem: {
      ...planItem,
      action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', route: '/student/lesson/9' } },
    } },
  }))
  await assert.rejects(badTarget.readTodayPlan(), /learning_plan_invalid_response/)

  // 约定缺少服务端权威时间字段同样拒绝
  const badAgreement = createLearningPlanHttpAdapter(httpStub({
    get: { agreements: [{
      agreementRef: 'family-agreement:7',
      itemRef: 'unmastered:knowledge-point:5',
      parentRef: 'parent:3',
      learnerRef: 'student:8',
      title: '巩固练习：分数乘法',
      description: null,
      proposedFor: '2026-08-26T11:00:00.000Z',
      confirmedFor: null,
      statusChangedAt: null,
      confirmedAt: null,
      status: 'proposed',
      stateVersion: 1,
    }] },
  }))
  await assert.rejects(badAgreement.listFamilyAgreements(), /learning_plan_invalid_response/)
})

test('家长家庭约定只解码严格白名单，不接收候选键、说明或关系字段', async () => {
  const item = {
    agreementRef: 'family-agreement:7',
    candidate: { safeTitle: '分数乘法巩固练习', type: 'unmastered_reinforcement' },
    status: 'confirmed',
    proposedAt: '2026-08-26T02:00:00.000Z',
    proposedFor: '2026-08-26T11:00:00.000Z',
    confirmedAt: '2026-08-26T03:00:00.000Z',
    confirmedFor: '2026-08-27T11:00:00.000Z',
    statusChangedAt: '2026-08-26T03:00:00.000Z',
    effectiveStatusAt: '2026-08-26T03:00:00.000Z',
    isRescheduled: true,
  }
  const http = httpStub({ get: { asOf: '2026-08-28T08:00:00.000Z', items: [item], nextCursor: null } })
  const page = await createLearningPlanHttpAdapter(http).listGuardianFamilyAgreements(8)
  assert.equal(http.calls[0].path, '/parent/children/8/family-agreements')
  assert.deepEqual(page.items[0], item)
  await assert.rejects(
    createLearningPlanHttpAdapter(httpStub({ get: { asOf: '2026-08-28T08:00:00.000Z', items: [{ ...item, candidateKey: 'secret' }], nextCursor: null } })).listGuardianFamilyAgreements(8),
    /learning_plan_invalid_response/,
  )
})

test('家长约定续页失败立即清空旧 item 和 cursor', () => {
  assert.deepEqual(guardianFamilyAgreementLoadFailedState(), {
    status: 'failed', items: [], nextCursor: null, loadingMore: false,
  })
})

test('家长约定严格拒绝不一致 confirmed 字段、改期位和超安全 agreementRef', async () => {
  const valid = {
    agreementRef: 'family-agreement:7', candidate: { safeTitle: '分数', type: 'unmastered_reinforcement' }, status: 'confirmed',
    proposedAt: '2026-08-28T08:00:00.000Z', proposedFor: '2026-08-29T08:00:00.000Z',
    confirmedAt: '2026-08-28T09:00:00.000Z', confirmedFor: '2026-08-30T08:00:00.000Z',
    statusChangedAt: '2026-08-28T09:00:00.000Z', effectiveStatusAt: '2026-08-28T09:00:00.000Z', isRescheduled: true,
  }
  for (const item of [
    { ...valid, isRescheduled: false },
    { ...valid, confirmedAt: undefined },
    { ...valid, status: 'invalidated', confirmedAt: undefined, confirmedFor: undefined, isRescheduled: true },
    { ...valid, agreementRef: 'family-agreement:9007199254740992' },
  ]) {
    const adapter = createLearningPlanHttpAdapter(httpStub({ get: { asOf: valid.proposedAt, items: [item], nextCursor: null } }))
    await assert.rejects(adapter.listGuardianFamilyAgreements(8), /learning_plan_invalid_response/)
  }
})

test('家长概览只读消费既有 selectedChildId 的家庭约定读取，不新增约定 mutation', () => {
  const source = readFileSync(new URL('../src/views/parent/Dashboard.vue', import.meta.url), 'utf8')
  assert.match(source, /listGuardianFamilyAgreements\(childId, cursor\)/)
  assert.match(source, /家庭约定状态/)
  assert.match(source, /原提议/)
  assert.match(source, /提议学习时间/)
  assert.match(source, /确认发生时间/)
  assert.match(source, /最终学习时间/)
  assert.match(source, /最近状态变更/)
  assert.match(source, /void loadGuardianFamilyAgreements\(expectedDashboardRun, expectedSessionEpoch\)/)
  assert.match(source, /items: \[\], nextCursor: null, loadingMore: false/)
  assert.match(source, /加载更多约定/)
  assert.match(source, /subscribeSessionEpoch/)
  assert.match(source, /guardianFamilyAgreementLoadFailedState\(\)/)
  assert.match(source, /需从可用候选另行发起新约定/)
  const section = source.slice(source.indexOf('async function loadGuardianFamilyAgreements'), source.indexOf('function isCurrentDashboardRun'))
  assert.doesNotMatch(section, /proposeFamilyAgreement|respondFamilyAgreement|fetch\(|request\.(post|patch)/)
})

test('今日学习结果只携带领域动作，不携带 Vue 路由', async () => {
  const http = httpStub({ get: todayPlanPayload })
  const plan = await createLearningPlanHttpAdapter(http).readTodayPlan()
  assert.equal(plan.mainItem.action.kind, 'commit_plan_item')
  assert.equal(plan.optionalItems[0].action.kind, 'enter_task')
  assert.equal(plan.optionalItems[0].action.target.kind, 'teacher_task')
  assert.equal(JSON.stringify(plan).includes('/student/'), false)
})

test('commit 命令走幂等键与数值化路径参数', async () => {
  const http = httpStub({ post: { taskRef: 'daily-task:77', replayed: false } })
  const adapter = createLearningPlanHttpAdapter(http)
  const outcome = await adapter.commitPlanItem('plan-item:41', 'idem-1')

  assert.equal(http.calls[0].method, 'post')
  assert.equal(http.calls[0].path, '/student/today-learning/items/41/commit')
  assert.equal(http.calls[0].headers['Idempotency-Key'], 'idem-1')
  assert.equal(outcome.taskRef, 'daily-task:77')
})

test('家庭约定三种回应的解码与动作约束', async () => {
  const base = {
    agreementRef: 'family-agreement:7',
    itemRef: 'unmastered:knowledge-point:5',
    parentRef: 'parent:3',
    learnerRef: 'student:8',
    title: '巩固练习：分数乘法',
    description: null,
    proposedFor: '2026-08-26T11:00:00.000Z',
    confirmedFor: null,
    proposedAt: '2026-08-26T02:00:00.000Z',
    statusChangedAt: null,
    confirmedAt: null,
    status: 'proposed',
    stateVersion: 1,
  }
  const http = httpStub({ get: { agreements: [
    base,
    { ...base, agreementRef: 'family-agreement:8', status: 'confirmed', confirmedFor: '2026-08-26T11:00:00.000Z', statusChangedAt: '2026-08-26T03:00:00.000Z', confirmedAt: '2026-08-26T03:00:00.000Z', stateVersion: 2 },
    { ...base, agreementRef: 'family-agreement:9', status: 'invalidated', statusChangedAt: '2026-08-26T04:00:00.000Z', stateVersion: 2 },
  ] } })
  const adapter = createLearningPlanHttpAdapter(http)
  const agreements = await adapter.listFamilyAgreements()

  assert.equal(agreements.length, 3)
  assert.deepEqual(agreementActions(agreements[0]), ['confirm', 'reschedule', 'reject'])
  assert.deepEqual(agreementActions(agreements[1]), [])
  assert.deepEqual(agreementActions(agreements[2]), [])
})

test('reschedule 必须携带合法时间；confirm/reject 不带 scheduledFor', async () => {
  const http = httpStub({ patch: {
    agreementRef: 'family-agreement:7',
    itemRef: 'unmastered:knowledge-point:5',
    parentRef: 'parent:3',
    learnerRef: 'student:8',
    title: '巩固练习：分数乘法',
    description: null,
    proposedFor: '2026-08-26T11:00:00.000Z',
    confirmedFor: '2026-08-27T11:30:00.000Z',
    proposedAt: '2026-08-26T02:00:00.000Z',
    statusChangedAt: '2026-08-26T04:00:00.000Z',
    confirmedAt: '2026-08-26T04:00:00.000Z',
    status: 'confirmed',
    stateVersion: 2,
  } })
  const adapter = createLearningPlanHttpAdapter(http)

  const outcome = await adapter.respondFamilyAgreement(
    'family-agreement:7',
    'reschedule',
    'idem-2',
    '2026-08-27T11:30:00.000Z',
  )
  assert.equal(http.calls[0].path, '/student/family-agreements/7')
  assert.deepEqual(http.calls[0].body, {
    decision: 'reschedule',
    scheduledFor: '2026-08-27T11:30:00.000Z',
  })
  assert.equal(outcome.status, 'confirmed')

  await assert.rejects(
    adapter.respondFamilyAgreement('family-agreement:7', 'reschedule', 'idem-3'),
    /learning_plan_invalid_request/,
  )
  assert.equal(http.calls.length, 1)
})

test('家长候选列表与提议约定的路径和幂等键', async () => {
  const http = httpStub({
    get: { candidates: [{
      itemRef: 'unmastered:knowledge-point:5',
      candidateKey: 'unmastered:knowledge-point:5',
      sourceType: 'unmastered_reinforcement',
      title: '巩固练习：分数乘法',
      description: null,
      scheduledFor: null,
    }] },
    post: {
      agreementRef: 'family-agreement:10',
      itemRef: 'unmastered:knowledge-point:5',
      parentRef: 'parent:3',
      learnerRef: 'student:8',
      title: '巩固练习：分数乘法',
      description: null,
      proposedFor: '2026-08-26T11:00:00.000Z',
      confirmedFor: null,
      proposedAt: '2026-08-26T02:00:00.000Z',
      statusChangedAt: null,
      confirmedAt: null,
      status: 'proposed',
      stateVersion: 1,
    },
  })
  const adapter = createLearningPlanHttpAdapter(http)

  const candidates = await adapter.listActionCandidates(8)
  assert.equal(http.calls[0].path, '/parent/children/8/action-candidates')
  assert.equal(candidates[0].sourceType, 'unmastered_reinforcement')

  const outcome = await adapter.proposeFamilyAgreement(
    8,
    { itemRef: 'unmastered:knowledge-point:5', proposedFor: '2026-08-26T11:00:00.000Z' },
    'idem-4',
  )
  assert.equal(http.calls[1].path, '/parent/children/8/family-agreements')
  assert.equal(http.calls[1].headers['Idempotency-Key'], 'idem-4')
  assert.equal(outcome.status, 'proposed')
})

test('今日学习资源三态：加载失败可重试，成功后保留数据', async () => {
  let attempt = 0
  const resource = createTodayPlanResource(async () => {
    attempt += 1
    if (attempt === 1) throw new Error('network')
    const adapter = createLearningPlanHttpAdapter(httpStub({ get: todayPlanPayload }))
    return adapter.readTodayPlan()
  })

  resource.refresh()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(resource.state.value.status, 'failed')

  resource.refresh()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(resource.state.value.status, 'loaded')
  assert.equal(resource.state.value.plan.mainItem.itemRef, 'plan-item:41')
})

test('会话失效后今日计划与家庭约定的旧响应不得回填', async () => {
  let resolvePlan
  let resolveAgreements
  const planResource = createTodayPlanResource(() => new Promise(resolve => { resolvePlan = resolve }))
  const { createFamilyAgreementsResource } = await import('../src/modules/learning-plan.ts')
  const agreementResource = createFamilyAgreementsResource(() => new Promise(resolve => { resolveAgreements = resolve }))
  planResource.refresh()
  agreementResource.refresh()
  invalidateSessionEpoch()
  resolvePlan(todayPlanPayload)
  resolveAgreements([])
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(planResource.state.value.status, 'loading')
  assert.equal(agreementResource.state.value.status, 'loading')
})

test('失效家庭约定明确提示需由家长重新选择学习事项和时间', () => {
  const source = readFileSync(new URL('../src/components/StudentFamilyAgreements.vue', import.meta.url), 'utf8')
  assert.match(source, /重新选择学习事项和时间/)
})
