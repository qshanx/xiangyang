import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaReviewedWholePaperManualRevisionStore } from './adapters/prisma/prisma-reviewed-whole-paper-manual-revision-store'
import { PrismaReviewedWholePaperStore } from './adapters/prisma/prisma-reviewed-whole-paper-store'
import { ReviewedWholePaperPublicationRecoveryNestPump } from './adapters/nest/reviewed-whole-paper-publication-recovery-pump'
import { PrismaLearningEvidenceAdapter } from './evidence/adapters/prisma-learning-evidence'
import { LearningEvidenceNestModule } from './evidence/learning-evidence.nest-module'
import { LEARNING_EVIDENCE } from './evidence/public/v1'
import { ReviewedWholePaperHandler } from './implementation/reviewed-whole-paper-handler'
import { ReviewedWholePaperAuthorizedReader } from './implementation/reviewed-whole-paper-authorized-reader'
import { ReviewedWholePaperIntake } from './implementation/reviewed-whole-paper-intake'
import { ReviewedWholePaperManualReviewHandler } from './implementation/reviewed-whole-paper-manual-review-handler'
import { ReviewedWholePaperPublicationRecoveryPump } from './implementation/reviewed-whole-paper-publication-recovery-pump'
import { ContentSupplyNestModule } from './content/content-supply.nest-module'
import { CONTENT_CATALOG, type ContentCatalog } from './content/public/v1'
import { LearningAssetNestModule, PAPER_INTAKE_ASSET_OWNER } from './learning-asset/learning-asset.nest-module'
import type { PaperIntakeAssetOwner } from './learning-asset/paper-intake-asset-owner'
import { LearningAccessNestModule } from './access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from './access/public/v1'

/** Internal-only composition for the #110 reviewed whole-paper owner. */
@Module({
  imports: [ContentSupplyNestModule, LearningAssetNestModule, LearningEvidenceNestModule, LearningAccessNestModule],
  providers: [
    {
      provide: PrismaReviewedWholePaperStore,
      useFactory: (prisma: PrismaClient, evidence: PrismaLearningEvidenceAdapter) => new PrismaReviewedWholePaperStore(prisma as any, evidence),
      inject: ['PRISMA', LEARNING_EVIDENCE],
    },
    { provide: PrismaReviewedWholePaperManualRevisionStore, useFactory: (prisma: PrismaClient) => new PrismaReviewedWholePaperManualRevisionStore(prisma as any), inject: ['PRISMA'] },
    { provide: ReviewedWholePaperManualReviewHandler, useFactory: (store: PrismaReviewedWholePaperManualRevisionStore) => new ReviewedWholePaperManualReviewHandler(store), inject: [PrismaReviewedWholePaperManualRevisionStore] },
    { provide: ReviewedWholePaperHandler, useFactory: (store: PrismaReviewedWholePaperStore) => new ReviewedWholePaperHandler(store), inject: [PrismaReviewedWholePaperStore] },
    {
      provide: ReviewedWholePaperAuthorizedReader,
      useFactory: (store: PrismaReviewedWholePaperStore, access: LearningAccess, content: ContentCatalog, drafts: ReviewedWholePaperHandler) => new ReviewedWholePaperAuthorizedReader(store, access, content, drafts),
      inject: [PrismaReviewedWholePaperStore, LEARNING_ACCESS, CONTENT_CATALOG, ReviewedWholePaperHandler],
    },
    { provide: ReviewedWholePaperPublicationRecoveryPump, useFactory: (store: PrismaReviewedWholePaperStore) => new ReviewedWholePaperPublicationRecoveryPump(store), inject: [PrismaReviewedWholePaperStore] },
    { provide: ReviewedWholePaperPublicationRecoveryNestPump, useFactory: (pump: ReviewedWholePaperPublicationRecoveryPump) => new ReviewedWholePaperPublicationRecoveryNestPump(pump), inject: [ReviewedWholePaperPublicationRecoveryPump] },
    {
      provide: ReviewedWholePaperIntake,
      useFactory: (content: ContentCatalog, assets: PaperIntakeAssetOwner, attempts: ReviewedWholePaperHandler) => new ReviewedWholePaperIntake(content, assets, attempts),
      inject: [CONTENT_CATALOG, PAPER_INTAKE_ASSET_OWNER, ReviewedWholePaperHandler],
    },
  ],
  exports: [ReviewedWholePaperHandler, ReviewedWholePaperAuthorizedReader, ReviewedWholePaperIntake, ReviewedWholePaperManualReviewHandler],
})
export class ReviewedWholePaperNestModule {}
