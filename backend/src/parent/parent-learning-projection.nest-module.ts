import { Module } from '@nestjs/common'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { ParentLearningProjectionController } from './parent-learning-projection.controller'

@Module({
  imports: [LearningCoreNestModule],
  controllers: [ParentLearningProjectionController],
})
export class ParentLearningProjectionNestModule {}
