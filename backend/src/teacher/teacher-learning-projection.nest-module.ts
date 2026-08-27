import { Module } from '@nestjs/common'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { TeacherLearningProjectionController } from './teacher-learning-projection.controller'
import { TeacherPaperAssessmentController } from './teacher-paper-assessment.controller'
import { TeacherPaperUploadGuard } from './teacher-paper-upload.guard'

@Module({
  imports: [LearningCoreNestModule],
  controllers: [TeacherLearningProjectionController, TeacherPaperAssessmentController],
  providers: [TeacherPaperUploadGuard],
})
export class TeacherLearningProjectionNestModule {}
