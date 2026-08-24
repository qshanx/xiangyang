import { Module } from '@nestjs/common'
import { LearningAccessNestModule } from './access/learning-access.nest-module'
import { LearningEvidenceNestModule } from './evidence/learning-evidence.nest-module'
import { LearningEventsNestModule } from './events/learning-events.nest-module'
import { LearnerInsightNestModule } from './insight/learner-insight.nest-module'

@Module({
  imports: [
    LearningAccessNestModule,
    LearningEvidenceNestModule,
    LearningEventsNestModule,
    LearnerInsightNestModule,
  ],
  exports: [LearningAccessNestModule, LearningEvidenceNestModule, LearningEventsNestModule],
})
export class LearningCoreNestModule {}
