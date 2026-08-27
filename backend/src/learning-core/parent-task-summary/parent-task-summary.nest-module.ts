import { Module } from '@nestjs/common'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { InterventionNestModule } from '../intervention/intervention.nest-module'
import {
  PARENT_TASK_SUMMARY_REMINDER_READER,
  PARENT_TASK_SUMMARY_TASK_READER,
  type ParentTaskSummaryReminderReader,
  type ParentTaskSummaryTaskReader,
} from '../public/v1'
import { ParentTaskSummaryHandler } from './implementation/parent-task-summary-handler'
import { ParentTaskSummaryTokenCodec } from './implementation/parent-task-summary-token-codec'
import { PARENT_TASK_SUMMARY } from './public/v1'

@Module({
  imports: [LearningAccessNestModule, InterventionNestModule],
  providers: [{
    provide: PARENT_TASK_SUMMARY,
    useFactory: (
      access: LearningAccess,
      reminders: ParentTaskSummaryReminderReader,
      tasks: ParentTaskSummaryTaskReader,
    ) => new ParentTaskSummaryHandler(access, reminders, tasks, new ParentTaskSummaryTokenCodec()),
    inject: [LEARNING_ACCESS, PARENT_TASK_SUMMARY_REMINDER_READER, PARENT_TASK_SUMMARY_TASK_READER],
  }],
  exports: [PARENT_TASK_SUMMARY],
})
export class ParentTaskSummaryNestModule {}
