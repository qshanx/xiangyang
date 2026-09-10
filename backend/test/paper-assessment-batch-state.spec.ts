import * as assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertObjectSubset } from './support/assert-object-subset'
import {
  advancePaperAssessmentBatchItem,
  createPaperAssessmentBatch,
  decodePaperAssessmentBatch,
  samePaperAssessmentBatchCreation,
} from '../src/learning-core/implementation/paper-assessment-batch-state'
import type { PaperAssessmentBatchCreation } from '../src/learning-core/implementation/paper-assessment-batch-state'

const IDS = {
  batch: 'paper-assessment-batch:11111111-1111-4111-8111-111111111111',
  first: 'paper-assessment-batch-item:22222222-2222-4222-8222-222222222222',
  second: 'paper-assessment-batch-item:33333333-3333-4333-8333-333333333333',
  grant: 'paper-assessment-grant:44444444-4444-4444-8444-444444444444',
  asset: '55555555-5555-4555-8555-555555555555',
  wholePaper: 'reviewed-whole-paper:77777777-7777-4777-8777-777777777777',
}

function create(items: PaperAssessmentBatchCreation['items'] = [
  { itemRef: IDS.first, learnerRef: 'student:10', ordinal: 1 },
  { itemRef: IDS.second, learnerRef: 'student:11', ordinal: 2 },
]) {
  return createPaperAssessmentBatch({
    batchRef: IDS.batch,
    businessKey: 'paper-assessment-batch:teacher:7:recovery:1',
    operatorRef: 'teacher:7',
    privacyOwnerRef: 'teacher:7',
    classRef: 'class:8',
    unitRef: 'lesson:9',
    teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666',
    items,
  })
}

