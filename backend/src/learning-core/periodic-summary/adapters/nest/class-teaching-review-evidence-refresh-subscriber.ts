import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { LearningEvents } from '../../../events/public/v1'
import { ClassTeachingReviewRefreshHandler } from '../../implementation/class-teaching-review-refresh-handler'

/** Delivery only coalesces durable intents; the existing Pump creates revision jobs. */
export class ClassTeachingReviewEvidenceRefreshSubscriber implements OnModuleInit, OnModuleDestroy {
  private unsubscribe?: () => void
  constructor(private readonly events: LearningEvents, private readonly refresh: ClassTeachingReviewRefreshHandler) {}
  onModuleInit() {
    const stopEvidence = this.events.subscribe('learning-evidence.recorded.v1', event => this.refresh.handleRecordedEvidence({
      eventId: event.eventId,
      learnerRef: event.payload.learnerRef as `student:${number}`,
      occurredAt: event.occurredAt,
    }))
    const stopTeachingReviewInput = this.events.subscribe('teaching-review-input.changed.v1', event => {
      const { eventRef, classRef, changeKind, affectedAt } = event.payload
      // Keep the sealed event union explicit: a newly added changeKind cannot
      // silently trigger a review refresh before this owner accepts it.
      if (changeKind !== 'task_completed') throw new Error('class_teaching_review_refresh_change_kind_invalid')
      return this.refresh.handleTeachingReviewInput({ eventRef, classRef: classRef as `class:${number}`, changeKind, affectedAt })
    })
    this.unsubscribe = () => { stopEvidence(); stopTeachingReviewInput() }
  }
  onModuleDestroy() { this.unsubscribe?.() }
}
