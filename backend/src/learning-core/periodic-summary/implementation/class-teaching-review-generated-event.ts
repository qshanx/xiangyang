import { createHash } from 'node:crypto'
import type { ClassTeachingReviewGeneratedEvent } from '../../events/public/v1'
import type { ClassTeachingReviewJob, ImmutableClassTeachingReview } from './class-teaching-review-job'

/** Builds the safe finalization event; recipient refs are frozen in the Job. */
export function classTeachingReviewGeneratedEvent(
  review: ImmutableClassTeachingReview,
  job: ClassTeachingReviewJob,
): ClassTeachingReviewGeneratedEvent | null {
  if ((job.periodType !== 'week' && job.periodType !== 'month') || review.type !== job.periodType) return null
  const aggregateRef = `class-teaching-review-range:${review.classRef}:${review.localStart}:${review.localEnd}:${review.timezone}`
  return {
    eventId: `class-teaching-review-generated:${createHash('sha256').update(review.reviewRef).digest('hex').slice(0, 48)}`,
    eventType: 'class-teaching-review.generated.v1',
    aggregateRef,
    stateVersion: review.revision,
    correlationId: job.authorizationContext.correlationId,
    occurredAt: review.generatedAt,
    payload: {
      schemaVersion: 1,
      reviewRef: review.reviewRef,
      classRef: review.classRef,
      type: job.periodType,
      localStart: review.localStart,
      localEnd: review.localEnd,
      timezone: review.timezone,
      revision: review.revision,
      changeKind: review.revision === 1 ? 'generated' : 'revised',
      recipientTeacherRefs: [...job.recipientTeacherRefs],
    },
  }
}
