import { Module } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { PrismaLearningEvidenceAdapter } from './adapters/prisma-learning-evidence'
import { LEARNING_EVIDENCE } from './public/v1'

@Module({
  providers: [{
    provide: LEARNING_EVIDENCE,
    useFactory: (prisma: PrismaClient) => new PrismaLearningEvidenceAdapter(prisma as any),
    inject: ['PRISMA'],
  }],
  exports: [LEARNING_EVIDENCE],
})
export class LearningEvidenceNestModule {}