describe('PaperAssessmentBatch private state', () => {
  it('creates only awaiting-grant, version-one items without a batch asset', () => {
    const batch = create()
    assert.strictEqual('assetRef' in (batch), false)
    assert.strictEqual(batch.stateVersion, 1)
    assertObjectSubset(batch.items, [
      { itemRef: IDS.first, phase: 'awaiting_grant', itemVersion: 1 },
      { itemRef: IDS.second, phase: 'awaiting_grant', itemVersion: 1 },
    ])
  })

  it('fails closed for one or sixty-one members', () => {
    assert.throws(() => create([{ itemRef: IDS.first, learnerRef: 'student:10', ordinal: 1 }]), new RegExp("paper_assessment_batch_state_invalid"))
    const sixtyOne = Array.from({ length: 61 }, (_, index) => ({
      itemRef: `paper-assessment-batch-item:00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      learnerRef: `student:${index + 1}` as const,
      ordinal: index + 1,
    }))
    assert.throws(() => create(sixtyOne), new RegExp("paper_assessment_batch_state_invalid"))
  })

  it('fails closed when stored members duplicate a learner or attempt', () => {
    const batch = create()
    assert.throws(() => decodePaperAssessmentBatch({
      ...batch,
      items: [
        { ...batch.items[0], phase: 'attempt_linked', activeGrantRef: IDS.grant, assetRef: IDS.asset, attemptRef: 'paper-assessment:1' },
        { ...batch.items[1], learnerRef: 'student:10', phase: 'attempt_linked', activeGrantRef: IDS.grant, assetRef: IDS.asset, attemptRef: 'paper-assessment:1' },
      ],
    }), new RegExp("paper_assessment_batch_state_invalid"))
  })

  it('fails closed when a grant or asset is reused by another learner item', () => {
    const batch = create()
    assert.throws(() => decodePaperAssessmentBatch({
      ...batch,
      items: [
        { ...batch.items[0], phase: 'asset_bound', activeGrantRef: IDS.grant, assetRef: IDS.asset },
        { ...batch.items[1], phase: 'asset_bound', activeGrantRef: IDS.grant, assetRef: IDS.asset },
      ],
    }), new RegExp("paper_assessment_batch_state_invalid"))
  })

  it('treats a reordered retry as the same immutable batch creation', () => {
    const batch = create()
    assert.strictEqual(samePaperAssessmentBatchCreation(batch, { ...batch, items: [...batch.items].reverse() }), true)
  })

  it('requires grant, asset, and attempt in order under both CAS versions', () => {
    const granted = advancePaperAssessmentBatchItem(create(), IDS.first, {
      expectedBatchVersion: 1,
      expectedItemVersion: 1,
      phase: 'grant_issued',
      activeGrantRef: IDS.grant,
    })
    const bound = advancePaperAssessmentBatchItem(granted, IDS.first, {
      expectedBatchVersion: 2,
      expectedItemVersion: 2,
      phase: 'asset_bound',
      assetRef: IDS.asset,
    })
    const linked = advancePaperAssessmentBatchItem(bound, IDS.first, {
      expectedBatchVersion: 3,
      expectedItemVersion: 3,
      phase: 'attempt_linked',
      attemptRef: 'paper-assessment:12',
    })
    assertObjectSubset(linked, { stateVersion: 4 })
    assertObjectSubset(linked.items[0], { phase: 'attempt_linked', itemVersion: 4, activeGrantRef: IDS.grant, assetRef: IDS.asset, attemptRef: 'paper-assessment:12' })

    const abandoning = advancePaperAssessmentBatchItem(linked, IDS.first, { expectedBatchVersion: 4, expectedItemVersion: 4, phase: 'abandon_pending' })
    const terminal = advancePaperAssessmentBatchItem(abandoning, IDS.first, { expectedBatchVersion: 5, expectedItemVersion: 5, phase: 'abandoned' })
    assert.throws(() => advancePaperAssessmentBatchItem(terminal, IDS.first, { expectedBatchVersion: 6, expectedItemVersion: 6, phase: 'expiry_pending' }), new RegExp("paper_assessment_batch_terminal"))
  })

  it('seals reviewed whole-paper batches to binding and course, with no micro attempt child', () => {
    const whole = createPaperAssessmentBatch({
      batchRef: IDS.batch,
      businessKey: 'paper-assessment-batch:teacher:7:whole:1',
      operatorRef: 'teacher:7',
      privacyOwnerRef: 'teacher:7',
      classRef: 'class:8',
      assessmentKind: 'reviewed_whole_paper',
      bindingRef: 'course-content-binding:66666666-6666-4666-8666-666666666666',
      courseRef: 'course:9',
      teachingScopeRef: 'course-content-binding:66666666-6666-4666-8666-666666666666',
      items: [
        { itemRef: IDS.first, learnerRef: 'student:10', ordinal: 1 },
        { itemRef: IDS.second, learnerRef: 'student:11', ordinal: 2 },
      ],
    })
    const granted = advancePaperAssessmentBatchItem(whole, IDS.first, {
      expectedBatchVersion: 1, expectedItemVersion: 1, phase: 'grant_issued', activeGrantRef: IDS.grant,
      grantLeaseExpiresAt: new Date('2029-01-01T00:30:00.000Z'),
    })
    const bound = advancePaperAssessmentBatchItem(granted, IDS.first, {
      expectedBatchVersion: 2, expectedItemVersion: 2, phase: 'asset_bound', assetRef: IDS.asset,
    })
    const linked = advancePaperAssessmentBatchItem(bound, IDS.first, {
      expectedBatchVersion: 3, expectedItemVersion: 3, phase: 'attempt_linked', wholePaperChildRef: IDS.wholePaper,
    })
    assertObjectSubset(linked.items[0], { wholePaperChildRef: IDS.wholePaper })
    assert.throws(() => decodePaperAssessmentBatch({
      ...linked,
      items: [{ ...linked.items[0], attemptRef: 'paper-assessment:12' }, linked.items[1]],
    }), new RegExp("paper_assessment_batch_state_invalid"))
    assert.throws(() => decodePaperAssessmentBatch({
      ...whole,
      items: [{ ...whole.items[0], assessmentKind: 'micro_3' }, whole.items[1]],
    }), new RegExp("paper_assessment_batch_state_invalid"))
    assert.throws(() => decodePaperAssessmentBatch({ ...whole, bindingRef: 'course-content-binding:88888888-8888-4888-8888-888888888888' }), new RegExp("paper_assessment_batch_state_invalid"))
  })
})
