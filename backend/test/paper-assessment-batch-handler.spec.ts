import * as assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertObjectSubset } from './support/assert-object-subset'
import { InMemoryPaperAssessmentBatchStore } from '../src/learning-core/adapters/in-memory/in-memory-paper-assessment-batch-store'
import { PaperAssessmentBatchHandler } from '../src/learning-core/implementation/paper-assessment-batch-handler'

const refs = {
  batch: 'paper-assessment-batch:11111111-1111-4111-8111-111111111111',
  first: 'paper-assessment-batch-item:22222222-2222-4222-8222-222222222222',
  second: 'paper-assessment-batch-item:33333333-3333-4333-8333-333333333333',
  grant: 'paper-assessment-grant:44444444-4444-4444-8444-444444444444',
  asset: '55555555-5555-4555-8555-555555555555',
}
const owner = { actorId: 'teacher:7', role: 'teacher' as const }

async function prepared() {
  const handler = new PaperAssessmentBatchHandler(new InMemoryPaperAssessmentBatchStore())
  await handler.createFromPermitRecovery(owner, {
    batchRef: refs.batch,
    businessKey: 'paper-assessment-batch:teacher:7:recovery:1',
    classRef: 'class:8',
    unitRef: 'lesson:9',
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666',
    items: [
      { itemRef: refs.first, learnerRef: 'student:10', ordinal: 1 },
      { itemRef: refs.second, learnerRef: 'student:11', ordinal: 2 },
    ],
  })
  return handler
}

describe('PaperAssessmentBatchHandler', () => {
  it('derives both batch owners from the teacher actor and rejects another teacher read', async () => {
    const handler = await prepared()
    const scope = await handler.readScope(owner, refs.batch)
    assert.deepStrictEqual(scope, {
      batchRef: refs.batch, privacyOwnerRef: 'teacher:7', classRef: 'class:8', assessmentKind: 'micro_3', unitRef: 'lesson:9',
      teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666', stateVersion: 1,
    })
    assert.strictEqual('items' in (scope), false)
    const batch = await handler.read(owner, refs.batch)
    assert.strictEqual(batch.operatorRef, 'teacher:7')
    assert.strictEqual(batch.privacyOwnerRef, 'teacher:7')
    await assert.rejects(handler.read({ actorId: 'teacher:8', role: 'teacher' }, refs.batch), { code: 'not_found' })
    await assert.rejects(handler.readScope({ actorId: 'teacher:8', role: 'teacher' }, refs.batch), { code: 'not_found' })
  })

  it('uses the private store CAS chain for grant, asset, and child attempt linkage', async () => {
    const handler = await prepared()
    const granted = await handler.grantIssued(owner, { batchRef: refs.batch, itemRef: refs.first, expectedBatchVersion: 1, expectedItemVersion: 1, activeGrantRef: refs.grant })
    const bound = await handler.assetBound(owner, { batchRef: refs.batch, itemRef: refs.first, expectedBatchVersion: granted.stateVersion, expectedItemVersion: 2, assetRef: refs.asset })
    const linked = await handler.attemptLinked(owner, { batchRef: refs.batch, itemRef: refs.first, expectedBatchVersion: bound.stateVersion, expectedItemVersion: 3, attemptRef: 'paper-assessment:12' })
    assertObjectSubset(linked.items[0], { phase: 'attempt_linked', activeGrantRef: refs.grant, assetRef: refs.asset, attemptRef: 'paper-assessment:12' })
  })

  it('fails closed for an invalid ref and rejects a terminal member update', async () => {
    const handler = await prepared()
    await assert.rejects(handler.read(owner, 'paper-assessment-batch:bad'), { code: 'invalid_command' })
    await assert.rejects(handler.createFromPermitRecovery(owner, {
      batchRef: 'paper-assessment-batch:bad',
      businessKey: 'paper-assessment-batch:teacher:7:recovery:bad',
      classRef: 'class:8', unitRef: 'lesson:9',
      teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666',
      items: [{ itemRef: refs.first, learnerRef: 'student:10', ordinal: 1 }, { itemRef: refs.second, learnerRef: 'student:11', ordinal: 2 }],
    }), { code: 'invalid_command' })
    const pending = await handler.abandonPending(owner, { batchRef: refs.batch, itemRef: refs.first, expectedBatchVersion: 1, expectedItemVersion: 1 })
    const terminal = await handler.abandoned(owner, { batchRef: refs.batch, itemRef: refs.first, expectedBatchVersion: pending.stateVersion, expectedItemVersion: 2 })
    await assert.rejects(handler.expiryPending(owner, { batchRef: refs.batch, itemRef: refs.first, expectedBatchVersion: terminal.stateVersion, expectedItemVersion: 3 }), { code: 'invalid_state' })
  })
})
