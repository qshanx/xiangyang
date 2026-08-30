import assert from 'node:assert/strict'
import test from 'node:test'
import { PaperAssessmentBatchResultReader } from '../src/learning-core/implementation/paper-assessment-batch-result-reader'

const refs = {
  batch: 'paper-assessment-batch:11111111-1111-4111-8111-111111111111',
  linked: 'paper-assessment-batch-item:22222222-2222-4222-8222-222222222222',
  abandoned: 'paper-assessment-batch-item:33333333-3333-4333-8333-333333333333',
  expired: 'paper-assessment-batch-item:44444444-4444-4444-8444-444444444444',
  pending: 'paper-assessment-batch-item:55555555-5555-4555-8555-555555555555',
}
const actor = { actorId: 'teacher:7', role: 'teacher' as const }

function batch(overrides: Record<string, unknown> = {}): any {
  return {
    batchRef: refs.batch,
    privacyOwnerRef: 'teacher:7',
    classRef: 'class:8',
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

test('PaperAssessmentBatchResultReader resolves linked outcomes once and maps remaining phases without scores', async () => {
  let sourceInput: any
  const reader = new PaperAssessmentBatchResultReader(
    { read: async () => batch() } as any,
    { read: async input => {
      sourceInput = input
      return [{ itemRef: refs.linked, learnerRef: 'student:10', bucket: 'finalized' as const }]
    } },
  )

  const result = await reader.read({ actor, batchRef: refs.batch })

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

test('PaperAssessmentBatchResultReader fails closed for missing linked attempts or source identity drift', async () => {
  let calls = 0
  const missingAttempt = new PaperAssessmentBatchResultReader({ read: async () => batch({ items: [{ itemRef: refs.linked, learnerRef: 'student:10', ordinal: 1, phase: 'attempt_linked', itemVersion: 1 }] }) } as any, { read: async () => { calls += 1; return [] } })
  await assert.rejects(missingAttempt.read({ actor, batchRef: refs.batch }), (error: any) => error?.code === 'dependency_unavailable')
  assert.equal(calls, 0)
  const short = new PaperAssessmentBatchResultReader({ read: async () => batch() } as any, { read: async () => [] })
  await assert.rejects(short.read({ actor, batchRef: refs.batch }), (error: any) => error?.code === 'dependency_unavailable')
  const drift = new PaperAssessmentBatchResultReader({ read: async () => batch() } as any, { read: async () => [{ itemRef: refs.linked, learnerRef: 'student:99', bucket: 'finalized' as const }] })
  await assert.rejects(drift.read({ actor, batchRef: refs.batch }), (error: any) => error?.code === 'dependency_unavailable')
})
