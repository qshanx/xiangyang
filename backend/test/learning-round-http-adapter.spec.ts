import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException, ValidationPipe } from '@nestjs/common'
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter'
import { StudentLearningRoundController } from '../src/student/student-learning-round.controller'
import { LearningCoreError, type LearningUnit } from '../src/learning-core/public/v1'
import { StartLearningRoundForLessonRefDto, StartLearningRoundForTaskRefDto, StartLearningRoundForWrongQuestionRefDto } from '../src/student/dto/learning-round.dto'

test('safe answer workspace only delegates opaque typed answers and rejects malformed unions', async () => {
  const calls: any[] = []
  const controller = new StudentLearningRoundController({
    read: async (query: any) => { calls.push(query); return { schemaVersion: 1 } },
    execute: async (command: any) => { calls.push(command); return { ignored: 'private grading result' } },
  } as unknown as LearningUnit)
  const valid = {
    expectedRoundVersion: 4,
    answers: [
      { ordinal: 1, inputKind: 'single_choice', optionRef: `answer-option:${'a'.repeat(40)}` },
      { ordinal: 2, inputKind: 'multiple_choice', optionRefs: [`answer-option:${'b'.repeat(40)}`] },
      { ordinal: 3, inputKind: 'fill_blank', values: [{ blankRef: `answer-blank:${'c'.repeat(40)}`, value: '我的回答' }] },
    ],
  }
  assert.deepEqual(await controller.readMicroAssessmentWorkspace('learning-round:6', request), { schemaVersion: 1 })
  assert.deepEqual(await controller.readSpacedRetestWorkspace('learning-round:6', request), { schemaVersion: 1 })
  assert.deepEqual(await controller.submitMicroAssessmentWorkspace('learning-round:6', valid, request), { accepted: true })
  assert.deepEqual(await controller.submitSpacedRetestWorkspace('learning-round:6', valid, request), { accepted: true })
  assert.equal(calls[1].locator.workspaceKind, 'spaced_retest')
  assert.equal(calls[2].workspaceAnswers[0].optionRef, `answer-option:${'a'.repeat(40)}`)
  assert.equal(calls[3].workspaceAnswers[0].optionRef, `answer-option:${'a'.repeat(40)}`)
  await assert.rejects(
    controller.submitMicroAssessmentWorkspace('learning-round:6', { ...valid, answers: [{ ordinal: 1, inputKind: 'essay', value: '不应接受' }] }, request),
    (error: unknown) => error instanceof HttpException && (error.getResponse() as { code: string }).code === 'invalid_command',
  )
  await assert.rejects(
    controller.submitMicroAssessmentWorkspace('learning-round:6', {
      ...valid,
      answers: [{ ordinal: 1, inputKind: 'multiple_choice', optionRefs: [`answer-option:${'d'.repeat(40)}`, `answer-option:${'d'.repeat(40)}`] }],
    }, request),
    (error: unknown) => error instanceof HttpException && (error.getResponse() as { code: string }).code === 'invalid_command',
  )
  await assert.rejects(
    controller.submitMicroAssessmentWorkspace('learning-round:6', {
      ...valid,
      answers: [{ ordinal: 1, inputKind: 'fill_blank', values: [{ blankRef: `answer-blank:${'e'.repeat(40)}`, value: 'x'.repeat(2001) }] }],
    }, request),
    (error: unknown) => error instanceof HttpException && (error.getResponse() as { code: string }).code === 'invalid_command',
  )
})

