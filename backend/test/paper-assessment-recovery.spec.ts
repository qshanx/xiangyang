import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryPaperAssessmentAttemptStore } from '../src/learning-core/adapters/in-memory/in-memory-paper-assessment-attempt-store'
import { PaperAssessmentRecoveryPump } from '../src/learning-core/implementation/paper-assessment-recovery-pump'
import { LearningCoreError } from '../src/learning-core/public/v1'

const context = { requestId: 'paper-recovery-request', idempotencyKey: 'paper-recovery-confirm', correlationId: 'paper-recovery-cycle', occurredAt: '2026-08-29T00:00:00.000Z' }
const claimedAt = '2026-08-29T00:00:00.000Z'
const dueAt = '2026-08-29T00:00:30.000Z'
const selection = {
  selectionRef: `question-selection:${'a'.repeat(40)}`,
  responses: [1, 2, 3].map(id => ({ candidateRef: `ocr-candidate:${id}`, questionRef: `question:${id}`, answer: 'A' })),
  knowledgePointRefs: ['knowledge-point:3'], candidateVersion: 1,
}
const outcome = {
  unitId: 'lesson:41', correlationId: context.correlationId, stateVersion: 1, state: 'checking' as const,
  assessment: { assessmentRef: 'paper-assessment:1', total: 3, correct: 3, score: 100, items: [1, 2, 3].map(id => ({ questionRef: `question:${id}`, correct: true })) },
  mastery: 'awaiting_teachback' as const, wrongQuestionRefs: [], evidenceRefs: ['learning-evidence:1'], nextAction: 'explain_reasoning' as const,
}

async function claimed(store = new InMemoryPaperAssessmentAttemptStore()) {
  const attempt = (await store.begin({
    operatorRef: 'student:8', learnerRef: 'student:8', unitRef: 'lesson:41', source: 'student_self_upload', authorizationScope: 'self',
    upload: { storageKey: `recovery-${Math.random()}.png`, fileName: '试卷.png', mimeType: 'image/png', contentHash: 'a'.repeat(64) }, idempotencyKey: `upload-${Math.random()}`, payloadHash: 'b'.repeat(64),
  })).attempt
  await store.completeOcr({ attemptRef: attempt.attemptRef, candidates: [1, 2, 3].map(id => ({ candidateRef: `ocr-candidate:${id}`, text: `题目${id}` })) })
  await store.recordReviewedSelection({ attemptRef: attempt.attemptRef, ...selection })
  await store.claimReviewedConfirmation({ attemptRef: attempt.attemptRef, expectedCandidateVersion: 1, expectedReviewedSelection: selection, idempotencyKey: context.idempotencyKey, payloadHash: 'c'.repeat(64), confirmedByRef: 'student:8', context, claimedAt })
  return { store, attemptRef: attempt.attemptRef }
}

test('pre-commit recovery without an existing receipt releases selection and writes no evidence', async () => {
  const { store, attemptRef } = await claimed()
  let reads = 0
  const pump = new PaperAssessmentRecoveryPump(store, { findReviewedConfirmation: async () => { reads += 1; return undefined } }, () => dueAt, 'worker:precommit')
  await pump.recover()
  const after = (await store.find(attemptRef))!
  assert.equal(reads, 1)
  assert.equal(after.confirmation, undefined)
  assert.ok(after.reviewedSelection)
  assert.equal(after.reviewedRecovery, undefined)
})

test('recovery only finalizes an existing receipt and persists its safe committed outcome', async () => {
  const { store, attemptRef } = await claimed()
  let renews = 0
  const renew = store.renewReviewedRecoveryLease.bind(store)
  ;(store as any).renewReviewedRecoveryLease = async (request: any) => { renews += 1; return renew(request) }
  const pump = new PaperAssessmentRecoveryPump(store, { findReviewedConfirmation: async () => ({ outcome, outcomeRef: 'learning-evidence:1' }) }, () => dueAt, 'worker:receipt')
  await pump.recover()
  const after = (await store.find(attemptRef))!
  assert.equal(after.confirmation!.state, 'confirmed')
  assert.equal(after.reviewedRecovery!.phase, 'micro_assessment_committed')
  assert.equal(after.reviewedRecovery!.microAssessment!.outcomeRef, 'learning-evidence:1')
  assert.match(after.reviewedRecovery!.microAssessment!.outcomeHash, /^[a-f0-9]{64}$/)
  assert.ok(renews >= 2)
})

