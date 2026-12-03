import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseReviewSources, validateReview, reviewBinary, reviewSelection, reviewRequirementDelta, validateFollowUp, followUpFindingIds } from '../pr-agent-review.mjs'

const identity = { head: 'a'.repeat(40), tree: 'b'.repeat(40), base: 'c'.repeat(40), requirementsHash: 'd'.repeat(64) }
const pass = () => ({ ...identity, standards: { verdict: 'pass', findings: [] }, spec: { verdict: 'pass', findings: [] }, criteria: [{ id: 'AC-01', verdict: 'pass', evidence: 'fixture public command output' }], limitations: [] })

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

// Evidence updates must retain removed/changed rules without copying unchanged history.
test('follow-up deltas preserve changed and removed requirements while omitting unchanged comments', () => {
  const before = { body: 'scope', criteria: ['AC-01'], runtime: {}, specs: [], standards: [{ path: 'rule', content: 'must verify' }], baselineStandards: [], issues: [{ issue: { number: 1 }, comments: [{ id: 1, body: 'unchanged' }, { id: 2, body: 'failure' }, { id: 3, body: 'removed' }] }] }
  const after = { ...before, standards: [], issues: [{ issue: { number: 1 }, comments: [{ id: 1, body: 'unchanged' }, { id: 2, body: 'corrected' }] }] }
  const delta = reviewRequirementDelta(before, after)
  assert.deepEqual(delta.standards, [{ id: 'rule', before: before.standards[0], after: null }])
  assert.deepEqual(delta.issues[0].comments.map(item => item.id), [2, 3])
  assert.equal(delta.issues[0].comments[1].after, null)
  const context = { parent: { standards: { findings: [] }, spec: { findings: [{ priority: 'P1' }] } } }
  assert.deepEqual(followUpFindingIds(context), ['spec:0'])
  const report = { standards: { resolutions: [] }, spec: { resolutions: [{ id: 'spec:0', evidence: 'actual fixed HTTP response' }] } }
  assert.doesNotThrow(() => validateFollowUp(report, context))
  assert.doesNotThrow(() => validateFollowUp({ ...report, standards: { resolutions: report.spec.resolutions } }, context), 'an additional known cross-axis finding does not omit required own-axis evidence')
  for (const resolutions of [[], [{ id: 'spec:1', evidence: 'wrong finding' }], [{ id: 'spec:0', evidence: '' }], [report.spec.resolutions[0], report.spec.resolutions[0]]]) assert.throws(() => validateFollowUp({ ...report, spec: { resolutions } }, context), /未逐项/)
  const standardsOnly = { parent: { standards: { findings: [{ priority: 'P1' }] }, spec: { findings: [] } } }
  assert.deepEqual(followUpFindingIds(standardsOnly), ['standards:0'])
  assert.throws(() => validateFollowUp({ standards: { resolutions: [{ id: 'standards:0', evidence: 'fixed' }] }, spec: { resolutions: [{ id: 'spec:0', evidence: 'older issue' }] } }, standardsOnly), /未逐项/)
})

test('review context reads the local Git baseline and dirty rules without writing or fetching', t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'xiangyang-review-context-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe', encoding: 'utf8' }).trim()
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'fixture@example.invalid')
  git('config', 'user.name', 'Review Context Fixture')
  git('remote', 'add', 'origin', '/fixture/no-remote')
  writeFileSync(join(root, 'AGENTS.md'), 'tracked synthetic rules\n')
  git('add', '.')
  git('commit', '-qm', 'synthetic rules')
  mkdirSync(join(root, 'nested'))
  const runner = fileURLToPath(new URL('../pr-agent-review.mjs', import.meta.url))
  const context = () => JSON.parse(execFileSync(process.execPath, [runner, 'context'], {
    cwd: join(root, 'nested'), encoding: 'utf8', stdio: 'pipe',
  }))
  const withoutMain = context()
  assert.equal(withoutMain.originMain, null)
  assert.equal(withoutMain.mergeBase, null)
  assert.equal(withoutMain.files.find(file => file.path === 'LESSONS.md').status, 'missing')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  writeFileSync(join(root, 'AGENTS.md'), 'dirty synthetic rules\n')
  writeFileSync(join(root, '说明.txt'), 'not tracked\n')
  const indexBefore = readFileSync(join(root, '.git/index'))
  const output = context()
  assert.equal(output.root, root)
  assert.equal(output.cwd, join(root, 'nested'))
  assert.equal(output.head, git('rev-parse', 'HEAD'))
  assert.equal(output.tree, git('rev-parse', 'HEAD^{tree}'))
  assert.equal(output.mergeBase, output.head)
  assert.equal(output.originMain, output.head)
  assert.equal(output.branch, 'main')
  assert.ok(output.status.includes(' M AGENTS.md'))
  assert.ok(output.status.includes('?? 说明.txt'))
  assert.equal(output.files.find(file => file.path === 'AGENTS.md').sha256,
    createHash('sha256').update('dirty synthetic rules\n').digest('hex'))
  assert.deepEqual(readFileSync(join(root, '.git/index')), indexBefore)
})
