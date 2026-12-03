process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryIntervention } from '../src/learning-core/adapters/in-memory/in-memory-intervention'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import { InMemoryContentSupply } from '../src/learning-core/content/adapters/in-memory-content-supply'
import { PrismaContentSupplyAdapter } from '../src/learning-core/content/adapters/prisma-content-supply'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { reduceLearnerInsight } from '../src/learning-core/insight/implementation/reduce-learner-insight'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'
import type {
  AskLearningCommand,
  ExplainReasoningCommand,
  SubmitCorrectionCommand,
  SubmitMicroAssessmentCommand,
  SubmitVariantPracticeCommand,
} from '../src/learning-core/public/v1'
import {
  isCanonicalNumericLearningRef,
  readCanonicalNumericLearningRef,
} from '../src/learning-core/implementation/canonical-learning-ref'

const context = {
  requestId: 'request-ref-policy',
  idempotencyKey: 'ref-policy',
  correlationId: 'cycle-ref-policy',
  occurredAt: '2026-08-25T13:00:00.000Z',
}

test('the internal reference Module accepts only canonical positive safe integers', () => {
  assert.equal(readCanonicalNumericLearningRef('student:1', 'student'), 1)
  assert.equal(
    readCanonicalNumericLearningRef('student:9007199254740991', 'student'),
    Number.MAX_SAFE_INTEGER,
  )
  for (const value of [
    'student:0',
    'student:-1',
    'student:+1',
    'student:01',
    'student:1e1',
    'student: 1',
    'student:9007199254740992',
    'teacher:1',
    1,
    null,
  ]) {
    assert.equal(readCanonicalNumericLearningRef(value, 'student'), null)
    assert.equal(isCanonicalNumericLearningRef(value, 'student'), false)
  }
})

test('LearningUnit rejects non-canonical numeric references before using dependencies', async () => {
  let dependencyCalls = 0
  const evidence: any = {
    query: async () => {
      dependencyCalls += 1
      return {
        records: [{
          evidenceRef: 'learning-evidence:1',
          correlationId: 'cycle-ref-policy',
          idempotencyKey: 'perfect-assessment',
          learnerRef: 'student:8',
          behaviorType: 'practice_submitted',
          source: { type: 'practice', ref: 'micro-assessment:41-1' },
          contentRefs: ['lesson:41'],
          knowledgePointRefs: ['knowledge-point:12'],
          occurredAt: context.occurredAt,
          result: { status: 'completed', stateVersion: 1, score: 100, correct: true },
          evidence: { refs: ['question:1'] },
        }],
      }
    },
    record: async (facts: any[]) => {
      dependencyCalls += 1
      return {
        results: facts.map(fact => ({
          status: 'recorded',
          idempotencyKey: fact.idempotencyKey,
          evidenceRef: 'learning-evidence:1',
        })),
      }
    },
  }
  const learningUnit = new InMemoryLearningUnit({ content: '测试回答' }, {
    evidence,
    microAssessmentGrader: {
      grade: async request => {
        dependencyCalls += 1
        return {
          items: request.responses.map(response => ({
            questionRef: response.questionRef,
            correct: true,
          })),
        }
      },
    },
    correctionAttemptProcessor: {
      submit: async () => {
        dependencyCalls += 1
        return {
          stateVersion: 1,
          questionRef: 'question:1',
          correct: true,
          correctAnswer: 'A',
          analysis: null,
          wrongCount: 0,
          resolved: true,
          effectRef: 'learning-evidence:1',
          evidenceRefs: ['learning-evidence:1'],
        }
      },
    },
    variantPracticeAttemptProcessor: {
      submit: async () => {
        dependencyCalls += 1
        return {
          stateVersion: 1,
          correct: true,
          correctAnswer: 'A',
          analysis: null,
          evidenceRefs: ['learning-evidence:1'],
        }
      },
    },
    teachbackEvaluator: {
      evaluate: async () => {
        dependencyCalls += 1
        return {
          conceptCorrect: true,
          evidenceUsed: true,
          logicalSteps: true,
          followUpHandled: true,
          feedback: '通过',
        }
      },
    },
  })
  const actor = { actorId: 'student:8', role: 'student' as const }
  const ask: AskLearningCommand = {
    type: 'ask',
    actor,
    context,
    conversationRef: 'student-v1:41',
    content: '请解释',
  }
  const micro: SubmitMicroAssessmentCommand = {
    type: 'submit_micro_assessment',
    actor,
    context,
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-1',
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    responses: [
      { questionRef: 'question:1', answer: 'A' },
      { questionRef: 'question:2', answer: 'B' },
      { questionRef: 'question:3', answer: 'C' },
    ],
  }
  const correction: SubmitCorrectionCommand = {
    type: 'submit_correction',
    actor,
    context,
    wrongQuestionRef: 'wrong-question:9',
    answer: 'A',
  }
  const variant: SubmitVariantPracticeCommand = {
    type: 'submit_variant_practice',
    actor,
    context,
    unitRef: 'lesson:41',
    wrongQuestionRef: 'wrong-question:9',
    questionRef: 'question:7',
    answer: 'A',
  }
  const teachback: ExplainReasoningCommand = {
    type: 'explain_reasoning',
    actor,
    context,
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-1',
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    explanation: '我先说明概念，再列出步骤。',
  }

  const cases: Array<{
    command: AskLearningCommand
      | SubmitMicroAssessmentCommand
      | SubmitCorrectionCommand
      | SubmitVariantPracticeCommand
      | ExplainReasoningCommand
    code: 'forbidden' | 'invalid_command' | 'invalid_state'
  }> = [
    { command: { ...ask, actor: { ...actor, actorId: 'student:01' } }, code: 'forbidden' },
    { command: { ...ask, conversationRef: 'student-v1:01' }, code: 'invalid_command' },
    { command: { ...ask, conversationRef: 'conversation:01' }, code: 'invalid_command' },
    { command: { ...ask, conversationRef: 'conversation:41' }, code: 'invalid_command' },
    { command: { ...ask, modelRef: 'model:+2' }, code: 'invalid_command' },
    { command: { ...ask, knowledgeBaseRefs: ['knowledge-base:1e1'] }, code: 'invalid_command' },
    { command: { ...micro, unitRef: 'lesson:01' }, code: 'invalid_command' },
    { command: { ...micro, contentRefs: ['lesson:01'] }, code: 'invalid_command' },
    {
      command: {
        ...micro,
        responses: [
          { questionRef: 'question:+1', answer: 'A' },
          { questionRef: 'question:2', answer: 'B' },
          { questionRef: 'question:3', answer: 'C' },
        ],
      },
      code: 'invalid_command',
    },
    { command: { ...micro, knowledgePointRefs: ['knowledge-point:1e1'] }, code: 'invalid_command' },
    { command: { ...correction, actor: { ...actor, actorId: 'student:01' } }, code: 'forbidden' },
    { command: { ...correction, wrongQuestionRef: 'wrong-question:0' }, code: 'invalid_command' },
    { command: { ...variant, unitRef: 'lesson:1e1' }, code: 'invalid_command' },
    { command: { ...teachback, modelRef: 'model:9007199254740992' }, code: 'invalid_command' },
  ]

  for (const item of cases) {
    await assert.rejects(
      learningUnit.execute(item.command as AskLearningCommand),
      (error: any) => error?.code === item.code,
    )
  }
  assert.equal(dependencyCalls, 0)
})

