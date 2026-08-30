import { LearningCoreError } from '../public/v1/errors'
import { PaperAssessmentBatchHandler } from './paper-assessment-batch-handler'
import {
  PaperAssessmentBatchResultAggregator,
  type PaperAssessmentBatchFinalizedOutcomeAvailability,
  type PaperAssessmentBatchResultAggregate,
} from './paper-assessment-batch-result-aggregator'
import type { PaperAssessmentBatchItemState } from './paper-assessment-batch-state'

type TeacherActor = { actorId: string, role: 'teacher' }
type FinalizedOutcomeSource = {
  read(input: {
    privacyOwnerRef: `teacher:${number}`
    classRef: `class:${number}`
    unitRef: `lesson:${number}`
    teachingScopeRef: `course-content-binding:${string}`
    items: readonly { itemRef: string, learnerRef: `student:${number}`, attemptRef: string }[]
  }): Promise<PaperAssessmentBatchFinalizedOutcomeAvailability[]>
}

export type PaperAssessmentBatchResult = {
  batchRef: string
  stateVersion: number
  aggregate: PaperAssessmentBatchResultAggregate
}

/** Private #95 composition. LearningAccess is intentionally rechecked by the next slice, not here. */
export class PaperAssessmentBatchResultReader {
  constructor(
    private readonly batches: PaperAssessmentBatchHandler,
    private readonly outcomes: FinalizedOutcomeSource,
    private readonly aggregator = new PaperAssessmentBatchResultAggregator(),
  ) {}

  async read(input: { actor: TeacherActor, batchRef: string }): Promise<PaperAssessmentBatchResult> {
    const batch = await this.batches.read(input.actor, input.batchRef)
    const items = [...batch.items].sort((left, right) => left.ordinal - right.ordinal)
    const linked = items.filter(item => item.phase === 'attempt_linked')
    if (linked.some(item => !item.attemptRef)) this.invalid()
    const resolved = linked.length === 0
      ? []
      : await this.outcomes.read({
        privacyOwnerRef: batch.privacyOwnerRef,
        classRef: batch.classRef,
        unitRef: batch.unitRef,
        teachingScopeRef: batch.teachingScopeRef,
        items: linked.map(item => ({ itemRef: item.itemRef, learnerRef: item.learnerRef, attemptRef: item.attemptRef! })),
      })
    const linkedOutcomes = this.linkedOutcomes(linked, resolved)
    const outcomes = items.map(item => {
      if (item.phase === 'attempt_linked') return linkedOutcomes.get(item.itemRef)!
      if (item.phase === 'abandoned') return { itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: 'abandoned' as const }
      if (item.phase === 'expired') return { itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: 'expired' as const }
      return { itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: 'unconfirmed' as const }
    })
    return {
      batchRef: batch.batchRef,
      stateVersion: batch.stateVersion,
      aggregate: this.aggregator.aggregate({
        fixedItems: items.map(item => ({ itemRef: item.itemRef, learnerRef: item.learnerRef, ordinal: item.ordinal })),
        outcomes,
      }),
    }
  }

  private linkedOutcomes(
    linked: PaperAssessmentBatchItemState[],
    resolved: PaperAssessmentBatchFinalizedOutcomeAvailability[],
  ): Map<string, PaperAssessmentBatchFinalizedOutcomeAvailability> {
    if (resolved.length !== linked.length) this.invalid()
    const expected = new Map(linked.map(item => [item.itemRef, item]))
    const outcomes = new Map<string, PaperAssessmentBatchFinalizedOutcomeAvailability>()
    for (const outcome of resolved) {
      const item = expected.get(outcome.itemRef)
      if (!item || outcomes.has(outcome.itemRef) || item.learnerRef !== outcome.learnerRef
        || !['finalized', 'unconfirmed', 'failed'].includes(outcome.bucket)) this.invalid()
      outcomes.set(outcome.itemRef, outcome)
    }
    if (outcomes.size !== expected.size) this.invalid()
    return outcomes
  }

  private invalid(): never {
    throw new LearningCoreError('dependency_unavailable', '试卷批次结果关联不一致')
  }
}
