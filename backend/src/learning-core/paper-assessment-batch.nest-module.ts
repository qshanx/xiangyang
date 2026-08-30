import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaPaperAssessmentBatchStore } from './adapters/prisma/prisma-paper-assessment-batch-store'
import { PaperAssessmentBatchHandler } from './implementation/paper-assessment-batch-handler'
import { PaperAssessmentBatchProgressReader } from './implementation/paper-assessment-batch-progress-reader'

/** Internal-only composition for the #93 batch owner; it exports no public/v1 token. */
@Module({
  providers: [
    { provide: PrismaPaperAssessmentBatchStore, useFactory: (prisma: PrismaClient) => new PrismaPaperAssessmentBatchStore(prisma as any), inject: ['PRISMA'] },
    { provide: PaperAssessmentBatchHandler, useFactory: (store: PrismaPaperAssessmentBatchStore) => new PaperAssessmentBatchHandler(store), inject: [PrismaPaperAssessmentBatchStore] },
    { provide: PaperAssessmentBatchProgressReader, useFactory: (batches: PaperAssessmentBatchHandler) => new PaperAssessmentBatchProgressReader(batches), inject: [PaperAssessmentBatchHandler] },
  ],
  exports: [PaperAssessmentBatchHandler, PaperAssessmentBatchProgressReader],
})
export class PaperAssessmentBatchNestModule {}
