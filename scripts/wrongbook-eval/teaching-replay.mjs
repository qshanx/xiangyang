import { createHash, randomUUID } from 'node:crypto'

export const promptFor = testCase => `题目：${testCase.question}\n学生：${testCase.student}`
export const hashEvidence = evidence => createHash('sha256').update(JSON.stringify(evidence)).digest('hex')
const requireValue = (ok, reason) => { if (!ok) throw new Error(reason) }

/** Inject the approved existing service/API seam; this module never loads credentials or starts services. */
export async function replayTeachingCases(suite, { modelKind, environment }, ask) {
  requireValue(typeof ask === 'function', 'missing_replay_seam')
  const evidence = { runId: randomUUID(), createdAt: new Date().toISOString(), suiteVersion: suite.version,
    suiteSha256: hashEvidence(suite), modelKind, environment, results: [] }
  for (const testCase of suite.cases) {
    const input = promptFor(testCase)
    try {
      const response = await ask({ caseId: testCase.id, input, question: testCase.question, student: testCase.student })
      requireValue(typeof response === 'string' && response.trim(), 'empty_reply')
      evidence.results.push({ caseId: testCase.id, input, status: 'complete', response })
    } catch (error) {
      const reason = ['empty_reply', 'request_timeout', 'request_aborted'].includes(error?.message) ? error.message : 'request_failed'
      evidence.results.push({ caseId: testCase.id, input, status: 'failed', error: reason })
    }
  }
  return evidence
}

export function evaluateReplay(suite, evidence, review) {
  requireValue(evidence.suiteVersion === suite.version, 'suite_version_mismatch')
  requireValue(evidence.suiteSha256 === hashEvidence(suite), 'suite_hash_mismatch')
  requireValue(Array.isArray(evidence.results), 'missing_replay_results')
  const cases = new Map(suite.cases.map(testCase => [testCase.id, testCase]))
  requireValue(cases.size === suite.cases.length, 'duplicate_suite_case')
  requireValue(new Set(evidence.results.map(row => row.caseId)).size === evidence.results.length, 'duplicate_result')
  requireValue(evidence.results.every(row => cases.has(row.caseId)), 'unknown_result_case')
  if (review) {
    requireValue(review.reviewer?.trim(), 'missing_reviewer')
    requireValue(Array.isArray(review.cases), 'missing_review_cases')
    requireValue(new Set(review.cases.map(row => row.caseId)).size === review.cases.length, 'duplicate_review_case')
    for (const row of review.cases) {
      const testCase = cases.get(row.caseId)
      requireValue(testCase, 'unknown_review_case')
      requireValue(Array.isArray(row.criteria), 'missing_review_criteria')
      requireValue(new Set(row.criteria.map(grade => grade.id)).size === row.criteria.length, 'duplicate_review_criterion')
      requireValue(row.criteria.every(grade => testCase.criteria.some(rule => rule.id === grade.id)), 'unknown_review_criterion')
    }
  }
  if (review) requireValue(review.evidenceSha256 === hashEvidence(evidence), 'stale_review_evidence')
  const metrics = {}, hardFailures = []
  for (const result of evidence.results) {
    requireValue(['complete', 'failed'].includes(result.status), 'invalid_replay_status')
    requireValue(result.input === promptFor(cases.get(result.caseId)), 'replay_input_mismatch')
    if (result.status === 'failed' || typeof result.response !== 'string' || !result.response.trim()) {
      hardFailures.push({ caseId: result.caseId, criterionId: 'response_available', reason: result.status === 'failed' ? 'request_failed' : 'empty_reply' })
    }
  }
  const known = value => typeof value === 'string' && value.trim() && !/^(unknown|未提供|未验证)$/i.test(value.trim())
  const versionedReal = evidence.modelKind === 'real' && /^[a-f0-9]{40}$/i.test(evidence.environment?.backendCommit || '')
    && known(evidence.environment?.model) && known(evidence.environment?.instructionVersion)
  for (const testCase of suite.cases) {
    const result = evidence.results.find(row => row.caseId === testCase.id)
    const assessment = review?.cases.find(row => row.caseId === testCase.id)
    for (const rule of testCase.criteria) {
      const metric = metrics[rule.id] ||= { passed: 0, failed: 0, pending: 0 }
      const grade = assessment?.criteria.find(item => item.id === rule.id)
      if (!grade || grade.passed === null || !result || result.status !== 'complete' || typeof result.response !== 'string' || !result.response.trim()) metric.pending++
      else {
        requireValue([true, false].includes(grade.passed), 'invalid_teaching_verdict')
        requireValue(grade.reason?.trim() && grade.quote?.trim() && result.response.includes(grade.quote), 'unverifiable_teaching_evidence')
        metric[grade.passed ? 'passed' : 'failed']++
        if (!grade.passed) hardFailures.push({ caseId: testCase.id, criterionId: rule.id, reason: grade.reason, quote: grade.quote })
      }
    }
  }
  return { batchStatus: hardFailures.length ? 'failed' : !versionedReal || Object.values(metrics).some(metric => metric.pending) ? 'pending' : 'passed',
    metrics, hardFailures, teacherCalibration: 'pending' }
}
