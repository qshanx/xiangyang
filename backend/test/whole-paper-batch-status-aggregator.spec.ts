import { WholePaperBatchStatusAggregator } from '../src/learning-core/implementation/whole-paper-batch-status-aggregator'

const item = (ordinal: number) => `paper-assessment-batch-item:00000000-0000-4000-8000-${String(ordinal).padStart(12, '0')}`

describe('WholePaperBatchStatusAggregator', () => {
  it('derives mutually exclusive safe status counts without child or learner data', () => {
    const result = new WholePaperBatchStatusAggregator().aggregate({
      fixedItemCount: 14,
      redactedItemCount: 1,
      readableItems: [
        { itemRef: item(1), state: 'awaiting_upload' },
        { itemRef: item(2), state: 'receiving' },
        { itemRef: item(3), state: 'recognizing' },
        { itemRef: item(4), state: 'publishing' },
        { itemRef: item(5), state: 'review_required' },
        { itemRef: item(6), state: 'grading' },
        { itemRef: item(7), state: 'ready_to_confirm' },
        { itemRef: item(8), state: 'confirmed' },
        { itemRef: item(9), state: 'recognition_failed' },
        { itemRef: item(10), state: 'needs_attention' },
        { itemRef: item(11), state: 'abandoned' },
        { itemRef: item(12), state: 'expired' },
        { itemRef: item(13), state: 'unavailable' },
      ],
    })

    expect(result).toEqual({
      fixedItemCount: 14,
      statusCounts: {
        pendingCount: 1, processingCount: 3, reviewRequiredCount: 1, gradingCount: 1,
        confirmableCount: 1, confirmedReadableCount: 1, needsActionCount: 2,
        abandonedCount: 1, expiredCount: 1, redactedItemCount: 1, unavailableStateCount: 1,
      },
    })
    expect(JSON.stringify(result)).not.toMatch(/learner|child|score|answer|ocr/u)
  })

  it('maps access loss to redacted, unknown state to unavailable, and fails closed on a non-partitioned denominator or duplicate item', () => {
    const aggregator = new WholePaperBatchStatusAggregator()
    const readableItems = [{ itemRef: item(1), state: 'confirmed' as const }]
    expect(() => aggregator.aggregate({ fixedItemCount: 2, redactedItemCount: 0, readableItems })).toThrow('整卷批次安全状态输入不一致')
    expect(() => aggregator.aggregate({ fixedItemCount: 2, redactedItemCount: 0, readableItems: [readableItems[0], readableItems[0]] })).toThrow('整卷批次安全状态输入不一致')
    const accessLost = aggregator.aggregate({
      fixedItemCount: 2,
      redactedItemCount: 0,
      readableItems: [readableItems[0], { itemRef: item(2), state: 'access_lost' }],
    })
    expect(accessLost.statusCounts).toMatchObject({ redactedItemCount: 1, unavailableStateCount: 0 })
    expect(aggregator.aggregate({ fixedItemCount: 2, redactedItemCount: 1, readableItems: [{ itemRef: item(1), state: 'unknown' }] }).statusCounts.unavailableStateCount).toBe(1)
  })
})
