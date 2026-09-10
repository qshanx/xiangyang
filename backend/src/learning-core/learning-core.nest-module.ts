import { TeacherTaskQuestionsNestModule } from './teacher-task/teacher-task-questions.nest-module'
import { FiveStepSummaryNestModule } from './five-step/five-step-summary.nest-module'
import { Module } from '@nestjs/common'
import { LearningAccessNestModule } from './access/learning-access.nest-module'
import { LearningEvidenceNestModule } from './evidence/learning-evidence.nest-module'
import { LearningEventsNestModule } from './events/learning-events.nest-module'
import { LearnerInsightNestModule } from './insight/learner-insight.nest-module'
import { InterventionNestModule } from './intervention/intervention.nest-module'
import { LearningProjectionNestModule } from './projection/learning-projection.nest-module'
import { WrongQuestionBookNestModule } from './correction/wrong-question-book.nest-module'
import { LearnerCourseJourneyNestModule } from './journey/learner-course-journey.nest-module'
import { LearnerCourseProgressNestModule } from './progress/learner-course-progress.nest-module'
import { ContentSupplyNestModule } from './content/content-supply.nest-module'
import { LearningPlanNestModule } from './plan/learning-plan.nest-module'
import { ParentTaskSummaryNestModule } from './parent-task-summary/parent-task-summary.nest-module'
import { LearningRoundNestModule } from './round/learning-round.nest-module'
import { LearningAssetNestModule } from './learning-asset/learning-asset.nest-module'
import { PeriodicLearningSummaryNestModule } from './periodic-summary/periodic-learning-summary.nest-module'
import { CollaborationReminderNestModule } from './collaboration-reminder/collaboration-reminder.nest-module'
import { ParentNotificationFeedNestModule } from './parent-notification-feed/parent-notification-feed.nest-module'
import { FocusSessionNestModule } from './focus/focus-session.nest-module'
import { TutorQualityFeedbackNestModule } from './tutor-quality/tutor-quality-feedback.nest-module'
import { ReviewedWholePaperNestModule } from './reviewed-whole-paper.nest-module'
import { PaperAssessmentBatchNestModule } from './paper-assessment-batch.nest-module'
import { PaperAssessmentBatchIntakeNestModule } from './paper-assessment-batch-intake.nest-module'
import { PaperAssessmentBatchResultNestModule } from './paper-assessment-batch-result.nest-module'
import { TutorAnswerIdentityNestModule } from './tutor-answer-identity.nest-module'
import { LearningAssessmentNestModule } from './assessment/learning-assessment.nest-module'
import { LearningCoachActionNestModule } from './coach-action/learning-coach-action.nest-module'

@Module({
  imports: [
    TeacherTaskQuestionsNestModule,
    FiveStepSummaryNestModule,
    LearningAccessNestModule,
    LearningEvidenceNestModule,
    LearningEventsNestModule,
    LearnerInsightNestModule,
    InterventionNestModule,
    LearningPlanNestModule,
    LearningProjectionNestModule,
    WrongQuestionBookNestModule,
    LearnerCourseJourneyNestModule,
    LearnerCourseProgressNestModule,
    ContentSupplyNestModule,
    ParentTaskSummaryNestModule,
    LearningRoundNestModule,
    LearningAssetNestModule,
    PeriodicLearningSummaryNestModule,
    CollaborationReminderNestModule,
    ParentNotificationFeedNestModule,
    FocusSessionNestModule,
    TutorQualityFeedbackNestModule,
    TutorAnswerIdentityNestModule,
    ReviewedWholePaperNestModule,
    PaperAssessmentBatchNestModule,
    PaperAssessmentBatchIntakeNestModule,
    PaperAssessmentBatchResultNestModule,
    LearningAssessmentNestModule,
    LearningCoachActionNestModule,
  ],
  exports: [
    TeacherTaskQuestionsNestModule,
    FiveStepSummaryNestModule,
    LearningAccessNestModule,
    LearningEvidenceNestModule,
    LearningEventsNestModule,
    InterventionNestModule,
    LearningPlanNestModule,
    LearningProjectionNestModule,
    WrongQuestionBookNestModule,
    LearnerCourseJourneyNestModule,
    LearnerCourseProgressNestModule,
    ContentSupplyNestModule,
    ParentTaskSummaryNestModule,
    LearningRoundNestModule,
    LearningAssetNestModule,
    PeriodicLearningSummaryNestModule,
    CollaborationReminderNestModule,
    ParentNotificationFeedNestModule,
    FocusSessionNestModule,
    TutorQualityFeedbackNestModule,
    TutorAnswerIdentityNestModule,
    ReviewedWholePaperNestModule,
    PaperAssessmentBatchIntakeNestModule,
    LearningAssessmentNestModule,
    LearningCoachActionNestModule,
  ],
})
export class LearningCoreNestModule {}
