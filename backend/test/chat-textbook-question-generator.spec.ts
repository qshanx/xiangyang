import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ChatTextbookQuestionGenerator } from '../src/learning-core/content/adapters/chat-textbook-question-generator'

test('the gateway generator sends only bounded textbook excerpts and accepts one JSON object response', async () => {
  let request: any
  const generator = new ChatTextbookQuestionGenerator({
    complete: async (input: any) => {
      request = input
      return { content: '{"type":"fill_blank","stem":"3、4、5直角三角形的斜边是____。","answer":"5","answerValidation":{"kind":"exact","expected":"5"},"difficulty":1}' }
    },
  } as any, 'math-coach')

  const result = await generator.generate({
    sourceType: 'textbook_aligned_ai_practice', lessonRef: 'lesson:31', knowledgePointRef: 'knowledge-point:801',
    excerpts: [{ excerptRef: 'document-content-version:document-version:459:1:74', text: '在直角三角形中，两条直角边的平方和等于斜边的平方。', pageNumber: 74 }],
  })

  assert.equal(request.modelAlias, 'math-coach')
  assert.equal(request.temperature, 0)
  assert.equal(request.messages[1].content.includes('document-content-version'), false)
  assert.deepEqual(result, { type: 'fill_blank', stem: '3、4、5直角三角形的斜边是____。', answer: '5', answerValidation: { kind: 'exact', expected: '5' }, difficulty: 1 })
})

test('an absent model alias or non-JSON model response fails closed', async () => {
  const port = { complete: async () => ({ content: '不是 JSON' }) } as any
  await assert.rejects(new ChatTextbookQuestionGenerator(port, '').generate({ sourceType: 'textbook_variant', lessonRef: 'lesson:31', knowledgePointRef: 'knowledge-point:801', excerpts: [] }), { message: 'TEXTBOOK_QUESTION_MODEL_UNAVAILABLE' })
  await assert.rejects(new ChatTextbookQuestionGenerator(port, 'math-coach').generate({ sourceType: 'textbook_variant', lessonRef: 'lesson:31', knowledgePointRef: 'knowledge-point:801', excerpts: [] }), { message: 'TEXTBOOK_QUESTION_MODEL_RESPONSE_INVALID' })
})
