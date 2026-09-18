import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchUploadedQuestionKnowledgePoints, normalizeUploadedKnowledgePointName } from '../src/student/uploaded-wrong-question-knowledge-matcher'

const points = [
  { id: 11, name: '完全平方公式', chapterId: 31, subjectId: 1 },
  { id: 12, name: '因式分解', chapterId: 31, subjectId: 1 },
  { id: 13, name: '因式分解', chapterId: 41, subjectId: 2 },
  { id: 14, name: '重复名称', chapterId: 31, subjectId: 1 },
  { id: 15, name: '重复名称', chapterId: 32, subjectId: 1 },
]

test('uploaded knowledge matching is normalized, subject-scoped, and exact', () => {
  assert.equal(normalizeUploadedKnowledgePointName(' 完全　平方公式 '), '完全平方公式')
  const result = matchUploadedQuestionKnowledgePoints({ subjectId: 1, labels: ['完全　平方公式', '因式分解'], knowledgePoints: points })
  assert.deepEqual(result.matched.map(point => point.id), [11, 12])
  assert.equal(result.status, 'matched')
})

test('uploaded knowledge matching leaves ambiguous and missing labels unbound', () => {
  const result = matchUploadedQuestionKnowledgePoints({ subjectId: 1, labels: ['重复名称', '不存在的点'], knowledgePoints: points })
  assert.deepEqual(result.matched, [])
  assert.deepEqual(result.ambiguousLabels, ['重复名称'])
  assert.deepEqual(result.unmatchedLabels, ['不存在的点'])
  assert.equal(result.status, 'ambiguous')
})

test('uploaded knowledge matching does not bind without a subject', () => {
  const result = matchUploadedQuestionKnowledgePoints({ subjectId: null, labels: ['因式分解'], knowledgePoints: points })
  assert.equal(result.status, 'missing_subject')
  assert.deepEqual(result.matched, [])
})
