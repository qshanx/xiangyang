import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { projectTextbookReviewCoverage } from '../scripts/audit-textbook-review-coverage'

const scope = { gradeId: 7, subjectId: 2, textbookId: 4 }
const source = (id: number, overrides: Record<string, unknown> = {}) => ({
  id, status: 'active', sectionVersionId: id,
  documentVersion: { id: 1, status: 'ready', document: {
    id: 9, knowledgeBaseId: 55, currentReadyVersionId: 1,
    knowledgeBase: { ...scope },
  } },
  ...overrides,
})
const document = {
  id: 9, knowledgeBaseId: 55, knowledgeBase: { ...scope },
  currentReadyVersion: {
    id: 1, status: 'ready',
    outlines: [{ id: 71 }], sections: [{ id: 81 }, { id: 82 }],
  },
}

test('a unique lesson binding is only a lesson-level candidate', () => {
  const courses = [{
    id: 12, ...scope, defaultKnowledgeBaseId: 55,
    chapters: [
      { id: 21, type: 'lesson', knowledgePoints: [{ id: 31, description: '  完整正文  ' }], contentScopeBindings: [source(1)] },
      { id: 22, type: 'lesson', knowledgePoints: [{ id: 32, description: '  ' }], contentScopeBindings: [] },
      { id: 23, type: 'lesson', knowledgePoints: [{ id: 33, description: null }], contentScopeBindings: [source(2), source(3)] },
    ],
  }]

  assert.deepEqual(projectTextbookReviewCoverage(courses, [document]), [{
    ...scope, courseId: 12, knowledgeBaseId: 55,
    readyDocumentCount: 1, readyOutlineCount: 1, readySectionCount: 2,
    readyDocumentWithoutOutlineCount: 0, readyDocumentWithoutSectionCount: 0,
    lessonCount: 3, knowledgePointCount: 3, nonemptyDescriptionCount: 1,
    emptyDescriptionCount: 2, descriptionLengths: [
      { knowledgePointId: 31, length: 4 }, { knowledgePointId: 32, length: 0 }, { knowledgePointId: 33, length: 0 },
    ],
    lessonLevelCandidateCount: 1, ambiguousBindingCount: 1,
    exactKnowledgePointSourceMapping: 'unavailable',
  }])
})

test('candidate source requires matching default KB and current ready version', () => {
  const cases = [
    { name: 'wrong KB', defaultKnowledgeBaseId: 56, binding: source(1) },
    { name: 'stale version', defaultKnowledgeBaseId: 55, binding: source(1, { documentVersion: {
      id: 2, status: 'ready', document: { id: 9, knowledgeBaseId: 55, currentReadyVersionId: 1, knowledgeBase: scope },
    } }) },
    { name: 'no section', defaultKnowledgeBaseId: 55, binding: source(1, { sectionVersionId: null }) },
  ]
  for (const item of cases) {
    const course = { id: 13, ...scope, defaultKnowledgeBaseId: item.defaultKnowledgeBaseId,
      chapters: [{ id: 24, type: 'lesson', knowledgePoints: [{ id: 34, description: '正文' }], contentScopeBindings: [item.binding] }] }
    assert.equal(projectTextbookReviewCoverage([course], [document])[0].lessonLevelCandidateCount, 0, item.name)
  }
})

test('ready textbook documents without a course remain visible', () => {
  const withoutStructure = { ...document, id: 10, currentReadyVersion: {
    id: 2, status: 'ready', outlines: [], sections: [],
  } }
  assert.deepEqual(projectTextbookReviewCoverage([], [document, withoutStructure]), [{
    ...scope, courseId: null, knowledgeBaseId: 55,
    readyDocumentCount: 2, readyOutlineCount: 1, readySectionCount: 2,
    readyDocumentWithoutOutlineCount: 1, readyDocumentWithoutSectionCount: 1,
    lessonCount: 0, knowledgePointCount: 0, nonemptyDescriptionCount: 0,
    emptyDescriptionCount: 0, descriptionLengths: [],
    lessonLevelCandidateCount: 0, ambiguousBindingCount: 0,
    exactKnowledgePointSourceMapping: 'unavailable',
  }])
})
