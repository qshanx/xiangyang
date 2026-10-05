import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateReplay, hashEvidence, promptFor, replayTeachingCases } from './teaching-replay.mjs'

const suite = { version: 'test-v1', cases: [{ id: 'negative-subtraction', question: '解方程3(x-2)=18。', student: 'x=63。18÷3=61，再减去-2。', criteria: [
  { id: 'final_verdict', standard: 'x=63 is incorrect' },
  { id: 'equivalent_step', standard: 'Subtracting -2 is valid' },
] }] }
const observed = {
  runId: 'historical-observation', suiteVersion: 'test-v1', suiteSha256: hashEvidence(suite), modelKind: 'real',
  environment: { backendCommit: 'a'.repeat(40), model: 'existing-model', instructionVersion: 'before-fix' },
  results: [{ caseId: 'negative-subtraction', status: 'complete',
    input: '题目：解方程3(x-2)=18。\n学生：x=63。18÷3=61，再减去-2。', response: '18÷3应为6，x=63错误。但两边减去-2是错误操作。' }],
}
const assessment = (evidence) => ({ evidenceSha256: hashEvidence(evidence), reviewer: 'independent-evidence-review',
  cases: [{ caseId: 'negative-subtraction', criteria: [
    { id: 'final_verdict', passed: true, quote: 'x=63错误', reason: '18÷3=6, so x=8, not 63' },
    { id: 'equivalent_step', passed: false, quote: '两边减去-2是错误操作', reason: 'Subtracting -2 equals adding 2' },
  ] }],
})

test('correct final grading cannot hide an incorrect explanation of a valid step', () => {
  const report = evaluateReplay(suite, observed, assessment(observed))
  assert.equal(report.batchStatus, 'failed')
  assert.equal(report.metrics.final_verdict.passed, 1)
  assert.equal(report.metrics.equivalent_step.failed, 1)
  assert.equal(report.hardFailures[0].criterionId, 'equivalent_step')
  assert.equal(report.teacherCalibration, 'pending')
})

test('missing reply or unassessed criteria remains pending, never teaching success', () => {
  const empty = { ...observed, results: [] }
  assert.equal(evaluateReplay(suite, empty).batchStatus, 'pending')
  assert.equal(evaluateReplay(suite, empty).metrics.final_verdict.pending, 1)
  assert.equal(evaluateReplay(suite, observed).batchStatus, 'pending')
  const partial = assessment(observed)
  partial.cases[0].criteria = [{ id: 'final_verdict', passed: true, quote: 'x=63错误', reason: 'known independent answer' }]
  assert.equal(evaluateReplay(suite, observed, partial).batchStatus, 'pending')
})

test('mismatched suite, duplicated cases and invented review criteria are rejected', () => {
  const stale = { ...observed, suiteVersion: 'old-version' }
  assert.throws(() => evaluateReplay(suite, stale), /suite_version/)
  const changedSuite = structuredClone(suite); changedSuite.cases[0].criteria[0].standard = 'changed acceptance'
  assert.throws(() => evaluateReplay(changedSuite, observed), /suite_hash/)
  const duplicate = { ...observed, results: [...observed.results, observed.results[0]] }
  assert.throws(() => evaluateReplay(suite, duplicate), /duplicate_result/)
  const fake = assessment(observed)
  fake.cases[0].criteria.push({ id: 'invented', passed: true, quote: 'x=63错误', reason: 'fake' })
  assert.throws(() => evaluateReplay(suite, observed, fake), /unknown_review_criterion/)
  const duplicatedGrade = assessment(observed)
  duplicatedGrade.cases[0].criteria.push(duplicatedGrade.cases[0].criteria[0])
  assert.throws(() => evaluateReplay(suite, observed, duplicatedGrade), /duplicate_review_criterion/)
  const unquoted = assessment(observed)
  unquoted.cases[0].criteria[1].quote = 'did not occur'
  assert.throws(() => evaluateReplay(suite, observed, unquoted), /unverifiable/)
  assert.throws(() => evaluateReplay(suite, observed, { ...assessment(observed), reviewer: '' }), /reviewer/)
})

const goodEvidence = () => ({ ...structuredClone(observed), results: [{ caseId: 'negative-subtraction', status: 'complete', input: observed.results[0].input, response: 'x=63错误；减去-2等于加2，这一步正确。' }] })
const goodReview = evidence => ({ evidenceSha256: hashEvidence(evidence), reviewer: 'independent', cases: [{ caseId: 'negative-subtraction', criteria: [
  { id: 'final_verdict', passed: true, quote: 'x=63错误', reason: 'Independent solution x=8' },
  { id: 'equivalent_step', passed: true, quote: '减去-2等于加2', reason: 'Negative subtraction is valid' },
] }] })

test('only complete real model evidence with a version can pass the replay batch', () => {
  const good = goodEvidence()
  assert.equal(evaluateReplay(suite, good, goodReview(good)).batchStatus, 'passed')
  for (const mutate of [e => e.modelKind = 'controlled', e => e.environment.backendCommit = '', e => e.environment.model = '', e => e.environment.model = 'unknown', e => e.environment.instructionVersion = '', e => e.environment.instructionVersion = 'unknown']) {
    const incomplete = goodEvidence(); mutate(incomplete)
    assert.equal(evaluateReplay(suite, incomplete, goodReview(incomplete)).batchStatus, 'pending')
  }
  const empty = { ...good, results: [{ caseId: 'negative-subtraction', status: 'complete', input: observed.results[0].input, response: '' }] }
  assert.equal(evaluateReplay(suite, empty).batchStatus, 'failed')
  const failed = { ...good, results: [{ caseId: 'negative-subtraction', status: 'failed', input: observed.results[0].input, error: 'request_timeout' }] }
  assert.equal(evaluateReplay(suite, failed).batchStatus, 'failed')
  const changed = goodEvidence(); changed.results[0].response += 'changed'
  assert.throws(() => evaluateReplay(suite, changed, goodReview(good)), /stale_review/)
})

test('a reply to another problem cannot count as the fixed replay case', () => {
  assert.equal(promptFor(suite.cases[0]), observed.results[0].input)
  const mismatched = goodEvidence(); mismatched.results[0].input = 'different problem'
  assert.throws(() => evaluateReplay(suite, mismatched, goodReview(mismatched)), /replay_input_mismatch/)
})

test('fixed replay calls the provided seam in order and preserves a failed case without leaking errors', async () => {
  const fixed = { version: 'two', cases: [suite.cases[0], { ...suite.cases[0], id: 'no-process' }] }
  const calls = []
  const evidence = await replayTeachingCases(fixed, { modelKind: 'controlled', environment: {} }, async value => {
    calls.push(value)
    if (value.caseId === 'negative-subtraction') throw new Error('https://private-provider.example secret-token')
    return '请给出计算过程。'
  })
  assert.deepEqual(calls.map(value => value.caseId), ['negative-subtraction', 'no-process'])
  assert.equal(calls[0].input, promptFor(fixed.cases[0]))
  assert.deepEqual(evidence.results.map(value => value.status), ['failed', 'complete'])
  assert.equal(evidence.suiteSha256, hashEvidence(fixed))
  assert.doesNotMatch(JSON.stringify(evidence), /private-provider|secret-token/)
  assert.equal(evaluateReplay(fixed, evidence).batchStatus, 'failed')
})
