import type {
  ApplyLearnerInsightResult,
  LearnerInsightState,
  LearnerInsightStore,
  ReplaceLearnerInsightResult,
} from '../../implementation/learner-insight-store'

export class InMemoryLearnerInsightStore implements LearnerInsightStore {
  private readonly states = new Map<string, LearnerInsightState>()
  private readonly processedEventLearners = new Map<string, string>()

  async read(learnerRef: string): Promise<LearnerInsightState | undefined> {
    const state = this.states.get(learnerRef)
    return state ? structuredClone(state) : undefined
  }

  async apply(
    eventId: string,
    learnerRef: string,
    update: (current: LearnerInsightState | undefined) => LearnerInsightState,
  ): Promise<ApplyLearnerInsightResult> {
    // Keep the snapshot check, callback and receipt atomic, like the Prisma
    // adapter's learner-locked transaction (no await inside this section).
    const stored = this.states.get(learnerRef)
    const current = stored ? structuredClone(stored) : undefined
    if (this.processedEventLearners.has(eventId)) {
      if (!current) throw new Error('learner_insight_receipt_without_snapshot')
      return { status: 'duplicate', state: current }
    }
    const next = update(current)
    this.states.set(learnerRef, structuredClone(next))
    this.processedEventLearners.set(eventId, learnerRef)
    return { status: 'applied', state: structuredClone(next) }
  }

  async replace(
    learnerRef: string,
    state: LearnerInsightState,
    processedEventIds: string[],
    expectedSourceVersion: number,
  ): Promise<ReplaceLearnerInsightResult> {
    const stored = this.states.get(learnerRef)
    const current = stored ? structuredClone(stored) : undefined
    if ((current?.sourceVersion || 0) !== expectedSourceVersion) {
      return {
        status: 'conflict',
        state: current || structuredClone(state),
      }
    }
    this.states.set(learnerRef, structuredClone(state))
    for (const [eventId, processedLearnerRef] of this.processedEventLearners) {
      if (processedLearnerRef === learnerRef) this.processedEventLearners.delete(eventId)
    }
    for (const eventId of processedEventIds) {
      this.processedEventLearners.set(eventId, learnerRef)
    }
    return { status: 'replaced', state: structuredClone(state) }
  }
}
