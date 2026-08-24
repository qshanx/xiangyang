import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmTeachbackEvaluator } from '../src/learning-core/adapters/llm/llm-teachback-evaluator'

test('the AI evaluator judges reasoning against lesson questions and returns four Feynman dimensions', async () => {
  let prompt = ''
  const store: any = {
    aiModel: { findFirst: async () => ({ id: 9 }) },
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
  const llm: any = {
    answerWithModel: async (question: string, chunks: unknown[], modelId: number) => {
      prompt = question
      assert.deepEqual(chunks, [])
      assert.equal(modelId, 9)
      return {
        content: '```json\n{"conceptCorrect":true,"evidenceUsed":true,"logicalSteps":true,"followUpHandled":false,"feedback":"步骤清楚，请再解释为什么代入后能消元。","followUpQuestion":"为什么代入后只剩一个未知数？"}\n```',
        sources: [],
      }
    },
  }
  const evaluator = new LlmTeachbackEvaluator(store, llm)

  const result = await evaluator.evaluate({
    learnerRef: 'student:8',
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-1',
    questionRefs: ['question:1'],
    knowledgePointRefs: ['knowledge-point:12'],
    explanation: '我先把 x 表示出来，再代入第二个方程。',
  })

  assert.match(prompt, /代入消元法/)
  assert.match(prompt, /我先把 x 表示出来/)
  assert.match(prompt, /只评价概念、依据、逻辑和追问/)
  assert.deepEqual(result, {
    conceptCorrect: true,
    evidenceUsed: true,
    logicalSteps: true,
    followUpHandled: false,
    feedback: '步骤清楚，请再解释为什么代入后能消元。',
    followUpQuestion: '为什么代入后只剩一个未知数？',
  })
})
