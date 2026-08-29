import { Module } from '@nestjs/common'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { CollaborationReminderNestModule } from '../collaboration-reminder/collaboration-reminder.nest-module'
import { COLLABORATION_REMINDER, type CollaborationReminder } from '../collaboration-reminder/public/v1'
import { PeriodicLearningSummaryNestModule } from '../periodic-summary/periodic-learning-summary.nest-module'
import { PERIODIC_SUMMARY_PARENT_NOTIFICATION_READER, type PeriodicSummaryParentNotificationReader } from '../periodic-summary/public/v1'
import { ParentNotificationFeedHandler } from './implementation/parent-notification-feed-handler'
import { PARENT_NOTIFICATION_FEED } from './public/v1'

@Module({ imports: [LearningAccessNestModule, CollaborationReminderNestModule, PeriodicLearningSummaryNestModule], providers: [{ provide: ParentNotificationFeedHandler, useFactory: (access: LearningAccess, collaboration: CollaborationReminder, periodicReports: PeriodicSummaryParentNotificationReader) => new ParentNotificationFeedHandler(access, collaboration, undefined, periodicReports), inject: [LEARNING_ACCESS, COLLABORATION_REMINDER, PERIODIC_SUMMARY_PARENT_NOTIFICATION_READER] }, { provide: PARENT_NOTIFICATION_FEED, useExisting: ParentNotificationFeedHandler }], exports: [PARENT_NOTIFICATION_FEED] })
export class ParentNotificationFeedNestModule {}
