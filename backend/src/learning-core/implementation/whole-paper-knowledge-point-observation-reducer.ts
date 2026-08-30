import { LearningCoreError } from '../public/v1/errors'
import { isSafeWholePaperQuestionSnapshotIdentity, type SafeWholePaperQuestionSnapshotIdentity } from './whole-paper-safe-question-snapshot-identity'

export type SafeWholePaperKnowledgePointObservation = {
  snapshot: SafeWholePaperQuestionSnapshotIdentity
  kpRefs: string[]
  learnerOrdinal: number
  followUp: boolean
  lostPoint: boolean
}

export type WholePaperKnowledgePointAggregate = {
  kpRef: string
  observedLearnerCount: number
  lostPointLearnerCount: number
  followUpLearnerCount: number
  observedResponseCount: number
}

export type WholePaperKnowledgePointReduction = {
  items: WholePaperKnowledgePointAggregate[]
  truncatedCount: number
}

/**
 * Private #112 reduction over upstream-authorized, de-duplicated learner
 * observations. learnerOrdinal is a transient, de-identified de-duplication
 * key only: it is never emitted. Each observation is expanded independently
 * to every canonical KP it names; multi-KP question observations are never
 * merged or summed.
 */
export class WholePaperKnowledgePointObservationReducer {
  reduce(input: { observations: readonly SafeWholePaperKnowledgePointObservation[] }): WholePaperKnowledgePointReduction {
    if (!this.isRecord(input) || !this.hasOnly(input, ['observations']) || !Array.isArray(input.observations)
      || input.observations.length > 6_000) this.invalid()

    const grouped = new Map<string, SafeWholePaperKnowledgePointObservation[]>()
    for (const observation of input.observations) {
      this.assertObservation(observation)
      for (const kpRef of observation.kpRefs) {
        const values = grouped.get(kpRef) ?? []
        values.push(observation)
        grouped.set(kpRef, values)
      }
    }

    const aggregates = Array.from(grouped, ([kpRef, values]) => this.aggregate(kpRef, values))
      .sort((left, right) => this.compare(left, right))
    return { items: aggregates.slice(0, 200), truncatedCount: aggregates.length - Math.min(aggregates.length, 200) }
  }

  private aggregate(kpRef: string, values: SafeWholePaperKnowledgePointObservation[]): WholePaperKnowledgePointAggregate {
    const observedLearners = new Set(values.map(value => value.learnerOrdinal))
    const lostPointLearners = new Set(values.filter(value => value.lostPoint).map(value => value.learnerOrdinal))
    const followUpLearners = new Set(values.filter(value => value.followUp).map(value => value.learnerOrdinal))
    return {
      kpRef,
      observedLearnerCount: observedLearners.size,
      lostPointLearnerCount: lostPointLearners.size,
      followUpLearnerCount: followUpLearners.size,
      observedResponseCount: values.length,
    }
  }

  private assertObservation(value: unknown): asserts value is SafeWholePaperKnowledgePointObservation {
    if (!this.isRecord(value) || !this.hasOnly(value, ['snapshot', 'kpRefs', 'learnerOrdinal', 'followUp', 'lostPoint'])
      || !isSafeWholePaperQuestionSnapshotIdentity(value.snapshot)
      || !Array.isArray(value.kpRefs) || new Set(value.kpRefs).size !== value.kpRefs.length
      || !value.kpRefs.every(kpRef => this.isKpRef(kpRef))
      || typeof value.learnerOrdinal !== 'number' || !Number.isSafeInteger(value.learnerOrdinal) || value.learnerOrdinal < 1
      || typeof value.followUp !== 'boolean' || typeof value.lostPoint !== 'boolean') this.invalid()
  }

  private isKpRef(value: unknown): value is string {
    if (typeof value !== 'string' || !/^knowledge-point:[1-9]\d*$/.test(value)) return false
    const id = Number(value.split(':')[1])
    return Number.isSafeInteger(id) && id > 0
  }

  private compare(left: WholePaperKnowledgePointAggregate, right: WholePaperKnowledgePointAggregate): number {
    if (left.followUpLearnerCount !== right.followUpLearnerCount) return right.followUpLearnerCount - left.followUpLearnerCount
    if (left.lostPointLearnerCount !== right.lostPointLearnerCount) return right.lostPointLearnerCount - left.lostPointLearnerCount
    return left.kpRef === right.kpRef ? 0 : left.kpRef < right.kpRef ? -1 : 1
  }

  private hasOnly(value: Record<string, unknown>, keys: string[]): boolean {
    const actual = Object.keys(value)
    return actual.length === keys.length && actual.every(key => keys.includes(key))
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
  }

  private invalid(): never {
    throw new LearningCoreError('dependency_unavailable', '整卷知识点安全归约输入不一致')
  }
}
