import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, chmodSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseReviewScope, validateReview, captureChangeUnits, reviewContext, reviewSchema } from '../pr-agent-review.mjs'

const identity = { head: 'a'.repeat(40), tree: 'b'.repeat(40), base: 'c'.repeat(40), requirementsHash: 'd'.repeat(64), reviewPolicyHash: 'e'.repeat(64) }
const protectedBehavior = { id: 'PB-01', acIds: ['AC-01'], behavior: 'Keep the original card input', source: 'Confirmed AC-01 and baseline route', verification: 'Baseline and current input submission both pass' }
const scope = { changeUnits: [{ id: 'CU-A', path: 'same-page.vue' }, { id: 'CU-B', path: 'same-page.vue' }], preservedBehaviors: [protectedBehavior] }
const change = (unitIds, overrides = {}) => ({ unitIds, behavior: 'Fix A without changing B', kind: 'direct', acIds: ['AC-01'], basis: 'Confirmed Issue #1 AC-01', necessity: '', verdict: 'pass', evidence: 'Target assertion old red/new green', ...overrides })
function pass(frozen = scope) {
  const standards = { ...identity, verdict: 'pass', findings: [], criteria: [], changes: [], preservedBehaviors: [], limitations: [] }
  const spec = { ...standards, criteria: [{ id: 'AC-01', verdict: 'pass', evidence: 'Original failure reproduced and fixed' }],
    changes: frozen.changeUnits.map(unit => change([unit.id])),
    preservedBehaviors: frozen.preservedBehaviors.map(item => ({ id: item.id, verdict: 'pass', evidence: 'Same protected action passes on baseline and current' })) }
  return { ...identity, standards, spec, criteria: spec.criteria, changes: spec.changes, preservedBehaviors: spec.preservedBehaviors }
}
function withSpec(report, update) {
  Object.assign(report.spec, update)
  for (const key of ['criteria', 'changes', 'preservedBehaviors']) report[key] = report.spec[key]
  return report
}
const validate = (report, frozen = scope) => validateReview(report, identity, ['AC-01'], frozen)
const specText = value => 'AC-01: first behavior\nAC-02: another behavior\n```review-scope\n' + JSON.stringify(value) + '\n```\n'
const declaration = () => ({ moduleEntrypoints: ['docs/agents/ai-coach/AGENTS.md'], preservedBehaviors: [protectedBehavior], noPreservationReason: '' })

test('freezes selected protection IDs across Specs and requires an explicit reason for an empty selection', () => {
  const value = declaration()
  value.preservedBehaviors.push({ ...protectedBehavior, id: 'PB-02', acIds: ['AC-02'] })
  const parsed = parseReviewScope([{ path: 'docs/specs/task.md', content: specText(value) }], ['AC-01'])
  assert.deepEqual(parsed.preservedBehaviors, [{ ...protectedBehavior, spec: 'docs/specs/task.md' }])
  const docs = { moduleEntrypoints: [], preservedBehaviors: [], noPreservationReason: 'Only correct an example spelling; no command or rule changes' }
  assert.equal(parseReviewScope([{ path: 'docs/specs/docs.md', content: specText(docs) }], ['AC-01']).noPreservationReasons.length, 1)
  for (const mutate of [
    value => { value.preservedBehaviors = [] },
    value => { value.preservedBehaviors[0].acIds = ['AC-99'] },
    value => { value.preservedBehaviors[0].source = '  ' },
    value => { value.preservedBehaviors[0].verification = false },
    value => { value.preservedBehaviors[0].id = 'unknown' },
    value => { value.moduleEntrypoints = ['docs/agents/../secret/AGENTS.md'] },
    value => { value.moduleEntrypoints = ['backend/.env'] },
    value => { value.unexpected = true },
  ]) {
    const invalid = structuredClone(declaration()); mutate(invalid)
    assert.throws(() => parseReviewScope([{ path: 'docs/specs/task.md', content: specText(invalid) }], ['AC-01']))
  }
  assert.throws(() => parseReviewScope([{ path: 'docs/a.md', content: specText(declaration()) }, { path: 'docs/b.md', content: specText(declaration()) }], ['AC-01']), /重复/)
  assert.throws(() => parseReviewScope([{ path: 'docs/a.md', content: 'AC-01: no scope' }], ['AC-01']), /review-scope/)
  assert.throws(() => parseReviewScope([{ path: 'docs/a.md', content: specText(declaration()).repeat(2) }], ['AC-01']), /review-scope/)
  assert.throws(() => parseReviewScope([{ path: 'docs/a.md', content: 'AC-01\n```review-scope\n{bad}\n```' }], ['AC-01']), /JSON/)
})

