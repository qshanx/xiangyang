import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import {
  createPrismaTaskCompletionStore,
  PrismaTaskCompletionProcessor,
} from '../adapters/prisma/prisma-task-completion-processor'
import {
  createPrismaPlanItemMaterializationStore,
  PrismaPlanItemMaterializationProcessor,
} from '../adapters/prisma/prisma-plan-item-materialization-processor'
import { LearningEvidenceNestModule } from '../evidence/learning-evidence.nest-module'
import { PrismaLearningEvidenceAdapter } from '../evidence/adapters/prisma-learning-evidence'
import { LEARNING_EVIDENCE } from '../evidence/public/v1'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { ContentSupplyNestModule } from '../content/content-supply.nest-module'
import { CONTENT_CATALOG, type ContentCatalog } from '../content/public/v1'
import { LearningCalendarPolicyNestModule } from '../plan/learning-calendar-policy.nest-module'
import { LEARNING_CALENDAR_POLICY, type LearningCalendarPolicy } from '../plan/public/v1'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { InterventionHandler } from '../implementation/intervention-handler'
import { INTERVENTION } from '../public/v1'
import {
  createPrismaParentSupportStore,
  PrismaParentSupportProcessor,
} from '../adapters/prisma/prisma-parent-support-processor'
import {
  createPrismaLearnerTodayTaskStore,
  PrismaLearnerTodayTaskReader,
} from '../adapters/prisma/prisma-learner-today-task-reader'
import { createPrismaTeacherTaskStore } from '../teacher-task/adapters/prisma-teacher-task-store'
import { TeacherTaskAssignmentHandler } from '../teacher-task/implementation/teacher-task-assignment-handler'
import { PrismaTeacherTaskContentScopeValidator } from '../teacher-task/adapters/prisma-teacher-task-content-scope-validator'
import { PrismaTeacherTaskV2Processor } from '../teacher-task/adapters/prisma-teacher-task-v2-processor'
import { PrismaTeacherTaskFollowUpCommandAdapter } from '../teacher-task/follow-up/prisma-teacher-task-follow-up-command-adapter'
import { LearningCoreError } from '../public/v1/errors'
import { PrismaContentAccessAdapter } from '../content/adapters/prisma-content-access'
import {
  PARENT_TASK_SUMMARY_REMINDER_READER,
  PARENT_TASK_SUMMARY_TASK_READER,
  PARENT_TASK_CALENDAR_READER,
} from './public/v1'
import {
  PrismaParentTaskSummaryReminderReader,
  PrismaParentTaskSummaryTaskReader,
  PrismaParentTaskCalendarReader,
} from './adapters/prisma/prisma-parent-task-summary-readers'
import { PrismaParentTeacherFeedbackNotificationReader } from './adapters/prisma/prisma-parent-teacher-feedback-notification-reader'
import { PARENT_TEACHER_FEEDBACK_NOTIFICATION_READER } from './implementation/parent-teacher-feedback-notification-reader'
import { PrismaTeachingReviewSnapshotSource } from './adapters/prisma/prisma-teaching-review-snapshot-source'
import { TEACHING_REVIEW_SNAPSHOT_SOURCE } from './implementation/teaching-review-snapshot-source'
import { PrismaSpacedRetestSchedulerProcessor } from './adapters/prisma/prisma-spaced-retest-scheduler-processor'
import { PrismaReinforcementCycleSchedulerProcessor } from './adapters/prisma/prisma-reinforcement-cycle-scheduler-processor'
import { PrismaLearningRoundTaskSourceResolver } from './adapters/prisma/prisma-learning-round-task-source-resolver'
import { INTERVENTION_LEARNING_ROUND_TASK_SOURCE } from './implementation/task-learning-round-source'
import { SpacedRetestQuestionHandler } from '../implementation/spaced-retest-question-handler'
import { createPrismaSpacedRetestQuestionSource } from '../adapters/prisma/prisma-spaced-retest-question-source'
import { QUESTION_SELECTION_SNAPSHOT_READER } from '../content/implementation/question-selection-snapshot-reader'
import type { QuestionSelectionSnapshotReader } from '../content/implementation/question-selection-snapshot-reader'

const unavailableFollowUpEvaluation = {
  assessment: async () => { throw new LearningCoreError('dependency_unavailable', '教师任务测评依赖暂不可用') },
  teachback: async () => { throw new LearningCoreError('dependency_unavailable', '教师任务讲解评估依赖暂不可用') },
  retest: async () => { throw new LearningCoreError('dependency_unavailable', '教师任务复测依赖暂不可用') },
}

