import { Module } from '@nestjs/common'
import { ParentLearningController, StudentLearningReminderController } from './family-learning.controller'
import { FamilyLearningService } from './family-learning.service'
import { InterventionNestModule } from '../learning-core/intervention/intervention.nest-module'

@Module({
  imports: [InterventionNestModule],
  controllers: [ParentLearningController, StudentLearningReminderController],
  providers: [FamilyLearningService],
  exports: [FamilyLearningService],
})
export class FamilyLearningModule {}