const request = {
  user: { id: 8, roles: ['student'], activeRole: 'student' },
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

test('canonical lesson round endpoints delegate the same stable preview/start refs as legacy compatibility endpoints', async () => {
  const calls: any[] = []
  const controller = new StudentLearningRoundController({
    read: async (query: any) => { calls.push(query); return { view: query.view, round: null } },
    execute: async (command: any) => { calls.push(command); return { roundRef: 'learning-round:6', state: 'active' } },
  } as unknown as LearningUnit)
  const goalVersion = 'b'.repeat(64)

  await controller.preview(21, 7, request)
  await controller.previewForCanonicalLesson('lesson:21', { knowledgePointRef: 'knowledge-point:7' }, request)
  await controller.start({ lessonId: 21, knowledgePointId: 7, expectedGoalVersion: goalVersion }, request)
  await controller.startForCanonicalLesson('lesson:21', { knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: goalVersion }, request)
  await controller.currentForCanonicalLesson('lesson:21', {}, request)

  assert.deepEqual(
    { ...calls[0], context: undefined },
    { ...calls[1], context: undefined },
    'preview reaches the same LearningUnit query with stable refs',
  )
  assert.deepEqual(
    { ...calls[2], context: undefined },
    { ...calls[3], context: undefined },
    'start reaches the same LearningUnit command with stable refs',
  )
  assert.equal(calls[4].view, 'learning_round')
  assert.equal(calls[4].lessonRef, 'lesson:21')
})

test('canonical task round endpoints pass only the stable task ref and never accept a client-built goal', async () => {
  const calls: any[] = []
  const controller = new StudentLearningRoundController({
    read: async (query: any) => { calls.push(query); return { view: query.view, round: null } },
    execute: async (command: any) => { calls.push(command); return { roundRef: 'learning-round:6', state: 'active' } },
  } as unknown as LearningUnit)
  const goalVersion = 'd'.repeat(64)
  await controller.previewForCanonicalTask('daily-task:44', {}, request)
  await controller.startForCanonicalTask('daily-task:44', { expectedGoalVersion: goalVersion }, request)
  const { context: _previewContext, ...previewCall } = calls[0]
  const { context: _startContext, ...startCall } = calls[1]
  assert.deepEqual(previewCall, {
    view: 'learning_round_preview', taskRef: 'daily-task:44', actor: { actorId: 'student:8', role: 'student' },
  })
  assert.deepEqual(startCall, {
    type: 'start_learning_round', taskRef: 'daily-task:44', expectedGoalVersion: goalVersion,
    actor: { actorId: 'student:8', role: 'student' },
  })
  const validation = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
  await assert.rejects(() => validation.transform(
    { expectedGoalVersion: goalVersion, lessonRef: 'lesson:10' },
    { type: 'body', metatype: StartLearningRoundForTaskRefDto },
  ), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
})

test('wrong-question round endpoints pass only the stable wrong-question ref and an optional primary point', async () => {
  const calls: any[] = []
  const controller = new StudentLearningRoundController({
    read: async (query: any) => { calls.push(query); return { view: query.view } },
    execute: async (command: any) => { calls.push(command); return { roundRef: 'learning-round:6' } },
  } as unknown as LearningUnit)
  const goalVersion = 'e'.repeat(64)
  await controller.previewForWrongQuestion('wrong-question:9', { knowledgePointRef: 'knowledge-point:7' }, request)
  await controller.startForWrongQuestion('wrong-question:9', { knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: goalVersion }, request)
  assert.equal(calls[0].wrongQuestionRef, 'wrong-question:9')
  assert.equal(calls[0].knowledgePointRef, 'knowledge-point:7')
  assert.equal(calls[1].wrongQuestionRef, 'wrong-question:9')
  assert.equal(calls[1].knowledgePointRef, 'knowledge-point:7')
  const validation = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
  await assert.rejects(() => validation.transform(
    { expectedGoalVersion: goalVersion, lessonRef: 'lesson:10' },
    { type: 'body', metatype: StartLearningRoundForWrongQuestionRefDto },
  ), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
})

test('canonical lesson round adapter rejects numeric refs and malformed read or start input', async () => {
  const controller = new StudentLearningRoundController({
    read: async () => ({ view: 'learning_round', round: null }),
    execute: async () => ({ roundRef: 'learning-round:6', state: 'active' }),
  } as unknown as LearningUnit)
  const goalVersion = 'c'.repeat(64)
  const badRequest = (error: unknown) => error instanceof HttpException && error.getStatus() === 400

  await assert.rejects(() => controller.previewForCanonicalLesson('21', {}, request), badRequest)
  await assert.rejects(() => controller.currentForCanonicalLesson('21', {}, request), badRequest)
  await assert.rejects(() => controller.startForCanonicalLesson('21', { expectedGoalVersion: goalVersion }, request), badRequest)
  await assert.rejects(() => controller.previewForCanonicalLesson('lesson:21', { unexpected: 'value' }, request), badRequest)
  await assert.rejects(
    () => controller.currentForCanonicalLesson('lesson:21', {}, { ...request, headers: { ...request.headers, 'content-length': '1' } }),
    badRequest,
  )
  await assert.rejects(
    () => controller.startForCanonicalLesson('lesson:21', { knowledgePointRef: '7', expectedGoalVersion: goalVersion }, request),
    badRequest,
  )
  const validation = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
  await assert.rejects(
    () => validation.transform(
      { expectedGoalVersion: goalVersion, unexpected: 'value' },
      { type: 'body', metatype: StartLearningRoundForLessonRefDto },
    ),
    badRequest,
  )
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
