import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import type { LearningEvents } from '../../../events/public/v1'
import { PeriodicLearningSummaryHandler } from '../../implementation/periodic-learning-summary-handler'

/** Event delivery only persists/coalesces intent. The sole Summary pump does work later. */
@Injectable()
export class PeriodicSummaryEvidenceRefreshSubscriber implements OnModuleInit, OnModuleDestroy {
  private unsubscribe?: () => void
  constructor(private readonly events: LearningEvents, private readonly summary: PeriodicLearningSummaryHandler) {}
  onModuleInit() {
    this.unsubscribe = this.events.subscribe('learning-evidence.recorded.v1', event => this.summary.handleRecordedEvidence({
      eventId: event.eventId,
      learnerRef: event.payload.learnerRef,
      occurredAt: event.occurredAt,
    }))
  }
  onModuleDestroy() { this.unsubscribe?.() }
}
