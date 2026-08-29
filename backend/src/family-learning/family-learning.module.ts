import { Module } from '@nestjs/common'
import { ParentLearningController, StudentLearningReminderController } from './family-learning.controller'
import { InterventionNestModule } from '../learning-core/intervention/intervention.nest-module'
import { LearningAccessNestModule } from '../learning-core/access/learning-access.nest-module'
import { LearningProjectionNestModule } from '../learning-core/projection/learning-projection.nest-module'
import { LearningPlanNestModule } from '../learning-core/plan/learning-plan.nest-module'
import { GuardianGuidanceNestModule } from '../guardian-guidance/guardian-guidance.nest-module'

@Module({
  imports: [
    InterventionNestModule,
    LearningAccessNestModule,
    LearningProjectionNestModule,
    LearningPlanNestModule,
    GuardianGuidanceNestModule,
  ],
  controllers: [ParentLearningController, StudentLearningReminderController],
})
export class FamilyLearningModule {}
