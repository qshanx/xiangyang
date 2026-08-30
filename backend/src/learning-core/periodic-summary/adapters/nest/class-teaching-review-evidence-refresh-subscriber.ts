import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { LearningEvents } from '../../../events/public/v1'
import { ClassTeachingReviewRefreshHandler } from '../../implementation/class-teaching-review-refresh-handler'

/** Delivery only coalesces durable intents; the existing Pump creates revision jobs. */
export class ClassTeachingReviewEvidenceRefreshSubscriber implements OnModuleInit, OnModuleDestroy {
  private unsubscribe?: () => void
  constructor(private readonly events: LearningEvents, private readonly refresh: ClassTeachingReviewRefreshHandler) {}
  onModuleInit() {
    this.unsubscribe = this.events.subscribe('learning-evidence.recorded.v1', event => this.refresh.handleRecordedEvidence({
      eventId: event.eventId,
      learnerRef: event.payload.learnerRef as `student:${number}`,
      occurredAt: event.occurredAt,
    }))
  }
  onModuleDestroy() { this.unsubscribe?.() }
}
