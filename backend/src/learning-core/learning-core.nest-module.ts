import { Module } from '@nestjs/common'
import { LearningEvidenceNestModule } from './evidence/learning-evidence.nest-module'
import { LearningEventsNestModule } from './events/learning-events.nest-module'
import { LearnerInsightNestModule } from './insight/learner-insight.nest-module'

@Module({
  imports: [LearningEvidenceNestModule, LearningEventsNestModule, LearnerInsightNestModule],
  exports: [LearningEvidenceNestModule, LearningEventsNestModule],
})
export class LearningCoreNestModule {}
