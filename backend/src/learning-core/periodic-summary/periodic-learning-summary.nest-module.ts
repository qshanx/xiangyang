import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { LearningEvidenceNestModule } from '../evidence/learning-evidence.nest-module'
import { LEARNING_EVIDENCE, type LearningEvidence } from '../evidence/public/v1'
import { LearningCalendarPolicyNestModule } from '../plan/learning-calendar-policy.nest-module'
import { LEARNING_CALENDAR_POLICY } from '../plan/public/v1'
import { PeriodicLearningSummaryPump } from './adapters/nest/periodic-learning-summary-pump'
import { PrismaPeriodicSummaryStore } from './adapters/prisma-periodic-summary-store'
import { PeriodicLearningSummaryHandler } from './implementation/periodic-learning-summary-handler'
import { PERIODIC_LEARNING_SUMMARY } from './public/v1/tokens'

@Module({
  imports: [LearningEvidenceNestModule, LearningCalendarPolicyNestModule],
  providers: [
    { provide: PrismaPeriodicSummaryStore, useFactory: (prisma: PrismaClient) => new PrismaPeriodicSummaryStore(prisma as any), inject: ['PRISMA'] },
    { provide: PeriodicLearningSummaryHandler, useFactory: (calendar: { range(input: { startDate: string; endDate: string }): Promise<any> }, evidence: LearningEvidence, store: PrismaPeriodicSummaryStore) => new PeriodicLearningSummaryHandler(calendar, evidence, store), inject: [LEARNING_CALENDAR_POLICY, LEARNING_EVIDENCE, PrismaPeriodicSummaryStore] },
    { provide: PERIODIC_LEARNING_SUMMARY, useExisting: PeriodicLearningSummaryHandler },
    PeriodicLearningSummaryPump,
  ],
  exports: [PERIODIC_LEARNING_SUMMARY],
})
export class PeriodicLearningSummaryNestModule {}
