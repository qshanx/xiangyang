import { Module } from '@nestjs/common'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { TeacherLearningProjectionController } from './teacher-learning-projection.controller'

@Module({
  imports: [LearningCoreNestModule],
  controllers: [TeacherLearningProjectionController],
})
export class TeacherLearningProjectionNestModule {}
