import { Module } from '@nestjs/common'
import { LearningAccessNestModule } from './access/learning-access.nest-module'
import { TeacherPaperBatchPermitOwner } from './access/implementation/teacher-paper-batch-permit-owner'
import { ContentSupplyNestModule } from './content/content-supply.nest-module'
import { CONTENT_CATALOG, type ContentCatalog } from './content/public/v1'
import { PAPER_INTAKE_ASSET_OWNER, LearningAssetNestModule } from './learning-asset/learning-asset.nest-module'
import type { PaperIntakeAssetOwner } from './learning-asset/paper-intake-asset-owner'
import { PaperAssessmentBatchHandler } from './implementation/paper-assessment-batch-handler'
import { PaperAssessmentBatchProgressReader } from './implementation/paper-assessment-batch-progress-reader'
import { PaperAssessmentBatchIntakeOrchestrator } from './implementation/paper-assessment-batch-intake-orchestrator'
import { ReviewedWholePaperBatchAuthorizedReader } from './implementation/reviewed-whole-paper-batch-authorized-reader'
import { ReviewedWholePaperBatchCoordinator } from './implementation/reviewed-whole-paper-batch-coordinator'
import { PaperAssessmentBatchNestModule } from './paper-assessment-batch.nest-module'
import { ReviewedWholePaperNestModule } from './reviewed-whole-paper.nest-module'
import { ReviewedWholePaperIntake } from './implementation/reviewed-whole-paper-intake'
import { ReviewedWholePaperAuthorizedReader } from './implementation/reviewed-whole-paper-authorized-reader'

/** Internal #93 composition only; it exports no root public/v1 capability. */
@Module({
  imports: [LearningAccessNestModule, ContentSupplyNestModule, LearningAssetNestModule, ReviewedWholePaperNestModule, PaperAssessmentBatchNestModule],
  providers: [
    {
      provide: PaperAssessmentBatchIntakeOrchestrator,
      useFactory: (permits: TeacherPaperBatchPermitOwner, batches: PaperAssessmentBatchHandler) => new PaperAssessmentBatchIntakeOrchestrator(permits, batches),
      inject: [TeacherPaperBatchPermitOwner, PaperAssessmentBatchHandler],
    },
    {
      provide: ReviewedWholePaperBatchCoordinator,
      useFactory: (content: ContentCatalog, permits: TeacherPaperBatchPermitOwner, intake: PaperAssessmentBatchIntakeOrchestrator, batches: PaperAssessmentBatchHandler, assets: PaperIntakeAssetOwner, children: ReviewedWholePaperIntake) => new ReviewedWholePaperBatchCoordinator(content, permits, intake, batches, assets, children),
      inject: [CONTENT_CATALOG, TeacherPaperBatchPermitOwner, PaperAssessmentBatchIntakeOrchestrator, PaperAssessmentBatchHandler, PAPER_INTAKE_ASSET_OWNER, ReviewedWholePaperIntake],
    },
    {
      provide: ReviewedWholePaperBatchAuthorizedReader,
      useFactory: (content: ContentCatalog, batches: PaperAssessmentBatchHandler, progress: PaperAssessmentBatchProgressReader, children: ReviewedWholePaperAuthorizedReader) => new ReviewedWholePaperBatchAuthorizedReader(content, batches, progress, children),
      inject: [CONTENT_CATALOG, PaperAssessmentBatchHandler, PaperAssessmentBatchProgressReader, ReviewedWholePaperAuthorizedReader],
    },
  ],
  exports: [PaperAssessmentBatchIntakeOrchestrator, ReviewedWholePaperBatchCoordinator, ReviewedWholePaperBatchAuthorizedReader],
})
export class PaperAssessmentBatchIntakeNestModule {}
