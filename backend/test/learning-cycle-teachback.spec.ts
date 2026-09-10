process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { TeachbackHandler } from '../src/learning-core/implementation/teachback-handler'
import { LearningCoreError, type ExplainReasoningCommand } from '../src/learning-core/public/v1'
import type { TeachbackEvaluator } from '../src/learning-core/implementation/ports'
import { PrismaLearningTaskScheduler } from '../src/learning-core/adapters/prisma/prisma-learning-task-scheduler'

test('a passed Feynman teachback creates initial mastery and schedules spaced retest', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([{
    idempotencyKey: 'micro-1',
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: 'micro-assessment:41-1' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-24T08:00:00.000Z',
    result: { status: 'completed', score: 100, correct: true },
    evidence: { refs: ['question:1', 'question:2', 'question:3'] },
  }], { requestId: 'request-micro', correlationId: 'cycle-1' })
  const evaluator: TeachbackEvaluator = {
    evaluate: async () => ({
      conceptCorrect: true,
      evidenceUsed: true,
      logicalSteps: true,
      followUpHandled: true,
      feedback: '概念、依据和步骤都讲清楚了。',
    }),
  }
  const scheduled: any[] = []
  const scheduler = new PrismaLearningTaskScheduler({
    chapter: {
      findUnique: async () => ({ id: 41, title: '代入消元法' }),
    },
    studyTasksDaily: {
      upsert: async args => {
        scheduled.push(args)
        return { id: 77, taskDate: (args as any).create.taskDate }
      },
    },
  }, { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') }, localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }), scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 1 }), range: async () => ({ timezone: 'Asia/Shanghai', localStart: '2026-08-28', localEnd: '2026-08-28', periodStart: '2026-08-27T16:00:00.000Z', periodEnd: '2026-08-28T16:00:00.000Z', localDayCount: 1, policyVersion: 1 }) })
  const handlerWithScheduler = new TeachbackHandler(evaluator, evidence, scheduler)
  const command: ExplainReasoningCommand = {
    type: 'explain_reasoning',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-teachback',
      idempotencyKey: 'teachback-1',
      correlationId: 'untrusted-http-correlation',
      causationId: 'micro-1',
      occurredAt: '2026-08-24T09:00:00.000Z',
    },
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-1',
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    explanation: '我先把一个未知数用另一个未知数表示，再代入第二个方程消元。',
    followUpQuestion: '代入后为什么能消元？',
    followUpAnswer: '因为合并同类项后只剩一个未知数。',
  }

  const outcome = await handlerWithScheduler.execute(command)
  const facts = await evidence.query({
    learnerRef: 'student:8',
    behaviorTypes: ['teachback_submitted'],
  })

  assert.deepEqual(outcome, {
    unitId: 'lesson:41',
    correlationId: 'cycle-1',
    stateVersion: 2,
    state: 'completed',
    teachback: {
      passed: true,
      score: 100,
      dimensions: {
        conceptCorrect: true,
        evidenceUsed: true,
        logicalSteps: true,
        followUpHandled: true,
      },
      feedback: '概念、依据和步骤都讲清楚了。',
    },
    mastery: 'initial_mastery',
    retest: {
      earliestAt: '2026-08-27T00:00:00.000Z',
      latestAt: '2026-08-31T23:59:59.999Z',
    },
    nextTask: {
      taskRef: 'daily-task:77',
      dueAt: '2026-08-27T00:00:00.000Z',
    },
    evidenceRefs: ['learning-evidence:2', 'learning-evidence:3'],
    nextAction: 'spaced_retest',
  })
  assert.equal(scheduled.length, 1)
  assert.equal(facts.records.length, 1)
  assert.equal(facts.records[0].behaviorType, 'teachback_submitted')
  if (facts.records[0].behaviorType !== 'teachback_submitted') assert.fail('expected teachback evidence')
  assert.equal(facts.records[0].result.status, 'completed')
  assert.equal(facts.records[0].result.correct, true)
  assert.equal(facts.records[0].result.score, 100)
  assert.equal(facts.records[0].correlationId, 'cycle-1')
  assert.equal(facts.records[0].causationId, 'learning-evidence:1')
  assert.equal(facts.records[0].idempotencyKey, 'teachback-1')
  assert.deepEqual(facts.records[0].knowledgePointRefs, ['knowledge-point:12'])
  assert.deepEqual(facts.records[0].source, {
    type: 'teachback',
    ref: 'teachback:micro-assessment:41-1',
  })
  assert.equal(facts.records[0].evidence?.teachback?.explanation, command.explanation)
  assert.equal(facts.records[0].evidence?.teachback?.followUpPrompt, command.followUpQuestion)
  assert.equal(facts.records[0].evidence?.teachback?.followUpAnswer, command.followUpAnswer)
  const schedules = await evidence.query({
    learnerRef: 'student:8',
    behaviorTypes: ['retest_scheduled'],
    sourceRef: 'daily-task:77',
  })
  assert.equal(schedules.records.length, 1)
  assert.deepEqual(schedules.records[0].evidence?.refs, ['learning-evidence:2'])
  assert.equal(schedules.records[0].correlationId, 'cycle-1')
})

