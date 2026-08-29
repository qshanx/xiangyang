import { Module } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { PrismaLearningEvidenceAdapter } from './adapters/prisma-learning-evidence'
import { PERIODIC_SUMMARY_COMMITTED_EVIDENCE_FENCE, PrismaPeriodicSummaryCommittedEvidenceFence } from './implementation/periodic-summary-committed-evidence-fence'
import { LEARNING_EVIDENCE } from './public/v1'

@Module({
  providers: [{
    provide: LEARNING_EVIDENCE,
    useFactory: (prisma: PrismaClient) => new PrismaLearningEvidenceAdapter(prisma as any),
    inject: ['PRISMA'],
  }, {
    provide: PERIODIC_SUMMARY_COMMITTED_EVIDENCE_FENCE,
    useFactory: () => new PrismaPeriodicSummaryCommittedEvidenceFence(),
  }],
  exports: [LEARNING_EVIDENCE, PERIODIC_SUMMARY_COMMITTED_EVIDENCE_FENCE],
})
export class LearningEvidenceNestModule {}