test('Intervention rejects non-canonical learner and task references', async () => {
  const intervention = new InMemoryIntervention([
    {
      taskRef: 'daily-task:01',
      learnerRef: 'student:8',
      taskType: 'review',
    },
    {
      taskRef: 'daily-task:77',
      learnerRef: 'student:08',
      taskType: 'review',
    },
  ])
  const command = {
    type: 'complete_task' as const,
    actor: { actorId: 'student:8', role: 'student' as const },
    context,
    taskRef: 'daily-task:77',
  }

  await assert.rejects(
    intervention.dispatch({ ...command, taskRef: 'daily-task:01' }),
    (error: any) => error?.code === 'invalid_command',
  )
  await assert.rejects(
    intervention.dispatch({
      ...command,
      actor: { ...command.actor, actorId: 'student:08' },
    }),
    (error: any) => error?.code === 'forbidden',
  )
})

test('LearningEvidence Adapters reject the same non-canonical query references', async () => {
  const unavailableStore = {
    learningEvidenceRecord: {
      findUnique: async () => assert.fail('invalid references must not reach the store'),
      createMany: async () => assert.fail('invalid references must not reach the store'),
      findMany: async () => assert.fail('invalid references must not reach the store'),
    },
    learningEventOutbox: {
      createMany: async () => assert.fail('invalid references must not reach the store'),
    },
  }
  const adapters = [
    new InMemoryLearningEvidence(),
    new PrismaLearningEvidenceAdapter(unavailableStore as any),
  ]

  for (const adapter of adapters) {
    await assert.rejects(
      adapter.query({ learnerRef: 'student:01' }),
      (error: any) => error?.code === 'invalid_command',
    )
  }
})

