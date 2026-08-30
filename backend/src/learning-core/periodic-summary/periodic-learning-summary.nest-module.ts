import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LEARNING_ACCESS_TEACHING_REVIEW_ROSTER_SOURCE, type TeachingReviewRosterSource } from '../access/implementation/teaching-review-roster-source'
import { LEARNING_ACCESS_SYSTEM_TEACHING_REVIEW_ROSTER_ELIGIBILITY, type SystemTeachingReviewRosterEligibility } from '../access/implementation/system-teaching-review-roster-eligibility'
import { LEARNING_ACCESS_CLASS_REVIEW_AUTOMATION_ELIGIBILITY_SOURCE, type ClassReviewAutomationEligibilitySource } from '../access/implementation/class-review-automation-eligibility-source'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { LearningEvidenceNestModule } from '../evidence/learning-evidence.nest-module'
import { PERIODIC_SUMMARY_COMMITTED_EVIDENCE_FENCE, type PeriodicSummaryCommittedEvidenceFence } from '../evidence/implementation/periodic-summary-committed-evidence-fence'
import { LEARNING_EVIDENCE, type LearningEvidence } from '../evidence/public/v1'
import { LearningEventsNestModule } from '../events/learning-events.nest-module'
import { InterventionNestModule } from '../intervention/intervention.nest-module'
import { TEACHING_REVIEW_SNAPSHOT_SOURCE, type TeachingReviewSnapshotSource } from '../intervention/implementation/teaching-review-snapshot-source'
import { LEARNING_EVENTS, type LearningEvents } from '../events/public/v1'
import { LearningCalendarPolicyNestModule } from '../plan/learning-calendar-policy.nest-module'
import { LEARNING_CALENDAR_POLICY, type LearningCalendarPolicy } from '../plan/public/v1'
import { PeriodicLearningSummaryPump } from './adapters/nest/periodic-learning-summary-pump'
import { PeriodicSummaryEvidenceRefreshSubscriber } from './adapters/nest/periodic-summary-evidence-refresh-subscriber'
import { PeriodicSummaryStudentNotificationSubscriber } from './adapters/nest/periodic-summary-student-notification-subscriber'
import { ClassTeachingReviewTeacherNotificationSubscriber } from './adapters/nest/class-teaching-review-teacher-notification-subscriber'
import { ClassTeachingReviewEvidenceRefreshSubscriber } from './adapters/nest/class-teaching-review-evidence-refresh-subscriber'
import { PrismaClassTeachingReviewSource } from './adapters/prisma-class-teaching-review-source'
import { PrismaClassTeachingReviewJobStore } from './adapters/prisma-class-teaching-review-job-store'
import { PrismaClassTeachingReviewAutomationCursorStore } from './adapters/prisma-class-teaching-review-automation-cursor-store'
import { PrismaClassTeachingReviewRefreshIntentStore } from './adapters/prisma-class-teaching-review-refresh-intent-store'
import { PrismaLearnerAutomationEligibilitySource } from './adapters/prisma-learner-automation-eligibility-source'
import { PrismaPeriodicSummaryParentNotificationSource } from './adapters/prisma-periodic-summary-parent-notification-source'
import { PrismaPeriodicSummaryStore } from './adapters/prisma-periodic-summary-store'
import { PrismaPeriodicSummaryStudentNotificationStore } from './adapters/prisma-periodic-summary-student-notification-store'
import { PrismaClassTeachingReviewTeacherNotificationStore } from './adapters/prisma-class-teaching-review-teacher-notification-store'
import { ClassTeachingReviewHandler } from './implementation/class-teaching-review-handler'
import { ClassTeachingReviewJobHandler, type ClassTeachingReviewJobStore } from './implementation/class-teaching-review-job'
import { ClassTeachingReviewApiHandler } from './implementation/class-teaching-review-api'
import { CLASS_TEACHING_REVIEW_LEARNER_INPUT_SOURCE, PeriodicSummaryClassTeachingReviewLearnerInputSource } from './implementation/class-teaching-review-learner-input-source'
import { PeriodicLearningSummaryHandler } from './implementation/periodic-learning-summary-handler'
import { PeriodicSummaryParentNotificationReaderHandler } from './implementation/periodic-summary-parent-notification-reader'
import { PeriodicSummaryStudentNotificationHandler } from './implementation/periodic-summary-student-notifications'
import { ClassTeachingReviewTeacherNotificationOwner } from './implementation/class-teaching-review-teacher-notifications'
import { ClassTeachingReviewRefreshIntentOwner } from './implementation/class-teaching-review-refresh-intent'
import { ClassTeachingReviewRefreshHandler } from './implementation/class-teaching-review-refresh-handler'
import { CLASS_TEACHING_REVIEW, CLASS_TEACHING_REVIEW_API, CLASS_TEACHING_REVIEW_TEACHER_NOTIFICATIONS, PERIODIC_LEARNING_SUMMARY, PERIODIC_SUMMARY_PARENT_NOTIFICATION_READER, PERIODIC_SUMMARY_STUDENT_NOTIFICATIONS } from './public/v1/tokens'

