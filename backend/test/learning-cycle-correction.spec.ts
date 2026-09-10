process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import { InMemoryCorrectionAttemptProcessor } from '../src/learning-core/adapters/in-memory/in-memory-correction-attempt-processor'
import { InMemoryVariantPracticeAttemptProcessor } from '../src/learning-core/adapters/in-memory/in-memory-variant-practice-attempt-processor'
import type { SubmitCorrectionCommand, SubmitVariantPracticeCommand } from '../src/learning-core/public/v1'

const command: SubmitCorrectionCommand = {
  type: 'submit_correction',
  actor: { actorId: 'student:8', role: 'student' },
  context: {
    requestId: 'request-correction-1',
    idempotencyKey: 'correction-1',
    correlationId: 'cycle-1',
    causationId: 'micro-assessment:41-1',
    occurredAt: '2026-08-24T10:00:00.000Z',
  },
  wrongQuestionRef: 'wrong-question:9',
  answer: 'B',
  durationSeconds: 35,
}

test('a resolved correction records evidence and advances to variant practice through LearningUnit', async () => {
  const evidence = new InMemoryLearningEvidence()
  const correction = new InMemoryCorrectionAttemptProcessor(evidence, [{
    wrongQuestionRef: 'wrong-question:9',
    learnerRef: 'student:8',
    questionRef: 'question:2',
    correctAnswer: 'B',
    analysis: '先移项，再合并同类项。',
    wrongCount: 1,
    contentRefs: ['lesson:41', 'question:2'],
    knowledgePointRefs: ['knowledge-point:12'],
    variantPractice: {
      questionRef: 'question:7',
      type: 'choice',
      title: '下列哪一步移项正确？',
      difficulty: 2,
      options: [
        { label: 'A', content: 'x + 2 = 5 变为 x = 5 + 2' },
        { label: 'B', content: 'x + 2 = 5 变为 x = 5 - 2' },
      ],
    },
  }])
  const learningUnit = new InMemoryLearningUnit(
    { content: '测试回答' },
    { evidence, correctionAttemptProcessor: correction },
  )

  const outcome = await learningUnit.execute(command)
  const replay = await learningUnit.execute(command)
  const recorded = await evidence.query({ learnerRef: 'student:8' })

  assert.deepEqual(outcome, {
    unitId: 'wrong-question:9',
    correlationId: 'cycle-1',
    stateVersion: 1,
    state: 'checking',
    effectRef: 'learning-evidence:1',
    correction: {
      wrongQuestionRef: 'wrong-question:9',
      questionRef: 'question:2',
      correct: true,
      correctAnswer: 'B',
      analysis: '先移项，再合并同类项。',
      wrongCount: 0,
      resolved: true,
    },
    variantPractice: {
      questionRef: 'question:7',
      type: 'choice',
      title: '下列哪一步移项正确？',
      difficulty: 2,
      options: [
        { label: 'A', content: 'x + 2 = 5 变为 x = 5 + 2' },
        { label: 'B', content: 'x + 2 = 5 变为 x = 5 - 2' },
      ],
    },
    evidenceRefs: ['learning-evidence:1'],
    nextAction: 'variant_practice',
  })
  assert.deepEqual(replay, outcome)
  assert.deepEqual(recorded.records[0], {
    evidenceRef: 'learning-evidence:1',
    correlationId: 'cycle-1',
    causationId: 'micro-assessment:41-1',
    idempotencyKey: 'correction-1',
    learnerRef: 'student:8',
    behaviorType: 'correction_completed',
    source: { type: 'wrong_question', ref: 'wrong-question:9' },
    contentRefs: ['lesson:41', 'question:2'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-24T10:00:00.000Z',
    result: {
      status: 'completed',
      stateVersion: 1,
      correct: true,
      wrongCount: 0,
      resolved: true,
    },
    evidence: {
      refs: ['question:2', 'wrong-question-review:1'],
      inputHash: '23b4609f21796ab5a8eafd37595d881f5113c4dd025f24f1b84eb353c85baee1',
    },
  })
})

test('an incorrect correction remains unresolved and asks the learner to retry', async () => {
  const evidence = new InMemoryLearningEvidence()
  const correction = new InMemoryCorrectionAttemptProcessor(evidence, [{
    wrongQuestionRef: 'wrong-question:9',
    learnerRef: 'student:8',
    questionRef: 'question:2',
    correctAnswer: 'B',
    analysis: '先移项，再合并同类项。',
    wrongCount: 1,
    contentRefs: ['lesson:41', 'question:2'],
    knowledgePointRefs: ['knowledge-point:12'],
  }])
  const learningUnit = new InMemoryLearningUnit(
    { content: '测试回答' },
    { evidence, correctionAttemptProcessor: correction },
  )

  const outcome = await learningUnit.execute({ ...command, answer: 'A' })

  assert.equal(outcome.state, 'correcting')
  assert.equal(outcome.correction.correct, false)
  assert.equal(outcome.correction.wrongCount, 2)
  assert.equal(outcome.correction.resolved, false)
  assert.equal(outcome.nextAction, 'retry_correction')
})

test('a correct variant practice returns the learner to a new three-question assessment', async () => {
  const evidence = new InMemoryLearningEvidence()
  const variantPractice = new InMemoryVariantPracticeAttemptProcessor(evidence, [{
    wrongQuestionRef: 'wrong-question:9',
    learnerRef: 'student:8',
    unitRef: 'lesson:41',
    questionRef: 'question:7',
    correctAnswer: 'B',
    analysis: '移项后符号要改变。',
    contentRefs: ['lesson:41', 'question:7'],
    knowledgePointRefs: ['knowledge-point:12'],
  }])
  const learningUnit = new InMemoryLearningUnit(
    { content: '测试回答' },
    { evidence, variantPracticeAttemptProcessor: variantPractice },
  )
  const variantCommand: SubmitVariantPracticeCommand = {
    type: 'submit_variant_practice',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-variant-1',
      idempotencyKey: 'variant-1',
      correlationId: 'cycle-1',
      causationId: 'wrong-question-review:1',
      occurredAt: '2026-08-24T10:05:00.000Z',
    },
    unitRef: 'lesson:41',
    wrongQuestionRef: 'wrong-question:9',
    questionRef: 'question:7',
    answer: ' b ',
  }

  const outcome = await learningUnit.execute(variantCommand)
  const recorded = await evidence.query({ learnerRef: 'student:8' })

  assert.deepEqual(outcome, {
    unitId: 'lesson:41',
    correlationId: 'cycle-1',
    stateVersion: 1,
    state: 'checking',
    variantPractice: {
      wrongQuestionRef: 'wrong-question:9',
      questionRef: 'question:7',
      correct: true,
      correctAnswer: 'B',
      analysis: '移项后符号要改变。',
    },
    mastery: 'reinforcing',
    evidenceRefs: ['learning-evidence:1'],
    nextAction: 'repeat_micro_assessment',
  })
  assert.equal(recorded.records[0].behaviorType, 'practice_submitted')
  assert.deepEqual(recorded.records[0].result, {
    status: 'completed', stateVersion: 1, score: 100, correct: true,
  })
})

