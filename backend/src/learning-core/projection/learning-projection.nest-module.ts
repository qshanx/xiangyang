import { Module } from '@nestjs/common'
import { PrismaGuardianPracticeReportSource } from './adapters/prisma/prisma-guardian-practice-report-source'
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
import { PrismaTeacherClassCourseProgressSource } from './adapters/prisma/prisma-teacher-class-course-progress-source'
import { PrismaPeriodicLearningSummarySource } from './adapters/prisma/prisma-periodic-learning-summary-source'
import { LearningProjectionHandler } from './implementation/learning-projection-handler'
import { AttentionCenterCursorCodec } from './implementation/attention-center-cursor'
import { LEARNING_PROJECTION } from './public/v1'
import { LearningPlanNestModule } from '../plan/learning-plan.nest-module'
import { LEARNING_PLAN, type LearningPlan } from '../plan/public/v1'
import { CollaborationReminderNestModule } from '../collaboration-reminder/collaboration-reminder.nest-module'
import { COLLABORATION_REMINDER, type CollaborationReminder } from '../collaboration-reminder/public/v1'
import { PeriodicLearningSummaryNestModule } from '../periodic-summary/periodic-learning-summary.nest-module'
import { CLASS_TEACHING_REVIEW_API, PERIODIC_SUMMARY_STUDENT_NOTIFICATIONS, type ClassTeachingReviewApi, type PeriodicSummaryStudentNotifications } from '../periodic-summary/public/v1'
import { InterventionNestModule } from '../intervention/intervention.nest-module'
import { INTERVENTION, QUESTION_SUPPLY, type Intervention, type QuestionSupply } from '../public/v1'
import { LearningEvidenceNestModule } from '../evidence/learning-evidence.nest-module'
import { LearningCalendarPolicyNestModule } from '../plan/learning-calendar-policy.nest-module'
import { ContentSupplyNestModule } from '../content/content-supply.nest-module'
import { LearnerActivityTimelineSource } from './implementation/learner-activity-timeline-source'
import { PrismaLearnerActivityIdentityStore } from './adapters/prisma/prisma-learner-activity-identity-store'
import { LearningEvidenceActivityIndexSubscriber } from './adapters/nest/learning-evidence-activity-index-subscriber'
import { LearningEventsNestModule } from '../events/learning-events.nest-module'
import { LEARNING_EVENTS, type LearningEvents } from '../events/public/v1'
import {
  LEARNING_CALENDAR_POLICY,
  LEARNING_EVIDENCE_READER,
  type LearningCalendarPolicy,
  type LearningEvidenceReader,
} from '../public/v1'
import { PaperAssessmentBatchResultNestModule } from '../paper-assessment-batch-result.nest-module'
import { PaperAssessmentBatchResultReader } from '../implementation/paper-assessment-batch-result-reader'

@Module({
  imports: [LearningAccessNestModule, LearnerInsightNestModule, LearningPlanNestModule, CollaborationReminderNestModule, PeriodicLearningSummaryNestModule, InterventionNestModule, LearningEvidenceNestModule, LearningEventsNestModule, LearningCalendarPolicyNestModule, ContentSupplyNestModule, PaperAssessmentBatchResultNestModule],
  providers: [
    { provide: PrismaGuardianPracticeReportSource, useFactory: (prisma: PrismaClient) => new PrismaGuardianPracticeReportSource(prisma), inject: ['PRISMA'] },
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
      useFactory: (prisma: PrismaClient, calendar: LearningCalendarPolicy) => new PrismaLearnerDashboardSource(prisma, calendar),
      inject: ['PRISMA', LEARNING_CALENDAR_POLICY],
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
    {
      provide: PrismaTeacherClassCourseProgressSource,
      useFactory: (prisma: PrismaClient, questions: QuestionSupply) => new PrismaTeacherClassCourseProgressSource(prisma, questions),
      inject: ['PRISMA', QUESTION_SUPPLY],
    },
    { provide: PrismaPeriodicLearningSummarySource, useFactory: (prisma: PrismaClient) => new PrismaPeriodicLearningSummarySource(prisma as any), inject: ['PRISMA'] },
    { provide: PrismaLearnerActivityIdentityStore, useFactory: (prisma: PrismaClient) => new PrismaLearnerActivityIdentityStore(prisma as any), inject: ['PRISMA'] },
    { provide: LearningEvidenceActivityIndexSubscriber, useFactory: (events: LearningEvents, identities: PrismaLearnerActivityIdentityStore) => new LearningEvidenceActivityIndexSubscriber(events, identities), inject: [LEARNING_EVENTS, PrismaLearnerActivityIdentityStore] },
    {
      provide: LearnerActivityTimelineSource,
      useFactory: (evidence: LearningEvidenceReader, calendar: LearningCalendarPolicy, identities: PrismaLearnerActivityIdentityStore) => new LearnerActivityTimelineSource(evidence, calendar, identities),
      inject: [LEARNING_EVIDENCE_READER, LEARNING_CALENDAR_POLICY, PrismaLearnerActivityIdentityStore],
    },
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
        learningPlan: LearningPlan,
        collaboration: CollaborationReminder,
        periodicNotifications: PeriodicSummaryStudentNotifications,
        intervention: Intervention,
        activity: LearnerActivityTimelineSource,
        attentionCursor: AttentionCenterCursorCodec,
        courseProgress: PrismaTeacherClassCourseProgressSource,
        classTeachingReviews: ClassTeachingReviewApi,
        paperBatchResults: PaperAssessmentBatchResultReader,
        practiceReport: PrismaGuardianPracticeReportSource,
      ) => new LearningProjectionHandler(access, insights, freshness, overview, dashboard, analysis, practice, syncPractice, wrongSummary, periodicSummary, learningPlan, collaboration, periodicNotifications, intervention, activity, attentionCursor, courseProgress, classTeachingReviews, paperBatchResults, practiceReport),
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
        LEARNING_PLAN,
        COLLABORATION_REMINDER,
        PERIODIC_SUMMARY_STUDENT_NOTIFICATIONS,
        INTERVENTION,
        LearnerActivityTimelineSource,
        AttentionCenterCursorCodec,
        PrismaTeacherClassCourseProgressSource,
        CLASS_TEACHING_REVIEW_API,
        PaperAssessmentBatchResultReader,
        PrismaGuardianPracticeReportSource,
      ],
    },
    {
      provide: AttentionCenterCursorCodec,
      useFactory: () => new AttentionCenterCursorCodec(),
    },
    {
      provide: LEARNING_PROJECTION,
      useExisting: LearningProjectionHandler,
    },
  ],
  exports: [LEARNING_PROJECTION],
})
export class LearningProjectionNestModule {}
