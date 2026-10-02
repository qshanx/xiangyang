import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildReconciledLessons } from '../scripts/reconcile-grade7-upper-math-textbook-review'

function lesson(id: number, page: number, title = `第${id}课`) {
  return { id, title, section: { id, sectionRef: `document-section-version:document-outline-version:document-version:398:1:1:${id}`, sectionTitle: title, pageNumber: page } }
}

test('grade 7 upper math reconciliation preserves the ready-version page ranges as knowledge-point bodies', () => {
  const lessons = Array.from({ length: 35 }, (_, index) => lesson(index + 1, index * 2 + 1))
  const pages = Array.from({ length: 70 }, (_, index) => ({ pageNumber: index + 1, sortOrder: index, content: `第 ${index + 1} 页正文` }))
  const result = buildReconciledLessons(lessons, pages)
  assert.equal(result.length, 35)
  assert.equal(result[0].title, '第1课')
  assert.equal(result[0].description, '第 1 页正文\n\n第 2 页正文')
  assert.equal(result[34].description, '第 69 页正文\n\n第 70 页正文')
})

test('grade 7 upper math reconciliation rejects a mismatched textbook section instead of binding wrong content', () => {
  const lessons = Array.from({ length: 35 }, (_, index) => lesson(index + 1, index + 1))
  lessons[2].section.sectionTitle = '错误小节'
  assert.throws(() => buildReconciledLessons(lessons, Array.from({ length: 35 }, (_, index) => ({ pageNumber: index + 1, sortOrder: index, content: `正文${index + 1}` }))), /SCOPE_MISMATCH/)
})
