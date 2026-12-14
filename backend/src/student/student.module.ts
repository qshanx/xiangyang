import { COACH_CHECK_RELEASE, CoachAcceptanceController, coachCheckRelease } from './coach-acceptance.controller'
import { StudentLessonAnimationController } from './student-lesson-animation.controller'
import { StudentLessonAnimationService } from './student-lesson-animation.service'
import { StudentReportTool } from './student-report-tool'
import { StudentReportController } from './student-report.controller'
import { LearningReportNestModule } from '../learning-core/learning-report/learning-report.nest-module'
import { StudentCourseCoachController } from './student-course-coach.controller'
import { StudentKnowledgeTagsController, StudentKnowledgeTagsService } from './student-knowledge-tags'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, createStudentWrongQuestionLegacyBook } from './student-wrong-question-legacy-book'
import { PromptAdminModule } from '../prompt-admin/prompt-admin.module'
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common'
import { StudentLearningProjectsController } from './student-learning-projects.controller'
import { StudentNotebooksController } from './notebooks/student-notebooks.controller'
import { StudentNotebooksService } from './notebooks/student-notebooks.service'
import { PhotoTimingMiddleware } from './photo-study/photo-timing'
import { PhotoStudyController } from './photo-study/photo-study.controller'
import { PhotoStudyService } from './photo-study/photo-study.service'
import { PhotoReferenceService } from './photo-study/photo-reference.service'
import { PhotoRecognitionService } from './photo-study/photo-recognition.service'
import { PhotoPageAgentService } from './photo-study/photo-page-agent.service'
import { PhotoCollectionService } from './photo-study/photo-collection.service'
import { PhotoCoachingController } from './photo-study/photo-coaching.controller'
import { QuestionCoachingService } from './question-coaching/question-coaching.service'
import { PrismaQuestionCoachingStore } from './question-coaching/prisma-question-coaching.store'
import { WrongQuestionConversationSession } from './wrong-question-conversation'
import { WRONG_QUESTION_COACHING_OWNER, type WrongQuestionCoachingOwner } from '../learning-core/correction/public/v1'
import type { PrismaClient } from '@prisma/client'
import { StudentCoachImageController } from './student-coach-image.controller'
import { StudentCoachImageService } from './student-coach-image.service'
import { StudentController } from './student.controller'
import { StudentService } from './student.service'
import { RagModule } from '../rag/rag.module'
import { AiModule } from '../ai/ai.module'
import { AuthModule } from '../auth/auth.module'
import { SourceFileTicketService } from './source-file-ticket.service'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { StudentLearningProjectionController } from './student-learning-projection.controller'
import { StudentWrongQuestionBookController } from './student-wrong-question-book.controller'
import { StudentWrongQuestionLifecycleController } from './student-wrong-question-lifecycle.controller'
import { StudentCourseJourneyController } from './student-course-journey.controller'
import { StudentCourseProgressController } from './student-course-progress.controller'
import { StudentTodayLearningController } from './student-today-learning.controller'
import { StudentPeriodicLearningSummaryController } from './student-periodic-learning-summary.controller'
import { StudentPeriodicSummaryNotificationController } from './student-periodic-summary-notification.controller'
import { StudentWrongQuestionLegacyMasteryController } from './student-wrong-question-legacy-mastery.controller'
import { StudentWrongQuestionAiAnalysisService } from './student-wrong-question-ai-analysis.service'
import { StudentUploadedWrongQuestionController } from './student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from './student-uploaded-wrong-question.service'
import { StudentChatSessionService } from './student-chat-session.service'
import { StudentReadAloudService } from './student-read-aloud.service'
import { StudentVoiceInputController } from './student-voice-input.controller'
import { StudentVoiceInputService } from './student-voice-input.service'
import { StudentPaperAssessmentController } from './student-paper-assessment.controller'
import { StudentPaperUploadGuard } from './student-paper-upload.guard'
import { StudentLearningRoundController } from './student-learning-round.controller'
import { StudentLearningCoachActionController } from './student-learning-coach-action.controller'
import { StudentTeacherTaskFollowUpController } from './student-teacher-task-follow-up.controller'
import { StudentCollaborationReminderController } from './student-collaboration-reminder.controller'
import { StudentSelfAccountController } from './student-self-account.controller'
import { StudentAttentionCenterController } from './student-attention-center.controller'
import { StudentLearningMaterialCatalogController, StudentLearningSourceAvailabilityController } from './student-learning-material-catalog.controller'
import { StudentLearningAssessmentController } from './student-learning-assessment.controller'
import { StudentLessonFiveStepController } from './student-lesson-five-step.controller'
import { LESSON_FIVE_STEP_PROGRESS, createLessonFiveStepProgress } from './student-lesson-five-step.tokens'
import { StudentLessonFiveStepGuidedService } from './student-lesson-five-step-guided.service'
import { StudentLearningAssessmentQuestionBootstrapService } from './student-learning-assessment-question-bootstrap.service'
import { IdentitySelfAccountNestModule } from '../identity-self-account/identity-self-account.nest-module'
import { CoursesAdminModule } from '../courses-admin/courses-admin.module'
import {
  createPrismaLegacyMasteryStore,
  PrismaStudentWrongQuestionLegacyMastery,
  STUDENT_WRONG_QUESTION_LEGACY_MASTERY,
} from './student-wrong-question-legacy-mastery'

