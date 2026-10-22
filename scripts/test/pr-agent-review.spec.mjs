import test from 'node:test'
import assert from 'node:assert/strict'
import { parseReviewSources, validateReview, reviewBinary, reviewSelection } from '../pr-agent-review.mjs'

const identity = { head: 'a'.repeat(40), tree: 'b'.repeat(40), base: 'c'.repeat(40), requirementsHash: 'd'.repeat(64), reviewPolicyHash: 'e'.repeat(64) }
const scope = { changeUnits: [], preservedBehaviors: [] }
const pass = () => {
  const standards = { ...identity, verdict: 'pass', findings: [], criteria: [], changes: [], preservedBehaviors: [], limitations: [] }
  const spec = { ...standards, criteria: [{ id: 'AC-01', verdict: 'pass', evidence: 'fixture public command output' }] }
  return { ...identity, standards, spec, criteria: spec.criteria, changes: [], preservedBehaviors: [], limitations: [] }
}

test('review selection is explicit and validates input without guessing model availability', () => {
  assert.deepEqual(reviewSelection({}), { model: 'gpt-6.1-sol', reasoningEffort: 'high' })
  assert.deepEqual(reviewSelection({ PR_REVIEW_MODEL: 'available-model', PR_REVIEW_REASONING: 'medium' }), { model: 'available-model', reasoningEffort: 'medium' })
  for (const env of [{ PR_REVIEW_MODEL: '' }, { PR_REVIEW_MODEL: '--flag' }, { PR_REVIEW_MODEL: 'model with spaces' }, { PR_REVIEW_REASONING: '' }, { PR_REVIEW_REASONING: 'maybe' }]) {
    assert.throws(() => reviewSelection(env), /PR_REVIEW_/)
  }
})

test('explicit CLI binary is an absolute path and is never silently replaced', () => {
  assert.equal(reviewBinary({ PR_REVIEW_CODEX_BIN: '/unavailable/codex' }), '/unavailable/codex')
  for (const binary of ['', 'codex', '/some/codex ', '/some/codex\0']) {
    assert.throws(() => reviewBinary({ PR_REVIEW_CODEX_BIN: binary }), /PR_REVIEW_CODEX_BIN/)
  }
})

test('review source requires linked Issue, tracked Spec and explicit AC scope', () => {
  assert.deepEqual(parseReviewSources('关联 #1012\nSpec: docs/specs/task.md\n验收范围: AC-01, AC-02'), { issues: [1012], specs: ['docs/specs/task.md'], criteria: ['AC-01', 'AC-02'] })
  for (const body of ['关联 #1012', 'Spec: docs/specs/task.md\n验收范围: AC-01', '关联 #1012\nSpec: ../secret.md\n验收范围: AC-01', '关联 #1012\nSpec: docs/a.md\n验收范围: AC-01, AC-01', '关联 #1012\nSpec: docs/a.md\n验收范围: AC-01\n验收范围: AC-02']) {
    assert.throws(() => parseReviewSources(body))
  }
})

test('zero process exit or overall pass does not override blockers, missing evidence or stale identity', () => {
  assert.doesNotThrow(() => validateReview(pass(), identity, ['AC-01'], scope))
  const rejected = [
    { ...pass(), head: 'e'.repeat(40) },
    { ...pass(), standards: { ...pass().standards, verdict: 'fail', findings: [{ priority: 'P1', message: 'missing version protection', evidence: 'fixture' }] } },
    { ...pass(), spec: { ...pass().spec, findings: [{ priority: 'P1', message: 'missing path', evidence: 'fixture' }] } },
    { ...pass(), criteria: [] },
    { ...pass(), criteria: [{ id: 'AC-01', verdict: 'not_verified', evidence: 'not run' }] },
    { ...pass(), criteria: [{ id: 'AC-01', verdict: 'pass', evidence: '' }] },
    { ...pass(), criteria: [...pass().criteria, ...pass().criteria] },
  ]
  for (const report of rejected) assert.throws(() => validateReview(report, identity, ['AC-01'], scope))
})
