import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaReviewedWholePaperManualRevisionStore } from './adapters/prisma/prisma-reviewed-whole-paper-manual-revision-store'
import { PrismaReviewedWholePaperStore } from './adapters/prisma/prisma-reviewed-whole-paper-store'
import { ReviewedWholePaperPublicationRecoveryNestPump } from './adapters/nest/reviewed-whole-paper-publication-recovery-pump'
import { PrismaLearningEvidenceAdapter } from './evidence/adapters/prisma-learning-evidence'
import { LearningEvidenceNestModule } from './evidence/learning-evidence.nest-module'
import { LEARNING_EVIDENCE } from './evidence/public/v1'
import { ReviewedWholePaperHandler } from './implementation/reviewed-whole-paper-handler'
import { ReviewedWholePaperIntake } from './implementation/reviewed-whole-paper-intake'
import { ReviewedWholePaperManualReviewHandler } from './implementation/reviewed-whole-paper-manual-review-handler'
import { ReviewedWholePaperPublicationRecoveryPump } from './implementation/reviewed-whole-paper-publication-recovery-pump'
import { ContentSupplyNestModule } from './content/content-supply.nest-module'
import { CONTENT_CATALOG, type ContentCatalog } from './content/public/v1'
import { LearningAssetNestModule, PAPER_INTAKE_ASSET_OWNER } from './learning-asset/learning-asset.nest-module'
import type { PaperIntakeAssetOwner } from './learning-asset/paper-intake-asset-owner'

/** Internal-only composition for the #110 reviewed whole-paper owner. */
@Module({
  imports: [ContentSupplyNestModule, LearningAssetNestModule, LearningEvidenceNestModule],
  providers: [
    {
      provide: PrismaReviewedWholePaperStore,
      useFactory: (prisma: PrismaClient, evidence: PrismaLearningEvidenceAdapter) => new PrismaReviewedWholePaperStore(prisma as any, evidence),
      inject: ['PRISMA', LEARNING_EVIDENCE],
    },
    { provide: PrismaReviewedWholePaperManualRevisionStore, useFactory: (prisma: PrismaClient) => new PrismaReviewedWholePaperManualRevisionStore(prisma as any), inject: ['PRISMA'] },
    { provide: ReviewedWholePaperManualReviewHandler, useFactory: (store: PrismaReviewedWholePaperManualRevisionStore) => new ReviewedWholePaperManualReviewHandler(store), inject: [PrismaReviewedWholePaperManualRevisionStore] },
    { provide: ReviewedWholePaperHandler, useFactory: (store: PrismaReviewedWholePaperStore) => new ReviewedWholePaperHandler(store), inject: [PrismaReviewedWholePaperStore] },
    { provide: ReviewedWholePaperPublicationRecoveryPump, useFactory: (store: PrismaReviewedWholePaperStore) => new ReviewedWholePaperPublicationRecoveryPump(store), inject: [PrismaReviewedWholePaperStore] },
    { provide: ReviewedWholePaperPublicationRecoveryNestPump, useFactory: (pump: ReviewedWholePaperPublicationRecoveryPump) => new ReviewedWholePaperPublicationRecoveryNestPump(pump), inject: [ReviewedWholePaperPublicationRecoveryPump] },
    {
      provide: ReviewedWholePaperIntake,
      useFactory: (content: ContentCatalog, assets: PaperIntakeAssetOwner, attempts: ReviewedWholePaperHandler) => new ReviewedWholePaperIntake(content, assets, attempts),
      inject: [CONTENT_CATALOG, PAPER_INTAKE_ASSET_OWNER, ReviewedWholePaperHandler],
    },
  ],
  exports: [ReviewedWholePaperHandler, ReviewedWholePaperIntake, ReviewedWholePaperManualReviewHandler],
})
export class ReviewedWholePaperNestModule {}
