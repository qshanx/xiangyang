import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { LearningEvents } from '../../../events/public/v1'
import { ClassTeachingReviewTeacherNotificationOwner } from '../../implementation/class-teaching-review-teacher-notifications'

/** Event adapter only: the notification owner remains the sole inbox writer. */
export class ClassTeachingReviewTeacherNotificationSubscriber implements OnModuleInit, OnModuleDestroy {
  private unsubscribe?: () => void

  constructor(private readonly events: LearningEvents, private readonly notifications: ClassTeachingReviewTeacherNotificationOwner) {}

  onModuleInit() {
    this.unsubscribe = this.events.subscribe('class-teaching-review.generated.v1', async event => {
      for (const teacherRef of event.payload.recipientTeacherRefs) {
        await this.notifications.create({
          teacherRef,
          reviewRef: event.payload.reviewRef,
          classRef: event.payload.classRef,
          type: event.payload.type,
          localStart: event.payload.localStart,
          localEnd: event.payload.localEnd,
          timezone: event.payload.timezone,
          revision: event.payload.revision,
          changeKind: event.payload.changeKind,
          generatedAt: event.occurredAt,
        })
      }
    })
  }

  onModuleDestroy() { this.unsubscribe?.() }
}
