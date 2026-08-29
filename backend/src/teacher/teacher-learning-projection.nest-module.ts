import { Module } from '@nestjs/common'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { TeacherLearningProjectionController } from './teacher-learning-projection.controller'
import { TeacherAssignableLearningScopeController } from './teacher-assignable-learning-scope.controller'
import { TeacherPaperAssessmentController } from './teacher-paper-assessment.controller'
import { TeacherPaperUploadGuard } from './teacher-paper-upload.guard'
import { TeacherTaskV2Controller } from './teacher-task-v2.controller'
import { TeacherCollaborationReminderController } from './teacher-collaboration-reminder.controller'

@Module({
  imports: [LearningCoreNestModule],
  controllers: [
    TeacherLearningProjectionController,
    TeacherAssignableLearningScopeController,
    TeacherPaperAssessmentController,
    TeacherTaskV2Controller,
    TeacherCollaborationReminderController,
  ],
  providers: [TeacherPaperUploadGuard],
})
export class TeacherLearningProjectionNestModule {}
