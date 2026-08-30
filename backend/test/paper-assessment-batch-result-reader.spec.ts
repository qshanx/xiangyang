import assert from 'node:assert/strict'
import test from 'node:test'
import { PaperAssessmentBatchResultReader } from '../src/learning-core/implementation/paper-assessment-batch-result-reader'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

const refs = {
  batch: 'paper-assessment-batch:11111111-1111-4111-8111-111111111111',
  linked: 'paper-assessment-batch-item:22222222-2222-4222-8222-222222222222',
  abandoned: 'paper-assessment-batch-item:33333333-3333-4333-8333-333333333333',
  expired: 'paper-assessment-batch-item:44444444-4444-4444-8444-444444444444',
  pending: 'paper-assessment-batch-item:55555555-5555-4555-8555-555555555555',
}
const actor = { actorId: 'teacher:7', role: 'teacher' as const }
const context = { requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' }

function batch(overrides: Record<string, unknown> = {}): any {
  return {
    batchRef: refs.batch,
    privacyOwnerRef: 'teacher:7',
    classRef: 'class:8',
    assessmentKind: 'micro_3',
    unitRef: 'lesson:9',
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666',
    stateVersion: 5,
    items: [
      { itemRef: refs.expired, learnerRef: 'student:12', ordinal: 3, phase: 'expired', itemVersion: 2 },
      { itemRef: refs.linked, learnerRef: 'student:10', ordinal: 1, phase: 'attempt_linked', itemVersion: 4, attemptRef: 'paper-assessment:10' },
      { itemRef: refs.pending, learnerRef: 'student:13', ordinal: 4, phase: 'asset_bound', itemVersion: 3, activeGrantRef: 'paper-assessment-grant:77777777-7777-4777-8777-777777777777', assetRef: '88888888-8888-4888-8888-888888888888' },
      { itemRef: refs.abandoned, learnerRef: 'student:11', ordinal: 2, phase: 'abandoned', itemVersion: 3 },
    ],
    ...overrides,
  }
}

function batchScope(overrides: Record<string, unknown> = {}) {
  const current = batch(overrides)
  return {
    batchRef: current.batchRef,
    privacyOwnerRef: current.privacyOwnerRef,
    classRef: current.classRef,
    assessmentKind: current.assessmentKind,
    unitRef: current.unitRef,
    teachingScopeRef: current.teachingScopeRef,
    stateVersion: current.stateVersion,
  }
}

function batchHandler(read: () => Promise<any> = async () => batch(), readScope: () => Promise<any> = async () => batchScope()) {
  return { readScope, read }
}

function currentAccess(readableLearnerRefs: readonly `student:${number}`[] = ['student:10', 'student:11', 'student:12', 'student:13']) {
  return {
    authorizeCurrent: async (input: any) => ({
      readableLearnerRefs: input.learnerRefs.length === 0 ? [] : readableLearnerRefs,
      decisionVersion: 'a'.repeat(64),
    }),
  }
}

function scopeAwareDecisions(decisions: any[]) {
  return async (input: any) => {
    if (input.learnerRefs.length === 0) return { readableLearnerRefs: [], decisionVersion: 's'.repeat(64) }
    const decision = decisions.shift()
    assert.ok(decision)
    return decision
  }
}

test('PaperAssessmentBatchResultReader resolves linked outcomes once and maps remaining phases without scores', async () => {
  let sourceInput: any
  const reader = new PaperAssessmentBatchResultReader(
    batchHandler(),
    { read: async input => {
      sourceInput = input
      return [{ itemRef: refs.linked, learnerRef: 'student:10', bucket: 'finalized' as const }]
    } },
    currentAccess(),
  )

  const result = await reader.read({ actor, batchRef: refs.batch, context })

  assert.deepEqual(sourceInput, {
    privacyOwnerRef: 'teacher:7', classRef: 'class:8', unitRef: 'lesson:9',
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666',
    items: [{ itemRef: refs.linked, learnerRef: 'student:10', attemptRef: 'paper-assessment:10' }],
  })
  assert.deepEqual(result, {
    batchRef: refs.batch,
    stateVersion: 5,
    aggregate: {
      fixedItemCount: 4,
      buckets: { finalized: 1, unconfirmed: 1, failed: 0, abandoned: 1, expired: 1, access_revoked: 0 },
      resultCoverage: { numerator: 1, denominator: 4, ratio: 0.25 },
    },
  })
  assert.doesNotMatch(JSON.stringify(result), /score|correct|answer|attemptRef/u)
})

test('PaperAssessmentBatchResultReader proves the minimal scope before reading batch members', async () => {
  let completeReads = 0
  const reader = new PaperAssessmentBatchResultReader(
    batchHandler(async () => { completeReads += 1; return batch() }),
    { read: async () => assert.fail('outcomes must not be read') },
    { authorizeCurrent: async (input: any) => {
      assert.deepEqual(input.learnerRefs, [])
      throw new LearningCoreError('access_revoked', '教师批次结果授权已撤销')
    } },
  )
  await assert.rejects(reader.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'access_revoked')
  assert.equal(completeReads, 0)
})

test('PaperAssessmentBatchResultReader rejects a whole-paper kind before access, batch, or outcome reads', async () => {
  let completeReads = 0
  let accessReads = 0
  let outcomeReads = 0
  const wholeScope = {
    batchRef: refs.batch,
    privacyOwnerRef: 'teacher:7',
    classRef: 'class:8',
    assessmentKind: 'reviewed_whole_paper' as const,
    bindingRef: 'course-content-binding:66666666-6666-4666-8666-666666666666',
    courseRef: 'course:9',
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666',
    stateVersion: 5,
  }
  const reader = new PaperAssessmentBatchResultReader(
    batchHandler(async () => { completeReads += 1; return batch() }, async () => wholeScope),
    { read: async () => { outcomeReads += 1; return [] } },
    { authorizeCurrent: async () => { accessReads += 1; return { readableLearnerRefs: [], decisionVersion: 'a'.repeat(64) } } },
  )
  await assert.rejects(reader.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'unsupported_assessment_kind')
  assert.equal(completeReads, 0)
  assert.equal(accessReads, 0)
  assert.equal(outcomeReads, 0)
})

test('PaperAssessmentBatchResultReader discards a complete batch whose state fence changed after the scope gate', async () => {
  let outcomeReads = 0
  const reader = new PaperAssessmentBatchResultReader(
    batchHandler(async () => batch({ stateVersion: 6 })),
    { read: async () => { outcomeReads += 1; return [] } },
    currentAccess(),
  )
  await assert.rejects(reader.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'dependency_unavailable')
  assert.equal(outcomeReads, 0)
})

test('PaperAssessmentBatchResultReader fails closed for missing linked attempts or source identity drift', async () => {
  let calls = 0
  const missingAttempt = new PaperAssessmentBatchResultReader(batchHandler(async () => batch({ items: [{ itemRef: refs.linked, learnerRef: 'student:10', ordinal: 1, phase: 'attempt_linked', itemVersion: 1 }] })), { read: async () => { calls += 1; return [] } }, currentAccess())
  await assert.rejects(missingAttempt.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'dependency_unavailable')
  assert.equal(calls, 0)
  const short = new PaperAssessmentBatchResultReader(batchHandler(), { read: async () => [] }, currentAccess())
  await assert.rejects(short.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'dependency_unavailable')
  const drift = new PaperAssessmentBatchResultReader(batchHandler(), { read: async () => [{ itemRef: refs.linked, learnerRef: 'student:99', bucket: 'finalized' as const }] }, currentAccess())
  await assert.rejects(drift.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'dependency_unavailable')
})

test('PaperAssessmentBatchResultReader maps unreadable members to access_revoked and excludes their linked outcomes', async () => {
  let outcomeCalls = 0
  let accessInput: any
  const reader = new PaperAssessmentBatchResultReader(
    batchHandler(),
    { read: async () => { outcomeCalls += 1; return [{ itemRef: refs.linked, learnerRef: 'student:10', bucket: 'finalized' as const }] } },
    { authorizeCurrent: async input => {
      accessInput = input
      if (input.learnerRefs.length === 0) return { readableLearnerRefs: [], decisionVersion: 's'.repeat(64) }
      return { readableLearnerRefs: ['student:10', 'student:11', 'student:12'], decisionVersion: 'b'.repeat(64) }
    } },
  )

  const result = await reader.read({ actor, batchRef: refs.batch, context })
  assert.deepEqual(accessInput, {
    actor, classRef: 'class:8', unitRef: 'lesson:9',
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666',
    learnerRefs: ['student:10', 'student:11', 'student:12', 'student:13'], context,
  })
  assert.equal(outcomeCalls, 1)
  assert.deepEqual(result.aggregate.buckets, { finalized: 1, unconfirmed: 0, failed: 0, abandoned: 1, expired: 1, access_revoked: 1 })

  const linkedRevoked = new PaperAssessmentBatchResultReader(
    batchHandler(),
    { read: async () => { outcomeCalls += 1; return [] } },
    currentAccess(['student:11', 'student:12', 'student:13']),
  )
  const linkedRevokedResult = await linkedRevoked.read({ actor, batchRef: refs.batch, context })
  assert.equal(outcomeCalls, 1)
  assert.deepEqual(linkedRevokedResult.aggregate.buckets, { finalized: 0, unconfirmed: 1, failed: 0, abandoned: 1, expired: 1, access_revoked: 1 })

  const wholeBatchRevoked = new PaperAssessmentBatchResultReader(
    batchHandler(),
    { read: async () => { outcomeCalls += 1; return [] } },
    { authorizeCurrent: async () => { throw new LearningCoreError('access_revoked', '教师批次结果授权已撤销') } },
  )
  await assert.rejects(wholeBatchRevoked.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'access_revoked')
  assert.equal(outcomeCalls, 1)
})

test('PaperAssessmentBatchResultReader discards an unstable authorization cut and retries from the batch read', async () => {
  const decisions = [
    { readableLearnerRefs: ['student:10', 'student:11', 'student:12', 'student:13'] as const, decisionVersion: 'a'.repeat(64) },
    { readableLearnerRefs: ['student:10', 'student:11', 'student:12', 'student:13'] as const, decisionVersion: 'b'.repeat(64) },
    { readableLearnerRefs: ['student:10', 'student:11', 'student:12', 'student:13'] as const, decisionVersion: 'c'.repeat(64) },
    { readableLearnerRefs: ['student:10', 'student:11', 'student:12', 'student:13'] as const, decisionVersion: 'c'.repeat(64) },
  ]
  let batchReads = 0
  let outcomeReads = 0
  const accessInputs: any[] = []
  const reader = new PaperAssessmentBatchResultReader(
    batchHandler(async () => { batchReads += 1; return batch() }),
    { read: async () => { outcomeReads += 1; return [{ itemRef: refs.linked, learnerRef: 'student:10', bucket: 'finalized' as const }] } },
    { authorizeCurrent: async input => {
      accessInputs.push(input)
      return scopeAwareDecisions(decisions)(input)
    } },
  )

  const result = await reader.read({ actor, batchRef: refs.batch, context })
  assert.equal(result.aggregate.buckets.finalized, 1)
  assert.equal(batchReads, 2)
  assert.equal(outcomeReads, 2)
  assert.deepEqual(accessInputs[0].learnerRefs, [])
  assert.deepEqual(accessInputs[1], accessInputs[2])
  assert.deepEqual(accessInputs[3].learnerRefs, [])
  assert.deepEqual(accessInputs[4], accessInputs[5])
})

test('PaperAssessmentBatchResultReader treats a readable learner set change as unstable even when the token is unchanged', async () => {
  const decisions = [
    { readableLearnerRefs: ['student:10', 'student:11', 'student:12', 'student:13'] as const, decisionVersion: 'd'.repeat(64) },
    { readableLearnerRefs: ['student:11', 'student:12', 'student:13'] as const, decisionVersion: 'd'.repeat(64) },
    { readableLearnerRefs: ['student:11', 'student:12', 'student:13'] as const, decisionVersion: 'e'.repeat(64) },
    { readableLearnerRefs: ['student:11', 'student:12', 'student:13'] as const, decisionVersion: 'e'.repeat(64) },
  ]
  let batchReads = 0
  let outcomeReads = 0
  const reader = new PaperAssessmentBatchResultReader(
    batchHandler(async () => { batchReads += 1; return batch() }),
    { read: async () => { outcomeReads += 1; return [{ itemRef: refs.linked, learnerRef: 'student:10', bucket: 'finalized' as const }] } },
    { authorizeCurrent: scopeAwareDecisions(decisions) },
  )

  const result = await reader.read({ actor, batchRef: refs.batch, context })
  assert.equal(batchReads, 2)
  assert.equal(outcomeReads, 1)
  assert.equal(result.aggregate.buckets.access_revoked, 1)
})

test('PaperAssessmentBatchResultReader fails closed after two unstable revalidations and discards a newly revoked result', async () => {
  let outcomeReads = 0
  const unstable = new PaperAssessmentBatchResultReader(
    batchHandler(),
    { read: async () => { outcomeReads += 1; return [{ itemRef: refs.linked, learnerRef: 'student:10', bucket: 'finalized' as const }] } },
    (() => {
      let call = 0
      return { authorizeCurrent: async (input: any) => input.learnerRefs.length === 0
        ? { readableLearnerRefs: [], decisionVersion: 's'.repeat(64) }
        : { readableLearnerRefs: ['student:10', 'student:11', 'student:12', 'student:13'] as const, decisionVersion: `${++call}`.padStart(64, 'a') } }
    })(),
  )
  await assert.rejects(unstable.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'dependency_unavailable')
  assert.equal(outcomeReads, 2)

  const revokedAfterOutcome = new PaperAssessmentBatchResultReader(
    batchHandler(),
    { read: async () => { outcomeReads += 1; return [{ itemRef: refs.linked, learnerRef: 'student:10', bucket: 'finalized' as const }] } },
    (() => {
      let call = 0
      return { authorizeCurrent: async (input: any) => {
        if (input.learnerRefs.length === 0) return { readableLearnerRefs: [], decisionVersion: 's'.repeat(64) }
        call += 1
        if (call === 2) throw new LearningCoreError('access_revoked', '教师批次结果授权已撤销')
        return { readableLearnerRefs: ['student:10', 'student:11', 'student:12', 'student:13'] as const, decisionVersion: 'd'.repeat(64) }
      } }
    })(),
  )
  await assert.rejects(revokedAfterOutcome.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'access_revoked')
  assert.equal(outcomeReads, 3)
})