@Module({
  imports: [LearningEvidenceNestModule, LearningAccessNestModule, LearningCalendarPolicyNestModule, ContentSupplyNestModule],
  providers: [{
    provide: INTERVENTION,
    useFactory: (
      prisma: PrismaClient,
      evidence: PrismaLearningEvidenceAdapter,
      access: LearningAccess,
      calendarPolicy: LearningCalendarPolicy,
      contentCatalog: ContentCatalog,
    ) => (
      new InterventionHandler(new PrismaTaskCompletionProcessor(
        createPrismaTaskCompletionStore(prisma),
        evidence,
        transaction => evidence.inTransaction(transaction),
      ), access, new PrismaParentSupportProcessor(createPrismaParentSupportStore(prisma)),
      new PrismaLearnerTodayTaskReader(createPrismaLearnerTodayTaskStore(prisma)),
      new TeacherTaskAssignmentHandler(
        access,
        createPrismaTeacherTaskStore(prisma, evidence),
        new PrismaTeacherTaskContentScopeValidator(
          prisma as any,
          new PrismaContentAccessAdapter(prisma as any),
        ),
        calendarPolicy,
        contentCatalog,
      ),
      new PrismaPlanItemMaterializationProcessor(
        createPrismaPlanItemMaterializationStore(prisma),
        evidence,
        transaction => evidence.inTransaction(transaction),
        calendarPolicy,
      ),
      new PrismaTeacherTaskV2Processor(
        prisma as any,
        undefined,
        new PrismaTeacherTaskFollowUpCommandAdapter(prisma as any, unavailableFollowUpEvaluation),
        access,
      ),
      new PrismaSpacedRetestSchedulerProcessor(
        prisma as any,
        evidence,
        transaction => evidence.inTransaction(transaction),
        calendarPolicy,
      ), new PrismaReinforcementCycleSchedulerProcessor(
        prisma as any, evidence, transaction => evidence.inTransaction(transaction), calendarPolicy,
      ))
    ),
    inject: ['PRISMA', LEARNING_EVIDENCE, LEARNING_ACCESS, LEARNING_CALENDAR_POLICY, CONTENT_CATALOG],
  }, {
    provide: INTERVENTION_LEARNING_ROUND_TASK_SOURCE,
    useFactory: (prisma: PrismaClient, evidence: PrismaLearningEvidenceAdapter, questionSelections: QuestionSelectionSnapshotReader) => new PrismaLearningRoundTaskSourceResolver(
      prisma as any,
      new SpacedRetestQuestionHandler(evidence, createPrismaSpacedRetestQuestionSource(prisma)),
      new PrismaTaskCompletionProcessor(
        createPrismaTaskCompletionStore(prisma), evidence, transaction => evidence.inTransaction(transaction),
      ),
      questionSelections,
    ),
    inject: ['PRISMA', LEARNING_EVIDENCE, QUESTION_SELECTION_SNAPSHOT_READER],
  }, {
    provide: PARENT_TASK_SUMMARY_REMINDER_READER,
    useFactory: (prisma: PrismaClient) => new PrismaParentTaskSummaryReminderReader(prisma),
    inject: ['PRISMA'],
  }, {
    provide: PARENT_TASK_SUMMARY_TASK_READER,
    useFactory: (prisma: PrismaClient) => new PrismaParentTaskSummaryTaskReader(prisma),
    inject: ['PRISMA'],
  }, {
    provide: PARENT_TASK_CALENDAR_READER,
    useFactory: (prisma: PrismaClient) => new PrismaParentTaskCalendarReader(prisma),
    inject: ['PRISMA'],
  }, {
    provide: PARENT_TEACHER_FEEDBACK_NOTIFICATION_READER,
    useFactory: (prisma: PrismaClient) => new PrismaParentTeacherFeedbackNotificationReader(prisma),
    inject: ['PRISMA'],
  }, {
    provide: TEACHING_REVIEW_SNAPSHOT_SOURCE,
    useFactory: (prisma: PrismaClient) => new PrismaTeachingReviewSnapshotSource(prisma),
    inject: ['PRISMA'],
  }],
  exports: [INTERVENTION, INTERVENTION_LEARNING_ROUND_TASK_SOURCE, PARENT_TASK_SUMMARY_REMINDER_READER, PARENT_TASK_SUMMARY_TASK_READER, PARENT_TASK_CALENDAR_READER, PARENT_TEACHER_FEEDBACK_NOTIFICATION_READER, TEACHING_REVIEW_SNAPSHOT_SOURCE],
})
export class InterventionNestModule {}
