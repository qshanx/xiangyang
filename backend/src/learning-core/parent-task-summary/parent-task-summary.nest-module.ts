import { Module } from '@nestjs/common'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { InterventionNestModule } from '../intervention/intervention.nest-module'
import { LEARNING_CALENDAR_POLICY, type LearningCalendarPolicy } from '../plan/public/v1'
import { LearningPlanNestModule } from '../plan/learning-plan.nest-module'
import {
  PARENT_TASK_SUMMARY_REMINDER_READER,
  PARENT_TASK_SUMMARY_TASK_READER,
  PARENT_TASK_CALENDAR_READER,
  type ParentTaskCalendarReader,
  type ParentTaskSummaryReminderReader,
  type ParentTaskSummaryTaskReader,
} from '../public/v1'
import { ParentTaskSummaryHandler } from './implementation/parent-task-summary-handler'
import { PARENT_TASK_SUMMARY_NOTIFICATION_READER, ParentTaskSummaryNotificationReaderHandler } from './implementation/parent-task-summary-notification-reader'
import { ParentTaskSummaryTokenCodec } from './implementation/parent-task-summary-token-codec'
import { PARENT_TASK_SUMMARY } from './public/v1'

@Module({
  imports: [LearningAccessNestModule, InterventionNestModule, LearningPlanNestModule],
  providers: [{
    provide: PARENT_TASK_SUMMARY,
    useFactory: (
      access: LearningAccess,
      reminders: ParentTaskSummaryReminderReader,
      tasks: ParentTaskSummaryTaskReader,
      policy: LearningCalendarPolicy,
      calendar: ParentTaskCalendarReader,
    ) => new ParentTaskSummaryHandler(access, reminders, tasks, new ParentTaskSummaryTokenCodec(), policy, calendar),
    inject: [LEARNING_ACCESS, PARENT_TASK_SUMMARY_REMINDER_READER, PARENT_TASK_SUMMARY_TASK_READER, LEARNING_CALENDAR_POLICY, PARENT_TASK_CALENDAR_READER],
  }, {
    provide: PARENT_TASK_SUMMARY_NOTIFICATION_READER,
    useFactory: (reminders: ParentTaskSummaryReminderReader, tasks: ParentTaskSummaryTaskReader) => new ParentTaskSummaryNotificationReaderHandler(reminders, tasks, new ParentTaskSummaryTokenCodec()),
    inject: [PARENT_TASK_SUMMARY_REMINDER_READER, PARENT_TASK_SUMMARY_TASK_READER],
  }],
  exports: [PARENT_TASK_SUMMARY, PARENT_TASK_SUMMARY_NOTIFICATION_READER],
})
export class ParentTaskSummaryNestModule {}
