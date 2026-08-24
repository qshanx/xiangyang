import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { RoutedLearningUnit } from '../src/learning-core/implementation/routed-learning-unit'
import { MicroAssessmentHandler } from '../src/learning-core/implementation/micro-assessment-handler'
import type { AskLearningCommand, SubmitMicroAssessmentCommand } from '../src/learning-core/public/v1'

test('the runtime LearningUnit keeps Ask on RAG and routes micro-assessment to the learning cycle', async () => {
  let askCalls = 0
  const askUnit: any = {
    execute: async (command: AskLearningCommand) => {
      askCalls += 1
      return {
        unitId: command.conversationRef,
        correlationId: command.context.correlationId,
        stateVersion: 1,
        state: 'learning',
        answer: { content: 'RAG 回答', sources: [] },
        evidenceRefs: [],
        nextAction: 'continue',
      }
    },
    async *stream() {},
  }
  const microHandler = new MicroAssessmentHandler({
    grade: async request => ({
      items: request.responses.map(response => ({ questionRef: response.questionRef, correct: false })),
    }),
  })
  const learningUnit = new RoutedLearningUnit(askUnit, microHandler)
  const ask: AskLearningCommand = {
    type: 'ask',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-ask', idempotencyKey: 'ask-1', correlationId: 'cycle-1',
      occurredAt: '2026-08-24T08:00:00.000Z',
    },
    conversationRef: 'student-v2:41',
    content: '解释这个知识点',
  }
  const micro: SubmitMicroAssessmentCommand = {
    type: 'submit_micro_assessment',
    actor: ask.actor,
    context: { ...ask.context, requestId: 'request-micro', idempotencyKey: 'micro-1' },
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

  const askOutcome = await learningUnit.execute(ask)
  const microOutcome = await learningUnit.execute(micro)

  assert.equal(askOutcome.answer.content, 'RAG 回答')
  assert.equal(askCalls, 1)
  assert.equal(microOutcome.nextAction, 'reteach')
  assert.equal(microOutcome.mastery, 'not_mastered')
})
