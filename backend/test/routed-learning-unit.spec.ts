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

test('a teacher task binds the LearningUnit ask to its trusted cycle and textbook context', async () => {
  const received: AskLearningCommand[] = []
  const askUnit: any = {
    execute: async (command: AskLearningCommand) => {
      received.push(command)
      return {
        unitId: command.conversationRef,
        correlationId: command.context.correlationId,
        stateVersion: 1,
        state: 'learning',
        answer: { content: '任务范围内的回答', sources: [] },
        evidenceRefs: [],
        nextAction: 'continue',
      }
    },
    async *stream(command: AskLearningCommand) {
      received.push(command)
      yield { type: 'completed', outcome: await this.execute(command) }
    },
  }
  const learningUnit = new RoutedLearningUnit(
    askUnit,
    new MicroAssessmentHandler({ grade: async () => ({ items: [] }) }),
    undefined,
    undefined,
    undefined,
    undefined,
    {
      resolve: async () => ({
        correlationId: 'teacher-cycle-11',
        causationId: 'teacher-task-publication:11',
        contentScope: { documentRef: 'document:382', chapterRef: 'document-outline:101' },
        knowledgeBaseRef: 'knowledge-base:6',
      }),
    },
  )
  const command: AskLearningCommand = {
    type: 'ask',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-task', idempotencyKey: 'ask-task-1', correlationId: 'browser-cycle',
      occurredAt: '2026-08-25T08:00:00.000Z',
    },
    conversationRef: 'student-v1:41',
    content: '我想继续完成任务',
    taskRef: 'daily-task:77',
    knowledgeBaseRefs: ['knowledge-base:99'],
  }

  const outcome = await learningUnit.execute(command)

  assert.equal(outcome.correlationId, 'teacher-cycle-11')
  assert.deepEqual(received, [{
    ...command,
    context: {
      ...command.context,
      correlationId: 'teacher-cycle-11',
      causationId: 'teacher-task-publication:11',
    },
    contentScope: { documentRef: 'document:382', chapterRef: 'document-outline:101' },
    knowledgeBaseRefs: ['knowledge-base:6'],
  }])
})

test('a task-bound ask rejects a client scope that conflicts with the teacher task', async () => {
  const askUnit: any = { execute: async () => assert.fail('conflicting scope must not reach RAG'), async *stream() {} }
  const learningUnit = new RoutedLearningUnit(
    askUnit,
    new MicroAssessmentHandler({ grade: async () => ({ items: [] }) }),
    undefined,
    undefined,
    undefined,
    undefined,
    {
      resolve: async () => ({
        correlationId: 'teacher-cycle-11',
        causationId: 'teacher-task-publication:11',
        contentScope: { documentRef: 'document:382' },
      }),
    },
  )
  await assert.rejects(() => learningUnit.execute({
    type: 'ask',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-task', idempotencyKey: 'ask-task-2', correlationId: 'browser-cycle',
      occurredAt: '2026-08-25T08:00:00.000Z',
    },
    conversationRef: 'student-v1:41',
    content: '我想继续完成任务',
    taskRef: 'daily-task:77',
    contentScope: { documentRef: 'document:999' },
  }), (error: any) => error?.code === 'invalid_command')
})
