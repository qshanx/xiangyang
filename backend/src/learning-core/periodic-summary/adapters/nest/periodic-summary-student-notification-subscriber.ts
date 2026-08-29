import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { LearningEvents } from '../../../events/public/v1'
import { PeriodicSummaryStudentNotificationHandler } from '../../implementation/periodic-summary-student-notifications'

export class PeriodicSummaryStudentNotificationSubscriber implements OnModuleInit, OnModuleDestroy {
  private unsubscribe?: () => void
  constructor(private readonly events: LearningEvents, private readonly notifications: PeriodicSummaryStudentNotificationHandler) {}
  onModuleInit() {
    this.unsubscribe = this.events.subscribe('periodic-learning-summary.generated.v1', event => this.notifications.handleGenerated(event))
  }
  onModuleDestroy() { this.unsubscribe?.() }
}
