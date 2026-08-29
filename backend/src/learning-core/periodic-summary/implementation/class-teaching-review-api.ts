import type { TeachingReviewRosterSource } from '../../access/implementation/teaching-review-roster-source'
import type { ClassTeachingReviewApi, ClassTeachingReviewGenerateCommand, ClassTeachingReviewSummaryView } from '../public/v1/class-teaching-review-api.interface'
import type { ClassTeachingReviewJob, ClassTeachingReviewJobHandler, ClassTeachingReviewJobStore, ImmutableClassTeachingReview } from './class-teaching-review-job'

export class ClassTeachingReviewApiHandler implements ClassTeachingReviewApi {
  constructor(private readonly jobs: ClassTeachingReviewJobHandler, private readonly roster: TeachingReviewRosterSource, private readonly store: ClassTeachingReviewJobStore) {}
  async generate(command: ClassTeachingReviewGenerateCommand) { return receipt(await this.jobs.dispatch(command)) }
  async latest(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: any }) { await this.authorize(input); const review = await this.store.latestForClass(input.classRef); return review ? view(review) : null }
  async history(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: any }) { await this.authorize(input); return (await this.store.history(input.classRef)).map(view) }
  private async authorize(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: any }) { await this.roster.captureAuthorizedClassRoster(input) }
}
function receipt(job: ClassTeachingReviewJob) { return { jobRef: job.jobRef, status: job.status, ...(job.reviewRef ? { reviewRef: job.reviewRef } : {}) } }
function view(review: ImmutableClassTeachingReview): ClassTeachingReviewSummaryView { return { reviewRef: review.reviewRef, localStart: review.localStart, localEnd: review.localEnd, timezone: review.timezone, revision: review.revision, ...(review.revisionOfRef ? { revisedFromRef: review.revisionOfRef } : {}), summary: review.summary } }
