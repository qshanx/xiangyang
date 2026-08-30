import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { SpacedRetestHandler } from '../src/learning-core/implementation/spaced-retest-handler'
import {
  LearningCoreError,
  type SubmitSpacedRetestCommand,
} from '../src/learning-core/public/v1'
import type {
  MicroAssessmentGrader,
  SpacedRetestRecorder,
} from '../src/learning-core/implementation/ports'
import type { Intervention } from '../src/learning-core/public/v1'

process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET || 'test-learning-evidence-source-version-secret'

test('a perfect eligible spaced retest creates stable mastery', async () => {
  const evidence = await initialMasteryEvidence()
  const requests: Array<Parameters<SpacedRetestRecorder['record']>[0]> = []
  const grader: MicroAssessmentGrader = {
    grade: async () => ({
      items: [
        { questionRef: 'question:1', correct: true },
        { questionRef: 'question:2', correct: true },
        { questionRef: 'question:3', correct: true },
      ],
      knowledgePointRefs: ['knowledge-point:12'],
    }),
  }
  const recorder: SpacedRetestRecorder = {
    findReplay: async () => undefined,
    record: async request => {
      requests.push(request)
      return {
        stateVersion: 3,
        correlationId: request.context.correlationId,
        grade: request.grade,
        knowledgePointRefs: request.knowledgePointRefs,
        score: request.score,
        allCorrect: request.allCorrect,
        wrongQuestionRefs: [],
        evidenceRefs: ['learning-evidence:4'],
      }
    },
  }
  const taskCommands: any[] = []
  const intervention = successfulIntervention(taskCommands)
  const handler = new SpacedRetestHandler(grader, evidence, recorder, intervention)

  const outcome = await handler.execute(retestCommand())

  assert.deepEqual(outcome, {
    unitId: 'lesson:41',
    correlationId: 'cycle-1',
    stateVersion: 3,
    state: 'completed',
    retest: {
      taskRef: 'daily-task:77',
      total: 3,
      correct: 3,
      score: 100,
      items: [
        { questionRef: 'question:1', correct: true },
        { questionRef: 'question:2', correct: true },
        { questionRef: 'question:3', correct: true },
      ],
    },
    mastery: 'stable_mastery',
    wrongQuestionRefs: [],
    evidenceRefs: ['learning-evidence:4', 'learning-evidence:5'],
    nextAction: 'continue',
  })
  assert.deepEqual(requests[0].knowledgePointRefs, ['knowledge-point:12'])
  assert.equal(requests[0].allCorrect, true)
  assert.equal(requests[0].context.causationId, 'learning-evidence:3')
  assert.equal(requests[0].context.correlationId, 'cycle-1')
  assert.equal(taskCommands.length, 1)
  assert.equal(taskCommands[0].type, 'complete_task')
  assert.equal(taskCommands[0].taskRef, 'daily-task:77')
  assert.equal(taskCommands[0].context.correlationId, 'cycle-1')
  assert.equal(taskCommands[0].context.causationId, 'learning-evidence:4')
  assert.notEqual(taskCommands[0].context.idempotencyKey, 'retest-1')
})

test('an imperfect spaced retest returns to reinforcement', async () => {
  const evidence = await initialMasteryEvidence()
  const handler = new SpacedRetestHandler(
    {
      grade: async () => ({
        items: [
          { questionRef: 'question:1', correct: true },
          { questionRef: 'question:2', correct: false },
          { questionRef: 'question:3', correct: true },
        ],
        knowledgePointRefs: ['knowledge-point:12'],
      }),
    },
    evidence,
    {
      findReplay: async () => undefined,
      record: async request => ({
        stateVersion: 3,
        correlationId: request.context.correlationId,
        grade: request.grade,
        knowledgePointRefs: request.knowledgePointRefs,
        score: request.score,
        allCorrect: request.allCorrect,
        wrongQuestionRefs: ['wrong-question:9'],
        evidenceRefs: ['learning-evidence:4'],
      }),
    },
    successfulIntervention(),
  )

  const outcome = await handler.execute(retestCommand())

  assert.equal(outcome.state, 'correcting')
  assert.equal(outcome.mastery, 'needs_reinforcement')
  assert.equal(outcome.nextAction, 'correction')
  assert.equal(outcome.retest.score, 67)
})

