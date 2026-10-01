import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildReconciledLessons, reusableKnowledgePointId } from '../scripts/reconcile-grade7-upper-english-textbook-review'

const lessons = Array.from({ length: 37 }, (_, index) => ({
  id: index + 1,
  title: `Section ${index + 1}`,
  section: { id: index + 1, sectionRef: `section:${index + 1}`, sectionTitle: `Section ${index + 1}`, pageNumber: index + 1 },
}))

test('uses each bound section page range as the English review body', () => {
  const output = buildReconciledLessons(lessons, [
    ...Array.from({ length: 37 }, (_, index) => ({ pageNumber: index + 1, sortOrder: index, content: `page-${index + 1}` })),
    { pageNumber: 38, sortOrder: 38, content: 'appendix' },
  ])
  assert.equal(output.length, 37)
  assert.equal(output[0].description, 'page-1')
  assert.equal(output.at(-1)?.description, 'page-37\n\nappendix')
})

test('rejects a lesson whose title no longer matches its bound section', () => {
  const mismatched = lessons.map((lesson, index) => index === 3 ? { ...lesson, section: { ...lesson.section, sectionTitle: 'Other' } } : lesson)
  assert.throws(() => buildReconciledLessons(mismatched, lessons.map((_, index) => ({ pageNumber: index + 1, sortOrder: index, content: `page-${index + 1}` }))), /SCOPE_MISMATCH/)
})

test('reuses one provisional knowledge point even when its old name differs from the section title', () => {
  assert.equal(reusableKnowledgePointId([{ id: 9, name: '教材导学' }]), 9)
  assert.equal(reusableKnowledgePointId([{ id: 10, name: '旧学习主题' }]), 10)
  assert.throws(() => reusableKnowledgePointId([]), /KNOWLEDGE_POINT_DRIFT/)
  assert.throws(() => reusableKnowledgePointId([{ id: 1, name: 'A' }, { id: 2, name: 'B' }]), /KNOWLEDGE_POINT_DRIFT/)
})