test('LearningEvidence rejects non-canonical fact references except legacy source identity', async () => {
  const evidence = new InMemoryLearningEvidence()
  const fact = {
    idempotencyKey: 'canonical-fact',
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted' as const,
    source: { type: 'practice' as const, ref: 'micro-assessment:41-1' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: context.occurredAt,
    result: { status: 'completed' as const, stateVersion: 1, score: 100, correct: true },
    evidence: { refs: ['question:1'] },
  }
  const invalidFacts = [
    { ...fact, source: { type: 'practice' as const, ref: 'practice:01' } },
    { ...fact, contentRefs: ['lesson:01'] },
    { ...fact, knowledgePointRefs: ['knowledge-point:9007199254740992'] },
    { ...fact, evidence: { refs: ['question:01'] } },
    { ...fact, evidence: { refs: ['future-ref:01'] } },
  ]
  for (const invalidFact of invalidFacts) {
    await assert.rejects(
      evidence.record([invalidFact], {
        requestId: 'request-invalid-fact',
        correlationId: 'cycle-invalid-fact',
      }),
      (error: any) => error?.code === 'invalid_command',
    )
  }

  const legacy = await evidence.record([{
    ...fact,
    idempotencyKey: 'legacy-source',
    behaviorType: 'legacy_imported',
    source: { type: 'legacy_import', ref: 'old-system/free-form-source' },
    result: { status: 'observed' },
  }], {
    requestId: 'request-legacy-source',
    correlationId: 'cycle-legacy-source',
  })
  assert.equal(legacy.results[0].status, 'recorded')
})

test('LearningUnit blocks malformed dependency references from public outcomes', async () => {
  const actor = { actorId: 'student:8', role: 'student' as const }
  const malformedAskSource = new InMemoryLearningUnit({
    content: '不应返回',
    sources: [{ citationLabel: 'S1', documentRef: 'document:01', snippet: '无效来源' }],
  })
  await assert.rejects(
    malformedAskSource.execute({
      type: 'ask',
      actor,
      context: { ...context, idempotencyKey: 'invalid-ask-source-ref' },
      conversationRef: 'student-v1:41',
      content: '请解释',
    }),
    (error: any) => error?.code === 'invalid_state',
  )

  const microCommand: SubmitMicroAssessmentCommand = {
    type: 'submit_micro_assessment',
    actor,
    context: { ...context, idempotencyKey: 'invalid-grade-ref' },
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-1',
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    responses: [
      { questionRef: 'question:1', answer: 'A' },
      { questionRef: 'question:2', answer: 'B' },
      { questionRef: 'question:3', answer: 'C' },
    ],
  }
  const malformedGrade = new InMemoryLearningUnit({ content: '不应返回' }, {
    microAssessmentGrader: {
      grade: async () => ({
        items: [
          { questionRef: 'question:01', correct: true },
          { questionRef: 'question:2', correct: true },
          { questionRef: 'question:3', correct: true },
        ],
        knowledgePointRefs: ['knowledge-point:12'],
      }),
    },
  })
  await assert.rejects(
    malformedGrade.execute(microCommand),
    (error: any) => error?.code === 'invalid_state',
  )

  const malformedCorrection = new InMemoryLearningUnit({ content: '不应返回' }, {
    correctionAttemptProcessor: {
      submit: async () => ({
        stateVersion: 1,
        questionRef: 'question:01',
        correct: true,
        correctAnswer: 'A',
        analysis: null,
        wrongCount: 1,
        resolved: true,
        effectRef: 'learning-evidence:1',
        evidenceRefs: ['learning-evidence:01'],
      }),
    },
  })
  await assert.rejects(
    malformedCorrection.execute({
      type: 'submit_correction',
      actor,
      context: { ...context, idempotencyKey: 'invalid-correction-ref' },
      wrongQuestionRef: 'wrong-question:9',
      answer: 'A',
    }),
    (error: any) => error?.code === 'invalid_state',
  )

  let evaluatorCalls = 0
  const malformedTeachback = new InMemoryLearningUnit({ content: '不应返回' }, {
    evidence: {
      querySnapshot: async () => assert.fail('unexpected snapshot query'),
      compareSourceVersions: async () => assert.fail('unexpected version comparison'),
      query: async () => ({
        records: [{
          evidenceRef: 'learning-evidence:1',
          correlationId: 'cycle-ref-policy',
          idempotencyKey: 'perfect-with-invalid-ref',
          learnerRef: 'student:8',
          behaviorType: 'practice_submitted',
          source: { type: 'practice', ref: 'micro-assessment:41-1' },
          contentRefs: ['lesson:41'],
          knowledgePointRefs: ['knowledge-point:01'],
          occurredAt: context.occurredAt,
          result: { status: 'completed', stateVersion: 1, score: 100, correct: true },
          evidence: { refs: ['question:1'] },
        }],
      }),
      record: async () => assert.fail('invalid dependency refs must not be recorded'),
    },
    teachbackEvaluator: {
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
  })
  await assert.rejects(
    malformedTeachback.execute({
      type: 'explain_reasoning',
      actor,
      context: { ...context, idempotencyKey: 'invalid-teachback-ref' },
      unitRef: 'lesson:41',
      assessmentRef: 'micro-assessment:41-1',
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      explanation: '我先说明概念。',
    }),
    (error: any) => error?.code === 'invalid_state',
  )
  assert.equal(evaluatorCalls, 0)
})

test('ContentSupply never exposes non-canonical numeric stable references', async () => {
  const inMemory = new InMemoryContentSupply([{
    requesterRef: 'student:8',
    result: {
      status: 'ready',
      contentRef: 'knowledge-base:46',
      retrievalMode: 'outline',
      sources: [{
        sourceRef: 'chunk:0',
        contentRef: 'knowledge-base:46',
        contentTitle: '教材',
        documentRef: 'document:382',
        revisionRef: 'sha256:test',
        title: '教材.pdf',
        mediaType: 'pdf',
        citationLabel: 'S1',
        snippet: '目录',
      }],
      excerpts: [{
        excerptRef: 'chunk:0',
        contentRef: 'knowledge-base:46',
        documentRef: 'document:382',
        title: '教材.pdf',
        text: '目录',
        score: 1,
      }],
    },
  }])
  assert.deepEqual(
    await inMemory.resolve({
      requesterRef: 'student:8',
      contentRef: 'knowledge-base:46',
      query: '目录',
    }),
    {
      status: 'failed',
      contentRef: 'knowledge-base:46',
      code: 'CONTENT_PROCESSING_FAILED',
    },
  )

  const prisma = new PrismaContentSupplyAdapter({
    store: {
      knowledgeBase: {
        findUnique: async () => ({ id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2 }),
      },
      knowledgeDocument: { findMany: async () => [{ id: 382 }] },
    } as any,
    canRead: async () => true,
    isReady: async () => true,
    retrieval: {
      isDeterministicOutlineRequest: () => true,
      retrieve: async () => [{
        chunkId: 0,
        documentId: 382,
        fileName: '教材.pdf',
        content: '目录',
        score: 1,
        knowledgeBaseId: 46,
      }],
    },
    citations: {
      resolve: async () => [{
        citationLabel: 'S1',
        knowledgeBaseId: 46,
        knowledgeBaseName: '教材',
        documentId: 382,
        chunkId: -98,
        documentName: '教材.pdf',
        fileType: 'pdf',
        fileHash: 'test',
        snippet: '目录',
      }],
    },
  } as any)
  const result = await prisma.resolve({
    requesterRef: 'student:8',
    contentRef: 'knowledge-base:46',
    query: '目录',
  })
  assert.equal(result.status, 'ready')
  if (result.status !== 'ready') return
  assert.equal(result.sources[0].sourceRef, 'document:382')
  assert.equal(result.excerpts[0].excerptRef, 'document:382')
})

test('internal state decoding reports malformed persisted references as invalid state', () => {
  assert.throws(
    () => reduceLearnerInsight(undefined, {
      eventId: 'event:1',
      eventType: 'learning-evidence.recorded.v1',
      aggregateRef: 'learning-evidence:01',
      stateVersion: 1,
      correlationId: 'cycle-ref-policy',
      occurredAt: context.occurredAt,
      payload: {
        evidenceRef: 'learning-evidence:01',
        learnerRef: 'student:8',
        behaviorType: 'task_completed',
        source: { type: 'task', ref: 'daily-task:1' },
        contentRefs: ['lesson:41'],
        knowledgePointRefs: [],
        result: { status: 'completed', stateVersion: 1 },
      },
    } as any),
    (error: any) => error?.code === 'invalid_state',
  )
})

test('insight rebuild reports malformed stored evidence references as invalid state', async () => {
  const insight = new LearnerInsightHandler({
    read: async () => undefined,
    apply: async () => assert.fail('rebuild must not apply live events'),
    replace: async () => assert.fail('invalid evidence must not replace the snapshot'),
  } as any, {
    querySnapshot: async () => ({
      sourceVersion: 'test-evidence-fence',
      records: [{
        evidenceRef: 'learning-evidence:01',
        correlationId: 'cycle-ref-policy',
        idempotencyKey: 'stored-invalid-ref',
        learnerRef: 'student:8',
        behaviorType: 'task_completed',
        source: { type: 'task', ref: 'daily-task:1' },
        contentRefs: ['lesson:41'],
        knowledgePointRefs: [],
        occurredAt: context.occurredAt,
        result: { status: 'completed', stateVersion: 1 },
      }],
    }),
  } as any)

  await assert.rejects(
    insight.rebuild({ learnerRef: 'student:8' }),
    (error: any) => error?.code === 'invalid_state',
  )
})