test('spaced retest requires the initial-mastery window and the same knowledge points', async () => {
  const evidence = await initialMasteryEvidence()
  const recorder: SpacedRetestRecorder = {
    findReplay: async () => undefined,
    record: async () => assert.fail('ineligible retest must not persist'),
  }
  const beforeWindow = new SpacedRetestHandler(
    {
      grade: async () => assert.fail('ineligible retest must not be graded'),
    },
    evidence,
    recorder,
    successfulIntervention(),
  )
  await assert.rejects(
    () => beforeWindow.execute(retestCommand('2026-08-26T23:59:59.999Z')),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )

  const unrelatedKnowledgePoint = new SpacedRetestHandler(
    {
      grade: async () => ({
        items: [
          { questionRef: 'question:1', correct: true },
          { questionRef: 'question:2', correct: true },
          { questionRef: 'question:3', correct: true },
        ],
        knowledgePointRefs: ['knowledge-point:99'],
      }),
    },
    evidence,
    recorder,
    successfulIntervention(),
  )
  await assert.rejects(
    () => unrelatedKnowledgePoint.execute(retestCommand()),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

test('spaced retest requires the same-cycle perfect micro-assessment evidence', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record(
    [teachbackFact(['knowledge-point:12'])],
    { requestId: 'request-setup', correlationId: 'cycle-1' },
  )
  await evidence.record(
    [scheduledFact('learning-evidence:1', ['knowledge-point:12'])],
    {
      requestId: 'request-schedule',
      correlationId: 'cycle-1',
      causationId: 'learning-evidence:1',
    },
  )
  const handler = new SpacedRetestHandler(
    { grade: async () => assert.fail('unproven mastery must not be graded') },
    evidence,
    {
      findReplay: async () => undefined,
      record: async () => assert.fail('unproven mastery must not persist'),
    },
    successfulIntervention(),
  )

  await assert.rejects(
    () => handler.execute(retestCommand()),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

test('spaced retest must cover every knowledge point from the mastery cycle', async () => {
  const evidence = await initialMasteryEvidence([
    'knowledge-point:12',
    'knowledge-point:13',
  ])
  const handler = new SpacedRetestHandler(
    {
      grade: async () => ({
        items: [
          { questionRef: 'question:1', correct: true },
          { questionRef: 'question:2', correct: true },
          { questionRef: 'question:3', correct: true },
        ],
        knowledgePointRefs: ['knowledge-point:12'],
      }),
    },
    evidence,
    {
      findReplay: async () => undefined,
      record: async () => assert.fail('partial coverage must not persist'),
    },
    successfulIntervention(),
  )

  await assert.rejects(
    () => handler.execute(retestCommand()),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

test('same-key retry completes the task after a transient Intervention failure', async () => {
  const evidence = await initialMasteryEvidence()
  let recordCalls = 0
  let gradeCalls = 0
  let interventionCalls = 0
  let replay: Awaited<ReturnType<SpacedRetestRecorder['record']>> | undefined
  const completionKeys: string[] = []
  const handler = new SpacedRetestHandler(
    {
      grade: async () => {
        gradeCalls += 1
        return {
          items: [
            { questionRef: 'question:1', correct: gradeCalls === 1 },
            { questionRef: 'question:2', correct: gradeCalls === 1 },
            { questionRef: 'question:3', correct: gradeCalls === 1 },
          ],
          knowledgePointRefs: ['knowledge-point:12'],
        }
      },
    },
    evidence,
    {
      findReplay: async () => replay,
      record: async request => {
        recordCalls += 1
        replay = {
          stateVersion: 3,
          correlationId: request.context.correlationId,
          grade: request.grade,
          knowledgePointRefs: request.knowledgePointRefs,
          score: request.score,
          allCorrect: request.allCorrect,
          wrongQuestionRefs: [],
          evidenceRefs: ['learning-evidence:4'],
        }
        return replay
      },
    },
    {
      dispatch: (async (command: any) => {
        interventionCalls += 1
        completionKeys.push(command.context.idempotencyKey)
        if (interventionCalls === 1) {
          throw new LearningCoreError('dependency_unavailable', 'task store unavailable')
        }
        return {
          taskRef: command.taskRef,
          learnerRef: command.actor.actorId,
          correlationId: command.context.correlationId,
          stateVersion: 1,
          status: 'completed' as const,
          completedAt: command.context.occurredAt,
          evidenceRefs: ['learning-evidence:5'],
        }
      }) as any,
      progress: (async () => {
        throw new Error('Intervention progress is not used by this spaced-retest test')
      }) as any,
    },
  )

  await assert.rejects(
    () => handler.execute(retestCommand()),
    (error: unknown) => (
      error instanceof LearningCoreError && error.code === 'dependency_unavailable'
    ),
  )
  const outcome = await handler.execute(retestCommand('2026-09-01T09:00:00.000Z'))

  assert.equal(outcome.mastery, 'stable_mastery')
  assert.equal(outcome.retest.correct, 3)
  assert.equal(recordCalls, 1)
  assert.equal(gradeCalls, 1)
  assert.equal(interventionCalls, 2)
  assert.equal(completionKeys[0], completionKeys[1])
})

test('durable retest replay only accepts the exact idempotency fingerprint', async () => {
  const evidence = await initialMasteryEvidence()
  let persistence: Awaited<ReturnType<SpacedRetestRecorder['record']>> | undefined
  let persistedHash: string | undefined
  const recorder: SpacedRetestRecorder = {
    findReplay: async request => request.inputHash === persistedHash ? persistence : undefined,
    record: async request => {
      persistedHash = request.inputHash
      persistence = {
        stateVersion: 3,
        correlationId: request.context.correlationId,
        grade: request.grade,
        knowledgePointRefs: request.knowledgePointRefs,
        score: request.score,
        allCorrect: request.allCorrect,
        wrongQuestionRefs: [],
        evidenceRefs: ['learning-evidence:4'],
      }
      return persistence
    },
  }
  const handler = new SpacedRetestHandler(
    {
      grade: async () => ({
        items: [
          { questionRef: 'question:1', correct: true },
          { questionRef: 'question:2', correct: true },
          { questionRef: 'question:3', correct: true },
        ],
        knowledgePointRefs: ['knowledge-point:12'],
      }),
    },
    evidence,
    recorder,
    successfulIntervention(),
  )

  await handler.execute(retestCommand())
  const exact = await handler.readReplay(retestCommand())
  const changedAnswer = await handler.readReplay({
    ...retestCommand(),
    responses: [
      { questionRef: 'question:1', answer: 'B' },
      { questionRef: 'question:2', answer: 'B' },
      { questionRef: 'question:3', answer: 'C' },
    ],
  })

  assert.equal(exact?.mastery, 'stable_mastery')
  assert.equal(changedAnswer, undefined)
})

async function initialMasteryEvidence(
  knowledgePointRefs = ['knowledge-point:12'],
) {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([
    {
      idempotencyKey: 'micro-1',
      learnerRef: 'student:8',
      behaviorType: 'practice_submitted',
      source: { type: 'practice', ref: 'micro-assessment:41-1' },
      contentRefs: ['lesson:41'],
      knowledgePointRefs,
      occurredAt: '2026-08-24T08:00:00.000Z',
      result: { status: 'completed', stateVersion: 1, score: 100, correct: true },
      evidence: { refs: ['question:1', 'question:2', 'question:3'] },
    },
    teachbackFact(knowledgePointRefs),
  ], { requestId: 'request-setup', correlationId: 'cycle-1' })
  await evidence.record(
    [scheduledFact('learning-evidence:2', knowledgePointRefs)],
    {
      requestId: 'request-schedule',
      correlationId: 'cycle-1',
      causationId: 'learning-evidence:2',
    },
  )
  return evidence
}

function teachbackFact(knowledgePointRefs: string[]) {
  return {
    idempotencyKey: 'teachback-1',
    learnerRef: 'student:8',
    behaviorType: 'teachback_submitted' as const,
    source: { type: 'teachback' as const, ref: 'teachback:micro-assessment:41-1' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs,
    occurredAt: '2026-08-24T09:00:00.000Z',
    result: { status: 'completed' as const, stateVersion: 2, score: 100, correct: true },
    evidence: { refs: ['micro-assessment:41-1'] },
  }
}

function scheduledFact(
  initialMasteryEvidenceRef: string,
  knowledgePointRefs: string[],
) {
  return {
    idempotencyKey: 'retest-scheduled-1',
    learnerRef: 'student:8',
    behaviorType: 'retest_scheduled' as const,
    source: { type: 'task' as const, ref: 'daily-task:77' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs,
    occurredAt: '2026-08-24T09:00:00.000Z',
    result: {
      status: 'completed' as const,
      stateVersion: 2,
      earliestAt: '2026-08-27T00:00:00.000Z',
      latestAt: '2026-08-31T23:59:59.999Z',
    },
    evidence: { refs: [initialMasteryEvidenceRef] },
  }
}

function successfulIntervention(commands: any[] = []): Intervention {
  return {
    dispatch: (async (command: any) => {
      commands.push(command)
      return {
        taskRef: command.taskRef,
        learnerRef: command.actor.actorId,
        correlationId: command.context.correlationId,
        stateVersion: 1,
        status: 'completed' as const,
        completedAt: command.context.occurredAt,
        evidenceRefs: ['learning-evidence:5'],
      }
    }) as any,
    progress: (async () => {
      throw new Error('Intervention progress is not used by this spaced-retest test')
    }) as any,
  }
}

function retestCommand(
  occurredAt = '2026-08-27T09:00:00.000Z',
): SubmitSpacedRetestCommand {
  return {
    type: 'submit_spaced_retest',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-retest',
      idempotencyKey: 'retest-1',
      correlationId: 'cycle-1',
      causationId: 'teachback-1',
      occurredAt,
    },
    unitRef: 'lesson:41',
    taskRef: 'daily-task:77',
    responses: [
      { questionRef: 'question:1', answer: 'A' },
      { questionRef: 'question:2', answer: 'B' },
      { questionRef: 'question:3', answer: 'C' },
    ],
  }
}
