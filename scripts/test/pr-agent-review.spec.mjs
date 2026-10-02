import test from 'node:test'
import assert from 'node:assert/strict'
import { parseReviewSources, validateReview } from '../pr-agent-review.mjs'

const identity = { head: 'a'.repeat(40), tree: 'b'.repeat(40), base: 'c'.repeat(40), requirementsHash: 'd'.repeat(64) }
const pass = () => ({ ...identity, standards: { verdict: 'pass', findings: [] }, spec: { verdict: 'pass', findings: [] }, criteria: [{ id: 'AC-01', verdict: 'pass', evidence: 'fixture public command output' }], limitations: [] })

test('review source requires linked Issue, tracked Spec and explicit AC scope', () => {
  assert.deepEqual(parseReviewSources('关联 #1012\nSpec: docs/specs/task.md\n验收范围: AC-01, AC-02'), { issues: [1012], specs: ['docs/specs/task.md'], criteria: ['AC-01', 'AC-02'] })
  for (const body of ['关联 #1012', 'Spec: docs/specs/task.md\n验收范围: AC-01', '关联 #1012\nSpec: ../secret.md\n验收范围: AC-01', '关联 #1012\nSpec: docs/a.md\n验收范围: AC-01, AC-01', '关联 #1012\nSpec: docs/a.md\n验收范围: AC-01\n验收范围: AC-02']) {
    assert.throws(() => parseReviewSources(body))
  }
})

test('zero process exit or overall pass does not override blockers, missing evidence or stale identity', () => {
  assert.doesNotThrow(() => validateReview(pass(), identity, ['AC-01']))
  const rejected = [
    { ...pass(), head: 'e'.repeat(40) },
    { ...pass(), standards: { verdict: 'fail', findings: [{ priority: 'P1', message: 'missing version protection', evidence: 'fixture' }] } },
    { ...pass(), spec: { verdict: 'pass', findings: [{ priority: 'P1', message: 'missing path', evidence: 'fixture' }] } },
    { ...pass(), criteria: [] },
    { ...pass(), criteria: [{ id: 'AC-01', verdict: 'not_verified', evidence: 'not run' }] },
    { ...pass(), criteria: [{ id: 'AC-01', verdict: 'pass', evidence: '' }] },
    { ...pass(), criteria: [...pass().criteria, ...pass().criteria] },
  ]
  for (const report of rejected) assert.throws(() => validateReview(report, identity, ['AC-01']))
})
