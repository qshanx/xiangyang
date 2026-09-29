import { LearningReportNestModule } from '../learning-core/learning-report/learning-report.nest-module'
import { LearningAssetNestModule } from '../learning-core/learning-asset/learning-asset.nest-module'
import { ParentReportController } from './parent-report.controller'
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
  imports: [LearningReportNestModule, LearningAssetNestModule, LearningCoreNestModule, IdentitySelfAccountNestModule],
  controllers: [ParentReportController, ParentLearningProjectionController, ParentTaskSummaryController, ParentSelfAccountController, ParentGuardianRelationManagementController, ParentTeacherTaskHistoryController, ParentCollaborationReminderController, ParentNotificationFeedController],
})
export class ParentLearningProjectionNestModule {}