test('covers every behavior unit, including unrelated B in the same file or same hunk as authorized A', () => {
  assert.doesNotThrow(() => validate(pass()))
  assert.throws(() => validate(withSpec(pass(), { changes: [change(['CU-A'])] })), /全部 changeUnits/)
  const sameHunk = withSpec(pass(), { changes: [change(['CU-A', 'CU-B']), change(['CU-A'], { behavior: 'Also rename an unrelated Tokens label', basis: 'No confirmed requirement', verdict: 'fail', evidence: 'The label is unrelated to faster photo intake' })] })
  assert.throws(() => validate(sameHunk), /行为差异/)
  // An independently confirmed expansion may use the same hunk; a file allowlist would not distinguish these.
  sameHunk.changes[1] = change(['CU-A'], { behavior: 'Rename the label', basis: 'Later explicit Issue decision authorizes the label change', evidence: 'The label matches that decision' })
  assert.doesNotThrow(() => validate(sameHunk))
  assert.throws(() => validate(withSpec(pass(), { changes: [change(['CU-A', 'unknown'])] })), /未知单元/)
  assert.throws(() => validate(withSpec(pass(), { changes: [change(['CU-A', 'CU-B'], { acIds: ['AC-02'] })] })), /未选 AC/)
})

test('legitimate supporting code, tests and docs remain possible without expanding the selected AC', () => {
  const frozen = { ...scope, changeUnits: ['src/adapter.ts', 'test/adapter.spec.ts', 'docs/contract.md'].map((path, index) => ({ id: `CU-${index}`, path })) }
  const report = pass(frozen)
  report.changes[0] = change(['CU-0'], { kind: 'supporting', necessity: 'The existing caller must adapt to the corrected return value' })
  report.changes[1] = change(['CU-1'], { kind: 'supporting', necessity: 'Protect the unchanged public behavior with the same old/new assertion' })
  report.changes[2] = change(['CU-2'], { kind: 'non_behavioral', evidence: 'Document the same public contract' })
  assert.doesNotThrow(() => validate(report, frozen))
  report.changes[0].necessity = ' '
  assert.throws(() => validate(report, frozen), /necessity/)
  const docsOnly = { changeUnits: [{ id: 'CU-doc' }], preservedBehaviors: [] }
  assert.doesNotThrow(() => validate(pass(docsOnly), docsOnly))
})

test('missing, duplicated or unverified protected behavior blocks an otherwise passing repaired A', () => {
  for (const entries of [[], [...pass().preservedBehaviors, ...pass().preservedBehaviors], [{ id: 'PB-OTHER', verdict: 'pass', evidence: 'Unrelated result' }], [{ id: 'PB-01', verdict: 'not_verified', evidence: 'Not run' }]]) {
    assert.throws(() => validate(withSpec(pass(), { preservedBehaviors: entries })), /保护行为/)
  }
  for (const [behavior, evidence] of [
    ['OCR keeps 0.500', 'The revised test expects deletion of a valid decimal; no confirmed rule change'],
    ['Owner route retains card input', 'Only the global chat input was tested; the original card cannot be filled'],
  ]) {
    const report = withSpec(pass(), { preservedBehaviors: [{ id: 'PB-01', verdict: 'fail', evidence: behavior + ': ' + evidence }] })
    assert.throws(() => validate(report), /保护行为/)
  }
})

test('schema and direct runtime validation reject malformed fields rather than trusting CLI success', () => {
  assert.ok(reviewSchema.required.includes('changes'))
  assert.ok(reviewSchema.required.includes('preservedBehaviors'))
  assert.equal(reviewSchema.properties.changes.items.properties.unitIds.minItems, 1)
  assert.equal(reviewSchema.properties.changes.items.properties.basis.pattern, '\\S')
  assert.equal(JSON.stringify(reviewSchema).includes('uniqueItems'), false, 'CLI schema must use the documented Structured Outputs subset; runtime enforces duplicates')
  for (const [key, value] of [['unitIds', []], ['unitIds', ['CU-A', 'CU-A']], ['behavior', ' '], ['kind', 'unrelated'], ['acIds', []], ['acIds', ['AC-01', 'AC-01']], ['basis', ''], ['evidence', false], ['necessity', null], ['verdict', 'maybe'], ['extra', true]]) {
    const report = pass(); report.changes[0][key] = value
    assert.throws(() => validate(report), undefined, key)
  }
  const stale = pass(); stale.changes = []
  assert.throws(() => validate(stale), /不匹配/)
  const standards = pass(); standards.standards.changes = [change(['CU-A'])]
  assert.throws(() => validate(standards), /standards 范围/)
  const blank = pass(); blank.preservedBehaviors[0].evidence = ' '
  assert.throws(() => validate(blank), /字符串/)
})

