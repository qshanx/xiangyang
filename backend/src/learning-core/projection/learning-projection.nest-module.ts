import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { LearnerInsightNestModule } from '../insight/learner-insight.nest-module'
import {
  LEARNER_INSIGHT_READER,
  type LearnerInsightReader,
} from '../insight/public/v1'
import { PrismaLearningProjectionFreshness } from './adapters/prisma/prisma-learning-projection-freshness'
import { PrismaGuardianLearningOverviewSource } from './adapters/prisma/prisma-guardian-learning-overview-source'
import { PrismaGuardianWrongQuestionSummarySource, type GuardianWrongQuestionSummaryStore } from './adapters/prisma/prisma-guardian-wrong-question-summary-source'
import { PrismaLearnerDashboardSource } from './adapters/prisma/prisma-learner-dashboard-source'
import { PrismaLearnerStudyAnalysisSource } from './adapters/prisma/prisma-learner-study-analysis-source'
import { PrismaLearnerPracticeSource } from './adapters/prisma/prisma-learner-practice-source'
import { PrismaLearnerSyncPracticeSource } from './adapters/prisma/prisma-learner-sync-practice-source'
import { PrismaPeriodicLearningSummarySource } from './adapters/prisma/prisma-periodic-learning-summary-source'
import { LearningProjectionHandler } from './implementation/learning-projection-handler'
import { LEARNING_PROJECTION } from './public/v1'

@Module({
  imports: [LearningAccessNestModule, LearnerInsightNestModule],
  providers: [
    {
      provide: PrismaLearningProjectionFreshness,
      useFactory: (prisma: PrismaClient) => new PrismaLearningProjectionFreshness(prisma),
      inject: ['PRISMA'],
    },
    {
      provide: PrismaGuardianLearningOverviewSource,
      useFactory: (prisma: PrismaClient) => new PrismaGuardianLearningOverviewSource(prisma),
      inject: ['PRISMA'],
    },
    {
      provide: PrismaGuardianWrongQuestionSummarySource,
      useFactory: (prisma: PrismaClient) => new PrismaGuardianWrongQuestionSummarySource(prisma as unknown as GuardianWrongQuestionSummaryStore),
      inject: ['PRISMA'],
    },
    {
      provide: PrismaLearnerDashboardSource,
      useFactory: (prisma: PrismaClient) => new PrismaLearnerDashboardSource(prisma),
      inject: ['PRISMA'],
    },
    {
      provide: PrismaLearnerStudyAnalysisSource,
      useFactory: (prisma: PrismaClient) => new PrismaLearnerStudyAnalysisSource(prisma),
      inject: ['PRISMA'],
    },
    {
      provide: PrismaLearnerPracticeSource,
      useFactory: (prisma: PrismaClient) => new PrismaLearnerPracticeSource(prisma),
      inject: ['PRISMA'],
    },
    {
      provide: PrismaLearnerSyncPracticeSource,
      useFactory: (prisma: PrismaClient) => new PrismaLearnerSyncPracticeSource(prisma),
      inject: ['PRISMA'],
    },
    { provide: PrismaPeriodicLearningSummarySource, useFactory: (prisma: PrismaClient) => new PrismaPeriodicLearningSummarySource(prisma as any), inject: ['PRISMA'] },
    {
      provide: LearningProjectionHandler,
      useFactory: (
        access: LearningAccess,
        insights: LearnerInsightReader,
        freshness: PrismaLearningProjectionFreshness,
        overview: PrismaGuardianLearningOverviewSource,
        wrongSummary: PrismaGuardianWrongQuestionSummarySource,
        dashboard: PrismaLearnerDashboardSource,
        analysis: PrismaLearnerStudyAnalysisSource,
        practice: PrismaLearnerPracticeSource,
        syncPractice: PrismaLearnerSyncPracticeSource,
        periodicSummary: PrismaPeriodicLearningSummarySource,
      ) => new LearningProjectionHandler(access, insights, freshness, overview, dashboard, analysis, practice, syncPractice, wrongSummary, periodicSummary),
      inject: [
        LEARNING_ACCESS,
        LEARNER_INSIGHT_READER,
        PrismaLearningProjectionFreshness,
        PrismaGuardianLearningOverviewSource,
        PrismaGuardianWrongQuestionSummarySource,
        PrismaLearnerDashboardSource,
        PrismaLearnerStudyAnalysisSource,
        PrismaLearnerPracticeSource,
        PrismaLearnerSyncPracticeSource,
        PrismaPeriodicLearningSummarySource,
      ],
    },
    {
      provide: LEARNING_PROJECTION,
      useExisting: LearningProjectionHandler,
    },
  ],
  exports: [LEARNING_PROJECTION],
})
export class LearningProjectionNestModule {}
