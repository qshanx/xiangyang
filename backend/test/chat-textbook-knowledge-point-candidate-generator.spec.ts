import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ChatTextbookKnowledgePointCandidateGenerator } from '../src/courses-admin/chat-textbook-knowledge-point-candidate-generator'

test('the candidate generator gives the model only bounded textbook text, never stable source references', async () => {
  let request: any
  const generator = new ChatTextbookKnowledgePointCandidateGenerator({
    complete: async (input: any) => {
      request = input
      return { content: '{"items":[{"sectionIndex":0,"name":"勾股定理","description":"直角三角形三边关系。","difficulty":1}]}' }
    },
  } as any, 'math-coach')

  const result = await generator.generate({
    lessonRef: 'lesson:31',
    sections: [{ excerpts: [{ excerptRef: 'document-content-version:document-version:459:1:74', text: '在直角三角形中，两条直角边的平方和等于斜边的平方。', pageNumber: 74 }] }],
  })

  assert.equal(request.modelAlias, 'math-coach')
  assert.equal(request.temperature, 0)
  assert.equal(request.messages[1].content.includes('document-content-version'), false)
  assert.deepEqual(result, { items: [{ sectionIndex: 0, name: '勾股定理', description: '直角三角形三边关系。', difficulty: 1 }] })
})