test('same-key teachback retry resumes scheduling from the accepted original fact', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([{
    idempotencyKey: 'micro-retry-1',
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: 'micro-assessment:41-2' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-24T08:00:00.000Z',
    result: { status: 'completed', score: 100, correct: true },
    evidence: { refs: ['question:1', 'question:2', 'question:3'] },
  }], { requestId: 'request-micro-retry', correlationId: 'cycle-retry-1' })
  let evaluatorCalls = 0
  let schedulerCalls = 0
  const handler = new TeachbackHandler(
    {
      evaluate: async () => {
        evaluatorCalls += 1
        return {
          conceptCorrect: true,
          evidenceUsed: true,
          logicalSteps: true,
          followUpHandled: true,
          feedback: '通过',
        }
      },
    },
    evidence,
    {
      schedule: async request => {
        schedulerCalls += 1
        assert.equal(request.cycleRef, 'learning-evidence:2')
        if (schedulerCalls === 1) throw new Error('task store unavailable')
        return { taskRef: 'daily-task:78', dueAt: request.dueAt }
      },
    },
  )
  const command: ExplainReasoningCommand = {
    type: 'explain_reasoning',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-teachback-retry-1',
      idempotencyKey: 'teachback-retry-1',
      correlationId: 'untrusted-http-1',
      occurredAt: '2026-08-24T09:00:00.000Z',
    },
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-2',
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    explanation: '我先说明概念，再列出步骤。',
  }

  await assert.rejects(() => handler.execute(command), /task store unavailable/)
  const outcome = await handler.execute({
    ...command,
    context: {
      ...command.context,
      requestId: 'request-teachback-retry-2',
      correlationId: 'untrusted-http-2',
      occurredAt: '2026-09-01T09:00:00.000Z',
    },
  })

  assert.equal(evaluatorCalls, 1)
  assert.equal(schedulerCalls, 2)
  assert.equal(outcome.correlationId, 'cycle-retry-1')
  assert.equal(outcome.retest?.earliestAt, '2026-08-27T00:00:00.000Z')
  assert.deepEqual(outcome.evidenceRefs, ['learning-evidence:2', 'learning-evidence:3'])
})

test('an unavailable teachback evaluator returns a recoverable error without completed evidence', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([{
    idempotencyKey: 'micro-unavailable-1',
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: 'micro-assessment:41-3' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-24T08:00:00.000Z',
    result: { status: 'completed', score: 100, correct: true },
    evidence: { refs: ['question:1', 'question:2', 'question:3'] },
  }], { requestId: 'request-micro-unavailable', correlationId: 'cycle-unavailable' })
  const handler = new TeachbackHandler({
    evaluate: async () => {
      throw new Error('gateway unavailable')
    },
  }, evidence)

  await assert.rejects(
    () => handler.execute({
      type: 'explain_reasoning',
      actor: { actorId: 'student:8', role: 'student' },
      context: {
        requestId: 'request-teachback-unavailable',
        idempotencyKey: 'teachback-unavailable-1',
        correlationId: 'untrusted-http-correlation',
        occurredAt: '2026-08-24T09:00:00.000Z',
      },
      unitRef: 'lesson:41',
      assessmentRef: 'micro-assessment:41-3',
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      explanation: '先说明概念，再按步骤推导。',
    }),
    (error: unknown) => {
      assert.ok(error instanceof LearningCoreError)
      assert.equal(error.code, 'dependency_unavailable')
      return true
    },
  )
  const facts = await evidence.query({
    learnerRef: 'student:8',
    behaviorTypes: ['teachback_submitted'],
  })
  assert.equal(facts.records.length, 0)
})

