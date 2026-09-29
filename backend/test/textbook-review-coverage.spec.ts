import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { projectTextbookReviewCoverage } from '../scripts/audit-textbook-review-coverage'

test('counts body coverage and rejects ambiguous lesson sources', () => {
  const source = (id: number) => ({
    id,
    status: 'active',
    sectionVersionId: id,
    documentVersion: {
      id,
      status: 'ready',
      document: { id: 9, knowledgeBase: { gradeId: 7, subjectId: 2, textbookId: 4 } },
    },
  })
  const courses = [{
    id: 12, gradeId: 7, subjectId: 2, textbookId: 4,
    chapters: [
      { id: 21, type: 'lesson', knowledgePoints: [{ id: 31, description: '  完整正文  ' }], contentScopeBindings: [source(1)] },
      { id: 22, type: 'lesson', knowledgePoints: [{ id: 32, description: '  ' }], contentScopeBindings: [] },
      { id: 23, type: 'lesson', knowledgePoints: [{ id: 33, description: null }], contentScopeBindings: [source(2), source(3)] },
    ],
  }]
  const documents = [{ id: 9, knowledgeBase: { gradeId: 7, subjectId: 2, textbookId: 4 }, currentReadyVersion: { id: 1, status: 'ready' } }]

  assert.deepEqual(projectTextbookReviewCoverage(courses, documents), [{
    gradeId: 7, subjectId: 2, textbookId: 4, courseId: 12,
    readyDocumentCount: 1, lessonCount: 3, knowledgePointCount: 3,
    nonemptyDescriptionCount: 1, uniqueReadySectionBindingCount: 1, ambiguousBindingCount: 1,
  }])
})

test('requires a ready section in the selected textbook knowledge base', () => {
  const course = {
    id: 13, gradeId: 7, subjectId: 2, textbookId: 4,
    chapters: [{
      id: 24, type: 'lesson', knowledgePoints: [{ id: 34, description: '正文' }],
      contentScopeBindings: [{
        id: 4, status: 'active', sectionVersionId: 4,
        documentVersion: {
          id: 4, status: 'ready', document: { id: 10,
            knowledgeBase: { gradeId: 7, subjectId: 2, textbookId: 5 } },
        },
      }],
    }],
  }
  const row = projectTextbookReviewCoverage([course], [])[0]
  assert.equal(row.nonemptyDescriptionCount, 1)
  assert.equal(row.uniqueReadySectionBindingCount, 0)
})
