import type { TeachingReviewRosterSource } from '../../access/implementation/teaching-review-roster-source'
import { LearningCoreError } from '../../public/v1/errors'
import type { ClassTeachingReviewAggregateSuggestionCandidate, ClassTeachingReviewApi, ClassTeachingReviewDetailQuery, ClassTeachingReviewDetailView, ClassTeachingReviewGenerateCommand, ClassTeachingReviewReadJobQuery, ClassTeachingReviewSummaryView } from '../public/v1/class-teaching-review-api.interface'
import type { ClassTeachingReviewJob, ClassTeachingReviewJobHandler, ClassTeachingReviewJobStore, ImmutableClassTeachingReview } from './class-teaching-review-job'
import { requireClassTeachingReviewMode } from './class-teaching-review-mode'

export class ClassTeachingReviewApiHandler implements ClassTeachingReviewApi {
  constructor(private readonly jobs: ClassTeachingReviewJobHandler, private readonly roster: TeachingReviewRosterSource, private readonly store: ClassTeachingReviewJobStore) {}
  async generate(command: ClassTeachingReviewGenerateCommand) { this.requireEnabled(command.actor.actorId); return receipt(await this.jobs.dispatch(command)) }
  async latest(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: any }) { this.requireEnabled(input.actor.actorId); await this.authorize(input); const review = await this.store.latestForClass(input.classRef); return review ? view(review) : null }
  async history(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: any }) { this.requireEnabled(input.actor.actorId); await this.authorize(input); return (await this.store.history(input.classRef)).map(view) }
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
function view(review: ImmutableClassTeachingReview): ClassTeachingReviewSummaryView { return { reviewRef: review.reviewRef, localStart: review.localStart, localEnd: review.localEnd, timezone: review.timezone, revision: review.revision, ...(review.revisionOfRef ? { revisedFromRef: review.revisionOfRef } : {}), summary: review.summary } }
function detailView(review: ImmutableClassTeachingReview): ClassTeachingReviewDetailView { return { ...view(review), metadata: { generatedAt: review.generatedAt, inputCompleteness: { rosterCount: review.learnerInput.learnerCount, coveredLearnerCount: review.learnerInput.coveredLearnerCount, insufficientDataCount: review.learnerInput.insufficientDataCount }, suggestionCandidates: aggregateSuggestionCandidates(review) } } }
function aggregateSuggestionCandidates(review: ImmutableClassTeachingReview): ClassTeachingReviewAggregateSuggestionCandidate[] {
  const effect = review.summary.tasks.effectAtClose
  if (!effect || !validEffectBucket(effect)) return []
  return [
    candidate('needs_reinforcement', effect.needsReinforcement, effect.denominator),
    candidate('incomplete_follow_up', effect.incompleteFollowUp, effect.denominator),
  ].filter((value): value is ClassTeachingReviewAggregateSuggestionCandidate => value !== null)
}
function candidate(actionType: ClassTeachingReviewAggregateSuggestionCandidate['actionType'], numerator: number, denominator: number): ClassTeachingReviewAggregateSuggestionCandidate | null { return numerator > 0 ? { actionType, evidence: { numerator, denominator } } : null }
function validEffectBucket(value: { denominator: number; notMeasurable: number; pending: number; inProgress: number; needsReinforcement: number; verifiedEffective: number; incompleteFollowUp: number; notApplicable: number; temporarilyUnavailable: number }) {
  const counts = [value.notMeasurable, value.pending, value.inProgress, value.needsReinforcement, value.verifiedEffective, value.incompleteFollowUp, value.notApplicable, value.temporarilyUnavailable]
  return Number.isSafeInteger(value.denominator) && value.denominator > 0 && counts.every(count => Number.isSafeInteger(count) && count >= 0) && counts.reduce((total, count) => total + count, 0) === value.denominator
}
function hidden() { return new LearningCoreError('not_found', '班级教学复盘不存在') }
