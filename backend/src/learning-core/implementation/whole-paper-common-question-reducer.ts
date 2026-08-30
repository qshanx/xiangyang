import { LearningCoreError } from '../public/v1/errors'
import { WholePaperResultAmountPolicy, type HundredthPointAmount } from './whole-paper-result-amount'

export type SafeWholePaperQuestionSnapshotIdentity = {
  questionRef: string
  snapshotRef: string
  snapshotVersion: number
  contentHash: string
}

export type SafeWholePaperQuestionObservation = {
  snapshot: SafeWholePaperQuestionSnapshotIdentity
  followUpDisposition: 'no_follow_up' | 'follow_up' | 'score_only'
  earned: HundredthPointAmount
  maximum: HundredthPointAmount
}

export type WholePaperCommonQuestionAggregate = {
  snapshot: SafeWholePaperQuestionSnapshotIdentity
  observedLearnerCount: number
  lostPointLearnerCount: number
  followUpLearnerCount: number
  earned: HundredthPointAmount
  maximum: HundredthPointAmount
}

/**
 * Private #112 reduction over already-authorized, de-identified immutable
 * question snapshot identities. One observation is one upstream-de-duplicated
 * learner observation; the authorized source owns that de-duplication and this
 * reducer intentionally accepts no learner ref, answer, evidence, OCR, source,
 * or knowledge-point input or output.
 */
export class WholePaperCommonQuestionReducer {
  constructor(private readonly amounts = new WholePaperResultAmountPolicy()) {}

  reduce(input: { observations: readonly SafeWholePaperQuestionObservation[] }): WholePaperCommonQuestionAggregate[] {
    if (!this.isRecord(input) || !this.hasOnly(input, ['observations']) || !Array.isArray(input.observations)
      || input.observations.length > 6_000) this.invalid()

    const grouped = new Map<string, SafeWholePaperQuestionObservation[]>()
    for (const observation of input.observations) {
      this.assertObservation(observation)
      const key = `${observation.snapshot.questionRef}\u0000${observation.snapshot.snapshotRef}\u0000${observation.snapshot.snapshotVersion}\u0000${observation.snapshot.contentHash}`
      const values = grouped.get(key) ?? []
      values.push(observation)
      grouped.set(key, values)
    }

    return Array.from(grouped.values(), values => this.aggregate(values))
      .filter(value => value.followUpLearnerCount >= 2)
      .sort((left, right) => this.compare(left, right))
  }

  private aggregate(values: SafeWholePaperQuestionObservation[]): WholePaperCommonQuestionAggregate {
    const [first] = values
    if (!first) this.invalid()
    const earned = this.amounts.sum(values.map(value => value.earned))
    const maximum = this.amounts.sum(values.map(value => value.maximum))
    return {
      snapshot: { ...first.snapshot },
      observedLearnerCount: values.length,
      lostPointLearnerCount: values.filter(value => value.earned.minorUnits !== value.maximum.minorUnits).length,
      followUpLearnerCount: values.filter(value => value.followUpDisposition === 'follow_up').length,
      earned,
      maximum,
    }
  }

  private assertObservation(value: unknown): asserts value is SafeWholePaperQuestionObservation {
    if (!this.isRecord(value) || !this.hasOnly(value, ['snapshot', 'followUpDisposition', 'earned', 'maximum'])
      || !this.isSnapshot(value.snapshot)
      || !['no_follow_up', 'follow_up', 'score_only'].includes(String(value.followUpDisposition))
      || !this.isAmount(value.earned) || !this.isAmount(value.maximum)) this.invalid()
    this.amounts.score(value.earned, value.maximum)
  }

  private isSnapshot(value: unknown): value is SafeWholePaperQuestionSnapshotIdentity {
    if (!this.isRecord(value) || !this.hasOnly(value, ['questionRef', 'snapshotRef', 'snapshotVersion', 'contentHash'])
      || typeof value.questionRef !== 'string' || !/^question:[1-9]\d*$/.test(value.questionRef)
      || typeof value.snapshotRef !== 'string' || !/^question-snapshot:[1-9]\d*:[1-9]\d*$/.test(value.snapshotRef)
      || !Number.isSafeInteger(value.snapshotVersion) || value.snapshotVersion < 1
      || typeof value.contentHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.contentHash)) return false
    const questionId = Number(value.questionRef.split(':')[1])
    const snapshotQuestionId = Number(value.snapshotRef.split(':')[1])
    const snapshotVersion = Number(value.snapshotRef.split(':')[2])
    return Number.isSafeInteger(questionId) && questionId > 0
      && Number.isSafeInteger(snapshotQuestionId) && snapshotQuestionId > 0
      && Number.isSafeInteger(snapshotVersion) && snapshotVersion > 0
      && snapshotQuestionId === questionId && snapshotVersion === value.snapshotVersion
  }

  private isAmount(value: unknown): value is HundredthPointAmount {
    return this.isRecord(value) && this.hasOnly(value, ['minorUnits', 'scale'])
      && typeof value.minorUnits === 'string' && value.scale === 2
  }

  private compare(left: WholePaperCommonQuestionAggregate, right: WholePaperCommonQuestionAggregate): number {
    if (left.followUpLearnerCount !== right.followUpLearnerCount) return right.followUpLearnerCount - left.followUpLearnerCount
    if (left.lostPointLearnerCount !== right.lostPointLearnerCount) return right.lostPointLearnerCount - left.lostPointLearnerCount
    if (left.observedLearnerCount !== right.observedLearnerCount) return right.observedLearnerCount - left.observedLearnerCount
    if (left.snapshot.questionRef !== right.snapshot.questionRef) return left.snapshot.questionRef < right.snapshot.questionRef ? -1 : 1
    if (left.snapshot.snapshotVersion !== right.snapshot.snapshotVersion) return left.snapshot.snapshotVersion - right.snapshot.snapshotVersion
    if (left.snapshot.snapshotRef !== right.snapshot.snapshotRef) return left.snapshot.snapshotRef < right.snapshot.snapshotRef ? -1 : 1
    return left.snapshot.contentHash === right.snapshot.contentHash ? 0 : left.snapshot.contentHash < right.snapshot.contentHash ? -1 : 1
  }

  private hasOnly(value: Record<string, unknown>, keys: string[]): boolean {
    const actual = Object.keys(value)
    return actual.length === keys.length && actual.every(key => keys.includes(key))
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
  }

  private invalid(): never {
    throw new LearningCoreError('dependency_unavailable', '整卷共性题安全归约输入不一致')
  }
}
