import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { LearningEvidenceNestModule } from '../evidence/learning-evidence.nest-module'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { PERIODIC_SUMMARY_COMMITTED_EVIDENCE_FENCE, type PeriodicSummaryCommittedEvidenceFence } from '../evidence/implementation/periodic-summary-committed-evidence-fence'
import { LEARNING_EVIDENCE, type LearningEvidence } from '../evidence/public/v1'
import { LearningEventsNestModule } from '../events/learning-events.nest-module'
import { LEARNING_EVENTS, type LearningEvents } from '../events/public/v1'
import { LearningCalendarPolicyNestModule } from '../plan/learning-calendar-policy.nest-module'
import { LEARNING_CALENDAR_POLICY, type LearningCalendarPolicy } from '../plan/public/v1'
import { PeriodicLearningSummaryPump } from './adapters/nest/periodic-learning-summary-pump'
import { PeriodicSummaryEvidenceRefreshSubscriber } from './adapters/nest/periodic-summary-evidence-refresh-subscriber'
import { PeriodicSummaryStudentNotificationSubscriber } from './adapters/nest/periodic-summary-student-notification-subscriber'
import { PrismaPeriodicSummaryStore } from './adapters/prisma-periodic-summary-store'
import { PrismaPeriodicSummaryStudentNotificationStore } from './adapters/prisma-periodic-summary-student-notification-store'
import { PrismaLearnerAutomationEligibilitySource } from './adapters/prisma-learner-automation-eligibility-source'
import { PrismaClassTeachingReviewSource } from './adapters/prisma-class-teaching-review-source'
import { ClassTeachingReviewHandler } from './implementation/class-teaching-review-handler'
import { PeriodicLearningSummaryHandler } from './implementation/periodic-learning-summary-handler'
import { PeriodicSummaryStudentNotificationHandler } from './implementation/periodic-summary-student-notifications'
import { CLASS_TEACHING_REVIEW, PERIODIC_LEARNING_SUMMARY, PERIODIC_SUMMARY_STUDENT_NOTIFICATIONS } from './public/v1/tokens'

@Module({
  imports: [LearningEvidenceNestModule, LearningAccessNestModule, LearningCalendarPolicyNestModule, LearningEventsNestModule],
  providers: [
    { provide: PrismaLearnerAutomationEligibilitySource, useFactory: (prisma: PrismaClient) => new PrismaLearnerAutomationEligibilitySource(prisma as any), inject: ['PRISMA'] },
    { provide: PrismaPeriodicSummaryStore, useFactory: (prisma: PrismaClient, fence: PeriodicSummaryCommittedEvidenceFence, eligibility: PrismaLearnerAutomationEligibilitySource) => new PrismaPeriodicSummaryStore(prisma as any, fence, eligibility), inject: ['PRISMA', PERIODIC_SUMMARY_COMMITTED_EVIDENCE_FENCE, PrismaLearnerAutomationEligibilitySource] },
    { provide: PeriodicLearningSummaryHandler, useFactory: (calendar: LearningCalendarPolicy, evidence: LearningEvidence, store: PrismaPeriodicSummaryStore, eligibility: PrismaLearnerAutomationEligibilitySource) => new PeriodicLearningSummaryHandler(calendar, evidence, store, eligibility), inject: [LEARNING_CALENDAR_POLICY, LEARNING_EVIDENCE, PrismaPeriodicSummaryStore, PrismaLearnerAutomationEligibilitySource] },
    { provide: PERIODIC_LEARNING_SUMMARY, useExisting: PeriodicLearningSummaryHandler },
    { provide: PrismaClassTeachingReviewSource, useFactory: (prisma: PrismaClient) => new PrismaClassTeachingReviewSource(prisma as any), inject: ['PRISMA'] },
    { provide: ClassTeachingReviewHandler, useFactory: (calendar: LearningCalendarPolicy, access: LearningAccess, source: PrismaClassTeachingReviewSource) => new ClassTeachingReviewHandler(calendar, access, source), inject: [LEARNING_CALENDAR_POLICY, LEARNING_ACCESS, PrismaClassTeachingReviewSource] },
    { provide: CLASS_TEACHING_REVIEW, useExisting: ClassTeachingReviewHandler },
    { provide: PrismaPeriodicSummaryStudentNotificationStore, useFactory: (prisma: PrismaClient) => new PrismaPeriodicSummaryStudentNotificationStore(prisma as any), inject: ['PRISMA'] },
    { provide: PeriodicSummaryStudentNotificationHandler, useFactory: (store: PrismaPeriodicSummaryStudentNotificationStore) => new PeriodicSummaryStudentNotificationHandler(store), inject: [PrismaPeriodicSummaryStudentNotificationStore] },
    { provide: PERIODIC_SUMMARY_STUDENT_NOTIFICATIONS, useExisting: PeriodicSummaryStudentNotificationHandler },
    PeriodicLearningSummaryPump,
    { provide: PeriodicSummaryEvidenceRefreshSubscriber, useFactory: (events: LearningEvents, summary: PeriodicLearningSummaryHandler) => new PeriodicSummaryEvidenceRefreshSubscriber(events, summary), inject: [LEARNING_EVENTS, PeriodicLearningSummaryHandler] },
    { provide: PeriodicSummaryStudentNotificationSubscriber, useFactory: (events: LearningEvents, notifications: PeriodicSummaryStudentNotificationHandler) => new PeriodicSummaryStudentNotificationSubscriber(events, notifications), inject: [LEARNING_EVENTS, PeriodicSummaryStudentNotificationHandler] },
  ],
  exports: [PERIODIC_LEARNING_SUMMARY, CLASS_TEACHING_REVIEW, PERIODIC_SUMMARY_STUDENT_NOTIFICATIONS],
})
export class PeriodicLearningSummaryNestModule {}
