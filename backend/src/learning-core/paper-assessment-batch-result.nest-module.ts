import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { LearningAccessNestModule } from './access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from './access/public/v1'
import { PrismaPaperAssessmentBatchFinalizedOutcomeSource } from './adapters/prisma/prisma-paper-assessment-batch-finalized-outcome-source'
import { PrismaPaperAssessmentBatchResultSnapshotSource } from './adapters/prisma/prisma-paper-assessment-batch-result-snapshot-source'
import { ContentSupplyNestModule } from './content/content-supply.nest-module'
import { CONTENT_CATALOG, type ContentCatalog } from './content/public/v1'
import { PaperAssessmentBatchResultAccess } from './implementation/paper-assessment-batch-result-access'
import { PaperAssessmentBatchResultReader, ReviewedWholePaperBatchResultAccess } from './implementation/paper-assessment-batch-result-reader'
import { PaperAssessmentBatchHandler } from './implementation/paper-assessment-batch-handler'
import { PaperAssessmentBatchNestModule } from './paper-assessment-batch.nest-module'

/** Internal #95 runtime composition. It exports only the private reader class, never a root public/v1 token. */
@Module({
  imports: [PaperAssessmentBatchNestModule, LearningAccessNestModule, ContentSupplyNestModule],
  providers: [
    {
      provide: PrismaPaperAssessmentBatchFinalizedOutcomeSource,
      useFactory: (prisma: PrismaClient) => new PrismaPaperAssessmentBatchFinalizedOutcomeSource(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: PrismaPaperAssessmentBatchResultSnapshotSource,
      useFactory: (prisma: PrismaClient) => new PrismaPaperAssessmentBatchResultSnapshotSource(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: PaperAssessmentBatchResultAccess,
      useFactory: (access: LearningAccess, content: ContentCatalog) => new PaperAssessmentBatchResultAccess(access, content),
      inject: [LEARNING_ACCESS, CONTENT_CATALOG],
    },
    {
      provide: PaperAssessmentBatchResultReader,
      useFactory: (
        batches: PaperAssessmentBatchHandler,
        outcomes: PrismaPaperAssessmentBatchFinalizedOutcomeSource,
        access: PaperAssessmentBatchResultAccess,
        snapshots: PrismaPaperAssessmentBatchResultSnapshotSource,
        learningAccess: LearningAccess,
        content: ContentCatalog,
      ) => new PaperAssessmentBatchResultReader(
        batches,
        outcomes,
        access,
        undefined,
        new ReviewedWholePaperBatchResultAccess(learningAccess, content),
        snapshots,
      ),
      inject: [PaperAssessmentBatchHandler, PrismaPaperAssessmentBatchFinalizedOutcomeSource, PaperAssessmentBatchResultAccess, PrismaPaperAssessmentBatchResultSnapshotSource, LEARNING_ACCESS, CONTENT_CATALOG],
    },
  ],
  exports: [PaperAssessmentBatchResultReader, PrismaPaperAssessmentBatchResultSnapshotSource],
})
export class PaperAssessmentBatchResultNestModule {}
