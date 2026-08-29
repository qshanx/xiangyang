import { Module } from '@nestjs/common'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { ParentLearningProjectionController } from './parent-learning-projection.controller'
import { ParentTaskSummaryController } from './parent-task-summary.controller'
import { ParentSelfAccountController } from './parent-self-account.controller'
import { ParentGuardianRelationManagementController } from './parent-guardian-relation-management.controller'
import { IdentitySelfAccountNestModule } from '../identity-self-account/identity-self-account.nest-module'
import { ParentTeacherTaskHistoryController } from './parent-teacher-task-history.controller'
import { ParentCollaborationReminderController } from './parent-collaboration-reminder.controller'
import { ParentNotificationFeedController } from './parent-notification-feed.controller'

@Module({
  imports: [LearningCoreNestModule, IdentitySelfAccountNestModule],
  controllers: [ParentLearningProjectionController, ParentTaskSummaryController, ParentSelfAccountController, ParentGuardianRelationManagementController, ParentTeacherTaskHistoryController, ParentCollaborationReminderController, ParentNotificationFeedController],
})
export class ParentLearningProjectionNestModule {}
