import * as assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertObjectSubset } from './support/assert-object-subset'
import { InMemoryPaperAssessmentBatchStore } from '../src/learning-core/adapters/in-memory/in-memory-paper-assessment-batch-store'
import { PaperAssessmentBatchHandler } from '../src/learning-core/implementation/paper-assessment-batch-handler'
import { PaperAssessmentBatchProgressReader } from '../src/learning-core/implementation/paper-assessment-batch-progress-reader'

const refs = {
  batch: 'paper-assessment-batch:11111111-1111-4111-8111-111111111111',
  first: 'paper-assessment-batch-item:22222222-2222-4222-8222-222222222222',
  second: 'paper-assessment-batch-item:33333333-3333-4333-8333-333333333333',
  grant: 'paper-assessment-grant:44444444-4444-4444-8444-444444444444',
}
const owner = { actorId: 'teacher:7', role: 'teacher' as const }

async function prepared() {
  const batches = new PaperAssessmentBatchHandler(new InMemoryPaperAssessmentBatchStore())
  await batches.createFromPermitRecovery(owner, {
    batchRef: refs.batch,
    businessKey: 'paper-assessment-batch:teacher:7:progress:1',
    classRef: 'class:8',
    unitRef: 'lesson:9',
    teachingScopeRef: 'course-content-binding:55555555-5555-4555-8555-555555555555',
    expiresAt: new Date('2030-01-01T00:00:00.000Z'),
    items: [
      { itemRef: refs.first, learnerRef: 'student:11', ordinal: 2 },
      { itemRef: refs.second, learnerRef: 'student:10', ordinal: 1 },
    ],
  })
  await batches.grantIssued(owner, { batchRef: refs.batch, itemRef: refs.second, expectedBatchVersion: 1, expectedItemVersion: 1, activeGrantRef: refs.grant })
  return batches
}

describe('PaperAssessmentBatchProgressReader', () => {
  it('returns all phase counts and ordinal-safe items without grant or asset details', async () => {
    const reader = new PaperAssessmentBatchProgressReader(await prepared(), () => new Date('2029-01-01T00:00:00.000Z'))
    const progress = await reader.read(owner, refs.batch)

    assertObjectSubset(progress, { batchRef: refs.batch, classRef: 'class:8', unitRef: 'lesson:9', stateVersion: 2, total: 2, expired: false })
    assert.deepStrictEqual(progress.phaseCounts, { awaiting_grant: 1, grant_issued: 1, asset_bound: 0, attempt_linked: 0, abandon_pending: 0, abandoned: 0, expiry_pending: 0, expired: 0 })
    assert.deepStrictEqual(progress.items, [
      { itemRef: refs.second, learnerRef: 'student:10', phase: 'grant_issued', attemptBound: false },
      { itemRef: refs.first, learnerRef: 'student:11', phase: 'awaiting_grant', attemptBound: false },
    ])
    assert.strictEqual((JSON.stringify(progress)).includes(refs.grant), false)
  })

  it('derives expiry only from the batch expiry and fails closed for another teacher', async () => {
    const batches = await prepared()
    const expired = new PaperAssessmentBatchProgressReader(batches, () => new Date('2031-01-01T00:00:00.000Z'))

    assert.strictEqual((await expired.read(owner, refs.batch)).expired, true)
    await assert.rejects(expired.read({ actorId: 'teacher:8', role: 'teacher' }, refs.batch), { code: 'not_found' })
  })
})