@Module({
  imports: [LearningAccessNestModule, LearningEvidenceNestModule, LearningCalendarPolicyNestModule, LearningEventsNestModule, InterventionNestModule],
  providers: [
    { provide: PrismaLearnerAutomationEligibilitySource, useFactory: (prisma: PrismaClient) => new PrismaLearnerAutomationEligibilitySource(prisma as any), inject: ['PRISMA'] },
    { provide: PrismaPeriodicSummaryStore, useFactory: (prisma: PrismaClient, fence: PeriodicSummaryCommittedEvidenceFence, eligibility: PrismaLearnerAutomationEligibilitySource) => new PrismaPeriodicSummaryStore(prisma as any, fence, eligibility), inject: ['PRISMA', PERIODIC_SUMMARY_COMMITTED_EVIDENCE_FENCE, PrismaLearnerAutomationEligibilitySource] },
    { provide: PeriodicLearningSummaryHandler, useFactory: (calendar: LearningCalendarPolicy, evidence: LearningEvidence, store: PrismaPeriodicSummaryStore, eligibility: PrismaLearnerAutomationEligibilitySource, classEligibility: ClassReviewAutomationEligibilitySource, classCursors: PrismaClassTeachingReviewAutomationCursorStore, classJobs: ClassTeachingReviewJobHandler, systemRoster: SystemTeachingReviewRosterEligibility) => new PeriodicLearningSummaryHandler(calendar, evidence, store, eligibility, classEligibility, classCursors, classJobs, systemRoster), inject: [LEARNING_CALENDAR_POLICY, LEARNING_EVIDENCE, PrismaPeriodicSummaryStore, PrismaLearnerAutomationEligibilitySource, LEARNING_ACCESS_CLASS_REVIEW_AUTOMATION_ELIGIBILITY_SOURCE, PrismaClassTeachingReviewAutomationCursorStore, ClassTeachingReviewJobHandler, LEARNING_ACCESS_SYSTEM_TEACHING_REVIEW_ROSTER_ELIGIBILITY] },
    { provide: PERIODIC_LEARNING_SUMMARY, useExisting: PeriodicLearningSummaryHandler },
    { provide: PeriodicSummaryClassTeachingReviewLearnerInputSource, useFactory: (evidence: LearningEvidence) => new PeriodicSummaryClassTeachingReviewLearnerInputSource(evidence), inject: [LEARNING_EVIDENCE] },
    { provide: CLASS_TEACHING_REVIEW_LEARNER_INPUT_SOURCE, useExisting: PeriodicSummaryClassTeachingReviewLearnerInputSource },
    { provide: PrismaClassTeachingReviewAutomationCursorStore, useFactory: (prisma: PrismaClient) => new PrismaClassTeachingReviewAutomationCursorStore(prisma as any), inject: ['PRISMA'] },
    { provide: PrismaClassTeachingReviewRefreshIntentStore, useFactory: (prisma: PrismaClient) => new PrismaClassTeachingReviewRefreshIntentStore(prisma as any), inject: ['PRISMA'] },
    { provide: ClassTeachingReviewRefreshIntentOwner, useFactory: (store: PrismaClassTeachingReviewRefreshIntentStore) => new ClassTeachingReviewRefreshIntentOwner(store), inject: [PrismaClassTeachingReviewRefreshIntentStore] },
    { provide: PrismaClassTeachingReviewJobStore, useFactory: (prisma: PrismaClient) => new PrismaClassTeachingReviewJobStore(prisma), inject: ['PRISMA'] },
    { provide: ClassTeachingReviewJobHandler, useFactory: (calendar: LearningCalendarPolicy, roster: TeachingReviewRosterSource, learnerInput: PeriodicSummaryClassTeachingReviewLearnerInputSource, taskInput: TeachingReviewSnapshotSource, store: ClassTeachingReviewJobStore, systemRoster: SystemTeachingReviewRosterEligibility) => new ClassTeachingReviewJobHandler(calendar, roster, learnerInput, taskInput, store, systemRoster), inject: [LEARNING_CALENDAR_POLICY, LEARNING_ACCESS_TEACHING_REVIEW_ROSTER_SOURCE, PeriodicSummaryClassTeachingReviewLearnerInputSource, TEACHING_REVIEW_SNAPSHOT_SOURCE, PrismaClassTeachingReviewJobStore, LEARNING_ACCESS_SYSTEM_TEACHING_REVIEW_ROSTER_ELIGIBILITY] },
    { provide: ClassTeachingReviewRefreshHandler, useFactory: (intents: ClassTeachingReviewRefreshIntentOwner, jobs: ClassTeachingReviewJobHandler) => new ClassTeachingReviewRefreshHandler(intents, jobs), inject: [ClassTeachingReviewRefreshIntentOwner, ClassTeachingReviewJobHandler] },
    { provide: ClassTeachingReviewApiHandler, useFactory: (jobs: ClassTeachingReviewJobHandler, roster: TeachingReviewRosterSource, store: ClassTeachingReviewJobStore, calendar: LearningCalendarPolicy) => new ClassTeachingReviewApiHandler(jobs, roster, store, calendar), inject: [ClassTeachingReviewJobHandler, LEARNING_ACCESS_TEACHING_REVIEW_ROSTER_SOURCE, PrismaClassTeachingReviewJobStore, LEARNING_CALENDAR_POLICY] },
    { provide: CLASS_TEACHING_REVIEW_API, useExisting: ClassTeachingReviewApiHandler },
    { provide: PrismaClassTeachingReviewSource, useFactory: (prisma: PrismaClient) => new PrismaClassTeachingReviewSource(prisma as any), inject: ['PRISMA'] },
    { provide: ClassTeachingReviewHandler, useFactory: (calendar: LearningCalendarPolicy, access: LearningAccess, source: PrismaClassTeachingReviewSource) => new ClassTeachingReviewHandler(calendar, access, source), inject: [LEARNING_CALENDAR_POLICY, LEARNING_ACCESS, PrismaClassTeachingReviewSource] },
    { provide: CLASS_TEACHING_REVIEW, useExisting: ClassTeachingReviewHandler },
    { provide: PrismaPeriodicSummaryStudentNotificationStore, useFactory: (prisma: PrismaClient) => new PrismaPeriodicSummaryStudentNotificationStore(prisma as any), inject: ['PRISMA'] },
    { provide: PeriodicSummaryStudentNotificationHandler, useFactory: (store: PrismaPeriodicSummaryStudentNotificationStore) => new PeriodicSummaryStudentNotificationHandler(store), inject: [PrismaPeriodicSummaryStudentNotificationStore] },
    { provide: PERIODIC_SUMMARY_STUDENT_NOTIFICATIONS, useExisting: PeriodicSummaryStudentNotificationHandler },
    { provide: PrismaClassTeachingReviewTeacherNotificationStore, useFactory: (prisma: PrismaClient) => new PrismaClassTeachingReviewTeacherNotificationStore(prisma as any), inject: ['PRISMA'] },
    { provide: ClassTeachingReviewTeacherNotificationOwner, useFactory: (store: PrismaClassTeachingReviewTeacherNotificationStore) => new ClassTeachingReviewTeacherNotificationOwner(store), inject: [PrismaClassTeachingReviewTeacherNotificationStore] },
    { provide: CLASS_TEACHING_REVIEW_TEACHER_NOTIFICATIONS, useExisting: ClassTeachingReviewTeacherNotificationOwner },
    { provide: PrismaPeriodicSummaryParentNotificationSource, useFactory: (prisma: PrismaClient) => new PrismaPeriodicSummaryParentNotificationSource(prisma as any), inject: ['PRISMA'] },
    { provide: PeriodicSummaryParentNotificationReaderHandler, useFactory: (access: LearningAccess, source: PrismaPeriodicSummaryParentNotificationSource) => new PeriodicSummaryParentNotificationReaderHandler(access, source, process.env.PARENT_NOTIFICATION_FEED_CURSOR_SECRET), inject: [LEARNING_ACCESS, PrismaPeriodicSummaryParentNotificationSource] },
    { provide: PERIODIC_SUMMARY_PARENT_NOTIFICATION_READER, useExisting: PeriodicSummaryParentNotificationReaderHandler },
    PeriodicLearningSummaryPump,
    { provide: PeriodicSummaryEvidenceRefreshSubscriber, useFactory: (events: LearningEvents, summary: PeriodicLearningSummaryHandler) => new PeriodicSummaryEvidenceRefreshSubscriber(events, summary), inject: [LEARNING_EVENTS, PeriodicLearningSummaryHandler] },
    { provide: PeriodicSummaryStudentNotificationSubscriber, useFactory: (events: LearningEvents, notifications: PeriodicSummaryStudentNotificationHandler) => new PeriodicSummaryStudentNotificationSubscriber(events, notifications), inject: [LEARNING_EVENTS, PeriodicSummaryStudentNotificationHandler] },
    { provide: ClassTeachingReviewTeacherNotificationSubscriber, useFactory: (events: LearningEvents, notifications: ClassTeachingReviewTeacherNotificationOwner) => new ClassTeachingReviewTeacherNotificationSubscriber(events, notifications), inject: [LEARNING_EVENTS, ClassTeachingReviewTeacherNotificationOwner] },
    { provide: ClassTeachingReviewEvidenceRefreshSubscriber, useFactory: (events: LearningEvents, refresh: ClassTeachingReviewRefreshHandler) => new ClassTeachingReviewEvidenceRefreshSubscriber(events, refresh), inject: [LEARNING_EVENTS, ClassTeachingReviewRefreshHandler] },
  ],
  exports: [PERIODIC_LEARNING_SUMMARY, CLASS_TEACHING_REVIEW, CLASS_TEACHING_REVIEW_API, PERIODIC_SUMMARY_STUDENT_NOTIFICATIONS, CLASS_TEACHING_REVIEW_TEACHER_NOTIFICATIONS, PERIODIC_SUMMARY_PARENT_NOTIFICATION_READER],
})
export class PeriodicLearningSummaryNestModule {}
