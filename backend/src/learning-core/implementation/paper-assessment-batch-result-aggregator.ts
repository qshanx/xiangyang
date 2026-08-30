import { LearningCoreError } from '../public/v1/errors'
import type { PaperAssessmentBatchItemState } from './paper-assessment-batch-state'

export const PAPER_ASSESSMENT_BATCH_RESULT_BUCKETS = [
  'finalized',
  'unconfirmed',
  'unavailable',
  'failed',
  'abandoned',
  'expired',
  'access_revoked',
] as const

export type PaperAssessmentBatchResultBucket = typeof PAPER_ASSESSMENT_BATCH_RESULT_BUCKETS[number]
// These seven buckets describe result availability only; they do not replace #93's
// eight orchestration phases or the ticket's eventual ten-state final model.

/** Trusted fixed membership emitted by the owner-scoped #93 batch reader; it contains no result or scoring fields. */
export type PaperAssessmentBatchFixedItem = Pick<PaperAssessmentBatchItemState, 'itemRef' | 'learnerRef' | 'ordinal'>

/**
 * Availability is derived upstream from the finalized #90 confirmation outcome.
 * It deliberately carries no score, answer, question, or outcome payload.
 */
export type PaperAssessmentBatchFinalizedOutcomeAvailability = {
  itemRef: string
  learnerRef: `student:${number}`
  bucket: PaperAssessmentBatchResultBucket
}

export type PaperAssessmentBatchResultAggregate = {
  fixedItemCount: number
  buckets: Record<PaperAssessmentBatchResultBucket, number>
  resultCoverage: { numerator: number, denominator: number, ratio: number | null }
}

/**
 * Pure private #95 aggregate. It accepts only already-authorized fixed items
 * and outcome availability; it cannot read persistence or infer a zero score.
 */
export class PaperAssessmentBatchResultAggregator {
  aggregate(input: {
    fixedItems: readonly PaperAssessmentBatchFixedItem[]
    outcomes: readonly PaperAssessmentBatchFinalizedOutcomeAvailability[]
  }): PaperAssessmentBatchResultAggregate {
    const fixedByItemRef = this.fixedItems(input.fixedItems)
    const buckets = Object.fromEntries(PAPER_ASSESSMENT_BATCH_RESULT_BUCKETS.map(bucket => [bucket, 0])) as Record<PaperAssessmentBatchResultBucket, number>
    if (input.outcomes.length !== fixedByItemRef.size) this.invalid()
    const seen = new Set<string>()
    for (const outcome of input.outcomes) {
      if (!this.isBucket(outcome.bucket) || seen.has(outcome.itemRef)) this.invalid()
      const fixed = fixedByItemRef.get(outcome.itemRef)
      if (!fixed || fixed.learnerRef !== outcome.learnerRef) this.invalid()
      seen.add(outcome.itemRef)
      buckets[outcome.bucket] += 1
    }
    if (seen.size !== fixedByItemRef.size) this.invalid()
    const fixedItemCount = fixedByItemRef.size
    if (Object.values(buckets).reduce((sum, count) => sum + count, 0) !== fixedItemCount) this.invalid()
    const numerator = buckets.finalized
    return {
      fixedItemCount,
      buckets,
      resultCoverage: {
        numerator,
        denominator: fixedItemCount,
        ratio: fixedItemCount === 0 ? null : numerator / fixedItemCount,
      },
    }
  }

  private fixedItems(items: readonly PaperAssessmentBatchFixedItem[]): Map<string, PaperAssessmentBatchFixedItem> {
    const byItemRef = new Map<string, PaperAssessmentBatchFixedItem>()
    const learners = new Set<string>()
    for (const item of items) {
      if (!this.isItemRef(item.itemRef)
        || !this.isLearnerRef(item.learnerRef)
        || !Number.isSafeInteger(item.ordinal)
        || item.ordinal < 1
        || byItemRef.has(item.itemRef)
        || learners.has(item.learnerRef)) this.invalid()
      byItemRef.set(item.itemRef, item)
      learners.add(item.learnerRef)
    }
    if ([...byItemRef.values()].some(item => item.ordinal > byItemRef.size)
      || new Set([...byItemRef.values()].map(item => item.ordinal)).size !== byItemRef.size) this.invalid()
    return byItemRef
  }

  private isBucket(value: unknown): value is PaperAssessmentBatchResultBucket {
    return typeof value === 'string' && PAPER_ASSESSMENT_BATCH_RESULT_BUCKETS.includes(value as PaperAssessmentBatchResultBucket)
  }

  private isItemRef(value: unknown): value is string {
    return typeof value === 'string' && /^paper-assessment-batch-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
  }

  private isLearnerRef(value: unknown): value is `student:${number}` {
    return typeof value === 'string' && /^student:[1-9]\d*$/.test(value)
  }

  private invalid(): never {
    throw new LearningCoreError('dependency_unavailable', '试卷批次结果输入不一致')
  }
}
