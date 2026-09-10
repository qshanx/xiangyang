import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PaperAssessmentBatchResultReader, ReviewedWholePaperBatchResultAccess } from '../src/learning-core/implementation/paper-assessment-batch-result-reader'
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
    privacyOwnerRef: 'teacher:7' as const,
    classRef: 'class:8' as const,
    assessmentKind: 'micro_3',
    unitRef: 'lesson:9',
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const,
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
    privacyOwnerRef: 'teacher:7' as const, classRef: 'class:8' as const, unitRef: 'lesson:9',
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const,
    items: [{ itemRef: refs.linked, learnerRef: 'student:10', attemptRef: 'paper-assessment:10' }],
  })
  assert.deepEqual(result, {
    batchRef: refs.batch,
    stateVersion: 5,
    aggregate: {
      fixedItemCount: 4,
      buckets: { finalized: 1, unconfirmed: 1, unavailable: 0, failed: 0, abandoned: 1, expired: 1, access_revoked: 0 },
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

test('PaperAssessmentBatchResultReader fails closed when whole-paper support is not composed', async () => {
  let completeReads = 0
  let accessReads = 0
  let outcomeReads = 0
  const wholeScope = {
    batchRef: refs.batch,
    privacyOwnerRef: 'teacher:7' as const,
    classRef: 'class:8' as const,
    assessmentKind: 'reviewed_whole_paper' as const,
    bindingRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const,
    courseRef: 'course:9' as const,
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const,
    stateVersion: 5,
  }
  const reader = new PaperAssessmentBatchResultReader(
    batchHandler(async () => { completeReads += 1; return batch() }, async () => wholeScope),
    { read: async () => { outcomeReads += 1; return [] } },
    { authorizeCurrent: async () => { accessReads += 1; return { readableLearnerRefs: [], decisionVersion: 'a'.repeat(64) } } },
  )
  await assert.rejects(reader.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'dependency_unavailable')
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
    actor, classRef: 'class:8' as const, unitRef: 'lesson:9',
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const,
    learnerRefs: ['student:10', 'student:11', 'student:12', 'student:13'], context,
  })
  assert.equal(outcomeCalls, 1)
  assert.deepEqual(result.aggregate.buckets, { finalized: 1, unconfirmed: 0, unavailable: 0, failed: 0, abandoned: 1, expired: 1, access_revoked: 1 })

  const linkedRevoked = new PaperAssessmentBatchResultReader(
    batchHandler(),
    { read: async () => { outcomeCalls += 1; return [] } },
    currentAccess(['student:11', 'student:12', 'student:13']),
  )
  const linkedRevokedResult = await linkedRevoked.read({ actor, batchRef: refs.batch, context })
  assert.equal(outcomeCalls, 1)
  assert.deepEqual(linkedRevokedResult.aggregate.buckets, { finalized: 0, unconfirmed: 1, unavailable: 0, failed: 0, abandoned: 1, expired: 1, access_revoked: 1 })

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

test('PaperAssessmentBatchResultReader returns only reviewed-whole-paper availability after an authorized stable snapshot', async () => {
  const itemRefs = [
    'paper-assessment-batch-item:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'paper-assessment-batch-item:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'paper-assessment-batch-item:cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'paper-assessment-batch-item:dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'paper-assessment-batch-item:eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    'paper-assessment-batch-item:ffffffff-ffff-4fff-8fff-ffffffffffff',
  ]
  const wholeScope = {
    batchRef: refs.batch,
    privacyOwnerRef: 'teacher:7' as const,
    classRef: 'class:8' as const,
    assessmentKind: 'reviewed_whole_paper' as const,
    bindingRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const,
    courseRef: 'course:9' as const,
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const,
    stateVersion: 6,
  }
  let captures = 0
  let tokenChecks = 0
  const reader = new PaperAssessmentBatchResultReader(
    batchHandler(async () => assert.fail('whole-paper path must not read batch members before snapshot'), async () => wholeScope),
    { read: async () => assert.fail('whole-paper path must not use micro outcome source') },
    currentAccess(),
    undefined,
    {
      authorizeCurrent: async () => ({
        readableLearnerRefs: ['student:10', 'student:11', 'student:12', 'student:13', 'student:14', 'student:99'] as const,
        decisionVersion: 'b'.repeat(64),
      }),
    },
    {
      capture: async () => {
        captures += 1
        return {
          batchRef: refs.batch,
          scopeVersion: 6,
          snapshotToken: 'a'.repeat(64),
          items: [
            { itemRef: itemRefs[0], learnerRef: 'student:10', ordinal: 1, itemVersion: 1, phase: 'attempt_linked', result: { kind: 'finalized', score: { earnedPointsCenti: 70, totalPointsCenti: 100 }, questions: [{ correct: true }] } },
            { itemRef: itemRefs[1], learnerRef: 'student:11', ordinal: 2, itemVersion: 1, phase: 'awaiting_grant', result: { kind: 'not_confirmed' } },
            { itemRef: itemRefs[2], learnerRef: 'student:12', ordinal: 3, itemVersion: 1, phase: 'attempt_linked', result: { kind: 'unavailable' } },
            { itemRef: itemRefs[3], learnerRef: 'student:13', ordinal: 4, itemVersion: 1, phase: 'abandoned', result: { kind: 'not_confirmed' } },
            { itemRef: itemRefs[4], learnerRef: 'student:14', ordinal: 5, itemVersion: 1, phase: 'expired', result: { kind: 'not_confirmed' } },
            { itemRef: itemRefs[5], learnerRef: 'student:15', ordinal: 6, itemVersion: 1, phase: 'attempt_linked', result: { kind: 'finalized', score: { earnedPointsCenti: 0, totalPointsCenti: 1 } } },
          ],
        } as any
      },
      validateSnapshotToken: async () => { tokenChecks += 1; return true },
    },
  )

  const result = await reader.read({ actor, batchRef: refs.batch, context })
  assert.equal(captures, 1)
  assert.equal(tokenChecks, 1)
  assert.deepEqual(result, {
    batchRef: refs.batch,
    stateVersion: 6,
    aggregate: {
      fixedItemCount: 6,
      buckets: { finalized: 1, unconfirmed: 1, unavailable: 1, failed: 0, abandoned: 1, expired: 1, access_revoked: 1 },
      resultCoverage: { numerator: 1, denominator: 6, ratio: 1 / 6 },
    },
  })
  assert.doesNotMatch(JSON.stringify(result), /score|correct|question|learner|attempt|receipt|evidence/i)
})

test('ReviewedWholePaperBatchResultAccess requires the current class and exact course binding before returning the current roster', async () => {
  const scope = {
    batchRef: refs.batch,
    privacyOwnerRef: 'teacher:7' as const,
    classRef: 'class:8' as const,
    assessmentKind: 'reviewed_whole_paper' as const,
    bindingRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const,
    courseRef: 'course:9' as const,
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const,
    stateVersion: 6,
  }
  const access = new ReviewedWholePaperBatchResultAccess(
    {
      listAuthorizedClasses: async () => ({ classes: [{ classRef: 'class:8' }] }),
      listAuthorizedLearners: async () => ({
        learners: [
          { learnerRef: 'student:10', assignments: [{ classRef: 'class:8' }] },
          { learnerRef: 'student:99', assignments: [{ classRef: 'class:9' }] },
        ],
      }),
    } as any,
    {
      listTeacherAssignableScopes: async () => ({
        items: [{ bindingRef: scope.bindingRef, courseRef: scope.courseRef, bindingVersion: 3 }],
      }),
    } as any,
  )
  const result = await access.authorizeCurrent({ actor, scope, context })
  assert.deepEqual(result.readableLearnerRefs, ['student:10'])
  assert.match(result.decisionVersion, /^[a-f0-9]{64}$/)
})

test('reviewed-whole-paper scope denial happens before roster or snapshot capture', async () => {
  const scope = {
    batchRef: refs.batch, privacyOwnerRef: 'teacher:7' as const, classRef: 'class:8' as const, assessmentKind: 'reviewed_whole_paper' as const,
    bindingRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const, courseRef: 'course:9' as const,
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const, stateVersion: 6,
  }
  for (const mode of ['class', 'binding'] as const) {
    let rosterCalls = 0
    let captures = 0
    const wholeAccess = new ReviewedWholePaperBatchResultAccess(
      {
        listAuthorizedClasses: async () => ({ classes: mode === 'class' ? [] : [{ classRef: 'class:8' }], auditRef: 'audit:class' }),
        listAuthorizedLearners: async () => { rosterCalls += 1; return { learners: [], auditRef: 'audit:roster' } },
      } as any,
      { listTeacherAssignableScopes: async () => ({ items: mode === 'binding' ? [] : [], nextCursor: undefined }) } as any,
    )
    const reader = new PaperAssessmentBatchResultReader(
      batchHandler(async () => assert.fail('batch members must not be read'), async () => scope),
      { read: async () => assert.fail('micro outcome must not be read') },
      currentAccess(), undefined, wholeAccess,
      { capture: async () => { captures += 1; throw new Error('must not capture') }, validateSnapshotToken: async () => true },
    )
    await assert.rejects(reader.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'access_revoked')
    assert.equal(captures, 0)
    assert.equal(rosterCalls, 0)
  }
})

test('reviewed-whole-paper reader discards changed access or snapshot tokens and retries only once', async () => {
  const scope = {
    batchRef: refs.batch, privacyOwnerRef: 'teacher:7' as const, classRef: 'class:8' as const, assessmentKind: 'reviewed_whole_paper' as const,
    bindingRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const, courseRef: 'course:9' as const,
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const, stateVersion: 6,
  }
  const snapshot = {
    batchRef: refs.batch, scopeVersion: 6, snapshotToken: 'a'.repeat(64),
    items: [
      { itemRef: 'paper-assessment-batch-item:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', learnerRef: 'student:10', ordinal: 1, itemVersion: 1, phase: 'attempt_linked', result: { kind: 'not_confirmed' } },
      { itemRef: 'paper-assessment-batch-item:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', learnerRef: 'student:11', ordinal: 2, itemVersion: 1, phase: 'awaiting_grant', result: { kind: 'not_confirmed' } },
    ],
  } as any
  let decisionCall = 0
  let captures = 0
  const reader = new PaperAssessmentBatchResultReader(
    batchHandler(async () => assert.fail('whole batch must stay in snapshot owner'), async () => scope),
    { read: async () => assert.fail('micro outcome must not be read') }, currentAccess(), undefined,
    { authorizeCurrent: async () => ({ readableLearnerRefs: ['student:10', 'student:11'] as const, decisionVersion: (decisionCall++ < 1 ? 'a' : 'b').repeat(64) }) },
    { capture: async () => { captures += 1; return snapshot }, validateSnapshotToken: async () => true },
  )
  const result = await reader.read({ actor, batchRef: refs.batch, context })
  assert.equal(captures, 2)
  assert.equal(result.aggregate.buckets.unconfirmed, 2)

  captures = 0
  const invalidToken = new PaperAssessmentBatchResultReader(
    batchHandler(async () => assert.fail('whole batch must stay in snapshot owner'), async () => scope),
    { read: async () => assert.fail('micro outcome must not be read') }, currentAccess(), undefined,
    { authorizeCurrent: async () => ({ readableLearnerRefs: ['student:10', 'student:11'] as const, decisionVersion: 'c'.repeat(64) }) },
    { capture: async () => { captures += 1; return snapshot }, validateSnapshotToken: async () => false },
  )
  await assert.rejects(invalidToken.read({ actor, batchRef: refs.batch, context }), (error: any) => error?.code === 'dependency_unavailable')
  assert.equal(captures, 2)
})

test('ReviewedWholePaperBatchResultAccess rejects an exact course binding duplicated across pages', async () => {
  const scope = {
    batchRef: refs.batch, privacyOwnerRef: 'teacher:7' as const, classRef: 'class:8' as const, assessmentKind: 'reviewed_whole_paper' as const,
    bindingRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const, courseRef: 'course:9' as const,
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666' as const, stateVersion: 6,
  }
  let page = 0
  const access = new ReviewedWholePaperBatchResultAccess(
    {
      listAuthorizedClasses: async () => ({ classes: [{ classRef: 'class:8' }], auditRef: 'audit:class' }),
      listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:roster' }),
    } as any,
    { listTeacherAssignableScopes: async () => ({ items: [{ bindingRef: scope.bindingRef, courseRef: scope.courseRef, bindingVersion: 3 }], ...(page++ === 0 ? { nextCursor: 'next' } : {}) }) } as any,
  )
  await assert.rejects(access.authorizeCurrent({ actor, scope, context }), (error: any) => error?.code === 'access_revoked')
})
