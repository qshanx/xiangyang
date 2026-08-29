import { Module } from '@nestjs/common'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { CollaborationReminderNestModule } from '../collaboration-reminder/collaboration-reminder.nest-module'
import { COLLABORATION_REMINDER, type CollaborationReminder } from '../collaboration-reminder/public/v1'
import { PeriodicLearningSummaryNestModule } from '../periodic-summary/periodic-learning-summary.nest-module'
import { PERIODIC_SUMMARY_PARENT_NOTIFICATION_READER, type PeriodicSummaryParentNotificationReader } from '../periodic-summary/public/v1'
import { ParentNotificationFeedHandler } from './implementation/parent-notification-feed-handler'
import { ParentTaskSummaryNestModule } from '../parent-task-summary/parent-task-summary.nest-module'
import { PARENT_TASK_SUMMARY_NOTIFICATION_READER, type ParentTaskSummaryNotificationReader } from '../parent-task-summary/implementation/parent-task-summary-notification-reader'
import { InterventionNestModule } from '../intervention/intervention.nest-module'
import { PARENT_TEACHER_FEEDBACK_NOTIFICATION_READER, type ParentTeacherFeedbackNotificationReader } from '../intervention/implementation/parent-teacher-feedback-notification-reader'
import { PARENT_NOTIFICATION_FEED } from './public/v1'

@Module({ imports: [LearningAccessNestModule, CollaborationReminderNestModule, PeriodicLearningSummaryNestModule, ParentTaskSummaryNestModule, InterventionNestModule], providers: [{ provide: ParentNotificationFeedHandler, useFactory: (access: LearningAccess, collaboration: CollaborationReminder, periodicReports: PeriodicSummaryParentNotificationReader, taskReminders: ParentTaskSummaryNotificationReader, teacherFeedback: ParentTeacherFeedbackNotificationReader) => new ParentNotificationFeedHandler(access, collaboration, undefined, periodicReports, taskReminders, teacherFeedback), inject: [LEARNING_ACCESS, COLLABORATION_REMINDER, PERIODIC_SUMMARY_PARENT_NOTIFICATION_READER, PARENT_TASK_SUMMARY_NOTIFICATION_READER, PARENT_TEACHER_FEEDBACK_NOTIFICATION_READER] }, { provide: PARENT_NOTIFICATION_FEED, useExisting: ParentNotificationFeedHandler }], exports: [PARENT_NOTIFICATION_FEED] })
export class ParentNotificationFeedNestModule {}
