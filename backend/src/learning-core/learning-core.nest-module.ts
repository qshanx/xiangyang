import { Module } from '@nestjs/common'
import { LearningEvidenceNestModule } from './evidence/learning-evidence.nest-module'

@Module({
  imports: [LearningEvidenceNestModule],
  exports: [LearningEvidenceNestModule],
})
export class LearningCoreNestModule {}
