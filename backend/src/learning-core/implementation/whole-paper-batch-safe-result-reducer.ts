import { LearningCoreError } from '../public/v1/errors'
import { WholePaperBatchStatusAggregator, type WholePaperBatchSafeStatusCounts } from './whole-paper-batch-status-aggregator'
import { WholePaperResultAmountPolicy, type HundredthPointAmount, type CountCoverageRatio, type LearnerScoreRatio } from './whole-paper-result-amount'

export type SafeConfirmedWholePaperResult = {
  itemRef: string
  earned: HundredthPointAmount
  maximum: HundredthPointAmount
}

export type WholePaperBatchSafeResultAggregate = {
  fixedItemCount: number
  statusCounts: WholePaperBatchSafeStatusCounts
  resultCoverage: {
    usableResultCount: number
    unavailableResultCount: number
    completenessCoverage: CountCoverageRatio
  }
  results: Array<{ itemRef: string; score: LearnerScoreRatio }>
}

/**
 * Private #112 reduction over already-authorized, de-identified item state
 * and confirmed score DTOs. It neither reads nor accepts learner/child/OCR/
 * Evidence/QuestionSupply data.
 */
export class WholePaperBatchSafeResultReducer {
  constructor(
    private readonly statuses = new WholePaperBatchStatusAggregator(),
    private readonly amounts = new WholePaperResultAmountPolicy(),
  ) {}

  reduce(input: {
    fixedItemCount: number
    redactedItemCount: number
    readableItems: readonly { itemRef: string; state?: unknown }[]
    confirmedResults: readonly SafeConfirmedWholePaperResult[]
  }): WholePaperBatchSafeResultAggregate {
    const status = this.statuses.aggregate(input)
    if (!Array.isArray(input.confirmedResults)) this.invalid()
    const confirmed = new Set(input.readableItems.filter(item => item.state === 'confirmed').map(item => item.itemRef))
    const byItemRef = new Map<string, SafeConfirmedWholePaperResult[]>()
    for (const result of input.confirmedResults) {
      if (!confirmed.has(result.itemRef)) this.invalid()
      const values = byItemRef.get(result.itemRef) ?? []
      values.push(result)
      byItemRef.set(result.itemRef, values)
    }
    const results: Array<{ itemRef: string; score: LearnerScoreRatio }> = []
    for (const itemRef of confirmed) {
      const values = byItemRef.get(itemRef)
      if (!values || values.length !== 1) continue
      try {
        results.push({ itemRef, score: this.amounts.score(values[0]!.earned, values[0]!.maximum) })
      } catch (error) {
        if (!(error instanceof LearningCoreError)) throw error
      }
    }
    results.sort((left, right) => left.itemRef < right.itemRef ? -1 : left.itemRef > right.itemRef ? 1 : 0)
    const usableResultCount = results.length
    const unavailableResultCount = confirmed.size - usableResultCount
    return {
      fixedItemCount: status.fixedItemCount,
      statusCounts: status.statusCounts,
      resultCoverage: {
        usableResultCount,
        unavailableResultCount,
        completenessCoverage: this.amounts.coverage(usableResultCount, confirmed.size),
      },
      results,
    }
  }

  private invalid(): never {
    throw new LearningCoreError('dependency_unavailable', '整卷批次安全结果输入不一致')
  }
}
