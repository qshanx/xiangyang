import * as assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PaperAssessmentBatchResultAggregator } from '../src/learning-core/implementation/paper-assessment-batch-result-aggregator'

const fixedItems = [
  { itemRef: 'paper-assessment-batch-item:11111111-1111-4111-8111-111111111111', learnerRef: 'student:10' as const, ordinal: 1 },
  { itemRef: 'paper-assessment-batch-item:22222222-2222-4222-8222-222222222222', learnerRef: 'student:11' as const, ordinal: 2 },
  { itemRef: 'paper-assessment-batch-item:33333333-3333-4333-8333-333333333333', learnerRef: 'student:12' as const, ordinal: 3 },
  { itemRef: 'paper-assessment-batch-item:44444444-4444-4444-8444-444444444444', learnerRef: 'student:13' as const, ordinal: 4 },
  { itemRef: 'paper-assessment-batch-item:55555555-5555-4555-8555-555555555555', learnerRef: 'student:14' as const, ordinal: 5 },
  { itemRef: 'paper-assessment-batch-item:66666666-6666-4666-8666-666666666666', learnerRef: 'student:15' as const, ordinal: 6 },
] as const
const buckets = ['finalized', 'unconfirmed', 'unavailable', 'failed', 'abandoned', 'expired'] as const

describe('PaperAssessmentBatchResultAggregator', () => {
  it('uses mutually exclusive availability buckets for coverage without treating unavailable outcomes as wrong answers', () => {
    const aggregate = new PaperAssessmentBatchResultAggregator().aggregate({
      fixedItems,
      outcomes: fixedItems.map((item, index) => ({ itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: buckets[index]! })),
    })

    assert.deepStrictEqual(aggregate, {
      fixedItemCount: 6,
      buckets: { finalized: 1, unconfirmed: 1, unavailable: 1, failed: 1, abandoned: 1, expired: 1, access_revoked: 0 },
      resultCoverage: { numerator: 1, denominator: 6, ratio: 1 / 6 },
    })
    assert.doesNotMatch(JSON.stringify(aggregate), /score|correct|answer/u)
  })

  it('uses null coverage for an empty fixed set and fails closed on drift, duplicates, and unknown buckets', async () => {
    const aggregator = new PaperAssessmentBatchResultAggregator()
    assert.deepStrictEqual(aggregator.aggregate({ fixedItems: [], outcomes: [] }).resultCoverage, { numerator: 0, denominator: 0, ratio: null })
    const finalized = { itemRef: fixedItems[0].itemRef, learnerRef: fixedItems[0].learnerRef, bucket: 'finalized' as const }
    await assert.rejects(Promise.resolve().then(() => aggregator.aggregate({ fixedItems, outcomes: [finalized, finalized] })), { code: 'dependency_unavailable' })
    await assert.rejects(Promise.resolve().then(() => aggregator.aggregate({ fixedItems, outcomes: fixedItems.map(item => ({ itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: 'unknown' as any })) })), { code: 'dependency_unavailable' })
  })
})
