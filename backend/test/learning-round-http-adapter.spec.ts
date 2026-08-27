import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter'
import { StudentLearningRoundController } from '../src/student/student-learning-round.controller'
import { LearningCoreError, type LearningUnit } from '../src/learning-core/public/v1'

const request = {
  user: { id: 8, roles: ['student'] },
  headers: {
    'x-request-id': 'round-http',
    'idempotency-key': 'round-http-key',
    'x-correlation-id': 'round-cycle',
  },
}

test('student learning-round HTTP Adapter maps only self refs to LearningUnit preview/current and commands', async () => {
  const calls: any[] = []
  const unit = {
    read: async (query: any) => { calls.push(query); return { view: query.view, round: null } },
    execute: async (command: any) => { calls.push(command); return { roundRef: 'learning-round:6', state: 'active' } },
  } as unknown as LearningUnit
  const controller = new StudentLearningRoundController(unit)

  await controller.preview(21, 7, request)
  await controller.current(request)
  await controller.read(6, request)
  await controller.start({ lessonId: 21, knowledgePointId: 7, expectedGoalVersion: 'a'.repeat(64), confirmSwitch: { confirmed: true, activeRoundId: 6, expectedRoundVersion: 3 } }, request)
  await controller.pause(6, { expectedRoundVersion: 2 }, request)
  await controller.resume(6, { expectedRoundVersion: 3, confirmSwitch: { confirmed: true, activeRoundId: 6, expectedRoundVersion: 3 } }, request)

  assert.deepEqual(calls, [
    {
      view: 'learning_round_preview', lessonRef: 'lesson:21', knowledgePointRef: 'knowledge-point:7',
      actor: { actorId: 'student:8', role: 'student' },
      context: { requestId: 'round-http', correlationId: 'round-cycle', occurredAt: calls[0].context.occurredAt },
    },
    {
      view: 'learning_round', actor: { actorId: 'student:8', role: 'student' },
      context: { requestId: 'round-http', correlationId: 'round-cycle', occurredAt: calls[1].context.occurredAt },
    },
    {
      view: 'learning_round', roundRef: 'learning-round:6', actor: { actorId: 'student:8', role: 'student' },
      context: { requestId: 'round-http', correlationId: 'round-cycle', occurredAt: calls[2].context.occurredAt },
    },
    {
      type: 'start_learning_round', lessonRef: 'lesson:21', knowledgePointRef: 'knowledge-point:7',
      expectedGoalVersion: 'a'.repeat(64), confirmSwitch: { code: 'confirm_switch', activeRoundRef: 'learning-round:6', expectedRoundVersion: 3 },
      actor: { actorId: 'student:8', role: 'student' },
      context: { requestId: 'round-http', idempotencyKey: 'round-http-key', correlationId: 'round-cycle', occurredAt: calls[3].context.occurredAt },
    },
    {
      type: 'pause_learning_round', roundRef: 'learning-round:6', expectedRoundVersion: 2,
      actor: { actorId: 'student:8', role: 'student' },
      context: { requestId: 'round-http', idempotencyKey: 'round-http-key', correlationId: 'round-cycle', occurredAt: calls[4].context.occurredAt },
    },
    {
      type: 'resume_learning_round', roundRef: 'learning-round:6', expectedRoundVersion: 3, confirmSwitch: { code: 'confirm_switch', activeRoundRef: 'learning-round:6', expectedRoundVersion: 3 },
      actor: { actorId: 'student:8', role: 'student' },
      context: { requestId: 'round-http', idempotencyKey: 'round-http-key', correlationId: 'round-cycle', occurredAt: calls[5].context.occurredAt },
    },
  ])
})

test('disabled learning-round feature is surfaced as 404 by the student adapter', async () => {
  const controller = new StudentLearningRoundController({
    read: async () => { throw new LearningCoreError('feature_disabled', 'disabled') },
    execute: async () => { throw new Error('not reached') },
  } as unknown as LearningUnit)

  await assert.rejects(
    () => controller.current(request),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 404,
  )
})

test('the global HTTP filter preserves only a validated round recovery action', () => {
  let body: any
  const response: any = {
    status: () => response,
    json: (value: any) => { body = value },
  }
  const host: any = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => ({ method: 'GET', url: '/api/student/learning-rounds/current' }),
    }),
  }
  new AllExceptionsFilter().catch(new HttpException({
    code: 'invalid_state',
    details: { recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21', owner: 'hidden' } },
  }, 409), host)
  assert.deepEqual(body.details, { recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21' } })
})
