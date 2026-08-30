import { Module } from '@nestjs/common'
import { LearningAccessNestModule } from './access/learning-access.nest-module'
import { TeacherPaperBatchPermitOwner } from './access/implementation/teacher-paper-batch-permit-owner'
import { PaperAssessmentBatchHandler } from './implementation/paper-assessment-batch-handler'
import { PaperAssessmentBatchIntakeOrchestrator } from './implementation/paper-assessment-batch-intake-orchestrator'
import { PaperAssessmentBatchNestModule } from './paper-assessment-batch.nest-module'

/** Internal #93 composition only; it exports no root public/v1 capability. */
@Module({
  imports: [LearningAccessNestModule, PaperAssessmentBatchNestModule],
  providers: [{
    provide: PaperAssessmentBatchIntakeOrchestrator,
    useFactory: (permits: TeacherPaperBatchPermitOwner, batches: PaperAssessmentBatchHandler) => new PaperAssessmentBatchIntakeOrchestrator(permits, batches),
    inject: [TeacherPaperBatchPermitOwner, PaperAssessmentBatchHandler],
  }],
  exports: [PaperAssessmentBatchIntakeOrchestrator],
})
export class PaperAssessmentBatchIntakeNestModule {}
