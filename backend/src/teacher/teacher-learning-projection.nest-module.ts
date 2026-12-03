import { Module } from '@nestjs/common'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { TeacherLearningProjectionController } from './teacher-learning-projection.controller'
import { TeacherAssignableLearningScopeController } from './teacher-assignable-learning-scope.controller'
import { TeacherPaperAssessmentController } from './teacher-paper-assessment.controller'
import { TeacherPaperUploadGuard } from './teacher-paper-upload.guard'
import { TeacherWholePaperBatchUploadGuard } from './teacher-whole-paper-batch-upload.guard'
import { TeacherTaskV2Controller } from './teacher-task-v2.controller'
import { TeacherCollaborationReminderController } from './teacher-collaboration-reminder.controller'
import { TeacherClassTeachingReviewController } from './teacher-class-teaching-review.controller'
import { TeacherTeachingReviewJobController } from './teacher-teaching-review-job.controller'
import { TeacherClassCourseProgressController } from './teacher-class-course-progress.controller'
import { TeacherPreparationWorkspaceController } from './teacher-preparation-workspace.controller'
import { TeacherClassTeachingReviewNotificationController } from './teacher-class-teaching-review-notification.controller'
import { TeacherQuestionAuthoringController } from './teacher-question-authoring.controller'
import { TeacherClassSetupController } from './teacher-class-setup.controller'
import { TeacherClassSetupService } from './teacher-class-setup.service'
import { StudentTeachingClassInviteController } from './student-teaching-class-invite.controller'
import { StudentTeachingClassMembershipController } from './student-teaching-class-membership.controller'
import { StudentTeachingClassTasksController, TeacherTeachingClassTasksController } from './teaching-class-task-lifecycle.controller'
import { TeachingClassTaskLifecycle } from '../learning-core/teacher-task/implementation/teaching-class-task-lifecycle'
import { TEACHING_CLASS_TASK_LIFECYCLE } from '../learning-core/teacher-task/public/v1/teaching-class-task-lifecycle'

@Module({
  imports: [LearningCoreNestModule],
  controllers: [
    TeacherLearningProjectionController,
    TeacherAssignableLearningScopeController,
    TeacherPaperAssessmentController,
    TeacherTaskV2Controller,
    TeacherCollaborationReminderController,
    TeacherClassTeachingReviewController,
    TeacherTeachingReviewJobController,
    TeacherClassCourseProgressController,
    TeacherPreparationWorkspaceController,
    TeacherClassTeachingReviewNotificationController,
    TeacherQuestionAuthoringController,
    TeacherClassSetupController,
    StudentTeachingClassInviteController,
    StudentTeachingClassMembershipController,
    StudentTeachingClassTasksController,
    TeacherTeachingClassTasksController,
  ],
  providers: [
    TeacherPaperUploadGuard,
    TeacherWholePaperBatchUploadGuard,
    TeacherClassSetupService,
    { provide: TEACHING_CLASS_TASK_LIFECYCLE, useClass: TeachingClassTaskLifecycle },
  ],
})
export class TeacherLearningProjectionNestModule {}
