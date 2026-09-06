import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmTeacherTaskGrader } from '../src/learning-core/adapters/llm/llm-teacher-task-grader'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { LearningCoreError } from '../src/learning-core/public/v1'

const request = () => ({
  learnerRef: 'student:8',
  unitRef: 'lesson:41',
  assessmentRef: 'learning-round:41',
  knowledgePointRefs: ['knowledge-point:12'],
  responses: [
    { questionRef: 'question:1', answer: 'B' },
    { questionRef: 'question:2', answer: '能同时除以 4' },
  ],
  questions: [
    { questionRef: 'question:1', type: 'choice', stem: '下列哪项正确？', options: [{ label: 'A', content: '甲' }, { label: 'B', content: '乙' }] },
    { questionRef: 'question:2', type: 'written_response', stem: '说明如何判断公因式。', options: [] },
  ],
  gradingSnapshot: [
    { questionRef: 'question:1', correctAnswer: 'A' },
    { questionRef: 'question:2', correctAnswer: '每一项都能整除的因式' },
  ],
})

function store() {
  return { aiModel: { findFirst: async () => ({ id: 9, provider: 'deepseek', modelCode: 'deepseek-chat' }) } }
}

test('teacher-task grading calls the AI with frozen question and answer snapshots', async () => {
  const chat = new InMemoryChatCompletionAdapter({
    'teacher-task-primary': JSON.stringify({ items: [
      { questionRef: 'question:1', correct: true, analysis: '模型误判也不应覆盖选择题答案。' },
      { questionRef: 'question:2', correct: true, analysis: '说明了公因式需被每一项整除。' },
    ] }),
  })
  const grader = new LlmTeacherTaskGrader(store(), { answerWithModel: async () => { throw new Error('unexpected legacy call') } }, chat, new ChatGatewayRouting(true, { 'deepseek:deepseek-chat': 'teacher-task-primary' }))

  const result = await grader.grade(request())

  assert.equal(chat.requests.length, 1)
  assert.equal(chat.requests[0].modelAlias, 'teacher-task-primary')
  assert.match(String(chat.requests[0].messages[1].content), /说明如何判断公因式/)
  assert.match(String(chat.requests[0].messages[1].content), /学生答案：B/)
  assert.deepEqual(result.items, [
    { questionRef: 'question:1', correct: false, userAnswer: 'B', correctAnswer: 'A', analysis: '模型误判也不应覆盖选择题答案。' },
    { questionRef: 'question:2', correct: true, userAnswer: '能同时除以 4', correctAnswer: '每一项都能整除的因式', analysis: '说明了公因式需被每一项整除。' },
  ])
})

test('teacher-task grading fails closed when the AI response is not the required JSON shape', async () => {
  const grader = new LlmTeacherTaskGrader(
    store(),
    { answerWithModel: async () => ({ content: JSON.stringify({ items: [] }) }) },
    new InMemoryChatCompletionAdapter({}),
    ChatGatewayRouting.disabled(),
  )

  await assert.rejects(() => grader.grade(request()), (error: unknown) => {
    assert.ok(error instanceof LearningCoreError)
    assert.equal(error.code, 'dependency_unavailable')
    return true
  })
})