test('expired worker cannot finalize or terminalize without a successor lease, and terminal confirmation cannot revive', async () => {
  const { store, attemptRef } = await claimed()
  const lease = await store.claimReviewedRecoveryLease({ attemptRef, workerRef: 'worker:old', now: dueAt, leaseUntil: '2026-08-29T00:01:00.000Z' })
  assert.ok(lease)
  await store.retryReviewedRecovery({ attemptRef, workerRef: 'worker:old', leaseUntil: '2026-08-29T00:01:00.000Z', now: '2026-08-29T00:01:00.000Z', retryAt: '2026-08-29T00:02:00.000Z', maxAttempts: 3, terminal: true })
  assert.equal((await store.find(attemptRef))!.reviewedRecovery!.phase, 'validated')
  await assert.rejects(
    () => store.finalizeReviewedRecovery({ attemptRef, idempotencyKey: context.idempotencyKey, payloadHash: 'c'.repeat(64), workerRef: 'worker:old', leaseUntil: '2026-08-29T00:01:00.000Z', now: '2026-08-29T00:01:00.000Z' }),
    { message: '试卷确认恢复租约已失效' },
  )
  await store.claimReviewedRecoveryLease({ attemptRef, workerRef: 'worker:new', now: '2026-08-29T00:01:01.000Z', leaseUntil: '2026-08-29T00:01:31.000Z' })
  await store.retryReviewedRecovery({ attemptRef, workerRef: 'worker:new', leaseUntil: '2026-08-29T00:01:31.000Z', now: '2026-08-29T00:01:02.000Z', retryAt: '2026-08-29T00:02:00.000Z', maxAttempts: 3, terminal: true })
  await assert.rejects(
    () => store.claimReviewedConfirmation({ attemptRef, expectedCandidateVersion: 1, expectedReviewedSelection: selection, idempotencyKey: context.idempotencyKey, payloadHash: 'c'.repeat(64), confirmedByRef: 'student:8', context, claimedAt: '2026-08-29T00:01:02.000Z' }),
    { message: '试卷安全确认恢复已终止，请重新选择后提交' },
  )
  await assert.rejects(
    () => store.claimReviewedConfirmation({ attemptRef, expectedCandidateVersion: 1, expectedReviewedSelection: selection, idempotencyKey: 'new-terminal-key', payloadHash: 'd'.repeat(64), confirmedByRef: 'student:8', context: { ...context, idempotencyKey: 'new-terminal-key' }, claimedAt: '2026-08-29T00:01:02.000Z' }),
    { message: '试卷安全确认恢复已终止，请重新选择后提交' },
  )
})

test('permanent receipt errors become terminal while dependency errors remain retryable', async () => {
  const permanent = await claimed()
  await new PaperAssessmentRecoveryPump(permanent.store, {
    findReviewedConfirmation: async () => { throw new LearningCoreError('forbidden', 'denied') },
  }, () => dueAt, 'worker:permanent').recover()
  assert.equal((await permanent.store.find(permanent.attemptRef))!.reviewedRecovery!.phase, 'terminal_failed')

  const transient = await claimed()
  await new PaperAssessmentRecoveryPump(transient.store, {
    findReviewedConfirmation: async () => { throw new LearningCoreError('dependency_unavailable', 'down') },
  }, () => dueAt, 'worker:transient').recover()
  const recovery = (await transient.store.find(transient.attemptRef))!.reviewedRecovery!
  assert.equal(recovery.phase, 'validated')
  assert.equal(recovery.retryAt, '2026-08-29T00:00:35.000Z')
})
