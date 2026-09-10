import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmTeachbackEvaluator } from '../src/learning-core/adapters/llm/llm-teachback-evaluator'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { ChatCompletionError } from '../src/learning-core/ports/chat-completion.port'
import { LearningCoreError } from '../src/learning-core/public/v1'

const evaluationJson = JSON.stringify({
  conceptCorrect: true,
  evidenceUsed: true,
  logicalSteps: true,
  followUpHandled: false,
  feedback: '请补充说明消元的依据。',
  followUpQuestion: '代入后为什么能消元？',
})

function createStore() {
  return {
    aiModel: { findFirst: async () => ({ id: 9, provider: 'deepseek', modelCode: 'deepseek-chat' }) },
    question: {
      findMany: async () => [{
        id: 1,
        title: '如何用代入法解方程组？',
        correctAnswer: '先表示一个未知数，再代入另一个方程',
        analysis: '代入消元',
      }],
    },
    knowledgePoint: {
      findMany: async () => [{ id: 12, name: '代入消元法', description: '通过代入消去一个未知数' }],
    },
  }
}

function request() {
  return {
    learnerRef: 'student:8',
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-1',
    questionRefs: ['question:1'],
    knowledgePointRefs: ['knowledge-point:12'],
    explanation: '我先把 x 表示出来，再代入第二个方程。',
  }
}

test('disabled gateway routing preserves the legacy evaluator path', async () => {
  const legacyCalls: unknown[][] = []
  const legacy = {
    answerWithModel: async (...args: unknown[]) => {
      legacyCalls.push(args)
      return { content: evaluationJson }
    },
  }
  const chat = new InMemoryChatCompletionAdapter({})
  const evaluator = new LlmTeachbackEvaluator(
    createStore(),
    legacy,
    chat,
    ChatGatewayRouting.disabled(),
  )

  const result = await evaluator.evaluate(request())

  assert.equal(legacyCalls.length, 1)
  assert.equal(chat.requests.length, 0)
  assertFourDimensions(result)
})

test('enabled gateway routing uses only the configured Chat Port alias', async () => {
  const legacyCalls: unknown[][] = []
  const chat = new InMemoryChatCompletionAdapter({ 'teachback-primary': evaluationJson })
  const evaluator = new LlmTeachbackEvaluator(
    createStore(),
    { answerWithModel: async (...args: unknown[]) => { legacyCalls.push(args); return { content: evaluationJson } } },
    chat,
    new ChatGatewayRouting(true, { 'deepseek:deepseek-chat': 'teachback-primary' }),
  )

  const result = await evaluator.evaluate(request())

  const prompt = chat.requests[0].messages[1].content
  assert.ok(typeof prompt === 'string')
  assert.match(prompt, /代入消元法/)
  assert.match(prompt, /我先把 x 表示出来/)
  assert.equal(chat.requests[0].modelAlias, 'teachback-primary')
  assert.equal(legacyCalls.length, 0)
  assertFourDimensions(result)
})

test('enabled gateway routing fails closed when no alias is configured', async () => {
  const legacyCalls: unknown[][] = []
  const chat = new InMemoryChatCompletionAdapter({})
  const evaluator = new LlmTeachbackEvaluator(
    createStore(),
    { answerWithModel: async (...args: unknown[]) => { legacyCalls.push(args); return { content: evaluationJson } } },
    chat,
    new ChatGatewayRouting(true, { 'openai:gpt-4o': 'another-model' }),
  )

  await assert.rejects(() => evaluator.evaluate(request()), isDependencyUnavailable)
  assert.equal(legacyCalls.length, 0)
  assert.equal(chat.requests.length, 0)
})

test('enabled gateway routing never falls back to legacy after a gateway error', async () => {
  const legacyCalls: unknown[][] = []
  const evaluator = new LlmTeachbackEvaluator(
    createStore(),
    { answerWithModel: async (...args: unknown[]) => { legacyCalls.push(args); return { content: evaluationJson } } },
    new InMemoryChatCompletionAdapter({
      'teachback-primary': new ChatCompletionError('upstream_unavailable', 'unavailable'),
    }),
    new ChatGatewayRouting(true, { 'deepseek:deepseek-chat': 'teachback-primary' }),
  )

  await assert.rejects(() => evaluator.evaluate(request()), isDependencyUnavailable)
  assert.equal(legacyCalls.length, 0)
})

test('blank model feedback is a recoverable dependency failure', async () => {
  const evaluator = new LlmTeachbackEvaluator(
    createStore(),
    {
      answerWithModel: async () => ({
        content: JSON.stringify({
          conceptCorrect: true,
          evidenceUsed: true,
          logicalSteps: true,
          followUpHandled: true,
          feedback: '   ',
        }),
      }),
    },
    new InMemoryChatCompletionAdapter({}),
    ChatGatewayRouting.disabled(),
  )

  await assert.rejects(() => evaluator.evaluate(request()), isDependencyUnavailable)
})

test('unhandled or malformed follow-up questions are recoverable dependency failures', async () => {
  for (const evaluation of [
    { followUpHandled: false },
    { followUpHandled: false, followUpQuestion: '   ' },
    { followUpHandled: false, followUpQuestion: 7 },
    { followUpHandled: true, followUpQuestion: '   ' },
    { followUpHandled: true, followUpQuestion: 7 },
  ]) {
    const evaluator = new LlmTeachbackEvaluator(
      createStore(),
      {
        answerWithModel: async () => ({
          content: JSON.stringify({
            conceptCorrect: true,
            evidenceUsed: true,
            logicalSteps: true,
            feedback: '请补充说明消元的依据。',
            ...evaluation,
          }),
        }),
      },
      new InMemoryChatCompletionAdapter({}),
      ChatGatewayRouting.disabled(),
    )

    await assert.rejects(() => evaluator.evaluate(request()), isDependencyUnavailable)
  }
})

function assertFourDimensions(result: {
  conceptCorrect: boolean
  evidenceUsed: boolean
  logicalSteps: boolean
  followUpHandled: boolean
  feedback: string
}) {
  assert.equal(typeof result.conceptCorrect, 'boolean')
  assert.equal(typeof result.evidenceUsed, 'boolean')
  assert.equal(typeof result.logicalSteps, 'boolean')
  assert.equal(typeof result.followUpHandled, 'boolean')
  assert.ok(result.feedback.trim())
}

function isDependencyUnavailable(error: unknown): boolean {
  assert.ok(error instanceof LearningCoreError)
  assert.equal(error.code, 'dependency_unavailable')
  return true
}
