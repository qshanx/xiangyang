import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decodePracticeReport } from '../src/modules/parent-practice-report.ts'
const data = () => ({ period: { from: '2026-09-06T16:00:00Z', until: '2026-09-13T01:00:00Z' }, generatedAt: '2026-09-13T01:00:00Z', coverage: 'complete', summary: { practiced: 1, corrected: 1, needsPractice: 0, variantOnly: 0 }, items: [{ subject: '数学', knowledgePoint: null, correction: 'correct', variant: { answered: 2, correct: 1 }, lastPracticedAt: '2026-09-12T01:00:00Z', answer: 'private' }] })
test('report decoder strips extra fields and rejects inconsistent counts or out-of-window data', () => {
  assert.equal('answer' in decodePracticeReport({ data: { data: data() } }).items[0], false)
  let value = data(); value.summary.practiced = 2; assert.throws(() => decodePracticeReport(value))
  value = data(); value.items[0].variant.correct = 3; assert.throws(() => decodePracticeReport(value))
  value = data(); value.items[0].lastPracticedAt = '2026-09-01T01:00:00Z'; assert.throws(() => decodePracticeReport(value))
})
