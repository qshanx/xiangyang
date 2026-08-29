import type { TeachingReviewRosterSource } from '../../access/implementation/teaching-review-roster-source'
import { LearningCoreError } from '../../public/v1/errors'
import type { ClassTeachingReviewAggregateSuggestionCandidate, ClassTeachingReviewApi, ClassTeachingReviewDetailQuery, ClassTeachingReviewDetailView, ClassTeachingReviewGenerateCommand, ClassTeachingReviewKnowledgePointSuggestionCandidate, ClassTeachingReviewKnowledgePointTargetView, ClassTeachingReviewPeriodReadQuery, ClassTeachingReviewReadJobQuery, ClassTeachingReviewSelector, ClassTeachingReviewSummaryView } from '../public/v1/class-teaching-review-api.interface'
import type { ClassTeachingReviewJob, ClassTeachingReviewJobHandler, ClassTeachingReviewJobStore, ImmutableClassTeachingReview } from './class-teaching-review-job'
import { requireClassTeachingReviewMode } from './class-teaching-review-mode'
import type { PeriodicSummaryCalendarPolicy } from './periodic-summary-ports'

export class ClassTeachingReviewApiHandler implements ClassTeachingReviewApi {
  constructor(private readonly jobs: ClassTeachingReviewJobHandler, private readonly roster: TeachingReviewRosterSource, private readonly store: ClassTeachingReviewJobStore, private readonly calendar?: PeriodicSummaryCalendarPolicy) {}
  async generate(command: ClassTeachingReviewGenerateCommand) { this.requireEnabled(command.actor.actorId); return receipt(await this.jobs.dispatch(command)) }
  async latest(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: any }) { this.requireEnabled(input.actor.actorId); await this.authorize(input); const review = await this.store.latestForClass(input.classRef); return review ? view(review) : null }
  async history(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: any }) { this.requireEnabled(input.actor.actorId); await this.authorize(input); return (await this.store.history(input.classRef)).map(view) }
  async readPeriod(input: ClassTeachingReviewPeriodReadQuery) {
    this.requireEnabled(input.actor.actorId)
    if (!this.calendar || !validPeriodSelector(input.selector)) throw new LearningCoreError('invalid_command', '班级复盘周期查询无效')
    const range = await this.calendar.normalizeClosedPeriod({ selector: input.selector })
    await this.authorize(input)
    const review = await this.store.latestForPeriod({ classRef: input.classRef, localStart: range.localStart, localEnd: range.localEnd, timezone: range.timezone })
    return review ? view(review) : null
  }
  async readJob(input: ClassTeachingReviewReadJobQuery) {
    this.requireEnabled(input.actor.actorId)
    const job = await this.store.findJobByRef(input.jobRef)
    if (!job) throw hidden()
    await this.authorizeHidden({ actor: input.actor, classRef: job.roster.classRef, context: input.context })
    return receipt(job)
  }
  async readReview(input: ClassTeachingReviewDetailQuery) {
    this.requireEnabled(input.actor.actorId)
    const review = await this.store.findReview(input.classRef, input.reviewRef)
    if (!review) throw hidden()
    await this.authorizeHidden(input)
    return detailView(review)
  }
  async readRevisions(input: ClassTeachingReviewDetailQuery) {
    this.requireEnabled(input.actor.actorId)
    const review = await this.store.findReview(input.classRef, input.reviewRef)
    if (!review) throw hidden()
    await this.authorizeHidden(input)
    const revisions = await this.store.revisionsForReview(input.classRef, input.reviewRef)
    if (!revisions.length) throw hidden()
    return revisions.map(detailView)
  }
  private requireEnabled(actorRef: string) { requireClassTeachingReviewMode(actorRef) }
  private async authorize(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: any }) { await this.roster.captureAuthorizedClassRoster(input) }
  private async authorizeHidden(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: any }) {
    try { await this.authorize(input) } catch (error: any) {
      if (error instanceof LearningCoreError && (error.code === 'forbidden' || error.code === 'access_revoked' || error.code === 'not_found')) throw hidden()
      if (error?.code === 'forbidden' || error?.code === 'access_revoked' || error?.code === 'not_found') throw hidden()
      throw error
    }
  }
}
function receipt(job: ClassTeachingReviewJob) { return { jobRef: job.jobRef, status: job.status, ...(job.reviewRef ? { reviewRef: job.reviewRef } : {}) } }
function view(review: ImmutableClassTeachingReview): ClassTeachingReviewSummaryView {
  const { effectAtCloseByKnowledgePoint: _effectAtCloseByKnowledgePoint, ...tasks } = review.summary.tasks
  return { reviewRef: review.reviewRef, localStart: review.localStart, localEnd: review.localEnd, timezone: review.timezone, revision: review.revision, ...(review.revisionOfRef ? { revisedFromRef: review.revisionOfRef } : {}), summary: { ...review.summary, tasks } }
}
function detailView(review: ImmutableClassTeachingReview): ClassTeachingReviewDetailView {
  const knowledgePointTargets = targetBreakdown(review)
  return {
    ...view(review),
    metadata: {
      generatedAt: review.generatedAt,
      inputCompleteness: { rosterCount: review.learnerInput.learnerCount, coveredLearnerCount: review.learnerInput.coveredLearnerCount, insufficientDataCount: review.learnerInput.insufficientDataCount },
      knowledgePointTargets,
      suggestionCandidates: knowledgePointTargets.length ? knowledgePointSuggestionCandidates(knowledgePointTargets) : aggregateSuggestionCandidates(review),
    },
  }
}
function aggregateSuggestionCandidates(review: ImmutableClassTeachingReview): ClassTeachingReviewAggregateSuggestionCandidate[] {
  const effect = review.summary.tasks.effectAtClose
  if (!effect || !validEffectBucket(effect)) return []
  return [
    candidate('needs_reinforcement', effect.needsReinforcement, effect.denominator),
    candidate('incomplete_follow_up', effect.incompleteFollowUp, effect.denominator),
  ].filter((value): value is ClassTeachingReviewAggregateSuggestionCandidate => value !== null)
}
function candidate(actionType: ClassTeachingReviewAggregateSuggestionCandidate['actionType'], numerator: number, denominator: number): ClassTeachingReviewAggregateSuggestionCandidate | null { return numerator > 0 ? { actionType, evidence: { numerator, denominator } } : null }
function targetBreakdown(review: ImmutableClassTeachingReview): ClassTeachingReviewKnowledgePointTargetView[] {
  const targets = review.summary.tasks.effectAtCloseByKnowledgePoint
  if (!Array.isArray(targets)) return []
  const seen = new Set<string>()
  if (!targets.every(target => validKnowledgePointTarget(target) && !seen.has(target.knowledgePointRef) && (seen.add(target.knowledgePointRef), true))) return []
  const aggregate = targets.reduce((total, target) => addEffect(total, target.effectAtClose), emptyEffect())
  if (!sameEffect(aggregate, review.summary.tasks.effectAtClose)) return []
  return targets.map(target => ({ knowledgePointRef: target.knowledgePointRef, displayName: target.displayNameSnapshot, effectAtClose: target.effectAtClose }))
}
function knowledgePointSuggestionCandidates(targets: ClassTeachingReviewKnowledgePointTargetView[]): ClassTeachingReviewKnowledgePointSuggestionCandidate[] {
  return (['needs_reinforcement', 'incomplete_follow_up'] as const).flatMap(actionType => targets
    .map(target => candidate(actionType, actionType === 'needs_reinforcement' ? target.effectAtClose.needsReinforcement : target.effectAtClose.incompleteFollowUp, target.effectAtClose.denominator))
    .map((value, index) => value ? { ...value, knowledgePointRef: targets[index].knowledgePointRef, displayName: targets[index].displayName } : null)
    .filter((value): value is ClassTeachingReviewKnowledgePointSuggestionCandidate => value !== null)
    .sort((left, right) => right.evidence.numerator - left.evidence.numerator || left.knowledgePointRef.localeCompare(right.knowledgePointRef)))
}
function validEffectBucket(value: { denominator: number; notMeasurable: number; pending: number; inProgress: number; needsReinforcement: number; verifiedEffective: number; incompleteFollowUp: number; notApplicable: number; temporarilyUnavailable: number }) {
  const counts = [value.notMeasurable, value.pending, value.inProgress, value.needsReinforcement, value.verifiedEffective, value.incompleteFollowUp, value.notApplicable, value.temporarilyUnavailable]
  return Number.isSafeInteger(value.denominator) && value.denominator > 0 && counts.every(count => Number.isSafeInteger(count) && count >= 0) && counts.reduce((total, count) => total + count, 0) === value.denominator
}
function validKnowledgePointTarget(value: any): value is { knowledgePointRef: string; displayNameSnapshot: string; effectAtClose: Parameters<typeof validEffectBucket>[0] } {
  return /^knowledge-point:[1-9]\d*$/.test(value?.knowledgePointRef) && typeof value.displayNameSnapshot === 'string' && value.displayNameSnapshot.trim().length > 0 && value.displayNameSnapshot.length <= 200 && validEffectBucket(value.effectAtClose)
}
function emptyEffect() { return { denominator: 0, notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 0, verifiedEffective: 0, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 } }
function addEffect(left: ReturnType<typeof emptyEffect>, right: Parameters<typeof validEffectBucket>[0]) { return { denominator: left.denominator + right.denominator, notMeasurable: left.notMeasurable + right.notMeasurable, pending: left.pending + right.pending, inProgress: left.inProgress + right.inProgress, needsReinforcement: left.needsReinforcement + right.needsReinforcement, verifiedEffective: left.verifiedEffective + right.verifiedEffective, incompleteFollowUp: left.incompleteFollowUp + right.incompleteFollowUp, notApplicable: left.notApplicable + right.notApplicable, temporarilyUnavailable: left.temporarilyUnavailable + right.temporarilyUnavailable } }
function sameEffect(left: ReturnType<typeof emptyEffect>, right: Parameters<typeof validEffectBucket>[0] | undefined) { return !!right && left.denominator === right.denominator && left.notMeasurable === right.notMeasurable && left.pending === right.pending && left.inProgress === right.inProgress && left.needsReinforcement === right.needsReinforcement && left.verifiedEffective === right.verifiedEffective && left.incompleteFollowUp === right.incompleteFollowUp && left.notApplicable === right.notApplicable && left.temporarilyUnavailable === right.temporarilyUnavailable }
function hidden() { return new LearningCoreError('not_found', '班级教学复盘不存在') }
function validPeriodSelector(value: unknown): value is Extract<ClassTeachingReviewSelector, { type: 'week' | 'month' }> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const selector = value as Record<string, unknown>
  return (selector.type === 'week' && Object.keys(selector).length === 2 && typeof selector.anchorDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(selector.anchorDate))
    || (selector.type === 'month' && Object.keys(selector).length === 2 && typeof selector.yearMonth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(selector.yearMonth))
}