test('2/3 assessment flows through wrong question, correction and variant practice via one public Interface', async () => {
  const evidence = new InMemoryLearningEvidence()
  const correction = new InMemoryCorrectionAttemptProcessor(evidence, [{
    wrongQuestionRef: 'wrong-question:9',
    learnerRef: 'student:8',
    questionRef: 'question:2',
    correctAnswer: 'B',
    analysis: '先移项，再合并同类项。',
    wrongCount: 1,
    contentRefs: ['lesson:41', 'question:2'],
    knowledgePointRefs: ['knowledge-point:12'],
    variantPractice: {
      questionRef: 'question:7',
      type: 'choice',
      title: '下列哪一步移项正确？',
      difficulty: 2,
      options: [{ label: 'B', content: 'x = 5 - 2' }],
    },
  }])
  const variantPractice = new InMemoryVariantPracticeAttemptProcessor(evidence, [{
    wrongQuestionRef: 'wrong-question:9',
    learnerRef: 'student:8',
    unitRef: 'lesson:41',
    questionRef: 'question:7',
    correctAnswer: 'B',
    analysis: '移项后符号要改变。',
    contentRefs: ['lesson:41', 'question:7'],
    knowledgePointRefs: ['knowledge-point:12'],
  }])
  const learningUnit = new InMemoryLearningUnit(
    { content: '测试回答' },
    {
      evidence,
      microAssessmentGrader: {
        grade: async () => ({
          items: [
            { questionRef: 'question:1', correct: true },
            { questionRef: 'question:2', correct: false },
            { questionRef: 'question:3', correct: true },
          ],
          knowledgePointRefs: ['knowledge-point:12'],
        }),
      },
      microAssessmentRecorder: {
        record: async () => ({ wrongQuestionRefs: ['wrong-question:9'] }),
      },
      correctionAttemptProcessor: correction,
      variantPracticeAttemptProcessor: variantPractice,
    },
  )

  const assessment = await learningUnit.execute({
    type: 'submit_micro_assessment',
    actor: command.actor,
    context: {
      ...command.context,
      requestId: 'request-micro-1',
      idempotencyKey: 'micro-1',
      occurredAt: '2026-08-24T10:00:00.000Z',
    },
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-1',
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    responses: [
      { questionRef: 'question:1', answer: 'A' },
      { questionRef: 'question:2', answer: 'D' },
      { questionRef: 'question:3', answer: 'C' },
    ],
  })
  const corrected = await learningUnit.execute(command)
  const variant = await learningUnit.execute({
    type: 'submit_variant_practice',
    actor: command.actor,
    context: {
      ...command.context,
      requestId: 'request-variant-1',
      idempotencyKey: 'variant-1',
      causationId: 'wrong-question-review:1',
      occurredAt: '2026-08-24T10:05:00.000Z',
    },
    unitRef: 'lesson:41',
    wrongQuestionRef: 'wrong-question:9',
    questionRef: 'question:7',
    answer: 'B',
  })
  const facts = await evidence.query({ learnerRef: 'student:8' })

  assert.deepEqual(assessment.wrongQuestionRefs, ['wrong-question:9'])
  assert.equal(assessment.nextAction, 'correction')
  assert.equal(corrected.variantPractice?.questionRef, 'question:7')
  assert.equal(corrected.nextAction, 'variant_practice')
  assert.equal(variant.nextAction, 'repeat_micro_assessment')
  assert.deepEqual(facts.records.map(fact => fact.behaviorType), [
    'practice_submitted',
    'correction_completed',
    'practice_submitted',
  ])
})
