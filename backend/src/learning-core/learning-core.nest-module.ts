import { Module } from '@nestjs/common'
import { LearningAccessNestModule } from './access/learning-access.nest-module'
import { LearningEvidenceNestModule } from './evidence/learning-evidence.nest-module'
import { LearningEventsNestModule } from './events/learning-events.nest-module'
import { LearnerInsightNestModule } from './insight/learner-insight.nest-module'
import { InterventionNestModule } from './intervention/intervention.nest-module'
import { LearningProjectionNestModule } from './projection/learning-projection.nest-module'

@Module({
  imports: [
    LearningAccessNestModule,
    LearningEvidenceNestModule,
    LearningEventsNestModule,
    LearnerInsightNestModule,
    InterventionNestModule,
    LearningProjectionNestModule,
  ],
  exports: [
    LearningAccessNestModule,
    LearningEvidenceNestModule,
    LearningEventsNestModule,
    InterventionNestModule,
    LearningProjectionNestModule,
  ],
})
export class LearningCoreNestModule {}
