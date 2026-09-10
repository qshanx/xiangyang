process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import type {
  SubmitMicroAssessmentCommand,
} from '../src/learning-core/public/v1'
import type { MicroAssessmentGrader } from '../src/learning-core/implementation/ports'

const command: SubmitMicroAssessmentCommand = {
  type: 'submit_micro_assessment',
  actor: { actorId: 'student:8', role: 'student' },
  context: {
    requestId: 'request-micro-1',
    idempotencyKey: 'micro-1',
    correlationId: 'cycle-1',
    occurredAt: '2026-08-24T08:00:00.000Z',
  },
  unitRef: 'lesson:41',
  assessmentRef: 'micro-assessment:41-1',
  contentRefs: ['course:6', 'lesson:41'],
  knowledgePointRefs: ['knowledge-point:12'],
  responses: [
    { questionRef: 'question:1', answer: 'A' },
    { questionRef: 'question:2', answer: 'B' },
    { questionRef: 'question:3', answer: 'C' },
  ],
}

test('3/3 micro-assessment enters Feynman teachback and records learning evidence', async () => {
  const evidence = new InMemoryLearningEvidence()
  const grader: MicroAssessmentGrader = {
    grade: async request => ({
      items: request.responses.map(response => ({
        questionRef: response.questionRef,
        correct: true,
      })),
    }),
  }
  const learningUnit = new InMemoryLearningUnit(
    { content: '测试回答' },
    { evidence, microAssessmentGrader: grader },
  )

  const outcome = await learningUnit.execute(command)
  const recorded = await evidence.query({ learnerRef: 'student:8' })

  assert.deepEqual(outcome, {
    unitId: 'lesson:41',
    correlationId: 'cycle-1',
    stateVersion: 1,
    state: 'checking',
    assessment: {
      assessmentRef: 'micro-assessment:41-1',
      total: 3,
      correct: 3,
      score: 100,
      items: [
        { questionRef: 'question:1', correct: true },
        { questionRef: 'question:2', correct: true },
        { questionRef: 'question:3', correct: true },
      ],
    },
    mastery: 'awaiting_teachback',
    wrongQuestionRefs: [],
    evidenceRefs: ['learning-evidence:1'],
    nextAction: 'explain_reasoning',
  })
  assert.equal(recorded.records.length, 1)
  assert.deepEqual(recorded.records[0], {
    evidenceRef: 'learning-evidence:1',
    correlationId: 'cycle-1',
    idempotencyKey: 'micro-1',
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: 'micro-assessment:41-1' },
    contentRefs: ['course:6', 'lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-24T08:00:00.000Z',
    result: { status: 'completed', stateVersion: 1, score: 100, correct: true },
    evidence: {
      refs: ['question:1', 'question:2', 'question:3'],
      summary: '微测 3/3，进入费曼阐述',
      inputHash: 'f7b19d417cb7586b400385c792903dba7e8e2a6d8db75a0a58d47e9a1e12526c',
    },
  })
})

test('2/3 micro-assessment exposes the created wrong question through LearningUnit', async () => {
  const evidence = new InMemoryLearningEvidence()
  const grader: MicroAssessmentGrader = {
    grade: async () => ({
      items: [
        { questionRef: 'question:1', correct: true },
        { questionRef: 'question:2', correct: false },
        { questionRef: 'question:3', correct: true },
      ],
      knowledgePointRefs: ['knowledge-point:12'],
    }),
  }
  const learningUnit = new InMemoryLearningUnit(
    { content: '测试回答' },
    {
      evidence,
      microAssessmentGrader: grader,
      microAssessmentRecorder: {
        record: async () => ({ wrongQuestionRefs: ['wrong-question:9'] }),
      },
    },
  )

  const outcome = await learningUnit.execute(command)

  assert.equal(outcome.state, 'correcting')
  assert.equal(outcome.mastery, 'reinforcing')
  assert.equal(outcome.nextAction, 'correction')
  assert.deepEqual(outcome.wrongQuestionRefs, ['wrong-question:9'])
})

test('5/5 micro-assessment enters Feynman teachback', async () => {
  const fiveQuestionCommand: SubmitMicroAssessmentCommand = {
    ...command,
    context: { ...command.context, idempotencyKey: 'micro-five' },
    responses: [
      { questionRef: 'question:1', answer: 'A' },
      { questionRef: 'question:2', answer: 'B' },
      { questionRef: 'question:3', answer: 'C' },
      { questionRef: 'question:4', answer: 'D' },
      { questionRef: 'question:5', answer: 'E' },
    ],
  }
  const learningUnit = new InMemoryLearningUnit(
    { content: '测试回答' },
    { microAssessmentGrader: { grade: async input => ({ items: input.responses.map(item => ({ questionRef: item.questionRef, correct: true })) }) } },
  )

  const outcome = await learningUnit.execute(fiveQuestionCommand)

  assert.equal(outcome.assessment.total, 5)
  assert.equal(outcome.assessment.correct, 5)
  assert.equal(outcome.mastery, 'awaiting_teachback')
  assert.equal(outcome.nextAction, 'explain_reasoning')
})
