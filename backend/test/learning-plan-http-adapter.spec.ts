import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { StudentTodayLearningController } from '../src/student/student-today-learning.controller'
import { ParentLearningController } from '../src/family-learning/family-learning.controller'

/**
 * HTTP Adapter 契约：路径/DTO/认证用户到公共命令的映射、
 * 稳定错误形状，以及未授权角色在触达存储前被拒绝。
 */

type Call = { method: string; argument: Record<string, unknown> }

function createPlanSpy(overrides: Record<string, unknown> = {}) {
  const calls: Call[] = []
  const plan = {
    calls,
    async read(query: Record<string, unknown>) {
      calls.push({ method: 'read', argument: query })
      if (query.view === 'learner_today_plan') {
        return {
          view: 'learner_today_plan',
          learnerRef: 'student:8',
          planRef: 'learning-plan:1',
          localDate: '2026-08-26',
          timezone: 'Asia/Shanghai',
          version: 1,
          changeReason: 'initial',
          mainItem: null,
          optionalItems: [],
          ...overrides,
        }
      }
      if (query.view === 'guardian_action_candidates') {
        return {
          view: 'guardian_action_candidates',
          learnerRef: query.learnerRef,
          candidates: [],
          ...overrides,
        }
      }
      if (query.view === 'guardian_family_agreements') {
        return {
          view: 'guardian_family_agreements',
          asOf: '2026-08-28T08:00:00.000Z',
          items: [],
          nextCursor: null,
          ...overrides,
        }
      }
      return {
        view: 'learner_family_agreements',
        learnerRef: 'student:8',
        agreements: [],
        ...overrides,
      }
    },
    async dispatch(command: Record<string, unknown>) {
      calls.push({ method: 'dispatch', argument: command })
      if (command.type === 'commit_plan_item') {
        return {
          kind: 'commit_plan_item',
          itemRef: command.itemRef,
          taskRef: 'daily-task:51',
          planRef: 'learning-plan:1',
          version: 1,
          correlationId: 'cor-http',
          replayed: false,
        }
      }
      return {
        kind: 'family_agreement',
        agreementRef: 'family-agreement:7',
        parentRef: 'parent:3',
        learnerRef: 'student:8',
        itemRef: 'unmastered:knowledge-point:5',
        status: 'proposed',
        proposedFor: '2026-08-26T11:00:00.000Z',
        confirmedFor: null,
        proposedAt: '2026-08-26T02:00:00.000Z',
        statusChangedAt: null,
        confirmedAt: null,
        stateVersion: 1,
        correlationId: 'cor-http',
        replayed: false,
      }
    },
  }
  return plan
}

function reqFor(role: string, id: number, headers: Record<string, string> = {}) {
  return { user: { id, roles: [role] }, headers }
}

test('GET /student/today-learning 映射为 learner_today_plan 查询并裁剪响应形状', async () => {
  const plan = createPlanSpy()
  const controller = new StudentTodayLearningController(plan as any)
  const result = await controller.getTodayLearning(reqFor('student', 8))

  assert.equal(plan.calls.length, 1)
  const query = plan.calls[0].argument as any
  assert.equal(query.view, 'learner_today_plan')
  assert.deepEqual(query.actor, { actorId: 'student:8', role: 'student' })
  assert.ok(query.context.requestId)
  assert.deepEqual(Object.keys(result).sort(), [
    'changeReason',
    'coachAction',
    'localDate',
    'mainItem',
    'optionalItems',
    'planRef',
    'timezone',
    'version',
  ])
})

test('POST /student/today-learning/items/:itemId/commit 映射为 commit_plan_item 命令', async () => {
  const plan = createPlanSpy()
  const controller = new StudentTodayLearningController(plan as any)
  const outcome = await controller.commitPlanItem(
    41,
    { scheduledFor: '2026-08-26T03:00:00.000Z' },
    reqFor('student', 8, { 'idempotency-key': 'idem-commit-1' }),
  ) as any

  const command = plan.calls[0].argument as any
  assert.equal(command.type, 'commit_plan_item')
  assert.equal(command.itemRef, 'plan-item:41')
  assert.equal(command.scheduledFor, '2026-08-26T03:00:00.000Z')
  assert.equal(command.context.idempotencyKey, 'idem-commit-1')
  assert.equal(outcome.taskRef, 'daily-task:51')
})

test('学生家庭约定两条路由映射为查询与 respond_family_agreement 命令', async () => {
  const plan = createPlanSpy()
  const controller = new StudentTodayLearningController(plan as any)

  await controller.getFamilyAgreements(reqFor('student', 8))
  assert.equal((plan.calls[0].argument as any).view, 'learner_family_agreements')

  await controller.respondFamilyAgreement(
    7,
    { decision: 'reschedule', scheduledFor: '2026-08-27T11:30:00.000Z' },
    reqFor('student', 8),
  )
  const command = plan.calls[1].argument as any
  assert.equal(command.type, 'respond_family_agreement')
  assert.equal(command.agreementRef, 'family-agreement:7')
  assert.equal(command.decision, 'reschedule')
  assert.equal(command.scheduledFor, '2026-08-27T11:30:00.000Z')
})

