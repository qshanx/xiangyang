import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaReviewedWholePaperStore } from './adapters/prisma/prisma-reviewed-whole-paper-store'
import { ReviewedWholePaperHandler } from './implementation/reviewed-whole-paper-handler'

/** Internal-only composition for the #110 reviewed whole-paper owner. */
@Module({
  providers: [
    { provide: PrismaReviewedWholePaperStore, useFactory: (prisma: PrismaClient) => new PrismaReviewedWholePaperStore(prisma as any), inject: ['PRISMA'] },
    { provide: ReviewedWholePaperHandler, useFactory: (store: PrismaReviewedWholePaperStore) => new ReviewedWholePaperHandler(store), inject: [PrismaReviewedWholePaperStore] },
  ],
  exports: [ReviewedWholePaperHandler],
})
export class ReviewedWholePaperNestModule {}
