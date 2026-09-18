import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dateRangeError, decodeProgressReport, previousDate, summarizePractice, summarizeLegacy, practiceExplanation, parentNextStep } from '../src/modules/parent-progress-report.ts'

test('date controls validate inclusive length, leap days, future and reversed dates', () => {
  assert.equal(previousDate('2026-09-13', 6), '2026-09-07')
  assert.equal(dateRangeError('2026-06-16', '2026-09-13', '2026-09-13'), '')
  assert.ok(dateRangeError('2026-06-15', '2026-09-13', '2026-09-13'))
  assert.ok(dateRangeError('2026-02-29', '2026-03-01', '2026-09-13'))
  assert.ok(dateRangeError('2026-09-13', '2026-09-14', '2026-09-13'))
})
test('practice summary separates outcomes and never infers mastery from completed flow', () => {
  const item = { key: '1', subject: '数学', knowledgePoint: null, stage: 'complete', uploadedInPeriod: true, processedInPeriod: true, completedInPeriod: true, lastActivityAt: null }
  const value = { period: { from: '2026-09-13', to: '2026-09-13', asOf: '2026-09-13T08:00:00Z', timezone: 'Asia/Shanghai' }, generatedAt: '2026-09-13T08:00:00Z', coverage: 'complete', summary: { uploaded: 3, processed: 3, completed: 3, unfinished: 0 }, items: [item, { ...item, key: '2', practiceResult: 'passed' }, { ...item, key: '3', practiceResult: 'needs_review' }], backlog: [], unclassified: [] }
  const report = decodeProgressReport(value, '2026-09-13', '2026-09-13')
  assert.equal(report.items[0].practiceResult, 'unverified')
  assert.deepEqual(summarizePractice(report.items), { passed: 1, needs_review: 1, unverified: 1 })
  assert.deepEqual(summarizePractice([]), { passed: 0, needs_review: 0, unverified: 0 })
  assert.throws(() => decodeProgressReport({ ...value, items: [{ ...item, practiceResult: 'mastered' }] }, '2026-09-13', '2026-09-13'))
})
test('response dates and unavailable totals fail closed', () => {
  const value = { period: { from: '2026-09-13', to: '2026-09-13', asOf: '2026-09-13T08:00:00Z', timezone: 'Asia/Shanghai' }, generatedAt: '2026-09-13T08:00:00Z', coverage: 'partial', summary: { uploaded: 1, processed: null, completed: null, unfinished: null }, items: [], backlog: [], unclassified: [] }
  assert.equal(decodeProgressReport({ data: value }, '2026-09-13', '2026-09-13').summary.completed, null)
  assert.throws(() => decodeProgressReport(value, '2026-09-12', '2026-09-12'))
  assert.throws(() => decodeProgressReport({ ...value, coverage: 'complete' }, '2026-09-13', '2026-09-13'))
  const legacyItems = [{ key: 'old-1', subject: '数学', knowledgePoint: null, stage: 'complete', practiceResult: 'passed', practiceBasis: 'dialogue_passed' }]
  const decoded = decodeProgressReport({ ...value, confirmedSummary: { processed: 1, completed: 0, unfinished: 1 }, legacyItems }, '2026-09-13', '2026-09-13')
  assert.equal(decoded.confirmedSummary.completed, 0)
  assert.deepEqual(summarizeLegacy(decoded.legacyItems), { completed: 1, passed: 1, needs_review: 0, unverified: 0 })
  assert.equal(decoded.items.length, 0)
  assert.throws(() => decodeProgressReport({ ...value, confirmedSummary: { processed: -1 } }, '2026-09-13', '2026-09-13'))
  assert.throws(() => decodeProgressReport({ ...value, legacyItems: [{ ...legacyItems[0], stage: 'mastered' }] }, '2026-09-13', '2026-09-13'))
})
test('distribution weights preserve empty, single-category and small-category counts', () => {
  assert.deepEqual(summarizePractice([]), { passed: 0, needs_review: 0, unverified: 0 })
  assert.deepEqual(summarizePractice([{ practiceResult: 'unverified' }]), { passed: 0, needs_review: 0, unverified: 1 })
  const counts = summarizePractice([...Array.from({ length: 999 }, () => ({ practiceResult: 'passed' })), { practiceResult: 'needs_review' }])
  assert.deepEqual(counts, { passed: 999, needs_review: 1, unverified: 0 })
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), 1000)
})
test('explanations distinguish saved evidence from missing detail and next steps follow actual state', () => {
  assert.match(practiceExplanation({ practiceResult: 'passed', practiceBasis: 'dialogue_passed' }), /独立答对两道/)
  assert.doesNotMatch(practiceExplanation({ practiceResult: 'passed', practiceBasis: 'variant_passed' }), /独立|两道/)
  assert.match(practiceExplanation({ practiceResult: 'passed', practiceBasis: null }), /未保存详细/)
  assert.match(practiceExplanation({ practiceResult: 'unverified', practiceBasis: null }), /尚无足够/)
  assert.match(parentNextStep({ stage: 'review', practiceResult: 'passed' }), /反思未完成/)
  assert.match(parentNextStep({ stage: 'complete', practiceResult: 'needs_review' }), /回看讲解/)
  assert.equal(parentNextStep({ stage: 'complete', practiceResult: 'passed' }), null)
  assert.match(parentNextStep({ stage: 'not_started', practiceResult: 'unverified' }), /开始/)
  assert.match(parentNextStep({ stage: 'unknown', practiceResult: 'unverified' }), /记录不足/)
})
