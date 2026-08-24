import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { LearningEventsNestModule } from '../events/learning-events.nest-module'
import { LEARNING_EVENTS, type LearningEvents } from '../events/public/v1'
import { LearningEvidenceNestModule } from '../evidence/learning-evidence.nest-module'
import {
  LEARNING_EVIDENCE_READER,
  type LearningEvidenceReader,
} from '../evidence/public/v1'
import { LearningEvidenceInsightSubscriber } from './adapters/nest/learning-evidence-insight-subscriber'
import { PrismaLearnerInsightStore } from './adapters/prisma/prisma-learner-insight-store'
import { LearnerInsightHandler } from './implementation/learner-insight-handler'
import { LEARNER_INSIGHT_READER } from './public/v1'

@Module({
  imports: [LearningEvidenceNestModule, LearningEventsNestModule],
  providers: [
    {
      provide: PrismaLearnerInsightStore,
      useFactory: (prisma: PrismaClient) => new PrismaLearnerInsightStore(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: LearnerInsightHandler,
      useFactory: (
        store: PrismaLearnerInsightStore,
        evidence: LearningEvidenceReader,
      ) => new LearnerInsightHandler(store, evidence),
      inject: [PrismaLearnerInsightStore, LEARNING_EVIDENCE_READER],
    },
    {
      provide: LEARNER_INSIGHT_READER,
      useExisting: LearnerInsightHandler,
    },
    {
      provide: LearningEvidenceInsightSubscriber,
      useFactory: (events: LearningEvents, insight: LearnerInsightHandler) => (
        new LearningEvidenceInsightSubscriber(events, insight)
      ),
      inject: [LEARNING_EVENTS, LearnerInsightHandler],
    },
  ],
  exports: [LEARNER_INSIGHT_READER],
})
export class LearnerInsightNestModule {}
