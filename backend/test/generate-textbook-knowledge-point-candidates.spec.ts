import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertTextbookKnowledgePointCandidateGenerationGate } from '../scripts/generate-textbook-knowledge-point-candidates'

test('candidate generation is default-off and requires a bounded lesson, model alias and output path', () => {
  const input = { lessonId: '31', modelAlias: 'math-coach', outputFile: '/tmp/candidates.json' }
  assert.throws(() => assertTextbookKnowledgePointCandidateGenerationGate(input, {}), { message: 'TEXTBOOK_KNOWLEDGE_POINT_CANDIDATE_DISABLED' })
  assert.throws(() => assertTextbookKnowledgePointCandidateGenerationGate({ ...input, lessonId: '0' }, { TEXTBOOK_KNOWLEDGE_POINT_CANDIDATE_ENABLED: 'true' }), { message: 'TEXTBOOK_KNOWLEDGE_POINT_CANDIDATE_ARGUMENT_INVALID' })
  assert.doesNotThrow(() => assertTextbookKnowledgePointCandidateGenerationGate(input, { TEXTBOOK_KNOWLEDGE_POINT_CANDIDATE_ENABLED: 'true' }))
})
