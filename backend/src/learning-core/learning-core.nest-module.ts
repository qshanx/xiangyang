import { Module } from '@nestjs/common'
import { LearningEvidenceNestModule } from './evidence/learning-evidence.nest-module'
import { LearningEventsNestModule } from './events/learning-events.nest-module'

@Module({
  imports: [LearningEvidenceNestModule, LearningEventsNestModule],
  exports: [LearningEvidenceNestModule, LearningEventsNestModule],
})
export class LearningCoreNestModule {}
