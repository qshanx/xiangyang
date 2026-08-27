import { Module } from '@nestjs/common'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { ParentLearningProjectionController } from './parent-learning-projection.controller'
import { ParentTaskSummaryController } from './parent-task-summary.controller'

@Module({
  imports: [LearningCoreNestModule],
  controllers: [ParentLearningProjectionController, ParentTaskSummaryController],
})
export class ParentLearningProjectionNestModule {}
