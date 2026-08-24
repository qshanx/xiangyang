import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import {
  createPrismaTaskCompletionStore,
  PrismaTaskCompletionProcessor,
} from '../adapters/prisma/prisma-task-completion-processor'
import { LearningEvidenceNestModule } from '../evidence/learning-evidence.nest-module'
import { PrismaLearningEvidenceAdapter } from '../evidence/adapters/prisma-learning-evidence'
import { LEARNING_EVIDENCE } from '../evidence/public/v1'
import { InterventionHandler } from '../implementation/intervention-handler'
import { INTERVENTION } from '../public/v1'

@Module({
  imports: [LearningEvidenceNestModule],
  providers: [{
    provide: INTERVENTION,
    useFactory: (prisma: PrismaClient, evidence: PrismaLearningEvidenceAdapter) => (
      new InterventionHandler(new PrismaTaskCompletionProcessor(
        createPrismaTaskCompletionStore(prisma),
        evidence,
        transaction => evidence.inTransaction(transaction),
      ))
    ),
    inject: ['PRISMA', LEARNING_EVIDENCE],
  }],
  exports: [INTERVENTION],
})
export class InterventionNestModule {}