test('fixed Git units include Chinese names, deletion, mode-only, binary and empty file changes; context is local and read-only', () => {
  const root = mkdtempSync(join(tmpdir(), 'review-scope-'))
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe', encoding: 'utf8' }).trim()
  try {
    git('init'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'Fixture')
    mkdirSync(join(root, 'docs/agents'), { recursive: true })
    writeFileSync(join(root, 'AGENTS.md'), 'baseline rules\n')
    writeFileSync(join(root, '中文 页面.vue'), Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n') + '\n')
    writeFileSync(join(root, 'delete.md'), 'removed\n'); writeFileSync(join(root, 'mode.sh'), '#!/bin/sh\n')
    writeFileSync(join(root, 'binary.bin'), Buffer.from([0, 1, 2]))
    git('add', '.'); git('commit', '-m', 'base')
    const base = git('rev-parse', 'HEAD')
    const withoutMain = reviewContext(root)
    assert.equal(withoutMain.originMain, null)
    assert.equal(withoutMain.mergeBase, null)
    assert.match(withoutMain.originMainStatus, /missing/)
    assert.equal(withoutMain.files.find(file => file.path === 'docs/agents/spec-contract.md').status, 'missing')
    assert.equal(withoutMain.files.find(file => file.path === 'docs/agents/pr-review-lessons.md').status, 'missing')
    git('update-ref', 'refs/remotes/origin/main', 'HEAD')
    writeFileSync(join(root, '中文 页面.vue'), readFileSync(join(root, '中文 页面.vue'), 'utf8').replace('line 1\n', 'changed A\n').replace('line 28\n', 'changed B\n'))
    rmSync(join(root, 'delete.md')); chmodSync(join(root, 'mode.sh'), 0o755)
    writeFileSync(join(root, 'binary.bin'), Buffer.from([0, 9, 2])); writeFileSync(join(root, '空文件.md'), '')
    git('add', '.'); git('commit', '-m', 'changes')
    const head = git('rev-parse', 'HEAD'), units = captureChangeUnits(root, base, head)
    assert.deepEqual(captureChangeUnits(root, base, head), units)
    assert.equal(new Set(units.map(unit => unit.id)).size, units.length)
    assert.equal(units.filter(unit => unit.path === '中文 页面.vue' && unit.kind === 'hunk').length, 2)
    for (const path of ['中文 页面.vue', 'delete.md', 'mode.sh', 'binary.bin', '空文件.md']) assert.ok(units.some(unit => unit.path === path && unit.kind === 'metadata'), path)
    assert.ok(units.find(unit => unit.path === 'mode.sh').patch.includes('new mode'))
    assert.ok(units.find(unit => unit.path === 'binary.bin').patch.includes('Binary files'))
    const clean = reviewContext(root)
    writeFileSync(join(root, 'AGENTS.md'), 'uncommitted rules\n')
    const dirty = reviewContext(root), before = git('status', '--porcelain')
    const output = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('../pr-agent-review.mjs', import.meta.url)), 'context'], { cwd: root, encoding: 'utf8' }))
    assert.equal(output.head, head); assert.equal(output.mergeBase, base); assert.equal(output.originMain, base)
    assert.equal(output.tree, clean.tree); assert.ok(output.status.length)
    assert.equal(output.branch, git('symbolic-ref', '--short', 'HEAD'))
    assert.notEqual(clean.files[0].sha256, dirty.files[0].sha256, 'hash must describe actual uncommitted rules')
    assert.equal(git('status', '--porcelain'), before)
    assert.equal(readFileSync(join(root, 'AGENTS.md'), 'utf8'), 'uncommitted rules\n')
  } finally { rmSync(root, { recursive: true, force: true }) }
})
