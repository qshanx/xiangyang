import { Module } from '@nestjs/common'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { TeacherLearningProjectionController } from './teacher-learning-projection.controller'
import { TeacherAssignableLearningScopeController } from './teacher-assignable-learning-scope.controller'
import { TeacherPaperAssessmentController } from './teacher-paper-assessment.controller'
import { TeacherPaperUploadGuard } from './teacher-paper-upload.guard'

@Module({
  imports: [LearningCoreNestModule],
  controllers: [
    TeacherLearningProjectionController,
    TeacherAssignableLearningScopeController,
    TeacherPaperAssessmentController,
  ],
  providers: [TeacherPaperUploadGuard],
})
export class TeacherLearningProjectionNestModule {}
