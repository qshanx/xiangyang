import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { fixture } from './learning-report-fixture'
import { canonicalReportHash, reportBlockRefs } from '../src/learning-core/learning-report/implementation/report-candidate'

test('content identity ignores object key order but preserves text and array order', () => {
  const original = fixture()
  const reordered = Object.fromEntries(Object.entries(original).reverse())
  assert.equal(canonicalReportHash(reordered), canonicalReportHash(original))
  assert.notEqual(canonicalReportHash({ ...original, title: original.title + ' ' }), canonicalReportHash(original))
  assert.notEqual(canonicalReportHash({ ...original, sections: [...original.sections].reverse() }), canonicalReportHash(original))
  assert.throws(() => canonicalReportHash({ ...original, extra: true }), /report_content_invalid/)
})

test('block references identify each frozen block in semantic order', () => {
  assert.deepEqual(reportBlockRefs(fixture()), ['goals/goal/0', 'practice/p1/0', 'plan/plan1/0', 'answers/a1/0'])
})