@Module({
  controllers: [
    CoachAcceptanceController,
    StudentLessonAnimationController,
    StudentReportController,
    StudentKnowledgeTagsController,
    StudentCourseCoachController,
    StudentLearningProjectsController,
    StudentNotebooksController,
    PhotoStudyController,
    PhotoCoachingController,
    StudentController,
    StudentCoachImageController,
    StudentVoiceInputController,
    StudentLearningProjectionController,
    StudentWrongQuestionBookController,
    StudentWrongQuestionLifecycleController,
    StudentWrongQuestionLegacyMasteryController,
    StudentUploadedWrongQuestionController,
    StudentCourseJourneyController,
    StudentCourseProgressController,
    StudentTodayLearningController,
    StudentPeriodicLearningSummaryController,
    StudentPeriodicSummaryNotificationController,
    StudentPaperAssessmentController,
    StudentLearningRoundController,
    StudentLearningCoachActionController,
    StudentTeacherTaskFollowUpController,
    StudentCollaborationReminderController,
    StudentSelfAccountController,
    StudentAttentionCenterController,
    StudentLearningMaterialCatalogController,
    StudentLearningSourceAvailabilityController,
    StudentLearningAssessmentController,
    StudentLessonFiveStepController,
  ],
  providers: [
    { provide: COACH_CHECK_RELEASE, useValue: coachCheckRelease },
    StudentLessonAnimationService,
    StudentReportTool,
    StudentKnowledgeTagsService,
    { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useFactory: createStudentWrongQuestionLegacyBook, inject: ['PRISMA'] },
    StudentService,
    StudentCoachImageService,
    StudentNotebooksService,
    PhotoStudyService,
    PhotoRecognitionService,
    PhotoPageAgentService,
    PhotoReferenceService,
    PhotoCollectionService,
    { provide: QuestionCoachingService, useFactory: (prisma: PrismaClient, owner: WrongQuestionCoachingOwner, coach: StudentWrongQuestionAiAnalysisService) => new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, owner, new WrongQuestionConversationSession(prisma, coach)), coach), inject: ['PRISMA', WRONG_QUESTION_COACHING_OWNER, StudentWrongQuestionAiAnalysisService] },
    StudentChatSessionService,
    StudentReadAloudService,
    StudentVoiceInputService,
    StudentWrongQuestionAiAnalysisService,
    StudentUploadedWrongQuestionService,
    SourceFileTicketService,
    StudentPaperUploadGuard,
    StudentLearningAssessmentQuestionBootstrapService,
    {
      provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY,
      useFactory: (prisma: PrismaClient) => new PrismaStudentWrongQuestionLegacyMastery(
        createPrismaLegacyMasteryStore(prisma),
      ),
      inject: ['PRISMA'],
    },
    {
      provide: LESSON_FIVE_STEP_PROGRESS,
      useFactory: (prisma: PrismaClient) => createLessonFiveStepProgress(prisma),
      inject: ['PRISMA'],
    },
    StudentLessonFiveStepGuidedService,
  ],
  exports: [StudentService, StudentWrongQuestionAiAnalysisService],
  imports: [LearningReportNestModule,RagModule, PromptAdminModule, AiModule, AuthModule, LearningCoreNestModule, IdentitySelfAccountNestModule, CoursesAdminModule],
})
export class StudentModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(PhotoTimingMiddleware).forRoutes(PhotoStudyController)
  }
}
