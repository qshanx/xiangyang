import * as assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { WholePaperBatchSafeResultReducer } from '../src/learning-core/implementation/whole-paper-batch-safe-result-reducer'

const item = (ordinal: number) => `paper-assessment-batch-item:00000000-0000-4000-8000-${String(ordinal).padStart(12, '0')}`
const amount = (minorUnits: string) => ({ minorUnits, scale: 2 as const })

describe('WholePaperBatchSafeResultReducer', () => {
  it('combines only confirmed de-identified scores with the shared status denominator', () => {
    const result = new WholePaperBatchSafeResultReducer().reduce({
      fixedItemCount: 3,
      redactedItemCount: 1,
      readableItems: [
        { itemRef: item(2), state: 'confirmed' },
        { itemRef: item(1), state: 'review_required' },
      ],
      confirmedResults: [{ itemRef: item(2), earned: amount('17'), maximum: amount('20') }],
    })

    assert.deepStrictEqual(result, {
      fixedItemCount: 3,
      statusCounts: {
        pendingCount: 0, processingCount: 0, reviewRequiredCount: 1, gradingCount: 0,
        confirmableCount: 0, confirmedReadableCount: 1, needsActionCount: 0,
        abandonedCount: 0, expiredCount: 0, redactedItemCount: 1, unavailableStateCount: 0,
      },
      resultCoverage: {
        usableResultCount: 1,
        unavailableResultCount: 0,
        completenessCoverage: { numeratorCount: 1, denominatorCount: 1, decimal: '1.000000' },
      },
      results: [{ itemRef: item(2), score: { earned: amount('17'), maximum: amount('20'), decimal: '0.850000' } }],
    })
    assert.doesNotMatch(JSON.stringify(result), /learner|child|ocr|answer|evidence|question/i)
  })

  it('marks missing, duplicate, and malformed confirmed scores unavailable without hiding source drift', () => {
    const reducer = new WholePaperBatchSafeResultReducer()
    const base = {
      fixedItemCount: 5,
      redactedItemCount: 0,
      readableItems: [
        { itemRef: item(1), state: 'confirmed' },
        { itemRef: item(2), state: 'confirmed' },
        { itemRef: item(3), state: 'confirmed' },
        { itemRef: item(4), state: 'confirmed' },
        { itemRef: item(5), state: 'grading' },
      ],
    }
    assert.deepStrictEqual(reducer.reduce({ ...base, confirmedResults: [
      { itemRef: item(1), earned: amount('1'), maximum: amount('2') },
      { itemRef: item(2), earned: amount('1'), maximum: amount('0') },
      { itemRef: item(3), earned: amount('1'), maximum: amount('2') },
      { itemRef: item(3), earned: amount('1'), maximum: amount('2') },
    ] }).resultCoverage, {
      usableResultCount: 1,
      unavailableResultCount: 3,
      completenessCoverage: { numeratorCount: 1, denominatorCount: 4, decimal: '0.250000' },
    })
    assert.throws(() => reducer.reduce({ ...base, confirmedResults: [{ itemRef: item(5), earned: amount('1'), maximum: amount('2') }] }), new RegExp("整卷批次安全结果输入不一致"))
  })
})