test('blank evaluator feedback is recoverable and records no teachback evidence', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([{
    idempotencyKey: 'micro-blank-feedback-1',
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: 'micro-assessment:41-4' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-24T08:00:00.000Z',
    result: { status: 'completed', score: 100, correct: true },
    evidence: { refs: ['question:1', 'question:2', 'question:3'] },
  }], { requestId: 'request-micro-blank-feedback', correlationId: 'cycle-blank-feedback' })
  const handler = new TeachbackHandler({
    evaluate: async () => ({
      conceptCorrect: true,
      evidenceUsed: true,
      logicalSteps: true,
      followUpHandled: true,
      feedback: '   ',
    }),
  }, evidence)

  await assert.rejects(
    () => handler.execute({
      type: 'explain_reasoning',
      actor: { actorId: 'student:8', role: 'student' },
      context: {
        requestId: 'request-teachback-blank-feedback',
        idempotencyKey: 'teachback-blank-feedback-1',
        correlationId: 'untrusted-http-correlation',
        occurredAt: '2026-08-24T09:00:00.000Z',
      },
      unitRef: 'lesson:41',
      assessmentRef: 'micro-assessment:41-4',
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      explanation: '先说明概念，再按步骤推导。',
    }),
    (error: unknown) => {
      assert.ok(error instanceof LearningCoreError)
      assert.equal(error.code, 'dependency_unavailable')
      return true
    },
  )
  const facts = await evidence.query({
    learnerRef: 'student:8',
    behaviorTypes: ['teachback_submitted'],
  })
  assert.equal(facts.records.length, 0)
})

test('unhandled malformed follow-up evaluator results record no teachback evidence', async () => {
  const evidence = new InMemoryLearningEvidence()
  for (const [index, suffix, followUpQuestion] of [
    [5, 'missing', undefined],
    [6, 'non-string', 7],
  ] as const) {
    await evidence.record([{
      idempotencyKey: `micro-follow-up-${suffix}`,
      learnerRef: 'student:8',
      behaviorType: 'practice_submitted',
      source: { type: 'practice', ref: `micro-assessment:41-${index}` },
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      occurredAt: '2026-08-24T08:00:00.000Z',
      result: { status: 'completed', score: 100, correct: true },
      evidence: { refs: ['question:1', 'question:2', 'question:3'] },
    }], { requestId: `request-micro-follow-up-${suffix}`, correlationId: `cycle-follow-up-${suffix}` })
    const handler = new TeachbackHandler({
      evaluate: async () => ({
        conceptCorrect: true,
        evidenceUsed: true,
        logicalSteps: true,
        followUpHandled: false,
        feedback: '请补充说明消元的依据。',
        ...(followUpQuestion === undefined ? {} : { followUpQuestion }),
      } as any),
    }, evidence)

    await assert.rejects(
      () => handler.execute({
        type: 'explain_reasoning',
        actor: { actorId: 'student:8', role: 'student' },
        context: {
          requestId: `request-teachback-follow-up-${suffix}`,
          idempotencyKey: `teachback-follow-up-${suffix}`,
          correlationId: 'untrusted-http-correlation',
          occurredAt: '2026-08-24T09:00:00.000Z',
        },
        unitRef: 'lesson:41',
        assessmentRef: `micro-assessment:41-${index}`,
        contentRefs: ['lesson:41'],
        knowledgePointRefs: ['knowledge-point:12'],
        explanation: '先说明概念，再按步骤推导。',
      }),
      (error: unknown) => {
        assert.ok(error instanceof LearningCoreError)
        assert.equal(error.code, 'dependency_unavailable')
        return true
      },
    )
  }
  const facts = await evidence.query({
    learnerRef: 'student:8',
    behaviorTypes: ['teachback_submitted'],
  })
  assert.equal(facts.records.length, 0)
})
