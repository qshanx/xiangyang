import { LearningCoreError } from '../public/v1/errors'
import { PaperAssessmentBatchHandler } from './paper-assessment-batch-handler'
import {
  PaperAssessmentBatchResultAggregator,
  type PaperAssessmentBatchFinalizedOutcomeAvailability,
  type PaperAssessmentBatchResultAggregate,
} from './paper-assessment-batch-result-aggregator'
import type { PaperAssessmentBatchItemState } from './paper-assessment-batch-state'
import type { PaperAssessmentBatchResultAccessPort } from './paper-assessment-batch-result-access'

type TeacherActor = { actorId: string, role: 'teacher' }
type CommandContext = { requestId: string, correlationId: string, occurredAt: string }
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

/** Private #95 composition; current LearningAccess decides each batch member's readable status. */
export class PaperAssessmentBatchResultReader {
  constructor(
    private readonly batches: PaperAssessmentBatchHandler,
    private readonly outcomes: FinalizedOutcomeSource,
    private readonly access: PaperAssessmentBatchResultAccessPort,
    private readonly aggregator = new PaperAssessmentBatchResultAggregator(),
  ) {}

  async read(input: { actor: TeacherActor, batchRef: string, context: CommandContext }): Promise<PaperAssessmentBatchResult> {
    const batch = await this.batches.read(input.actor, input.batchRef)
    const items = [...batch.items].sort((left, right) => left.ordinal - right.ordinal)
    const learnerRefs = [...new Set(items.map(item => item.learnerRef))]
    const current = await this.access.authorizeCurrent({
      actor: input.actor,
      unitRef: batch.unitRef,
      classRef: batch.classRef,
      teachingScopeRef: batch.teachingScopeRef,
      learnerRefs,
      context: input.context,
    })
    const readable = this.readableLearners(learnerRefs, current)
    const linked = items.filter(item => item.phase === 'attempt_linked' && readable.has(item.learnerRef))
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
      if (!readable.has(item.learnerRef)) return { itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: 'access_revoked' as const }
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

  private readableLearners(
    expected: readonly `student:${number}`[],
    decision: Awaited<ReturnType<PaperAssessmentBatchResultAccessPort['authorizeCurrent']>>,
  ): Set<`student:${number}`> {
    if (!/^[a-f0-9]{64}$/.test(decision.decisionVersion) || decision.readableLearnerRefs.length > expected.length) this.invalid()
    const allowed = new Set(expected)
    const readable = new Set<`student:${number}`>()
    for (const learnerRef of decision.readableLearnerRefs) {
      if (!allowed.has(learnerRef) || readable.has(learnerRef)) this.invalid()
      readable.add(learnerRef)
    }
    return readable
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
