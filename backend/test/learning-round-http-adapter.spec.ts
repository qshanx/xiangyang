import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException, RequestMethod, ValidationPipe } from '@nestjs/common'
import { HEADERS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants'
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter'
import { StudentLearningRoundController } from '../src/student/student-learning-round.controller'
import { LearningCoreError, type LearningUnit } from '../src/learning-core/public/v1'
import { StartLearningRoundForLessonRefDto, StartLearningRoundForTaskRefDto, StartLearningRoundForWrongQuestionRefDto } from '../src/student/dto/learning-round.dto'

test('safe answer workspace only delegates opaque typed answers and rejects malformed unions', async () => {
  const calls: any[] = []
  const microOutcome = {
    unitId: 'lesson:21', correlationId: 'round-cycle', stateVersion: 4, state: 'correcting',
    assessment: {
      assessmentRef: `learning-round-selection:${'a'.repeat(40)}`,
      total: 3, correct: 1, score: 33,
      items: [{ questionRef: 'question:1', correct: false }],
    },
    mastery: 'reinforcing', wrongQuestionRefs: ['wrong-question:1'], evidenceRefs: ['evidence:1'], nextAction: 'correction' as const,
  }
  const controller = new StudentLearningRoundController({
    read: async (query: any) => { calls.push(query); return { schemaVersion: 1 } },
    execute: async (command: any) => { calls.push(command); return microOutcome },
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
  assert.deepEqual(await controller.submitMicroAssessmentWorkspace('learning-round:6', valid, request), {
    accepted: true,
    assessmentFeedback: { total: 3, correct: 1, score: 33, nextAction: 'correction' },
  })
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

test('completed teacher task reads use the exact canonical task and reject client selectors', async () => {
  const calls: unknown[] = []
  const controller = new StudentLearningRoundController({
    read: async (query: any) => { calls.push(query); return { view: 'learning_round', round: null } },
  } as unknown as LearningUnit)
  const handler = controller.completedForCanonicalTask
  assert.equal(Reflect.getMetadata(PATH_METADATA, handler), 'learning-tasks/:taskRef/learning-round')
  assert.equal(Reflect.getMetadata(METHOD_METADATA, handler), RequestMethod.GET)
  assert.deepEqual(Reflect.getMetadata(HEADERS_METADATA, handler), [{ name: 'Cache-Control', value: 'private, no-store' }])

  assert.deepEqual(await controller.completedForCanonicalTask('daily-task:44', {}, request), { view: 'learning_round', round: null })
  const { context: _context, ...read } = calls[0] as Record<string, unknown>
  assert.deepEqual(read, { view: 'learning_round', taskRef: 'daily-task:44', actor: { actorId: 'student:8', role: 'student' } })

  const isBadRequest = (error: unknown) => error instanceof HttpException && error.getStatus() === 400
  await assert.rejects(controller.completedForCanonicalTask('daily-task:044', {}, request), isBadRequest)
  await assert.rejects(controller.completedForCanonicalTask('daily-task:44', { roundRef: 'learning-round:6' }, request), isBadRequest)
  await assert.rejects(controller.completedForCanonicalTask('daily-task:44', {}, { ...request, headers: { ...request.headers, 'content-length': '2' } }), isBadRequest)
  await assert.rejects(
    controller.completedForCanonicalTask('daily-task:44', {}, { ...request, user: { ...request.user, activeRole: 'teacher' } }),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 403,
  )
  assert.equal(calls.length, 1)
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

test('task-bound targeted-practice workspace delegates only the student task recovery use case', async () => {
  const calls: any[] = []
  const controller = new StudentLearningRoundController({
    read: async (query: any) => {
      calls.push(query)
      return {
        view: 'task_bound_targeted_practice', taskRef: 'daily-task:72', selectionRef: `question-selection:${'a'.repeat(40)}`,
        sourceRevision: `targeted-practice.v1:${'b'.repeat(64)}`, stage: 'last_three',
        questions: [{ questionRef: 'question:6', type: 'choice', stem: '题干', options: [{ label: 'A', content: '甲' }], correctAnswer: 'A' }],
        privateRecovery: { learnerRef: 'student:9' },
      }
    },
    execute: async (command: any) => { calls.push(command); return { privateOutcome: true } },
  } as unknown as LearningUnit)

  assert.deepEqual(await controller.readTaskBoundTargetedPractice('daily-task:72', request), {
    view: 'task_bound_targeted_practice', taskRef: 'daily-task:72', selectionRef: `question-selection:${'a'.repeat(40)}`,
    sourceRevision: `targeted-practice.v1:${'b'.repeat(64)}`, stage: 'last_three',
    questions: [{ questionRef: 'question:6', type: 'choice', stem: '题干', options: [{ label: 'A', content: '甲' }] }],
  })
  assert.deepEqual(await controller.submitTaskBoundTargetedPractice('daily-task:72', {
    answers: [{ questionRef: 'question:6', answer: 'A' }, { questionRef: 'question:7', answer: 'B' }, { questionRef: 'question:8', answer: 'C' }],
  }, request), { accepted: true })

  const { context: _readContext, ...readCall } = calls[0]
  const { context: _submitContext, ...submitCall } = calls[1]
  assert.deepEqual(readCall, {
    view: 'task_bound_targeted_practice', taskRef: 'daily-task:72', actor: { actorId: 'student:8', role: 'student' },
  })
  assert.deepEqual(submitCall, {
    type: 'submit_task_bound_targeted_practice', taskRef: 'daily-task:72',
    responses: [{ questionRef: 'question:6', answer: 'A' }, { questionRef: 'question:7', answer: 'B' }, { questionRef: 'question:8', answer: 'C' }],
    actor: { actorId: 'student:8', role: 'student' },
  })
  assert.equal(calls[0].context.requestId, 'round-http')
  assert.equal(calls[0].context.correlationId, 'round-cycle')
  assert.equal(calls[1].context.idempotencyKey, 'round-http-key')
  for (const method of ['readTaskBoundTargetedPractice', 'submitTaskBoundTargetedPractice'] as const) {
    assert.deepEqual(Reflect.getMetadata(HEADERS_METADATA, controller[method]), [{ name: 'Cache-Control', value: 'private, no-store' }])
  }
})

test('task-bound targeted-practice workspace fails closed for identity, refs and forged body fields', async () => {
  const calls: any[] = []
  const controller = new StudentLearningRoundController({
    read: async (query: any) => { calls.push(query); return { view: 'task_bound_targeted_practice', taskRef: query.taskRef, selectionRef: 'question-selection:x', sourceRevision: 'targeted-practice.v1:x', stage: 'completed', questions: [] } },
    execute: async (command: any) => { calls.push(command); return {} },
  } as unknown as LearningUnit)
  const badRequest = (error: unknown) => error instanceof HttpException && error.getStatus() === 400
  const forbidden = (error: unknown) => error instanceof HttpException && error.getStatus() === 403

  await assert.rejects(() => controller.readTaskBoundTargetedPractice('72', request), badRequest)
  await assert.rejects(() => controller.submitTaskBoundTargetedPractice('daily-task:72', {
    answers: [{ questionRef: 'question:6', answer: 'A' }], learnerRef: 'student:9', courseRef: 'course:3', lessonRef: 'lesson:3', chapterRef: 'chapter:3', knowledgePointRef: 'knowledge-point:3', businessKey: 'forged',
  }, request), badRequest)
  await assert.rejects(() => controller.submitTaskBoundTargetedPractice('daily-task:72', {
    answers: [{ questionRef: 'question:6', answer: 'A', extra: true }],
  }, request), badRequest)
  await assert.rejects(() => controller.submitTaskBoundTargetedPractice('daily-task:72', {
    answers: [{ questionRef: 'question:bad', answer: 'A' }],
  }, request), badRequest)
  await assert.rejects(() => controller.submitTaskBoundTargetedPractice('daily-task:72', {
    answers: [{ questionRef: 'question:6', answer: 'A' }, { questionRef: 'question:6', answer: 'B' }],
  }, request), badRequest)
  await assert.rejects(() => controller.submitTaskBoundTargetedPractice('daily-task:72', {
    answers: [{ questionRef: 'question:6', answer: ' \n　 ' }],
  }, request), badRequest)
  await assert.rejects(() => controller.submitTaskBoundTargetedPractice('daily-task:72', {
    answers: [{ questionRef: 'question:6', answer: '😀'.repeat(20_001) }],
  }, request), badRequest)
  await assert.rejects(() => controller.readTaskBoundTargetedPractice('daily-task:72', { ...request, user: { id: 8, activeRole: 'parent' } }), forbidden)
  assert.equal(calls.length, 0)
})

test('task-bound targeted-practice workspace maps public LearningUnit errors for reads and submissions', async () => {
  const readController = new StudentLearningRoundController({
    read: async () => { throw new LearningCoreError('not_found', 'task missing') },
    execute: async () => { throw new Error('not reached') },
  } as unknown as LearningUnit)
  await assert.rejects(
    () => readController.readTaskBoundTargetedPractice('daily-task:72', request),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 404 && (error.getResponse() as { code: string }).code === 'not_found',
  )

  const submitController = new StudentLearningRoundController({
    read: async () => { throw new Error('not reached') },
    execute: async () => { throw new LearningCoreError('invalid_state', 'state changed') },
  } as unknown as LearningUnit)
  await assert.rejects(
    () => submitController.submitTaskBoundTargetedPractice('daily-task:72', { answers: [{ questionRef: 'question:6', answer: 'A' }] }, request),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 409 && (error.getResponse() as { code: string }).code === 'invalid_state',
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