test('家长端两条路由映射为 guardian_action_candidates 查询与 propose_family_agreement 命令', async () => {
  const plan = createPlanSpy()
  const controller = new ParentLearningController(
    {} as any,
    {} as any,
    {} as any,
    plan as any,
    {} as any,
  )

  await controller.getActionCandidates(8, reqFor('parent', 3))
  const query = plan.calls[0].argument as any
  assert.equal(query.view, 'guardian_action_candidates')
  assert.deepEqual(query.actor, { actorId: 'parent:3', role: 'parent' })
  assert.equal(query.learnerRef, 'student:8')

  await controller.proposeFamilyAgreement(
    8,
    { itemRef: 'unmastered:knowledge-point:5', proposedFor: '2026-08-26T11:00:00.000Z' },
    reqFor('parent', 3, { 'idempotency-key': 'idem-propose-1' }),
  )
  const command = plan.calls[1].argument as any
  assert.equal(command.type, 'propose_family_agreement')
  assert.equal(command.learnerRef, 'student:8')
  assert.equal(command.itemRef, 'unmastered:knowledge-point:5')
  assert.equal(command.proposedFor, '2026-08-26T11:00:00.000Z')
  assert.equal(command.context.idempotencyKey, 'idem-propose-1')
})

test('GET /parent/children/:childId/family-agreements 只传路径孩子与不透明 cursor', async () => {
  const plan = createPlanSpy()
  const controller = new ParentLearningController({} as any, {} as any, {} as any, plan as any, {} as any)
  const response = await controller.getGuardianFamilyAgreements(8, 'signed.cursor', reqFor('parent', 3))
  const query = plan.calls[0].argument as any
  assert.equal(query.view, 'guardian_family_agreements')
  assert.equal(query.learnerRef, 'student:8')
  assert.equal(query.cursor, 'signed.cursor')
  assert.deepEqual(query.actor, { actorId: 'parent:3', role: 'parent' })
  assert.deepEqual(response, { asOf: '2026-08-28T08:00:00.000Z', items: [], nextCursor: null })
})

test('关闭 #65 家长读取开关时失败关闭且不触达 LearningPlan', async () => {
  const plan = createPlanSpy()
  const prior = process.env.GUARDIAN_FAMILY_AGREEMENT_READ_ENABLED
  process.env.GUARDIAN_FAMILY_AGREEMENT_READ_ENABLED = 'false'
  try {
    const controller = new ParentLearningController({} as any, {} as any, {} as any, plan as any, {} as any)
    await assert.rejects(
      controller.getGuardianFamilyAgreements(8, undefined, reqFor('parent', 3)),
      (error: unknown) => error instanceof HttpException
        && error.getStatus() === 503
        && (error.getResponse() as any).code === 'dependency_unavailable',
    )
    assert.equal(plan.calls.length, 0)
  } finally {
    if (prior === undefined) delete process.env.GUARDIAN_FAMILY_AGREEMENT_READ_ENABLED
    else process.env.GUARDIAN_FAMILY_AGREEMENT_READ_ENABLED = prior
  }
})

test('未授权角色在触达 LearningPlan 前被拒绝，错误形状稳定', async () => {
  const plan = createPlanSpy()
  const controller = new StudentTodayLearningController(plan as any)

  await assert.rejects(
    controller.getTodayLearning(reqFor('parent', 3)),
    (error: unknown) => {
      assert.ok(error instanceof HttpException)
      assert.equal(error.getStatus(), 403)
      assert.deepEqual(error.getResponse(), {
        code: 'forbidden',
        message: '仅学生可访问今日学习计划',
      })
      return true
    },
  )
  assert.equal(plan.calls.length, 0)

  const parentController = new ParentLearningController(
    {} as any,
    {} as any,
    {} as any,
    plan as any,
    {} as any,
  )
  await assert.rejects(
    parentController.proposeFamilyAgreement(
      8,
      { itemRef: 'x', proposedFor: '2026-08-26T11:00:00.000Z' },
      reqFor('student', 8),
    ),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 403,
  )
  assert.equal(plan.calls.length, 0)
})

test('领域错误码映射为稳定 HTTP 状态与响应体', async () => {
  const plan = createPlanSpy()
  plan.dispatch = async () => {
    throw new LearningCoreError('idempotency_conflict', '家庭约定幂等键与已有记录冲突')
  }
  const controller = new StudentTodayLearningController(plan as any)

  await assert.rejects(
    controller.commitPlanItem(41, {}, reqFor('student', 8)),
    (error: unknown) => {
      assert.ok(error instanceof HttpException)
      assert.equal(error.getStatus(), 409)
      assert.deepEqual(error.getResponse(), {
        code: 'idempotency_conflict',
        message: '家庭约定幂等键与已有记录冲突',
      })
      return true
    },
  )
})

test('学生自主选择路由只映射公共命令、透传幂等键，并在非学生触达前拒绝', async () => {
  const plan = createPlanSpy()
  const controller = new StudentTodayLearningController(plan as any)
  await controller.getChoiceCandidates(reqFor('student', 8))
  assert.equal((plan.calls[0].argument as any).view, 'learner_choice_candidates')

  await controller.selectPlanCandidate(
    { candidateKey: 'next-lesson:lesson:9' },
    reqFor('student', 8, { 'idempotency-key': 'choice-idem-1' }),
  )
  const command = plan.calls[1].argument as any
  assert.equal(command.type, 'select_plan_candidate')
  assert.equal(command.candidateKey, 'next-lesson:lesson:9')
  assert.equal(command.context.idempotencyKey, 'choice-idem-1')

  await assert.rejects(
    controller.selectPlanCandidate({ candidateKey: 'next-lesson:lesson:9' }, reqFor('parent', 3)),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 403,
  )
  assert.equal(plan.calls.length, 2)

  plan.dispatch = async () => { throw new LearningCoreError('idempotency_conflict', '自主选择幂等键与已有记录冲突') }
  await assert.rejects(
    controller.selectPlanCandidate({ candidateKey: 'next-lesson:lesson:9' }, reqFor('student', 8)),
    (error: unknown) => error instanceof HttpException
      && error.getStatus() === 409
      && (error.getResponse() as any).code === 'idempotency_conflict',
  )
})
