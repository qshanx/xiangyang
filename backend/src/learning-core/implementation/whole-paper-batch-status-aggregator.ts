import { LearningCoreError } from '../public/v1/errors'

export type WholePaperBatchSafeStatusCounts = {
  pendingCount: number
  processingCount: number
  reviewRequiredCount: number
  gradingCount: number
  confirmableCount: number
  confirmedReadableCount: number
  needsActionCount: number
  abandonedCount: number
  expiredCount: number
  redactedItemCount: number
  unavailableStateCount: number
}

export type WholePaperBatchStatusAggregate = {
  fixedItemCount: number
  statusCounts: WholePaperBatchSafeStatusCounts
}

/**
 * Private #112 denominator foundation. Its input is already authorization
 * sliced by the batch owner: it never accepts a learner, child ref, result,
 * OCR payload, or a persistence row.
 */
export class WholePaperBatchStatusAggregator {
  aggregate(input: {
    fixedItemCount: number
    redactedItemCount: number
    readableItems: readonly { itemRef: string, state?: unknown }[]
  }): WholePaperBatchStatusAggregate {
    if (!this.isCount(input.fixedItemCount, 2, 60)
      || !this.isCount(input.redactedItemCount, 0, input.fixedItemCount)
      || !Array.isArray(input.readableItems)
      || input.readableItems.length + input.redactedItemCount !== input.fixedItemCount) this.invalid()

    const statusCounts: WholePaperBatchSafeStatusCounts = {
      pendingCount: 0,
      processingCount: 0,
      reviewRequiredCount: 0,
      gradingCount: 0,
      confirmableCount: 0,
      confirmedReadableCount: 0,
      needsActionCount: 0,
      abandonedCount: 0,
      expiredCount: 0,
      redactedItemCount: input.redactedItemCount,
      unavailableStateCount: 0,
    }
    const seen = new Set<string>()
    for (const item of input.readableItems) {
      if (!this.isItemRef(item.itemRef) || seen.has(item.itemRef)) this.invalid()
      seen.add(item.itemRef)
      this.increment(statusCounts, item.state)
    }
    if (Object.values(statusCounts).reduce((total, count) => total + count, 0) !== input.fixedItemCount) this.invalid()
    return { fixedItemCount: input.fixedItemCount, statusCounts }
  }

  private increment(counts: WholePaperBatchSafeStatusCounts, state: unknown) {
    if (state === 'awaiting_upload') counts.pendingCount += 1
    else if (state === 'receiving' || state === 'recognizing' || state === 'publishing') counts.processingCount += 1
    else if (state === 'review_required') counts.reviewRequiredCount += 1
    else if (state === 'grading') counts.gradingCount += 1
    else if (state === 'ready_to_confirm') counts.confirmableCount += 1
    else if (state === 'confirmed') counts.confirmedReadableCount += 1
    else if (state === 'recognition_failed' || state === 'needs_attention') counts.needsActionCount += 1
    else if (state === 'abandoned') counts.abandonedCount += 1
    else if (state === 'expired') counts.expiredCount += 1
    else if (state === 'access_lost') counts.redactedItemCount += 1
    else counts.unavailableStateCount += 1
  }

  private isItemRef(value: unknown): value is string {
    return typeof value === 'string' && /^paper-assessment-batch-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
  }

  private isCount(value: unknown, minimum: number, maximum: number): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum
  }

  private invalid(): never {
    throw new LearningCoreError('dependency_unavailable', '整卷批次安全状态输入不一致')
  }
}
