import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaPaperAssessmentBatchStore } from './adapters/prisma/prisma-paper-assessment-batch-store'
import { PaperAssessmentBatchHandler } from './implementation/paper-assessment-batch-handler'

/** Internal-only composition for the #93 batch owner; it exports no public/v1 token. */
@Module({
  providers: [
    { provide: PrismaPaperAssessmentBatchStore, useFactory: (prisma: PrismaClient) => new PrismaPaperAssessmentBatchStore(prisma as any), inject: ['PRISMA'] },
    { provide: PaperAssessmentBatchHandler, useFactory: (store: PrismaPaperAssessmentBatchStore) => new PaperAssessmentBatchHandler(store), inject: [PrismaPaperAssessmentBatchStore] },
  ],
  exports: [PaperAssessmentBatchHandler],
})
export class PaperAssessmentBatchNestModule {}
